// End-to-end checks, screenshots, visual QA and accessibility scan.
// Uses the system Chrome; all dev tools stay out of the served image.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { AxeBuilder } from '@axe-core/playwright';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'qa');
fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });
const PORT = 4317 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const results = [];
const ok = (name, pass, detail = '') => { results.push({ name, pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ` - ${detail}` : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = spawn(process.execPath, [path.join(ROOT, 'scripts/serve.mjs')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'pipe' });
await new Promise((r) => server.stdout.once('data', r));

const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--mute-audio'],
});

const VIEWS = { 1280: { width: 1280, height: 800 }, 390: { width: 390, height: 844 } };

async function open(url, w, opts = {}) {
  const ctx = await browser.newContext({ viewport: VIEWS[w], deviceScaleFactor: w === 390 ? 3 : 1, reducedMotion: opts.reduce ? 'reduce' : 'no-preference', hasTouch: w === 390 });
  const page = await ctx.newPage();
  const log = { errors: [], offsite: [], failed: [] };
  page.on('pageerror', (e) => log.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') log.errors.push(m.text()); });
  page.on('request', (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) log.offsite.push(r.url()); });
  page.on('requestfailed', (r) => log.failed.push(`${r.url()} ${r.failure()?.errorText}`));
  page.on('response', (r) => { if (r.status() >= 400) log.failed.push(`${r.url()} ${r.status()}`); });
  await page.goto(BASE + url, { waitUntil: 'networkidle' });
  if (!opts.home) await page.waitForFunction(() => window.__READY__ || window.__ERROR__, null, { timeout: 30000 });
  await sleep(opts.settle ?? 900);
  return { ctx, page, log };
}

async function frameStats(page) {
  return page.evaluate(() => {
    const c = document.querySelector('canvas');
    const r = c?.getBoundingClientRect();
    return {
      overflowX: document.documentElement.scrollWidth > innerWidth + 1,
      overflowY: document.documentElement.scrollHeight > innerHeight + 1,
      bufW: c?.width, cssW: r ? Math.round(r.width) : 0, dpr: devicePixelRatio,
      webgl: window.__app?.webgl,
      cookie: document.cookie, ls: (() => { try { return localStorage.length; } catch { return -1; } })(),
      ss: (() => { try { return sessionStorage.length; } catch { return -1; } })(),
    };
  });
}

async function storageEmpty(page) {
  const s = await frameStats(page);
  const dbs = await page.evaluate(async () => (indexedDB.databases ? (await indexedDB.databases()).length : 0));
  return s.cookie === '' && s.ls <= 0 && s.ss <= 0 && dbs === 0;
}

async function shot(page, name) {
  const file = path.join(OUT, 'shots', `${name}.png`);
  await page.screenshot({ path: file });
  return file;
}

async function axe(page, name) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const v = r.violations.map((x) => `${x.id}(${x.nodes.length})`);
  ok(`axe ${name}`, v.length === 0, v.join(', ') || `${r.passes.length} rules passed`);
}

function checkLog(name, log) {
  ok(`${name}: no console errors`, log.errors.length === 0, log.errors.slice(0, 3).join(' | '));
  ok(`${name}: no outside requests`, log.offsite.length === 0, log.offsite.slice(0, 3).join(' | '));
  ok(`${name}: no failed requests`, log.failed.length === 0, log.failed.slice(0, 3).join(' | '));
}

const shotsIndex = [];

