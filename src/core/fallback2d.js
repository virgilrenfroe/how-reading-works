/** 2D canvas fallback: same stroke data, slack, and reveal, no WebGL. */

import { drawObject2D } from './objects.js';
import { appearPose } from './appear.js';

export function createFallback2D({ canvas, data, strokes, mode }) {
  const ctx = canvas.getContext('2d');
  let cssW = 1600;
  let cssH = 900;
  let dpr = 1;
  let portrait = false;
  let objectRoll = 0;
  let objectSpin = 0;

  // World (letter) units → screen
  let scale = 200;
  let originX = 0;
  let originY = 0;
  let objectHome = { x: 1.55, y: 0.5 };

  function layout(w, h) {
    portrait = h / w > 1.15;
    const margin = 96;
    const bottomPad = mode === 'reveal' ? 220 : 96;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const letterShiftX = !portrait && mode === 'reveal' ? -1.05 : 0;
    const letterShiftY = portrait ? 0.55 : 0;
    for (const s of strokes) {
      for (const p of s.path.pts) {
        const x = p[0] + letterShiftX;
        const y = p[1] + letterShiftY;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    }
    if (mode === 'reveal' && !portrait) {
      maxX = Math.max(maxX, 2.15);
    }
    if (mode === 'reveal' && portrait) {
      minY = Math.min(minY, -0.4);
    }
    const worldW = maxX - minX;
    const worldH = maxY - minY;
    scale = Math.min((w - margin * 2) / worldW, (h - margin - bottomPad) / worldH);
    // y-up world to y-down screen
    originX = (w - (minX + maxX) * scale) / 2;
    // Center in the band above the stepper / caption reserve.
    const usableTop = 0;
    const usableBottom = h - (bottomPad - margin);
    originY = (usableTop + usableBottom + (minY + maxY) * scale) / 2;
    if (portrait && mode === 'reveal') {
      objectHome = { x: 0.05, y: -0.15 };
    } else if (mode === 'reveal') {
      objectHome = { x: 1.55, y: 0.55 };
    } else {
      objectHome = { x: 1.8, y: 0.55 };
    }
  }

  function toScreen(point) {
    const letterShiftX = !portrait && mode === 'reveal' ? -1.05 : 0;
    const letterShiftY = portrait ? 0.55 : 0;
    return {
      x: originX + (point[0] + letterShiftX) * scale,
      y: originY - (point[1] + letterShiftY) * scale,
    };
  }

  function objectScreen() {
    return {
      x: originX + objectHome.x * scale,
      y: originY - objectHome.y * scale,
    };
  }

  function setSize(w, h, pixelRatio) {
    cssW = w;
    cssH = h;
    dpr = pixelRatio;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    layout(w, h);
  }

  let lastState = null;

  function drawStrokeLine(path, width, color, fromT, toT) {
    const pts = path.pointsUpTo(toT, 2);
    ctx.beginPath();
    let started = false;
    const startLen = fromT * path.length;
    // walk samples
    const samples = Math.max(8, Math.round(40 * Math.max(0.05, toT - fromT)));
    for (let i = 0; i <= samples; i++) {
      const t = fromT + (toT - fromT) * (i / samples);
      if (t * path.length < startLen) continue;
      const p = toScreen(path.at(t));
      if (!started) {
        ctx.moveTo(p.x, p.y);
        started = true;
      } else ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  function drawDots(path, fromT, toT) {
    const n = 8;
    ctx.fillStyle = '#6a4330';
    for (let i = 0; i < n; i++) {
      const t = fromT + (toT - fromT) * (i / (n - 1));
      const p = toScreen(path.at(t));
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(4, 0.07 * scale), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawArrow(path, t) {
    const p = toScreen(path.at(t));
    const a = toScreen(path.at(Math.max(0, t - 0.04)));
    const b = toScreen(path.at(Math.min(1, t + 0.04)));
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const len = 22;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ang);
    ctx.fillStyle = '#2a1810';
    ctx.beginPath();
    ctx.moveTo(len * 0.7, 0);
    ctx.lineTo(-len * 0.45, len * 0.42);
    ctx.lineTo(-len * 0.45, -len * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function update(state) {
    lastState = state;
  }

  function render() {
    const state = lastState;
    const w = cssW;
    const h = cssH;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // wall
    const grd = ctx.createRadialGradient(w * 0.35, h * 0.25, 20, w * 0.45, h * 0.4, Math.max(w, h));
    grd.addColorStop(0, '#e4f1fa');
    grd.addColorStop(0.5, '#cfe3f1');
    grd.addColorStop(1, '#b9d3e8');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);
    // table: lower portion
    const tableY = portrait ? h * 0.42 : h * 0.52;
    ctx.fillStyle = '#ecd4b0'; // birch desk
    ctx.fillRect(0, tableY, w, h - tableY);

    if (!state) return;
    const trailW = Math.max(10, 0.25 * scale);
    const ghostW = trailW * 0.88;
    for (let i = 0; i < strokes.length; i++) {
      const s = strokes[i];
      const t = state.progress[i];
      drawStrokeLine(s.path, ghostW, '#9fb6cf', 0, 1);
      if (t > 0.02) drawStrokeLine(s.path, trailW, '#d2312a', 0, t);
      const showDots = i === state.active && t < 0.97 && !state.allComplete;
      if (showDots) {
        const from = t < 0.05 ? 0.08 : Math.min(0.97, t + 0.06);
        drawDots(s.path, from, 0.97);
      }
    }
    if (!state.allComplete && state.progress[state.active] < 0.97) {
      const s = strokes[state.active];
      const tTip = Math.min(0.92, Math.max(0.08, state.progress[state.active] + 0.1));
      drawArrow(s.path, tTip);
    }
    if (mode === 'reveal' && state.grow > 0) {
      const pose = appearPose(state.grow, state.reducedMotion);
      const a = objectScreen();
      const s = 0.52 * scale;
      ctx.save();
      // Shadow matches squash/stretch and shrinks while the object is in the air.
      ctx.beginPath();
      ctx.ellipse(a.x, a.y + 0.55 * s, 0.85 * s * pose.shadowScale, 0.28 * s * pose.shadowScale, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(40, 20, 10, ${0.28 * pose.opacity})`;
      ctx.fill();
      ctx.translate(a.x, a.y - pose.y * scale);
      ctx.rotate(objectRoll);
      ctx.scale(pose.scaleX, pose.scaleY);
      drawObject2D(ctx, 0, 0, s, data);
      ctx.restore();
    }
  }

  function project(point, w, h) {
    return toScreen(point);
  }

  function projectObject(w, h) {
    const a = objectScreen();
    const r = 0.62 * scale;
    const shadow = 0.28 * scale;
    const bounds = {
      left: a.x - r * 1.15,
      right: a.x + r * 1.25,
      top: a.y - r * 1.2,
      bottom: a.y + r * 0.85 + shadow,
    };
    return {
      center: a,
      bounds,
      word: { x: a.x, y: bounds.bottom + 14 },
      radiusWorld: 0.55,
    };
  }

  function letterWorldPoints() {
    const out = [];
    for (const s of strokes) {
      for (let i = 0; i < s.path.pts.length; i += 4) out.push(s.path.pts[i]);
    }
    return out;
  }

  function hitObject(sx, sy) {
    const a = objectScreen();
    const r = Math.max(56, 0.6 * scale);
    return Math.hypot(sx - a.x, sy - a.y) <= r;
  }

  function hitLetter(sx, sy) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const s of strokes) {
      for (const t of [0, 0.5, 1]) {
        const p = toScreen(s.path.at(t));
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      }
    }
    const pad = 28;
    return sx >= minX - pad && sx <= maxX + pad && sy >= minY - pad && sy <= maxY + pad;
  }

  function rollObject(impulse) {
    objectRoll += impulse;
    objectSpin += impulse * 0.35;
  }

  function tickRoll(dt) {
    if (Math.abs(objectSpin) > 0.001) {
      objectRoll += objectSpin * (dt / 16);
      objectSpin *= 0.96;
    }
  }

  return {
    setSize,
    update,
    render,
    project,
    projectObject,
    projectApple: projectObject,
    letterWorldPoints,
    hitObject,
    hitApple: hitObject,
    hitLetter,
    rollObject,
    rollApple: rollObject,
    tickRoll,
    get objectVisible() {
      return lastState && lastState.grow > 0;
    },
    get appleVisible() {
      return lastState && lastState.grow > 0;
    },
  };
}
