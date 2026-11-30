import { woodTexture } from './look.js';

/** Self-made primitive objects for slice 1 keywords: sun, top, pan, igloo, nest.
 *  No models, no textures. Each 3D maker sets userData for layout like the prototype. */

function mat(THREE, color, rough = 0.5, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });
}

// ---- art pass: shared helpers ----
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Merge geometries into one mesh-ready geometry with a per-part vertex color. */
function mergeColored(THREE, parts) {
  const pos = [], nor = [], uv = [], col = [];
  for (const { geo, color } of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const c = new THREE.Color(color);
    const P = g.attributes.position.array, N = g.attributes.normal.array;
    const U = g.attributes.uv ? g.attributes.uv.array : null;
    for (let k = 0; k < P.length / 3; k++) {
      pos.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]);
      nor.push(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]);
      uv.push(U ? U[k * 2] : 0, U ? U[k * 2 + 1] : 0);
      col.push(c.r, c.g, c.b);
    }
    if (g !== geo) g.dispose();
    geo.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

function canvasTexture(THREE, w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function glow(THREE, size, inner) {
  const tex = canvasTexture(THREE, 128, 128, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 2, w / 2, w / 2, w / 2);
    g.addColorStop(0, inner);
    g.addColorStop(0.5, 'rgba(255, 200, 110, 0.25)');
    g.addColorStop(1, 'rgba(255, 200, 110, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
  sp.scale.set(size, size, 1);
  sp.userData.noShadow = true;
  return sp;
}

/** Sun: a glossy painted wooden toy sun with a friendly face, on a little wooden stand. */
export function makeSun3D(THREE) {
  const g = new THREE.Group();
  g.name = 'sun';
  const core = new THREE.Group();
  const paint = (color, extra = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.18, ...extra });
  const disc = new THREE.Mesh(new THREE.SphereGeometry(0.34, 32, 20), paint('#f5bb2e', { emissive: '#8a4a00', emissiveIntensity: 0.12 }));
  disc.scale.set(1, 1, 0.5);
  core.add(disc);
  // Face decal: cheeks, eyes and a smile, drawn once.
  const face = canvasTexture(THREE, 256, 256, (ctx) => {
    ctx.fillStyle = 'rgba(232, 110, 60, 0.35)';
    for (const x of [70, 186]) { ctx.beginPath(); ctx.ellipse(x, 150, 22, 14, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#3a2416';
    for (const x of [92, 164]) { ctx.beginPath(); ctx.ellipse(x, 108, 11, 15, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = '#3a2416';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(128, 134, 42, 0.22 * Math.PI, 0.78 * Math.PI);
    ctx.stroke();
  });
  const faceMesh = new THREE.Mesh(new THREE.CircleGeometry(0.3, 32), new THREE.MeshStandardMaterial({ map: face, transparent: true, roughness: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  faceMesh.position.z = 0.172;
  faceMesh.userData.noShadow = true;
  core.add(faceMesh);
  // Rays: rounded petals, alternating long orange and short yellow, one instanced draw.
  const prof = [[0, 0], [0.075, 0.02], [0.07, 0.08], [0.04, 0.19], [0.012, 0.27], [0, 0.28]].map(([x, y]) => new THREE.Vector2(x, y));
  const rayGeo = new THREE.LatheGeometry(prof, 14);
  const rays = new THREE.InstancedMesh(rayGeo, paint('#ffffff'), 12);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const long = i % 2 === 0;
    ps.set(Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0);
    q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), a - Math.PI / 2);
    sc.set(long ? 1 : 0.85, long ? 1.2 : 0.8, 0.55);
    m.compose(ps, q, sc);
    rays.setMatrixAt(i, m);
    rays.setColorAt(i, new THREE.Color(long ? '#ee8a2c' : '#f7c74a'));
  }
  core.add(rays);
  const halo = glow(THREE, 1.7, 'rgba(255, 220, 130, 0.75)');
  halo.position.z = -0.12;
  core.add(halo);
  core.position.y = 0.66;
  g.add(core);
  g.userData = { sitY: 0, radius: 0.62, restScale: 1.05, lowest: 0.02 };
  return g;
}

export function makeTop3D(THREE) {
  const g = new THREE.Group();
  g.name = 'top';
  const profile = [
    [0.0, 0.0], [0.05, 0.03], [0.2, 0.18], [0.4, 0.4], [0.46, 0.5], [0.42, 0.6], [0.25, 0.68], [0.06, 0.7], [0.0, 0.7],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 32), mat(THREE, '#2f5fb3', 0.38));
  g.add(body);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.455, 0.04, 10, 36), mat(THREE, '#e8c56b', 0.4));
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.5;
  g.add(band);
  const band2 = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.03, 10, 32), mat(THREE, '#b23f25', 0.4));
  band2.rotation.x = Math.PI / 2;
  band2.position.y = 0.32;
  g.add(band2);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.28, 14), mat(THREE, '#b23f25', 0.45));
  handle.position.y = 0.82;
  g.add(handle);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), mat(THREE, '#b23f25', 0.45));
  knob.position.y = 0.97;
  g.add(knob);
  g.rotation.z = 0.08;
  g.userData = { sitY: 0, radius: 0.55, restScale: 1.15, lowest: 0.02 };
  return g;
}

