/** Sound Boxes: hear a word, push one token into a box for each sound, then see the letters.
 *  Education use: early reading (K to grade 1), phoneme segmentation, then sound-to-letter mapping. */
import { readEnv } from '../../shell/env.js';
import { initLive, announce } from '../../shell/live.js';
import { loadAudio, play, preload, phoneme, word } from '../../shell/audio.js';
import { createTileStage } from '../../shell/tilestage.js';
import { appearPose, APPEAR_DURATION } from '../../core/appear.js';
import { BASE, loadContent, pickWord, nextWord, homeLink, nextLink, iconButton, easeInOut } from '../common.js';

const C = { tray: '#e4f1fa', bin: '#e8c56b', token: '#2f5fb3', filled: '#ffffff' };
const FLY_MS = 420;

async function boot() {
  const { q, reduceMotion, forceFallback } = readEnv();
  initLive();
  const { words } = await loadContent();
  const target = pickWord(words, q);
  const sounds = [...target]; // CVC: one letter per sound (enforced by npm run check)
  const n = sounds.length;
  await loadAudio(BASE);
  preload([word(target), ...sounds.map(phoneme)]);
  document.title = 'Sound Boxes';
  document.getElementById('title').textContent = `Sound Boxes. Listen to the word, then push one token into a box for each sound.`;

  const stage = document.getElementById('stage');
  const glyphLayer = document.getElementById('glyphs');
  const hitLayer = document.getElementById('hits');

  // state
  const placed = new Array(n).fill(false);
  const flights = []; // { i, t0 }
  const landT = new Array(n).fill(-1); // seconds since landing, for bounce
  let filled = 0;
  let revealT = -1; // seconds since the letters appeared
  let clock = 0;

  // DOM: letters on boxes, hit buttons, word pill
  const letters = sounds.map((g) => {
    const s = document.createElement('div');
    s.className = 'glyph';
    s.textContent = g;
    s.hidden = true;
    glyphLayer.appendChild(s);
    return s;
  });
  const pill = document.createElement('div');
  pill.className = 'pill word-pill';
  pill.hidden = true;
  pill.textContent = target;
  glyphLayer.appendChild(pill);

  const boxBtns = sounds.map((g, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'hit';
    b.addEventListener('click', () => onBox(i));
    hitLayer.appendChild(b);
    return b;
  });
  const binBtn = document.createElement('button');
  binBtn.type = 'button';
  binBtn.className = 'hit';
  binBtn.setAttribute('aria-label', 'Push a token into the next box');
  binBtn.addEventListener('click', () => pushNext());
  hitLayer.appendChild(binBtn);

  function labelBoxes() {
    boxBtns.forEach((b, i) => {
      const done = revealT >= 0;
      b.setAttribute('aria-label', done
        ? `Box ${i + 1} of ${n}: ${sounds[i]}. Hear this sound.`
        : placed[i] ? `Box ${i + 1} of ${n}: one sound` : `Box ${i + 1} of ${n}: empty`);
    });
  }
  labelBoxes();

  // tools
  const hear = iconButton({ icon: 'speaker', label: 'Hear the word', className: 'round-btn is-blue' });
  hear.addEventListener('click', () => play([word(target)]));
  document.getElementById('left-tools').append(homeLink());
  document.getElementById('right-tools').append(hear);
  const next = nextLink(nextWord(words, target));
  const again = iconButton({ icon: 'again', label: 'Try this word again' });
  again.addEventListener('click', reset);
  document.getElementById('bottom-tools').append(again, next);

  function reset() {
    placed.fill(false);
    landT.fill(-1);
    flights.length = 0;
    filled = 0;
    revealT = -1;
    letters.forEach((l) => (l.hidden = true));
    pill.hidden = true;
    next.classList.remove('is-ready');
    labelBoxes();
    announce('Listen, then push one token for each sound.');
    play([word(target)]);
  }

  function pushNext() {
    if (filled >= n) return;
    const i = filled;
    filled += 1;
    placed[i] = true;
    if (reduceMotion) landT[i] = 1;
    else flights.push({ i, t0: clock });
    play([phoneme(sounds[i])]);
    labelBoxes();
    announce(`Sound ${i + 1}.`);
    if (filled === n) {
      const wait = reduceMotion ? 300 : FLY_MS + 650;
      setTimeout(reveal, wait);
    }
  }

  function onBox(i) {
    if (revealT >= 0) {
      play([phoneme(sounds[i])]);
      return;
    }
    if (i === filled) pushNext();
    else if (i > filled) announce(`Start with box ${filled + 1}.`);
    else play([phoneme(sounds[i])]);
  }

  async function reveal() {
    revealT = 0;
    letters.forEach((l) => (l.hidden = false));
    pill.hidden = false;
    next.classList.add('is-ready');
    labelBoxes();
    announce(`${target}. ${n} sounds: ${sounds.join(', ')}.`);
    await play([...sounds.map(phoneme), word(target)], 180);
  }

  function layout({ w, h }) {
    const phone = w < 600;
    const gap = phone ? 14 : 28;
    const T = Math.min(phone ? 104 : 170, (w - 48 - gap * (n - 1)) / n);
    const rowW = n * T + (n - 1) * gap;
    const x0 = (w - rowW) / 2 + T / 2;
    const yBox = h * (phone ? 0.36 : 0.38);
    const yBin = h * (phone ? 0.66 : 0.7);
    const tok = T * 0.48;
    const binW = Math.min(w - 48, n * tok * 1.35 + 60);
    const binH = tok * 1.6;
    return { T, gap, x0, yBox, yBin, tok, binW, binH, phone };
  }

  function boxX(L, i) { return L.x0 + i * (L.T + L.gap); }
  function binSlot(L, k) {
    const span = (n - 1) * L.tok * 1.35;
    return { x: stage.clientWidth / 2 - span / 2 + k * L.tok * 1.35, y: L.yBin };
  }

  const stageApi = await createTileStage({
    stage,
    canvas: document.getElementById('c'),
    forceFallback,
    frame(dt, size) {
      const sec = dt / 1000;
      clock += sec;
      if (revealT >= 0) revealT += sec;
      const L = layout(size);
      const items = [];
      // bin
      items.push({ id: 'bin', kind: 'tile', x: size.w / 2, y: L.yBin, w: L.binW, h: L.binH, depth: 16, color: C.bin, visible: revealT < 0 });
      // trays
      for (let i = 0; i < n; i++) {
        const done = revealT >= 0;
        let sy = 1, sx = 1;
        if (done && !reduceMotion) {
          const pose = appearPose(Math.min(1, Math.max(0, (revealT - i * 0.12) / APPEAR_DURATION)), false);
          sx = pose.scaleX; sy = pose.scaleY;
        }
        items.push({ id: `tray${i}`, kind: done ? 'tile' : 'tray', x: boxX(L, i), y: L.yBox, w: L.T, h: L.T, depth: 22, color: done ? C.filled : C.tray, sx, sy });
      }
      // tokens: waiting in the bin, flying, or sitting in a box
      for (let i = 0; i < n; i++) {
        let x, y, lift = 0, sx = 1, sy = 1, visible = revealT < 0.25;
        if (!placed[i]) {
          const s = binSlot(L, i);
          x = s.x; y = s.y;
        } else {
          const f = flights.find((ff) => ff.i === i);
          const dest = { x: boxX(L, i), y: L.yBox };
          if (f) {
            const t = Math.min(1, (clock - f.t0) / (FLY_MS / 1000));
            const e = easeInOut(t);
            const from = binSlot(L, i);
            x = from.x + (dest.x - from.x) * e;
            y = from.y + (dest.y - from.y) * e;
            lift = Math.sin(Math.PI * t) * 90;
            if (t >= 1) {
              flights.splice(flights.indexOf(f), 1);
              landT[i] = 0;
            }
          } else {
            x = dest.x; y = dest.y;
            if (landT[i] >= 0 && landT[i] < 1) {
              landT[i] = Math.min(1, landT[i] + sec / APPEAR_DURATION);
              const pose = appearPose(landT[i], reduceMotion);
              sx = pose.scaleX; sy = pose.scaleY; lift = pose.y * 60;
            }
          }
        }
        items.push({ id: `tok${i}`, kind: 'token', x, y, w: L.tok, h: L.tok, depth: 14, z: 40, color: C.token, lift, sx, sy, visible });
      }
      placeDom(L, size);
      return items;
    },
  });

  function placeDom(L, size) {
    for (let i = 0; i < n; i++) {
      const x = boxX(L, i);
      const g = letters[i];
      g.style.left = `${x}px`;
      g.style.top = `${L.yBox}px`;
      g.style.fontSize = `${Math.round(L.T * 0.62)}px`;
      const b = boxBtns[i];
      b.style.left = `${x}px`;
      b.style.top = `${L.yBox}px`;
      b.style.width = b.style.height = `${Math.max(64, L.T)}px`;
    }
    binBtn.style.left = `${size.w / 2}px`;
    binBtn.style.top = `${L.yBin}px`;
    binBtn.style.width = `${L.binW}px`;
    binBtn.style.height = `${Math.max(64, L.binH)}px`;
    binBtn.hidden = filled >= n;
    pill.style.left = `${size.w / 2}px`;
    pill.style.top = `${L.yBin}px`;
    binBtn.hidden = revealT >= 0;
  }

  window.__app = {
    target,
    sounds,
    get webgl() { return stageApi.webgl; },
    state: () => ({ filled, revealed: revealT >= 0, n }),
    info: () => stageApi.info(),
    loseContext: () => stageApi.loseContext(),
  };
  window.__READY__ = true;
}

boot().catch((err) => {
  console.error(err);
  window.__ERROR__ = String(err?.message || err);
});
