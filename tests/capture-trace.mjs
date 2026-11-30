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
  for (const l of (process.env.LETTERS || 'satpin').split('')) {
    if (process.env.SKIP_EXISTING && fs.existsSync(path.join(OUT, `trace-${l}-done-${w}${SUF}.png`))) { console.log(`${l}@${w}: exists, skipped`); continue; }
    const ctx = await browser.newContext({ viewport: w === 1280 ? { width: 1280, height: 800 } : { width: 390, height: 844 }, deviceScaleFactor: w === 390 ? 3 : 1, hasTouch: w === 390 });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${l}@${w}: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && errors.push(`${l}@${w}: ${m.text()}`));
    await page.goto(`${BASE}/trace/?l=${l}${LOOK ? `&look=${LOOK}` : ''}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__READY__ || window.__ERROR__);
    await sleep(900);
    await page.screenshot({ path: path.join(OUT, `trace-${l}-start-${w}${SUF}.png`) });
    const info0 = await page.evaluate(() => window.__app.info?.());
    if (info0) console.log(`${l}@${w} start: ${info0.calls} draw calls, ${info0.triangles} triangles`);
    const strokes = await page.evaluate(() => window.__app.projectStrokes());
    for (const pts of strokes) {
      await page.mouse.move(pts[0].x, pts[0].y);
      await page.mouse.down();
      for (const p of pts.slice(1)) await page.mouse.move(p.x, p.y, { steps: 2 });
      await page.mouse.up();
      await sleep(250);
    }
    await sleep(1700);
    const st = await page.evaluate(() => window.__app.state());
    if (!st.allComplete) errors.push(`${l}@${w}: tracing did not complete ${JSON.stringify(st.progress)}`);
    await page.screenshot({ path: path.join(OUT, `trace-${l}-done-${w}${SUF}.png`) });
    const info = await page.evaluate(() => window.__app.info?.());
    if (info) console.log(`${l}@${w} done: ${info.calls} draw calls, ${info.triangles} triangles`);
    await ctx.close();
  }
}
await browser.close();
server.kill();
console.log(errors.length ? errors.join('\n') : 'all letters traced, no errors');
process.exit(errors.length ? 1 : 0);