export function makePan3D(THREE) {
  const g = new THREE.Group();
  g.name = 'pan';
  const metal = mat(THREE, '#3a3632', 0.42, { metalness: 0.35 });
  const profile = [[0, 0], [0.4, 0], [0.46, 0.04], [0.5, 0.2], [0.47, 0.2], [0.43, 0.06], [0, 0.05]].map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 36), metal);
  g.add(body);
  const inner = new THREE.Mesh(new THREE.CircleGeometry(0.43, 32), mat(THREE, '#5a534c', 0.35, { metalness: 0.3 }));
  inner.rotation.x = -Math.PI / 2;
  inner.position.y = 0.055;
  g.add(inner);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.11), mat(THREE, '#b23f25', 0.5));
  handle.position.set(0.78, 0.17, 0);
  handle.rotation.z = 0.12;
  g.add(handle);
  g.rotation.y = -0.5;
  g.rotation.x = 0.35;
  g.userData = { sitY: 0.05, radius: 0.62, restScale: 1.05, lowest: 0.05 };
  return g;
}

export function makeIgloo3D(THREE) {
  const g = new THREE.Group();
  g.name = 'igloo';
  const snow = mat(THREE, '#f7f3ec', 0.6);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), snow);
  g.add(dome);
  const lineMat = mat(THREE, '#c9d6e6', 0.6);
  for (const y of [0.16, 0.32, 0.44]) {
    const r = Math.sqrt(0.5 * 0.5 - y * y) + 0.004;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 6, 40), lineMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    g.add(ring);
  }
  const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.34, 20, 1, false, 0, Math.PI), snow);
  tunnel.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  tunnel.position.set(0, 0, 0.5);
  g.add(tunnel);
  const door = new THREE.Mesh(new THREE.CircleGeometry(0.15, 20, 0, Math.PI), mat(THREE, '#2a3550', 0.8));
  door.position.set(0, 0.005, 0.675);
  g.add(door);
  g.rotation.y = -0.5;
  g.userData = { sitY: 0, radius: 0.6, restScale: 1.1, lowest: 0.02 };
  return g;
}

/** Nest: a woven cup of twigs with loose straws poking out and three speckled
 *  pale blue eggs sitting down inside. Tilted a little toward the viewer. */
