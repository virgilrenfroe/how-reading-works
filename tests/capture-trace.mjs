// Captures Trace and Sound start and done stills for every letter at 1280 and 390.
// Usage: node tests/capture-trace.mjs <outdir>
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'qa/trace'));
fs.mkdirSync(OUT, { recursive: true });
const PORT = 4600 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn(process.execPath, [path.join(ROOT, 'scripts/serve.mjs')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'pipe' });
await new Promise((r) => server.stdout.once('data', r));
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const errors = [];
const LOOK = process.env.LOOK || '';
const SUF = LOOK ? `-look-${LOOK}` : '';
for (const w of (process.env.WIDTHS || '1280,390').split(',').map(Number)) {
  for (const l of (process.env.LETTERS || 'abcdefghijklmnopqrstuvwxyz').split('')) {
    if (process.env.SKIP_EXISTING && fs.existsSync(path.join(OUT, `trace-${l}-done-${w}${SUF}.png`))) { console.log(`${l}@${w}: exists, skipped`); continue; }
    const ctx = await browser.newContext({ viewport: w === 1280 ? { width: 1280, height: 800 } : { width: 390, height: 844 }, deviceScaleFactor: w === 390 ? 3 : 1, hasTouch: w === 390 });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${l}@${w}: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && errors.push(`${l}@${w}: ${m.text()}`));
    const motion = process.env.MOTION === 'reduce' ? '&motion=reduce' : '';
    const motionSuf = process.env.MOTION === 'reduce' ? '-reduce' : '';
    await page.goto(`${BASE}/trace/?l=${l}${LOOK ? `&look=${LOOK}` : ''}${motion}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__READY__ || window.__ERROR__);
    await sleep(500);
    if (!process.env.DONE_ONLY) {
      await page.screenshot({ path: path.join(OUT, `trace-${l}-start-${w}${SUF}${motionSuf}.png`) });
    }
    const boot = await page.evaluate(() => ({ ready: !!window.__READY__, err: window.__ERROR__ || null, hasApp: !!window.__app }));
    if (!boot.hasApp) {
      errors.push(`${l}@${w}: app did not boot (${JSON.stringify(boot)})`);
      await page.screenshot({ path: path.join(OUT, `trace-${l}-error-${w}${SUF}${motionSuf}.png`) }).catch(() => {});
      await ctx.close();
      continue;
    }
    const info0 = await page.evaluate(() => window.__app?.info?.());
    if (info0) console.log(`${l}@${w} start: ${info0.calls} draw calls, ${info0.triangles} triangles`);
    // Complete tracing via the public API when available; fall back to mouse path.
    const forced = await page.evaluate(async () => {
      if (typeof window.__app?.completeAll === 'function') {
        window.__app.completeAll();
        return true;
      }
      return false;
    });
    if (!forced) {
      const strokes = await page.evaluate(() => window.__app.projectStrokes());
      for (const pts of strokes) {
        await page.mouse.move(pts[0].x, pts[0].y);
        await page.mouse.down();
        // Subsample long strokes so capture stays fast on SwiftShader.
        const step = Math.max(1, Math.ceil(pts.length / 24));
        for (let i = step; i < pts.length; i += step) await page.mouse.move(pts[i].x, pts[i].y, { steps: 1 });
        const last = pts[pts.length - 1];
        await page.mouse.move(last.x, last.y, { steps: 1 });
        await page.mouse.up();
        await sleep(80);
      }
    }
    await sleep(process.env.MOTION === 'reduce' ? 400 : 1200);
    const st = await page.evaluate(() => window.__app?.state?.());
    if (!st?.allComplete) errors.push(`${l}@${w}: tracing did not complete ${JSON.stringify(st?.progress)}`);
    // Sample a few frames for a rough FPS under SwiftShader (laptop proxy).
    const fps = await page.evaluate(async () => {
      const samples = [];
      let last = performance.now();
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        const now = performance.now();
        samples.push(1000 / Math.max(0.1, now - last));
        last = now;
      }
      samples.sort((a, b) => a - b);
      return { median: Math.round(samples[15]), min: Math.round(samples[2]) };
    });
    console.log(`${l}@${w} fps~ median ${fps.median} min ${fps.min}`);
    await page.screenshot({ path: path.join(OUT, `trace-${l}-done-${w}${SUF}${motionSuf}.png`) });
    const info = await page.evaluate(() => window.__app?.info?.());
    if (info) console.log(`${l}@${w} done: ${info.calls} draw calls, ${info.triangles} triangles`);
    await ctx.close();
  }
}
await browser.close();
server.kill();
console.log(errors.length ? errors.join('\n') : 'all letters traced, no errors');
process.exit(errors.length ? 1 : 0);
