/** Warm "wooden play desk" look: small procedural canvas textures and a soft studio
 *  environment. Everything is drawn here; no image files, no third-party assets. */
import * as THREE from '../../vendor/three/three.module.min.js';

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function canvasTex(w, h, draw, { srgb = true, repeat = null } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.anisotropy = 4;
  return t;
}

/** Long-grain wood. Grain runs along x (u), so on a tube it follows the stroke. */
export function woodTexture({ base = '#e9c99a', dark = '#c99b66', light = '#f6e2c0', seed = 7, w = 256, h = 64, planks = 0, repeat = null, soft = false } = {}) {
  return canvasTex(w, h, (ctx) => {
    const r = rng(seed);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < h * 1.4; i++) {
      const y = r() * h;
      ctx.strokeStyle = r() > 0.5 ? dark : light;
      ctx.globalAlpha = soft ? 0.04 + r() * 0.1 : 0.08 + r() * 0.22;
      ctx.lineWidth = 0.5 + r() * 1.6;
      ctx.beginPath();
      const amp = 0.6 + r() * 2.2;
      const f = 0.01 + r() * 0.03;
      const ph = r() * 6.28;
      for (let x = 0; x <= w; x += 4) {
        const yy = y + Math.sin(x * f + ph) * amp;
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (planks) {
      // Plank seams and a gentle tone change per plank.
      const ph = h / planks;
      for (let p = 0; p < planks; p++) {
        ctx.fillStyle = r() > 0.5 ? dark : light;
        ctx.globalAlpha = 0.05 + r() * 0.07;
        ctx.fillRect(0, p * ph, w, ph);
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = '#7a4c2a';
        ctx.fillRect(0, p * ph, w, 1.5);
      }
      ctx.globalAlpha = 1;
    }
  }, { repeat });
}

/** Colour directions for review (mockup only, picked with ?look=a|b|c; nothing is stored). */
export const THEMES = {
  current: { wall: ['#f7e2c8', '#f1d2b0', '#e9c39c'], glow: 'rgba(255, 244, 222, 0.75)', windows: true, bg: 0xf3d6b8,
    desk: { base: '#d6a06a', dark: '#b07a4a', light: '#e3b582' }, letter: 0xb83a22, key: 0xffe4bd, hemi: [0xffe9d0, 0xa8653a], env: 0.6 },
  a: { wall: ['#e4f1fa', '#cfe3f1', '#b9d3e8'], glow: 'rgba(255, 255, 255, 0.8)', windows: true, bg: 0xd3e5f2,
    desk: { base: '#ecd4b0', dark: '#cdaa7e', light: '#f8e9cf' }, letter: 0xd2312a, key: 0xfff6ea, hemi: [0xeaf4ff, 0xc9a77e], env: 0.7 },
  b: { wall: ['#e2efdc', '#cfe3c9', '#b7d2b2'], glow: 'rgba(250, 255, 240, 0.7)', windows: true, bg: 0xcfe2c9,
    desk: { base: '#b77f4b', dark: '#86552e', light: '#cf9a64' }, letter: 0x2453c4, key: 0xfff0d8, hemi: [0xeef7e6, 0x8a5a32], env: 0.6 },
  c: { wall: ['#24525e', '#1b4049', '#14323a'], glow: 'rgba(255, 196, 110, 0.55)', windows: false, lamp: true, bg: 0x173a43,
    desk: { base: '#d9a24f', dark: '#a86a3c', light: '#ebc076' }, letter: 0xf0644c, key: 0xffd49a, hemi: [0xffe2b8, 0x4a3420], env: 0.45 },
};
export function currentTheme() {
  const k = new URLSearchParams(location.search).get('look');
  return { key: THEMES[k] ? k : 'current', ...(THEMES[k] || THEMES.current) };
}

/** Soft wall: gradient, blurred window light (or a lamp glow), gentle vignette. */
export function wallTexture(theme = THEMES.current) {
  return canvasTex(512, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, theme.wall[0]);
    g.addColorStop(0.75, theme.wall[1]);
    g.addColorStop(1, theme.wall[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.filter = 'blur(14px)';
    ctx.fillStyle = theme.glow;
    if (theme.windows) {
      ctx.fillRect(w * 0.12, h * 0.12, w * 0.15, h * 0.58);
      ctx.fillRect(w * 0.29, h * 0.12, w * 0.15, h * 0.58);
    }
    if (theme.lamp) {
      const l = ctx.createRadialGradient(w * 0.22, h * 0.3, 4, w * 0.22, h * 0.3, h * 0.75);
      l.addColorStop(0, 'rgba(255, 206, 130, 0.85)');
      l.addColorStop(0.4, 'rgba(255, 180, 100, 0.3)');
      l.addColorStop(1, 'rgba(255, 180, 100, 0)');
      ctx.fillStyle = l;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.filter = 'none';
    const v = ctx.createRadialGradient(w * 0.45, h * 0.45, h * 0.2, w * 0.5, h * 0.5, w * 0.62);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(120, 64, 30, 0.22)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
  });
}

/** Pale blue egg with light brown speckles. */
export function eggTexture() {
  return canvasTex(128, 64, (ctx, w, h) => {
    const r = rng(11);
    ctx.fillStyle = '#bfe0ee';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = r() > 0.3 ? 'rgba(120, 92, 70, 0.55)' : 'rgba(80, 110, 130, 0.35)';
      ctx.beginPath();
      ctx.arc(r() * w, r() * h, 0.4 + r() * 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** Radial glow for a soft halo sprite (no post-processing). */
export function glowTexture(inner = 'rgba(255, 214, 120, 0.85)') {
  return canvasTex(128, 128, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 4, w / 2, w / 2, w / 2);
    g.addColorStop(0, inner);
    g.addColorStop(0.45, 'rgba(255, 196, 110, 0.32)');
    g.addColorStop(1, 'rgba(255, 196, 110, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });
}

/** Warm studio environment (a tiny room with soft light panels), pre-filtered once. */
export function warmEnvironment(renderer) {
  const room = new THREE.Scene();
  const box = new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10), new THREE.MeshBasicMaterial({ color: '#7a5a46', side: THREE.BackSide }));
  room.add(box);
  const panel = (color, intensity, pos, size) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) }));
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  panel('#fff1dc', 5, [-3.5, 2.6, 3], [3, 2]); // window, front-left
  panel('#ffd9b0', 2, [4.5, 1.5, 1], [2, 3]); // warm bounce, right
  panel('#ffe8cc', 1.6, [0, 2.9, -3], [5, 1]); // top back strip
  panel('#c98a5a', 1.2, [0, -2.9, 0], [8, 8]); // floor bounce from the desk
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(room, 0.03).texture;
  pmrem.dispose();
  return tex;
}
