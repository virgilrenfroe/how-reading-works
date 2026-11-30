// Captures the Sound Boxes and Blend Slide tile scenes at 1280 and 390 with draw-call counts.
// Usage: node tests/capture-tiles.mjs <outdir>
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = process.env.ROOT || path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'qa/tiles'));
fs.mkdirSync(OUT, { recursive: true });
const PORT = 4800 + Math.floor(Math.random() * 150);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn(process.execPath, [path.join(ROOT, 'scripts/serve.mjs')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'pipe' });
await new Promise((r) => server.stdout.once('data', r));
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const errors = [];
for (const w of [1280, 390]) {
  for (const act of ['boxes', 'blend']) {
    const ctx = await browser.newContext({ viewport: w === 1280 ? { width: 1280, height: 800 } : { width: 390, height: 844 }, deviceScaleFactor: w === 390 ? 3 : 1, hasTouch: w === 390 });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${act}@${w}: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && errors.push(`${act}@${w}: ${m.text()}`));
    await page.goto(`${BASE}/${act}/`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__READY__ || window.__ERROR__);
    await sleep(900);
    await page.screenshot({ path: path.join(OUT, `${act}-${w}.png`) });
    const info = await page.evaluate(() => window.__app?.info?.());
    if (info) console.log(`${act}@${w}: ${info.calls} draw calls, ${info.triangles} triangles`);
    await ctx.close();
  }
}
await browser.close();
server.kill();
console.log(errors.length ? errors.join('\n') : 'tile scenes captured, no errors');
process.exit(errors.length ? 1 : 0);
