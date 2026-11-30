/** Shared stage for tile activities: picks WebGL or 2D, sizes with DPR <= 1.5,
 *  survives WebGL context loss by switching to 2D, and runs one rAF loop. */
import { createTileScene2D } from '../core/tiles2d.js';
import { hasWebGL, cappedDpr, freshCanvas } from './env.js';

export async function createTileStage({ stage, canvas, forceFallback, frame }) {
  let view;
  let gl = false;
  async function make(webgl) {
    if (webgl) {
      try {
        const { createTileScene } = await import('../core/tiles3d.js');
        view = createTileScene({ canvas });
        gl = true;
        canvas.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          canvas = freshCanvas(canvas);
          view = createTileScene2D({ canvas });
          gl = false;
          resize();
        }, { once: true });
        return;
      } catch {
        canvas = freshCanvas(canvas);
      }
    }
    view = createTileScene2D({ canvas });
    gl = false;
  }
  await make(!forceFallback && hasWebGL());

  let size = { w: 1, h: 1 };
  function resize() {
    const r = stage.getBoundingClientRect();
    size = { w: r.width, h: r.height };
    view.setSize(size.w, size.h, cappedDpr());
    draw(0);
  }
  function draw(dt) {
    const items = frame(dt, size);
    view.setItems(items);
    view.render();
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  let last = 0;
  let running = true;
  function tick(ts) {
    if (!running) return;
    const dt = last ? Math.min(50, ts - last) : 16;
    last = ts;
    draw(dt);
    requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange', () => {
    running = document.visibilityState !== 'hidden';
    if (running) { last = 0; requestAnimationFrame(tick); }
  });
  requestAnimationFrame(tick);

  return {
    get size() { return size; },
    get webgl() { return gl; },
    get canvas() { return canvas; },
    info: () => view.info(),
    loseContext() {
      if (!gl) return;
      const c = canvas.getContext('webgl2') || canvas.getContext('webgl');
      c?.getExtension('WEBGL_lose_context')?.loseContext();
    },
    stop() { running = false; },
    step(ms) { draw(ms); },
  };
}