export function makeNest3D(THREE) {
  const g = new THREE.Group();
  g.name = 'nest';
  const body = new THREE.Group();
  const r = rng(42);
  const BROWNS = ['#8a5a34', '#6e4426', '#a7774a', '#c19a6b', '#5c3a22', '#94683e'];
  const STRAW = ['#d9b77a', '#e6c88f', '#c9a263'];
  const pick = (a) => a[Math.floor(r() * a.length)];
  const parts = [];
  const twig = (pts, radius, color, segs = 20) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    parts.push({ geo: new THREE.TubeGeometry(curve, segs, radius, 5, false), color });
  };
  // Woven rim and sides: wobbly partial loops at different heights and slants.
  for (let k = 0; k < 46; k++) {
    const rim = k < 30;
    const y0 = rim ? 0.24 + r() * 0.12 : 0.05 + r() * 0.18;
    const R = rim ? 0.42 + r() * 0.08 : 0.33 + y0 * 0.55 + r() * 0.04;
    const a0 = r() * Math.PI * 2;
    const span = 1.0 + r() * 1.6;
    const slant = (r() - 0.5) * 0.12;
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const a = a0 + (span * i) / 8;
      const rr = R + (r() - 0.5) * 0.04;
      const yy = y0 + slant * (i / 8 - 0.5) + (r() - 0.5) * 0.03;
      pts.push(new THREE.Vector3(Math.cos(a) * rr, yy, Math.sin(a) * rr));
    }
    twig(pts, 0.017 + r() * 0.014, pick(BROWNS));
  }
  // Loose straws and sticks poking out of the rim.
  for (let k = 0; k < 11; k++) {
    const a = r() * Math.PI * 2;
    const len = 0.22 + r() * 0.26;
    const up = 0.15 + r() * 0.5;
    const side = (r() - 0.5) * 0.9;
    const start = new THREE.Vector3(Math.cos(a) * 0.38, 0.22 + r() * 0.12, Math.sin(a) * 0.38);
    const dir = new THREE.Vector3(Math.cos(a + side), up, Math.sin(a + side)).normalize();
    const mid = start.clone().addScaledVector(dir, len * 0.5).add(new THREE.Vector3(0, -0.02, 0));
    const end = start.clone().addScaledVector(dir, len);
    const straw = k % 3 !== 0;
    twig([start, mid, end], straw ? 0.009 : 0.014, straw ? pick(STRAW) : pick(BROWNS), 6);
  }
  const twigs = new THREE.Mesh(mergeColored(THREE, parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }));
  body.add(twigs);

  // The cup itself: a lathe shell with a fibrous straw texture, darker inside.
  const fibre = canvasTexture(THREE, 256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#7b5232';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const x = r() * w, y = r() * h, l = 6 + r() * 18, a = (r() - 0.5) * 0.9;
      ctx.strokeStyle = pick(['#a7774a', '#5c3a22', '#c19a6b', '#8a5a34', '#d9b77a']);
      ctx.globalAlpha = 0.35 + r() * 0.5;
      ctx.lineWidth = 1 + r() * 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      ctx.stroke();
    }
    const shade = ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, 'rgba(40, 22, 10, 0.55)'); // inner bottom
    shade.addColorStop(0.45, 'rgba(40, 22, 10, 0.25)');
    shade.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
  });
  fibre.wrapS = fibre.wrapT = THREE.RepeatWrapping;
  fibre.repeat.set(5, 1);
  const prof = [[0.0, 0.11], [0.2, 0.12], [0.32, 0.18], [0.37, 0.27], [0.4, 0.31], [0.46, 0.3], [0.47, 0.2], [0.42, 0.08], [0.3, 0.02], [0.0, 0.0]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const cup = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), new THREE.MeshStandardMaterial({ map: fibre, roughness: 0.95, side: THREE.DoubleSide }));
  body.add(cup);

  // Three speckled pale blue eggs, lying down in the cup.
  const speck = canvasTexture(THREE, 128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#8fd8e6';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = r() > 0.35 ? 'rgba(110, 78, 56, 0.55)' : 'rgba(40, 110, 130, 0.35)';
      ctx.beginPath();
      ctx.arc(r() * w, r() * h, 0.5 + r() * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const eggProf = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const y = -Math.cos(t * Math.PI);
    const w = Math.sin(t * Math.PI) * (1 - 0.16 * y);
    eggProf.push(new THREE.Vector2(w * 0.075, y * 0.1));
  }
  const eggs = new THREE.InstancedMesh(new THREE.LatheGeometry(eggProf, 20), new THREE.MeshStandardMaterial({ map: speck, roughness: 0.55, metalness: 0, envMapIntensity: 0.5, emissive: '#2a8ea3', emissiveIntensity: 0.28 }), 3);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  [[-0.11, -0.03, 0.6, 0.3], [0.1, -0.05, -0.55, 1.4], [0.0, 0.1, 0.25, 2.6]].forEach(([x, z, tilt, yaw], i) => {
    e.set(tilt, yaw, 1.15, 'YXZ');
    q.setFromEuler(e);
    m.compose(new THREE.Vector3(x * 1.1, 0.215, z * 1.1), q, new THREE.Vector3(1.2, 1.2, 1.2));
    eggs.setMatrixAt(i, m);
  });
  body.add(eggs);

  body.rotation.x = 0.36; // tip the opening toward the viewer
  body.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(body);
  body.position.y = -box.min.y;
  g.add(body);
  g.userData = { sitY: 0, radius: 0.6, restScale: 1.2, lowest: 0.0 };
  return g;
}

