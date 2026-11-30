/** Blend Slide: slide along the ramp under the letters; each sound plays as you pass it,
 *  then the letters slide together into the word. Education use: early reading (K to grade 1), blending and decoding. */
import { readEnv } from '../../shell/env.js';
import { initLive, announce } from '../../shell/live.js';
import { loadAudio, play, preload, phoneme, word } from '../../shell/audio.js';
import { createTileStage } from '../../shell/tilestage.js';
import { appearPose, APPEAR_DURATION } from '../../core/appear.js';
import { BASE, loadContent, pickWord, nextWord, homeLink, nextLink, iconButton } from '../common.js';

const C = { tile: '#ffffff', lit: '#e8c56b', ramp: '#cfe3f1', handle: '#d2312a' };
const MERGE_S = 0.5;

async function boot() {
  const { q, reduceMotion, forceFallback } = readEnv();
  initLive();
  const { words } = await loadContent();
  const target = pickWord(words, q);
  const letters = [...target];
  const n = letters.length;
  await loadAudio(BASE);
  preload([word(target), ...letters.map(phoneme)]);
  document.title = 'Blend Slide';
  document.getElementById('title').textContent = 'Blend Slide. Slide along the ramp to say each sound, then hear the word.';

  const stage = document.getElementById('stage');
  const glyphLayer = document.getElementById('glyphs');
  const hitLayer = document.getElementById('hits');

  let passed = 0; // sounds played so far, in order
  let handleU = 0; // 0..1 along the ramp
  let mergeT = -1; // seconds since blending began
  let litT = new Array(n).fill(-1);
  let dragging = false;

  const glyphs = letters.map((g) => {
    const s = document.createElement('div');
    s.className = 'glyph';
    s.textContent = g;
    glyphLayer.appendChild(s);
    return s;
  });
  const pill = document.createElement('div');
  pill.className = 'pill word-pill';
  pill.hidden = true;
  pill.textContent = target;
  glyphLayer.appendChild(pill);

  // The handle is a real slider for keyboards and screen readers.
  const handle = document.createElement('div');
  handle.className = 'hit';
  handle.tabIndex = 0;
  handle.setAttribute('role', 'slider');
  handle.setAttribute('aria-label', 'Sound slider');
  handle.setAttribute('aria-valuemin', '0');
  handle.setAttribute('aria-valuemax', String(n));
  hitLayer.appendChild(handle);
  function labelHandle() {
    handle.setAttribute('aria-valuenow', String(passed));
    handle.setAttribute('aria-valuetext', passed === 0 ? 'At the start' : mergeT >= 0 ? `The word is ${target}` : `Sound ${passed}: ${letters[passed - 1]}`);
  }
  labelHandle();

  const again = iconButton({ icon: 'again', label: 'Slide this word again' });
  again.addEventListener('click', reset);
  const hear = iconButton({ icon: 'speaker', label: 'Hear the word', className: 'round-btn is-blue' });
  hear.hidden = true;
  hear.addEventListener('click', () => play([word(target)]));
  const next = nextLink(nextWord(words, target));
  document.getElementById('left-tools').append(homeLink());
  document.getElementById('right-tools').append(hear);
  document.getElementById('bottom-tools').append(again, next);

  function reset() {
    passed = 0;
    handleU = 0;
    mergeT = -1;
    litT = new Array(n).fill(-1);
    pill.hidden = true;
    hear.hidden = true;
    next.classList.remove('is-ready');
    labelHandle();
    announce('Slide from the start to say each sound.');
  }

  function passSound(i) {
    passed = i + 1;
    litT[i] = 0;
    play([phoneme(letters[i])]);
    labelHandle();
    announce(letters[i]);
    if (passed === n) setTimeout(blend, reduceMotion ? 250 : 450);
  }

  async function blend() {
    if (mergeT >= 0) return;
    mergeT = 0;
    handleU = 1;
    pill.hidden = false;
    hear.hidden = false;
    next.classList.add('is-ready');
    labelHandle();
    announce(`${letters.join(', ')}. ${target}.`);
    await play([...letters.map(phoneme), word(target)], 60);
  }

  let L = null;
  function layout({ w, h }) {
    const phone = w < 600;
    const gap = phone ? 18 : 40;
    const T = Math.min(phone ? 100 : 170, (w - 48 - gap * (n - 1)) / n);
    const rowW = n * T + (n - 1) * gap;
    const x0 = (w - rowW) / 2 + T / 2;
    const yTiles = h * (phone ? 0.36 : 0.38);
    const yRamp = yTiles + T / 2 + (phone ? 70 : 90);
    const hs = phone ? 68 : 80;
    // The ramp is exactly as wide as the row; the handle's centre stays on it.
    const rampX0 = x0 - T / 2 + hs / 2;
    const rampX1 = x0 + (n - 1) * (T + gap) + T / 2 - hs / 2;
    return { T, gap, x0, yTiles, yRamp, rampX0, rampX1, hs, phone };
  }
  function tileX(i, merge) {
    // When blending, the gaps close and the row stays centered.
    const g = L.gap * (1 - merge);
    const rowW = n * L.T + (n - 1) * g;
    const x0 = stage.clientWidth / 2 - rowW / 2 + L.T / 2;
    return x0 + i * (L.T + g);
  }
  function handleX() { return L.rampX0 + handleU * (L.rampX1 - L.rampX0); }

  function moveTo(px) {
    if (mergeT >= 0) return;
    const u = Math.max(0, Math.min(1, (px - L.rampX0) / (L.rampX1 - L.rampX0)));
    // Only forward, and never past the next unheard sound.
    const nextCenter = passed < n ? (tileX(passed, 0) - L.rampX0) / (L.rampX1 - L.rampX0) : 1;
    handleU = Math.max(handleU, Math.min(u, passed < n ? nextCenter + 0.02 : 1));
    while (passed < n && handleU >= (tileX(passed, 0) - L.rampX0) / (L.rampX1 - L.rampX0)) passSound(passed);
  }

  handle.addEventListener('pointerdown', (e) => {
    dragging = true;
    handle.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  });
  handle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const r = stage.getBoundingClientRect();
    moveTo(e.clientX - r.left);
  });
  const endDrag = () => { dragging = false; };
  handle.addEventListener('pointerup', endDrag);
  handle.addEventListener('pointercancel', endDrag);
  handle.addEventListener('keydown', (e) => {
    if (['ArrowRight', 'ArrowUp', ' ', 'Enter'].includes(e.key)) {
      e.preventDefault();
      if (passed < n) {
        handleU = (tileX(passed, 0) - L.rampX0) / (L.rampX1 - L.rampX0);
        passSound(passed);
      }
    } else if (e.key === 'End') {
      e.preventDefault();
      while (passed < n) passSound(passed);
    } else if (e.key === 'Home') {
      e.preventDefault();
      reset();
    }
  });

  const stageApi = await createTileStage({
    stage,
    canvas: document.getElementById('c'),
    forceFallback,
    frame(dt, size) {
      const sec = dt / 1000;
      L = layout(size);
      if (mergeT >= 0) mergeT += sec;
      const merge = mergeT < 0 ? 0 : reduceMotion ? 1 : Math.min(1, mergeT / MERGE_S);
      const items = [];
      items.push({ id: 'ramp', kind: 'tile', x: (L.rampX0 + L.rampX1) / 2, y: L.yRamp, w: L.rampX1 - L.rampX0 + L.hs, h: L.hs * 0.62, depth: 12, color: C.ramp });
      for (let i = 0; i < n; i++) {
        let lift = 0, sx = 1, sy = 1;
        if (litT[i] >= 0) {
          litT[i] += sec;
          lift = reduceMotion ? 10 : 18 * Math.min(1, litT[i] / 0.18);
        }
        if (mergeT >= 0) {
          lift = 0;
          if (!reduceMotion) {
            const pose = appearPose(Math.min(1, Math.max(0, (mergeT - MERGE_S * 0.8) / APPEAR_DURATION)), false);
            sx = pose.scaleX; sy = pose.scaleY; lift = pose.y * 80;
          }
        }
        items.push({ id: `t${i}`, kind: 'tile', x: tileX(i, merge), y: L.yTiles, w: L.T, h: L.T, depth: 26, color: litT[i] >= 0 ? C.lit : C.tile, lift, sx, sy });
        const g = glyphs[i];
        g.style.left = `${tileX(i, merge)}px`;
        g.style.top = `${L.yTiles - lift}px`;
        g.style.fontSize = `${Math.round(L.T * 0.62)}px`;
      }
      const hx = handleX();
      items.push({ id: 'handle', kind: 'token', x: hx, y: L.yRamp, w: L.hs, h: L.hs, depth: 18, z: 40, color: C.handle, lift: dragging ? 6 : 0 });
      handle.style.left = `${hx}px`;
      handle.style.top = `${L.yRamp}px`;
      handle.style.width = handle.style.height = `${Math.max(76, L.hs + 12)}px`;
      handle.style.borderRadius = '50%';
      pill.style.left = `${size.w / 2}px`;
      pill.style.top = `${L.yRamp + L.hs / 2 + (L.phone ? 24 : 34)}px`;
      return items;
    },
  });

  window.__app = {
    target,
    get webgl() { return stageApi.webgl; },
    state: () => ({ passed, blended: mergeT >= 0, n }),
    handleCenter: () => ({ x: handleX(), y: L.yRamp }),
    rampEnd: () => ({ x: L.rampX1, y: L.yRamp }),
    info: () => stageApi.info(),
    loseContext: () => stageApi.loseContext(),
  };
  window.__READY__ = true;
}

boot().catch((err) => {
  console.error(err);
  window.__ERROR__ = String(err?.message || err);
});
