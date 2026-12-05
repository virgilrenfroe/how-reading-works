/** Trace and Sound: trace a lowercase letter, then its object bounces in and its sound plays.
 *  Education use: early reading (pre-K to K), letter formation and letter-sound knowledge. */
import { buildStrokes } from '../../core/paths.js';
import { createTracer } from '../../core/tracer.js';
import { createOverlays } from '../../core/overlays.js';
import { createFallback2D } from '../../core/fallback2d.js';
import { readEnv, hasWebGL, cappedDpr, keepParams, freshCanvas } from '../../shell/env.js';
import { initLive, announce } from '../../shell/live.js';
import { loadAudio, play, preload, phoneme, word, stop } from '../../shell/audio.js';
import { iconButton } from '../../shell/icons.js';

const BASE = '../';

async function boot() {
  const { q, reduceMotion, forceFallback } = readEnv();
  initLive();
  const seq = await (await fetch(`${BASE}content/sequence.json`)).json();
  const order = seq.graphemes.map((g) => g.g);
  const raw = (q.get('l') || order[0]).toLowerCase();
  const letter = order.includes(raw) ? raw : order[0];
  const data = await (await fetch(`${BASE}content/letters/${letter}.json`)).json();
  await loadAudio(BASE);
  preload([phoneme(letter), word(data.word)]);

  document.title = `Trace ${letter}`;
  document.getElementById('title').textContent = `Trace the letter ${letter}. ${letter} is for ${data.word}.`;

  // Stepper: full alphabet (scrolls on narrow screens)
  const list = document.querySelector('#stepper .stepper-letters');
  for (const g of order) {
    const a = document.createElement('a');
    a.className = 'stepper-letter';
    a.setAttribute('role', 'listitem');
    a.href = keepParams(`?l=${g}`);
    a.textContent = g;
    a.setAttribute('aria-label', `Letter ${g}`);
    if (g === letter) {
      a.classList.add('is-current');
      a.setAttribute('aria-current', 'page');
    }
    list.appendChild(a);
  }
  // Keep the current letter in view when the tray scrolls.
  requestAnimationFrame(() => {
    const cur = list.querySelector('.is-current');
    cur?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'instant' });
  });

  // Caption: the letter and its keyword, first letter highlighted.
  const caption = document.getElementById('caption');
  caption.querySelector('.caption-pair').textContent = letter;
  const phrase = caption.querySelector('.caption-phrase');
  phrase.textContent = '';
  const hl = document.createElement('span');
  hl.className = 'hl';
  hl.textContent = data.word.slice(0, 1);
  phrase.append(hl, document.createTextNode(data.word.slice(1)));

  await document.fonts.ready;

  const stage = document.getElementById('stage');
  let canvas = document.getElementById('c');
  const strokes = buildStrokes(data);
  const mode = 'reveal';

  let view;
  let useWebGL = !forceFallback && hasWebGL();
  async function makeView(webgl) {
    if (webgl) {
      try {
        const { createScene3D } = await import('../../core/scene3d.js');
        return { v: await createScene3D({ canvas, data, strokes, mode }), gl: true };
      } catch (err) {
        canvas = freshCanvas(canvas);
      }
    }
    return { v: createFallback2D({ canvas, data, strokes, mode }), gl: false };
  }
  ({ v: view, gl: useWebGL } = await makeView(useWebGL));

  const overlays = createOverlays(stage);
  let wasComplete = false;
  const tracer = createTracer({
    strokes,
    mode,
    reducedMotion: reduceMotion,
    onStrokeComplete: (i) => {
      if (i < strokes.length - 1) announce(`Stroke ${i + 1} done. Now stroke ${i + 2}.`);
    },
    onAllComplete: () => {},
  });

  // Tools
  const left = document.getElementById('left-tools');
  const right = document.getElementById('right-tools');
  const home = document.createElement('a');
  home.className = 'round-btn';
  home.href = keepParams('../');
  home.setAttribute('aria-label', 'All activities');
  home.innerHTML = iconButton({ icon: 'home', label: '' }).innerHTML;
  left.appendChild(home);
  const hear = iconButton({ icon: 'speaker', label: `Hear the sound of ${letter}, as in ${data.word}`, className: 'round-btn is-blue' });
  hear.addEventListener('click', () => play([phoneme(letter), word(data.word)], 260));
  const show = iconButton({ icon: 'hand', label: `Show me how to write ${letter}` });
  show.addEventListener('click', () => {
    stop();
    tracer.startAuto();
    finger.visible = false;
    announce(`Watch the letter ${letter}.`);
  });
  right.append(hear, show);

  let finger = { x: 0, y: 0, visible: false };
  let lastTs = 0;
  let running = true;
  let captureClock = null;

  function stageSize() {
    const r = stage.getBoundingClientRect();
    return { w: r.width, h: r.height };
  }
  function project(point) {
    const { w, h } = stageSize();
    return view.project(point, w, h);
  }
  function stepperReserve() {
    const nav = document.getElementById('stepper');
    return nav ? Math.ceil(nav.getBoundingClientRect().height) : 48;
  }

  function onComplete() {
    announce(`${letter}, as in ${data.word}. Well done.`);
    play([phoneme(letter), word(data.word)], 260);
  }

  function syncView() {
    const { w, h } = stageSize();
    const state = tracer.state;
    if (state.allComplete && !wasComplete) {
      wasComplete = true;
      onComplete();
    } else if (!state.allComplete) wasComplete = false;
    view.update(state);
    const objectAnchor = view.projectObject(w, h);
    const wordVisible = state.grow > 0.2;
    const wordSize = h / w > 1.15 ? 48 : Math.max(64, Math.min(96, Math.round(80 * (w / 1600))));
    overlays.update({
      strokes,
      project,
      state,
      letterWorldPts: view.letterWorldPoints(),
      wordAnchor: objectAnchor.word,
      objectBounds: objectAnchor.bounds,
      bottomReserve: stepperReserve(),
      wordVisible,
      wordSize,
      stageSize: { w, h },
    });
    overlays.setFinger(finger.x, finger.y, finger.visible && state.tracking);
    view.render();
  }

  function resize() {
    const { w, h } = stageSize();
    if (w < 2 || h < 2) return;
    view.setSize(w, h, cappedDpr());
    syncView();
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  // WebGL context loss: switch to the 2D drawing, keep the child's place.
  function watchContext() {
    if (!useWebGL) return;
    canvas.addEventListener('webglcontextlost', async (e) => {
      e.preventDefault();
      canvas = freshCanvas(canvas);
      ({ v: view, gl: useWebGL } = await makeView(false));
      resize();
    }, { once: true });
  }
  watchContext();

  function pointerOnStage(e) {
    const r = stage.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function isTool(e) {
    return e.target && e.target.closest && e.target.closest('#stepper, .topbar');
  }

  let dragging = false;
  let lastX = 0;
  function onPointerDown(e) {
    if (isTool(e)) return;
    if (e.button != null && e.button !== 0) return;
    const { x, y } = pointerOnStage(e);
    const { w, h } = stageSize();
    const state = tracer.state;
    if (state.auto) return;
    if (state.allComplete && view.objectVisible && view.hitObject(x, y, w, h)) {
      dragging = true;
      lastX = x;
      view.rollObject(0.35 * (Math.random() > 0.5 ? 1 : -1));
      play([phoneme(letter), word(data.word)], 260);
      stage.setPointerCapture?.(e.pointerId);
      e.preventDefault();
      return;
    }
    if (state.allComplete && view.hitLetter(x, y, w, h)) {
      tracer.replay();
      finger.visible = false;
      announce(`Trace ${letter} again. Start at number 1.`);
      syncView();
      e.preventDefault();
      return;
    }
    const badgeHit = overlays.hitBadge(x, y);
    let start = tracer.tryStart(x, y, project);
    if (start.action === 'miss' && badgeHit === tracer.state.active) {
      const p = project(strokes[tracer.state.active].path.start);
      start = tracer.tryStart(p.x, p.y, project);
    }
    if (tracer.state.tracking) {
      finger = { x, y, visible: true };
      tracer.move(x, y, project);
      stage.setPointerCapture?.(e.pointerId);
    }
    if (start.action !== 'miss') e.preventDefault();
    syncView();
  }
  function onPointerMove(e) {
    const { x, y } = pointerOnStage(e);
    if (dragging) {
      view.rollObject((x - lastX) * 0.02);
      lastX = x;
      syncView();
      return;
    }
    if (!tracer.state.tracking) return;
    finger = { x, y, visible: true };
    tracer.move(x, y, project);
    syncView();
    e.preventDefault();
  }
  function onPointerUp() {
    dragging = false;
    if (tracer.state.tracking) tracer.end();
    finger.visible = false;
    syncView();
  }
  stage.addEventListener('pointerdown', onPointerDown);
  stage.addEventListener('pointermove', onPointerMove);
  stage.addEventListener('pointerup', onPointerUp);
  stage.addEventListener('pointercancel', onPointerUp);
  stage.addEventListener('contextmenu', (e) => e.preventDefault());

  function tick(ts) {
    if (!running || captureClock != null) return;
    const dt = lastTs ? Math.min(50, ts - lastTs) : 16;
    lastTs = ts;
    tracer.step(dt);
    view.tickRoll(dt);
    syncView();
    requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') running = false;
    else if (captureClock == null) {
      running = true;
      lastTs = 0;
      requestAnimationFrame(tick);
    }
  });
  requestAnimationFrame(tick);

  // Test hook (no visible output).
  window.__app = {
    letter,
    get webgl() { return useWebGL; },
    info() {
      const r = view?.renderer?.info?.render;
      return r ? { calls: r.calls, triangles: r.triangles } : null;
    },
    state: () => tracer.state,
    completeAll() {
      tracer.completeAll();
      syncView();
    },
    projectStrokes() {
      return strokes.map((s) => {
        const pts = [];
        for (let i = 0; i <= 40; i++) pts.push(project(s.path.at(i / 40)));
        return pts;
      });
    },
    freeze() { captureClock = 0; running = false; },
    step(ms) { tracer.step(ms); view.tickRoll(ms); syncView(); },
    loseContext() {
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
  window.__READY__ = true;
}

boot().catch((err) => {
  console.error(err);
  window.__ERROR__ = String(err?.message || err);
});