/** Apple: a glossy painted wooden toy apple with a wooden stem and a cut-out leaf. */
export function makeAppleToy3D(THREE) {
  const g = new THREE.Group();
  g.name = 'apple';
  const grain = woodTexture({ base: '#ffffff', dark: '#e2c9b8', light: '#ffffff', seed: 13 });
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  const paint = (color, extra = {}) => new THREE.MeshPhysicalMaterial({ color, map: grain, roughness: 0.4, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.2, ...extra });
  // Apple silhouette: round shoulders, a dimple on top, slight taper toward the base.
  const prof = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const a = -Math.PI / 2 + t * Math.PI;
    let x = Math.cos(a) * 0.46 * (1 + 0.1 * Math.sin(a + 0.6));
    let y = 0.43 + Math.sin(a) * 0.42;
    if (t > 0.9) y -= (t - 0.9) * 0.9; // top dimple
    if (t < 0.08) y += (0.08 - t) * 0.5; // bottom dimple
    prof.push(new THREE.Vector2(Math.max(0.001, x), y));
  }
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), paint('#c92f24'));
  g.add(body);
  const wood = woodTexture({ base: '#8a5a34', dark: '#5c3a22', light: '#a7774a', seed: 21 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.22, 10), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.7 }));
  stem.position.set(0.01, 0.86, 0);
  stem.rotation.z = -0.15;
  g.add(stem);
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.bezierCurveTo(0.1, 0.13, 0.28, 0.13, 0.4, 0.0);
  leafShape.bezierCurveTo(0.28, -0.1, 0.1, -0.1, 0, 0);
  const leafGeo = new THREE.ExtrudeGeometry(leafShape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 3, curveSegments: 10 });
  const leaf = new THREE.Mesh(leafGeo, paint('#3f8a3a'));
  leaf.position.set(0.04, 0.9, 0.02);
  leaf.rotation.set(-0.35, 0.35, 0.5);
  g.add(leaf);
  // Soft painted shine, like a lacquered toy.
  const shine = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), new THREE.MeshBasicMaterial({ color: '#ffe6d8', transparent: true, opacity: 0.45, depthWrite: false }));
  shine.position.set(-0.2, 0.62, 0.33);
  shine.scale.set(1.2, 0.7, 0.35);
  shine.userData.noShadow = true;
  g.add(shine);
  g.userData = { sitY: 0, radius: 0.55, restScale: 1.05, lowest: 0.0 };
  return g;
}

export const RECIPES_3D = { apple: makeAppleToy3D, sun: makeSun3D, top: makeTop3D, pan: makePan3D, igloo: makeIgloo3D, nest: makeNest3D };

// ---- 2D fallback drawings (unit-ish scale around 0,0, y up is negative) ----