for (const w of [1280, 390]) {
  // Home
  {
    const { ctx, page, log } = await open('/', w, { home: true, settle: 300 });
    shotsIndex.push(await shot(page, `home-${w}`));
    const s = await frameStats(page);
    ok(`home ${w}: no sideways scroll`, !s.overflowX);
    checkLog(`home ${w}`, log);
    await axe(page, `home ${w}`);
    await page.check('#calm');
    const href = await page.getAttribute('a[href^="trace"]', 'href');
    ok(`home ${w}: calm motion carried in the link only`, href === 'trace/?motion=reduce' && (await storageEmpty(page)), href);
    await ctx.close();
  }

  // Trace and Sound
  {
    const { ctx, page, log } = await open('/trace/?l=s', w);
    let s = await frameStats(page);
    ok(`trace ${w}: WebGL on, buffer capped`, s.webgl === true && s.bufW <= Math.ceil(s.cssW * 1.5) + 2, `buf ${s.bufW} / css ${s.cssW} @dpr ${s.dpr}`);
    ok(`trace ${w}: fits the screen`, !s.overflowX && !s.overflowY);
    shotsIndex.push(await shot(page, `trace-start-${w}`));
    await axe(page, `trace ${w}`);
    const strokes = await page.evaluate(() => window.__app.projectStrokes());
    for (const pts of strokes) {
      await page.mouse.move(pts[0].x, pts[0].y);
      await page.mouse.down();
      for (const p of pts.slice(1)) { await page.mouse.move(p.x, p.y, { steps: 2 }); }
      await page.mouse.up();
      await sleep(250);
    }
    await sleep(1600);
    const st = await page.evaluate(() => window.__app.state());
    ok(`trace ${w}: tracing s by pointer completes the letter`, st.allComplete === true, JSON.stringify(st.progress));
    shotsIndex.push(await shot(page, `trace-done-${w}`));
    checkLog(`trace ${w}`, log);
    ok(`trace ${w}: nothing stored`, await storageEmpty(page));
    await ctx.close();
  }
  // Trace with a dot letter (i)
  {
    const { ctx, page, log } = await open('/trace/?l=i', w);
    const strokes = await page.evaluate(() => window.__app.projectStrokes());
    for (const pts of strokes) {
      await page.mouse.move(pts[0].x, pts[0].y);
      await page.mouse.down();
      for (const p of pts.slice(1)) await page.mouse.move(p.x, p.y, { steps: 2 });
      await page.mouse.up();
      await sleep(250);
    }
    await sleep(1500);
    const st = await page.evaluate(() => window.__app.state());
    ok(`trace ${w}: i with its dot completes`, st.allComplete === true, JSON.stringify(st.progress));
    if (w === 1280) shotsIndex.push(await shot(page, `trace-i-done-${w}`));
    checkLog(`trace-i ${w}`, log);
    await ctx.close();
  }

  // Sound Boxes
  {
    const { ctx, page, log } = await open('/boxes/?w=sat', w);
    let s = await frameStats(page);
    ok(`boxes ${w}: WebGL on, buffer capped`, s.webgl === true && s.bufW <= Math.ceil(s.cssW * 1.5) + 2, `buf ${s.bufW} / css ${s.cssW}`);
    ok(`boxes ${w}: fits the screen`, !s.overflowX && !s.overflowY);
    shotsIndex.push(await shot(page, `boxes-start-${w}`));
    await axe(page, `boxes ${w}`);
    const boxes = page.locator('#hits button');
    const n = await page.evaluate(() => window.__app.state().n);
    for (let i = 0; i < n; i++) {
      await boxes.nth(i).click();
      await sleep(650);
    }
    await sleep(1500);
    const st = await page.evaluate(() => window.__app.state());
    ok(`boxes ${w}: three taps fill three boxes and reveal "sat"`, st.filled === 3 && st.revealed, JSON.stringify(st));
    shotsIndex.push(await shot(page, `boxes-done-${w}`));
    checkLog(`boxes ${w}`, log);
    ok(`boxes ${w}: nothing stored`, await storageEmpty(page));
    await ctx.close();
  }

  // Blend Slide (keyboard on desktop, pointer drag on phone)
  {
    const { ctx, page, log } = await open('/blend/?w=sat', w);
    let s = await frameStats(page);
    ok(`blend ${w}: WebGL on, buffer capped`, s.webgl === true && s.bufW <= Math.ceil(s.cssW * 1.5) + 2, `buf ${s.bufW} / css ${s.cssW}`);
    ok(`blend ${w}: fits the screen`, !s.overflowX && !s.overflowY);
    shotsIndex.push(await shot(page, `blend-start-${w}`));
    await axe(page, `blend ${w}`);
    if (w === 1280) {
      await page.focus('[role=slider]');
      for (let i = 0; i < 2; i++) { await page.keyboard.press('ArrowRight'); await sleep(350); }
      const mid = await page.evaluate(() => window.__app.state());
      ok('blend 1280: arrow keys step one sound at a time', mid.passed === 2 && !mid.blended, JSON.stringify(mid));
      shotsIndex.push(await shot(page, `blend-mid-${w}`));
      await page.keyboard.press('ArrowRight');
    } else {
      const a = await page.evaluate(() => window.__app.handleCenter());
      const b = await page.evaluate(() => window.__app.rampEnd());
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
      for (let i = 1; i <= 30; i++) { await page.mouse.move(a.x + ((b.x - a.x) * i) / 30, a.y); await sleep(30); }
      await page.mouse.up();
    }
    await sleep(1800);
    const st = await page.evaluate(() => window.__app.state());
    ok(`blend ${w}: sliding blends "sat"`, st.passed === 3 && st.blended, JSON.stringify(st));
    shotsIndex.push(await shot(page, `blend-done-${w}`));
    checkLog(`blend ${w}`, log);
    ok(`blend ${w}: nothing stored`, await storageEmpty(page));
    await ctx.close();
  }
}

// Resilience: forced 2D, reduced motion, and WebGL context loss.
for (const act of ['trace/?l=a', 'boxes/?w=pin', 'blend/?w=tip']) {
  const name = act.split('/')[0];
  {
    const { ctx, page, log } = await open(`/${act}&fallback=1`, 1280);
    const s = await frameStats(page);
    ok(`${name}: 2D fallback renders`, s.webgl === false && log.errors.length === 0, log.errors[0] || '');
    shotsIndex.push(await shot(page, `${name}-fallback2d-1280`));
    await ctx.close();
  }
  {
    const { ctx, page, log } = await open(`/${act}`, 390, { reduce: true });
    checkLog(`${name} reduced motion`, log);
    await ctx.close();
  }
  {
    const { ctx, page, log } = await open(`/${act}`, 1280);
    await page.evaluate(() => window.__app.loseContext());
    await sleep(1200);
    const s = await frameStats(page);
    ok(`${name}: survives WebGL context loss (switches to 2D)`, s.webgl === false && log.errors.length === 0, log.errors[0] || `webgl=${s.webgl}`);
    shotsIndex.push(await shot(page, `${name}-after-context-loss-1280`));
    await ctx.close();
  }
}

// Keyboard pass: every control is reachable and visibly focused.
for (const act of ['/', '/trace/?l=s', '/boxes/?w=sat', '/blend/?w=sat']) {
  const { ctx, page } = await open(act, 1280, { home: act === '/', settle: 400 });
  const seen = [];
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab');
    const f = await page.evaluate(() => {
      const e = document.activeElement;
      if (!e || e === document.body) return null;
      const cs = getComputedStyle(e);
      return { label: e.getAttribute('aria-label') || e.textContent.trim().slice(0, 20), outline: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2 };
    });
    if (f) seen.push(f);
  }
  const unfocused = seen.filter((f) => !f.outline);
  ok(`keyboard ${act}: ${new Set(seen.map((s) => s.label)).size} controls reachable, focus ring visible`, seen.length > 0 && unfocused.length === 0, unfocused.map((u) => u.label).join(', '));
  await ctx.close();
}

await browser.close();
server.kill();
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ results, shots: shotsIndex }, null, 2));
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