function sun2D(ctx) {
  const halo = ctx.createRadialGradient(0, 0, 0.3, 0, 0, 1.4);
  halo.addColorStop(0, 'rgba(255, 220, 130, 0.6)');
  halo.addColorStop(1, 'rgba(255, 220, 130, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(-1.4, -1.4, 2.8, 2.8);
  for (let i = 0; i < 12; i++) {
    const long = i % 2 === 0;
    ctx.save();
    ctx.rotate((i / 12) * Math.PI * 2);
    ctx.beginPath();
    ctx.ellipse(long ? 0.92 : 0.86, 0, long ? 0.26 : 0.17, long ? 0.1 : 0.085, 0, 0, Math.PI * 2);
    ctx.fillStyle = long ? '#ee8a2c' : '#f7c74a';
    ctx.fill();
    ctx.restore();
  }
  const g = ctx.createRadialGradient(-0.2, -0.25, 0.1, 0, 0, 0.7);
  g.addColorStop(0, '#ffd866');
  g.addColorStop(1, '#f0a628');
  ctx.beginPath();
  ctx.arc(0, 0, 0.68, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.fillStyle = '#3a2416';
  for (const x of [-0.22, 0.22]) { ctx.beginPath(); ctx.ellipse(x, -0.12, 0.06, 0.085, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.strokeStyle = '#3a2416';
  ctx.lineWidth = 0.06;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0.02, 0.26, 0.22 * Math.PI, 0.78 * Math.PI);
  ctx.stroke();
}
function top2D(ctx) {
  ctx.beginPath();
  ctx.moveTo(0, 0.9);
  ctx.lineTo(-0.85, -0.1);
  ctx.quadraticCurveTo(-0.6, -0.55, 0, -0.55);
  ctx.quadraticCurveTo(0.6, -0.55, 0.85, -0.1);
  ctx.closePath();
  ctx.fillStyle = '#2f5fb3';
  ctx.fill();
  ctx.fillStyle = '#e8c56b';
  ctx.fillRect(-0.8, -0.18, 1.6, 0.12);
  ctx.fillStyle = '#b23f25';
  ctx.fillRect(-0.09, -0.95, 0.18, 0.42);
}
function pan2D(ctx) {
  ctx.fillStyle = '#b23f25';
  ctx.fillRect(0.6, -0.12, 0.9, 0.2);
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.8, 0.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#3a3632';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -0.04, 0.66, 0.3, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#5a534c';
  ctx.fill();
}
function igloo2D(ctx) {
  ctx.beginPath();
  ctx.arc(0, 0.5, 0.9, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = '#f7f3ec';
  ctx.fill();
  ctx.strokeStyle = '#c9d6e6';
  ctx.lineWidth = 0.04;
  for (const y of [0.25, 0.0, -0.2]) {
    ctx.beginPath();
    const r = Math.sqrt(Math.max(0, 0.81 - (0.5 - y) * (0.5 - y)));
    ctx.moveTo(-r, y);
    ctx.lineTo(r, y);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0.5, 0.3, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = '#2a3550';
  ctx.fill();
}
function nest2D(ctx) {
  // Back of the cup, eggs sitting inside, then the woven front rim over them.
  ctx.beginPath();
  ctx.ellipse(0, -0.05, 0.9, 0.36, 0, Math.PI, 0);
  ctx.fillStyle = '#5c3a22';
  ctx.fill();
  ctx.fillStyle = '#8fd8e6';
  [[-0.32, -0.12, -0.5], [0.3, -0.12, 0.45], [0.0, -0.2, 0.05]].forEach(([x, y, a]) => {
    ctx.beginPath();
    ctx.ellipse(x, y, 0.2, 0.27, a, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = 'rgba(122, 90, 66, 0.6)';
  for (let i = 0; i < 18; i++) {
    const x = ((i * 37) % 60) / 100 - 0.3, y = ((i * 53) % 30) / 100 - 0.3;
    ctx.beginPath();
    ctx.arc(x, y, 0.02, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(-0.95, -0.05);
  ctx.quadraticCurveTo(-0.9, 0.55, 0, 0.58);
  ctx.quadraticCurveTo(0.9, 0.55, 0.95, -0.05);
  ctx.quadraticCurveTo(0, 0.2, -0.95, -0.05);
  ctx.fillStyle = '#8a5a34';
  ctx.fill();
  const tw = ['#6e4426', '#a7774a', '#c19a6b', '#5c3a22'];
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    ctx.strokeStyle = tw[i % 4];
    ctx.lineWidth = 0.045;
    ctx.beginPath();
    const y = -0.02 + i * 0.06;
    ctx.ellipse(0, y, 0.92 - i * 0.05, 0.22, (i % 2 ? 0.04 : -0.04), 0.05, Math.PI - 0.05);
    ctx.stroke();
  }
  ctx.strokeStyle = '#d9b77a';
  ctx.lineWidth = 0.03;
  for (const [x1, y1, x2, y2] of [[-0.85, 0.0, -1.2, -0.25], [0.8, 0.05, 1.18, -0.18], [0.3, 0.1, 0.55, -0.35], [-0.5, 0.3, -0.95, 0.45]]) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
}
const RECIPES_2D = { sun: sun2D, top: top2D, pan: pan2D, igloo: igloo2D, nest: nest2D };

export function drawRecipe2D(ctx, x, y, scale, recipe) {
  const fn = RECIPES_2D[recipe];
  if (!fn) return false;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  fn(ctx);
  ctx.restore();
  return true;
}
