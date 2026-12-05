/** Extra keyword toys for letters beyond slice-1 (ball…zip). Fresh-morning desk toys only.
 *  Prefer InstancedMesh for repeated parts; mergeColored for painted bodies. */
import { woodTexture } from './look.js';
import { addVariation } from './instancing.js';

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function toyPaint(THREE, extra = {}) {
  return new THREE.MeshPhysicalMaterial({ roughness: 0.34, metalness: 0, clearcoat: 0.9, clearcoatRoughness: 0.2, ...extra });
}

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

function sit(g, extras = {}) {
  g.userData = { sitY: 0, radius: 0.55, restScale: 1.1, lowest: 0.02, ...extras };
  return g;
}

/** Ball: six painted panels + stripe as one InstancedMesh of wedges, plus a torus stripe. */
export function makeBallToy3D(THREE) {
  const g = new THREE.Group();
  g.name = 'ball';
  const N = 8;
  const wedge = new THREE.SphereGeometry(0.48, 10, 16, 0, (Math.PI * 2) / N);
  const mesh = new THREE.InstancedMesh(wedge, toyPaint(THREE, { vertexColors: false }), N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (i / N) * Math.PI * 2);
    m.compose(new THREE.Vector3(0, 0.48, 0), q, new THREE.Vector3(1, 1, 1));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.set(i % 2 ? '#fff4e2' : '#3d7ad6'));
  }
  addVariation(THREE, mesh, { y0: 0, length: 0.96, bend: 0.02, twist: 0.05, seed: 11, key: 'ball-panels' });
  g.add(mesh);
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.485, 0.035, 8, 36), toyPaint(THREE, { color: '#e8c56b' }));
  stripe.rotation.x = Math.PI / 2;
  stripe.position.y = 0.48;
  g.add(stripe);
  return sit(g, { sitY: 0, radius: 0.55, restScale: 1.12, lowest: 0.02 });
}

/** Cup: enamel cup with instanced speckles on the band and a wooden handle feel. */
export function makeCupToy3D(THREE) {
  const g = new THREE.Group();
  g.name = 'cup';
  const profile = [[0, 0], [0.26, 0], [0.3, 0.03], [0.33, 0.34], [0.4, 0.62], [0.38, 0.65], [0.3, 0.2], [0, 0.16]].map(([x, y]) => new THREE.Vector2(x, y));
  const parts = [
    { geo: new THREE.LatheGeometry(profile.slice(0, 5), 28), color: '#f3e4c8' },
    { geo: new THREE.LatheGeometry(profile.slice(4), 28), color: '#efe0c4' },
  ];
  const body = new THREE.Mesh(mergeColored(THREE, parts), toyPaint(THREE, { vertexColors: true, side: THREE.DoubleSide }));
  g.add(body);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.025, 8, 28), toyPaint(THREE, { color: '#c45c3e' }));
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.32;
  g.add(band);
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.025, 8, 6), toyPaint(THREE, { color: '#fff6ea' }), 10);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    m.makeTranslation(Math.cos(a) * 0.36, 0.32, Math.sin(a) * 0.36);
    dots.setMatrixAt(i, m);
  }
  g.add(dots);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.04, 10, 20, Math.PI * 1.2), new THREE.MeshStandardMaterial({ map: woodTexture({ base: '#edd8b4', dark: '#c9a87a', light: '#f6e8d0', seed: 9 }), roughness: 0.55 }));
  handle.position.set(0.46, 0.34, 0);
  handle.rotation.z = -0.55;
  g.add(handle);
  return sit(g, { radius: 0.58, restScale: 1.25 });
}

/** Dog: simple toy beagle — body, head, instanced legs/ears/spots. */
export function makeDog3D(THREE) {
  const g = new THREE.Group();
  g.name = 'dog';
  const parts = [];
  const body = new THREE.SphereGeometry(0.32, 20, 14); body.scale(1.35, 0.85, 0.9); body.translate(0, 0.38, 0);
  parts.push({ geo: body, color: '#e8d2a8' });
  const head = new THREE.SphereGeometry(0.2, 16, 12); head.translate(0.34, 0.52, 0);
  parts.push({ geo: head, color: '#e8d2a8' });
  const snout = new THREE.SphereGeometry(0.1, 12, 10); snout.scale(1.3, 0.8, 0.9); snout.translate(0.5, 0.46, 0);
  parts.push({ geo: snout, color: '#f4e6c8' });
  const nose = new THREE.SphereGeometry(0.045, 10, 8); nose.translate(0.6, 0.48, 0);
  parts.push({ geo: nose, color: '#2a2418' });
  g.add(new THREE.Mesh(mergeColored(THREE, parts), toyPaint(THREE, { vertexColors: true })));
  const legGeo = new THREE.CylinderGeometry(0.05, 0.06, 0.28, 8);
  const legs = new THREE.InstancedMesh(legGeo, toyPaint(THREE, { color: '#d9c094' }), 4);
  const m = new THREE.Matrix4();
  [[-0.22, 0.14, 0.16], [-0.22, 0.14, -0.16], [0.18, 0.14, 0.16], [0.18, 0.14, -0.16]].forEach((p, i) => {
    m.makeTranslation(...p); legs.setMatrixAt(i, m);
  });
  g.add(legs);
  const earGeo = new THREE.SphereGeometry(0.1, 10, 8); earGeo.scale(0.55, 1.1, 0.35);
  const ears = new THREE.InstancedMesh(earGeo, toyPaint(THREE, { color: '#8a5a34' }), 2);
  [[0.28, 0.62, 0.14], [0.28, 0.62, -0.14]].forEach((p, i) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(i ? 0.4 : -0.4, 0, 0.35));
    m.compose(new THREE.Vector3(...p), q, new THREE.Vector3(1, 1, 1));
    ears.setMatrixAt(i, m);
  });
  addVariation(THREE, ears, { y0: -0.1, length: 0.2, bend: 0.08, twist: 0.2, seed: 21, key: 'dog-ears' });
  g.add(ears);
  const spots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 8, 6), toyPaint(THREE, { color: '#8a5a34' }), 5);
  [[-0.05, 0.48, 0.22], [0.1, 0.35, -0.25], [-0.25, 0.4, -0.1], [0.05, 0.55, 0.18], [-0.15, 0.3, 0.2]].forEach((p, i) => {
    m.compose(new THREE.Vector3(...p), new THREE.Quaternion(), new THREE.Vector3(1 + (i % 3) * 0.2, 0.7, 1));
    spots.setMatrixAt(i, m);
  });
  g.add(spots);
  g.rotation.y = -0.55;
  return sit(g, { radius: 0.62, restScale: 1.05 });
}

/** Egg: speckled toy egg standing upright. */
export function makeEgg3D(THREE) {
  const g = new THREE.Group();
  g.name = 'egg';
  const r = rng(19);
  const speck = canvasTexture(THREE, 128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#f7f1e2';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = r() > 0.4 ? 'rgba(120, 90, 60, 0.45)' : 'rgba(80, 110, 90, 0.3)';
      ctx.beginPath();
      ctx.arc(r() * w, r() * h, 0.6 + r() * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const prof = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const y = t;
    const x = Math.sin(t * Math.PI) * (0.28 + 0.06 * Math.sin(t * Math.PI));
    prof.push(new THREE.Vector2(Math.max(0.001, x), y * 0.72));
  }
  g.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 24), toyPaint(THREE, { map: speck })));
  // Tiny instanced speck bumps for depth.
  const bumps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.02, 6, 4), new THREE.MeshStandardMaterial({ color: '#8a6a48', roughness: 0.7 }), 12);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 12; i++) {
    const a = r() * Math.PI * 2, h = 0.15 + r() * 0.45, rad = 0.22 * Math.sin((h / 0.72) * Math.PI);
    m.makeTranslation(Math.cos(a) * rad, h, Math.sin(a) * rad);
    bumps.setMatrixAt(i, m);
  }
  g.add(bumps);
  return sit(g, { radius: 0.4, restScale: 1.25 });
}

/** Fish: toy fish with instanced scales and a forked tail. */
export function makeFish3D(THREE) {
  const g = new THREE.Group();
  g.name = 'fish';
  const parts = [];
  const body = new THREE.SphereGeometry(0.28, 18, 12); body.scale(1.7, 0.85, 0.7); body.translate(0, 0.28, 0);
  parts.push({ geo: body, color: '#3aa0c8' });
  const head = new THREE.SphereGeometry(0.18, 14, 10); head.translate(0.38, 0.28, 0);
  parts.push({ geo: head, color: '#4db3d8' });
  const tail = new THREE.ConeGeometry(0.18, 0.28, 10); tail.rotateZ(Math.PI / 2); tail.translate(-0.48, 0.28, 0);
  parts.push({ geo: tail, color: '#2f7fa8' });
  g.add(new THREE.Mesh(mergeColored(THREE, parts), toyPaint(THREE, { vertexColors: true })));
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), new THREE.MeshStandardMaterial({ color: '#1a2030' }));
  eye.position.set(0.48, 0.34, 0.12);
  g.add(eye);
  const scaleGeo = new THREE.CircleGeometry(0.05, 8);
  const scales = new THREE.InstancedMesh(scaleGeo, toyPaint(THREE, { color: '#7fd0ea', side: THREE.DoubleSide }), 14);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let i = 0; i < 14; i++) {
    const row = (i / 7) | 0, col = i % 7;
    const x = -0.2 + col * 0.08, y = 0.22 + row * 0.12, z = 0.18;
    q.setFromEuler(new THREE.Euler(-0.4, 0.2, 0));
    m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
    scales.setMatrixAt(i, m);
  }
  g.add(scales);
  g.rotation.y = -0.4;
  return sit(g, { radius: 0.58, restScale: 1.15 });
}

/** Goat: toy goat with instanced legs and horns. */
export function makeGoat3D(THREE) {
  const g = new THREE.Group();
  g.name = 'goat';
  const parts = [];
  const body = new THREE.SphereGeometry(0.3, 18, 12); body.scale(1.4, 0.9, 0.85); body.translate(0, 0.42, 0);
  parts.push({ geo: body, color: '#f0ebe0' });
  const head = new THREE.SphereGeometry(0.18, 14, 10); head.translate(0.36, 0.58, 0);
  parts.push({ geo: head, color: '#f0ebe0' });
  const beard = new THREE.ConeGeometry(0.06, 0.14, 8); beard.translate(0.42, 0.42, 0);
  parts.push({ geo: beard, color: '#d9d0c0' });
  g.add(new THREE.Mesh(mergeColored(THREE, parts), toyPaint(THREE, { vertexColors: true })));
  const legs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.05, 0.32, 8), toyPaint(THREE, { color: '#e8e0d2' }), 4);
  const m = new THREE.Matrix4();
  [[-0.2, 0.16, 0.14], [-0.2, 0.16, -0.14], [0.16, 0.16, 0.14], [0.16, 0.16, -0.14]].forEach((p, i) => { m.makeTranslation(...p); legs.setMatrixAt(i, m); });
  g.add(legs);
  const hornGeo = new THREE.ConeGeometry(0.035, 0.18, 8);
  const horns = new THREE.InstancedMesh(hornGeo, toyPaint(THREE, { color: '#c4b498' }), 2);
  [[0.32, 0.74, 0.08], [0.32, 0.74, -0.08]].forEach((p, i) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, i ? 0.35 : -0.35));
    m.compose(new THREE.Vector3(...p), q, new THREE.Vector3(1, 1, 1));
    horns.setMatrixAt(i, m);
  });
  addVariation(THREE, horns, { y0: -0.1, length: 0.2, bend: 0.1, twist: 0.15, seed: 44, key: 'goat-horns' });
  g.add(horns);
  g.rotation.y = -0.5;
  return sit(g, { radius: 0.6, restScale: 1.05 });
}

/** Hat: brim + crown, with instanced band studs. */
export function makeHat3D(THREE) {
  const g = new THREE.Group();
  g.name = 'hat';
  const parts = [
    { geo: (() => { const x = new THREE.CylinderGeometry(0.48, 0.5, 0.05, 28); x.translate(0, 0.03, 0); return x; })(), color: '#2f5fb3' },
    { geo: (() => { const x = new THREE.CylinderGeometry(0.28, 0.3, 0.28, 24); x.translate(0, 0.2, 0); return x; })(), color: '#3a6fc4' },
    { geo: (() => { const x = new THREE.TorusGeometry(0.29, 0.035, 8, 24); x.rotateX(Math.PI / 2); x.translate(0, 0.1, 0); return x; })(), color: '#d8432e' },
  ];
  g.add(new THREE.Mesh(mergeColored(THREE, parts), toyPaint(THREE, { vertexColors: true })));
  const studs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 8, 6), toyPaint(THREE, { color: '#f2b33d' }), 8);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    m.makeTranslation(Math.cos(a) * 0.29, 0.1, Math.sin(a) * 0.29);
    studs.setMatrixAt(i, m);
  }
  g.add(studs);
  g.rotation.y = 0.3;
  return sit(g, { radius: 0.55, restScale: 1.15 });
}

/** Jam: glass jar with jam fill and instanced fruit bits. */
export function makeJam3D(THREE) {
  const g = new THREE.Group();
  g.name = 'jam';
  const jar = [[0.22, 0], [0.24, 0.02], [0.26, 0.45], [0.22, 0.55], [0.2, 0.58], [0.18, 0.5], [0.22, 0.1], [0, 0.08]].map(([x, y]) => new THREE.Vector2(x, y));
  const parts = [
    { geo: new THREE.LatheGeometry(jar.slice(0, 5), 28), color: '#e8f2f8' },
    { geo: new THREE.CylinderGeometry(0.2, 0.2, 0.38, 20), color: '#c92f4a' },
  ];
  parts[1].geo.translate(0, 0.22, 0);
  const lid = new THREE.CylinderGeometry(0.23, 0.23, 0.08, 20); lid.translate(0, 0.6, 0);
  parts.push({ geo: lid, color: '#d8432e' });
  g.add(new THREE.Mesh(mergeColored(THREE, parts), toyPaint(THREE, { vertexColors: true, side: THREE.DoubleSide })));
  const bits = new THREE.InstancedMesh(new THREE.SphereGeometry(0.04, 8, 6), toyPaint(THREE, { color: '#f2b33d' }), 7);
  const m = new THREE.Matrix4(), r = rng(33);
  for (let i = 0; i < 7; i++) {
    m.compose(new THREE.Vector3((r() - 0.5) * 0.28, 0.12 + r() * 0.3, (r() - 0.5) * 0.28), new THREE.Quaternion(), new THREE.Vector3(0.8 + r() * 0.5, 0.6 + r() * 0.4, 0.8));
    bits.setMatrixAt(i, m);
  }
  g.add(bits);
  return sit(g, { radius: 0.42, restScale: 1.2 });
}

/** Kite: diamond sail with instanced bow ties on the tail. */
export function makeKite3D(THREE) {
  const g = new THREE.Group();
  g.name = 'kite';
  const tri = (pts, color) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    geo.computeVertexNormals();
    return { geo, color };
  };
  const mesh = new THREE.Mesh(mergeColored(THREE, [
    tri([0, 0.7, 0, 0.35, 0.35, 0, 0, 0.35, 0.02], '#d8432e'),
    tri([0, 0.7, 0, 0, 0.35, 0.02, -0.35, 0.35, 0], '#2f5fb3'),
    tri([0, 0, 0, 0.35, 0.35, 0, 0, 0.35, 0.02], '#f2b33d'),
    tri([0, 0, 0, 0, 0.35, 0.02, -0.35, 0.35, 0], '#fff4e2'),
  ]), toyPaint(THREE, { vertexColors: true, side: THREE.DoubleSide }));
  mesh.position.y = 0.15;
  g.add(mesh);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.75, 6), new THREE.MeshStandardMaterial({ map: woodTexture({ seed: 5 }), roughness: 0.6 }));
  stick.position.set(0, 0.5, -0.02);
  g.add(stick);
  const bow = new THREE.ConeGeometry(0.06, 0.1, 4);
  const bows = new THREE.InstancedMesh(bow, toyPaint(THREE, { color: '#d8432e' }), 5);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let i = 0; i < 5; i++) {
    q.setFromEuler(new THREE.Euler(0, 0, (i % 2 ? 1 : -1) * 0.6));
    m.compose(new THREE.Vector3((i % 2 ? 0.08 : -0.08), -0.05 - i * 0.1, 0), q, new THREE.Vector3(1, 1, 0.4));
    bows.setMatrixAt(i, m);
    bows.setColorAt(i, new THREE.Color(i % 2 ? '#2f5fb3' : '#d8432e'));
  }
  g.add(bows);
  g.rotation.z = -0.15;
  g.rotation.y = -0.25;
  return sit(g, { radius: 0.55, restScale: 1.15, lowest: 0 });
}

/** Leaf: single green leaf with instanced vein ticks. */
export function makeLeaf3D(THREE) {
  const g = new THREE.Group();
  g.name = 'leaf';
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.15, 0.25, 0.4, 0.45, 0.55, 0.15);
  shape.bezierCurveTo(0.4, -0.05, 0.15, -0.15, 0, 0);
  const leaf = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 12 }), toyPaint(THREE, { color: '#3f8a3a' }));
  leaf.rotation.x = -0.9;
  leaf.position.set(-0.2, 0.12, 0);
  g.add(leaf);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.35, 8), new THREE.MeshStandardMaterial({ map: woodTexture({ base: '#8a5a34', dark: '#5c3a22', light: '#a7774a', seed: 8 }), roughness: 0.7 }));
  stem.rotation.z = 1.1;
  stem.position.set(-0.05, 0.08, 0.02);
  g.add(stem);
  const veins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.012, 0.012), new THREE.MeshStandardMaterial({ color: '#2f6a2c' }), 6);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let i = 0; i < 6; i++) {
    q.setFromEuler(new THREE.Euler(-0.9, 0, (i - 2.5) * 0.18));
    m.compose(new THREE.Vector3(-0.02 + i * 0.07, 0.14 + i * 0.02, 0.05), q, new THREE.Vector3(1, 1, 1));
    veins.setMatrixAt(i, m);
  }
  g.add(veins);
  return sit(g, { radius: 0.5, restScale: 1.2 });
}

/** Moon: pale face toward the child, with instanced crater bowls. */
export function makeMoon3D(THREE) {
  const g = new THREE.Group();
  g.name = 'moon';
  const disc = new THREE.Mesh(new THREE.SphereGeometry(0.42, 28, 20), toyPaint(THREE, { color: '#f5e7b8', emissive: '#c9a84a', emissiveIntensity: 0.14 }));
  disc.scale.set(1, 1, 0.72);
  disc.position.y = 0.42;
  g.add(disc);
  const craterGeo = new THREE.CircleGeometry(1, 16);
  const craters = new THREE.InstancedMesh(craterGeo, new THREE.MeshStandardMaterial({ color: '#d9c894', roughness: 0.9, side: THREE.DoubleSide }), 7);
  const m = new THREE.Matrix4(), places = [
    [-0.16, 0.5, 0.28, 0.1], [0.18, 0.55, 0.26, 0.08], [0.02, 0.32, 0.3, 0.12],
    [-0.22, 0.3, 0.24, 0.06], [0.22, 0.38, 0.25, 0.07], [-0.05, 0.62, 0.22, 0.05], [0.1, 0.22, 0.27, 0.09],
  ];
  places.forEach(([x, y, z, s], i) => {
    m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s));
    craters.setMatrixAt(i, m);
  });
  g.add(craters);
  // Soft glow halo so it reads as a night toy, not a blank ball.
  const halo = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24), new THREE.MeshBasicMaterial({ color: '#fff6d0', transparent: true, opacity: 0.22, depthWrite: false }));
  halo.position.set(0, 0.42, -0.05);
  halo.userData.noShadow = true;
  g.add(halo);
  return sit(g, { radius: 0.5, restScale: 1.2 });
}

/** Octopus: bulb head + eight instanced tentacles. */
export function makeOctopus3D(THREE) {
  const g = new THREE.Group();
  g.name = 'octopus';
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 14), toyPaint(THREE, { color: '#d96b4a' }));
  head.scale.set(1, 1.15, 1);
  head.position.y = 0.45;
  g.add(head);
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#1a2030' });
  for (const z of [0.14, -0.14]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), eyeMat);
    e.position.set(0.22, 0.5, z);
    g.add(e);
  }
  const tent = new THREE.CylinderGeometry(0.045, 0.02, 0.55, 8, 5);
  tent.translate(0, -0.28, 0);
  const arms = new THREE.InstancedMesh(tent, toyPaint(THREE, { color: '#c45c3e' }), 8);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    q.setFromEuler(new THREE.Euler(0.55, a, 0.15 * ((i % 2) * 2 - 1), 'YXZ'));
    m.compose(new THREE.Vector3(Math.cos(a) * 0.18, 0.32, Math.sin(a) * 0.18), q, new THREE.Vector3(1, 1, 1));
    arms.setMatrixAt(i, m);
  }
  addVariation(THREE, arms, { y0: -0.55, length: 0.55, bend: 0.18, twist: 0.4, seed: 61, key: 'tentacles' });
  g.add(arms);
  return sit(g, { radius: 0.58, restScale: 1.05 });
}

/** Quilt: folded blanket of instanced colored patches. */
export function makeQuilt3D(THREE) {
  const g = new THREE.Group();
  g.name = 'quilt';
  const colors = ['#d8432e', '#2f5fb3', '#f2b33d', '#fff4e2', '#3f8a3a', '#c45c3e', '#7fd0ea', '#e8c56b'];
  const patch = new THREE.BoxGeometry(0.18, 0.03, 0.18);
  const mesh = new THREE.InstancedMesh(patch, toyPaint(THREE), 16);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < 16; i++) {
    const x = (i % 4) - 1.5, z = ((i / 4) | 0) - 1.5;
    m.makeTranslation(x * 0.19, 0.04 + ((i + z) % 3) * 0.008, z * 0.19);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.set(colors[i % colors.length]));
  }
  addVariation(THREE, mesh, { y0: -0.02, length: 0.06, bend: 0.04, twist: 0.1, seed: 70, key: 'quilt' });
  g.add(mesh);
  g.rotation.y = -0.35;
  return sit(g, { radius: 0.55, restScale: 1.15, shadow: { w: 0.9, d: 0.9, z: 0, opacity: 0.4 } });
}

/** Ring: gold band with instanced gem studs. */
export function makeRing3D(THREE) {
  const g = new THREE.Group();
  g.name = 'ring';
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 12, 36), toyPaint(THREE, { color: '#e6c35c', metalness: 0.35, roughness: 0.28 }));
  band.rotation.x = Math.PI / 2.4;
  band.position.y = 0.28;
  g.add(band);
  const gems = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.05, 0), toyPaint(THREE, { color: '#3d7ad6', roughness: 0.2 }), 5);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let i = 0; i < 5; i++) {
    const a = -0.6 + i * 0.3;
    q.setFromEuler(new THREE.Euler(0.4, a, 0));
    m.compose(new THREE.Vector3(Math.sin(a) * 0.28, 0.42, Math.cos(a) * 0.28), q, new THREE.Vector3(1, 1.2, 1));
    gems.setMatrixAt(i, m);
    gems.setColorAt(i, new THREE.Color(['#3d7ad6', '#d8432e', '#3f8a3a', '#f2b33d', '#7fd0ea'][i]));
  }
  g.add(gems);
  return sit(g, { radius: 0.45, restScale: 1.25 });
}

/** Umbrella: canopy segments instanced + pole. */
export function makeUmbrella3D(THREE) {
  const g = new THREE.Group();
  g.name = 'umbrella';
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.85, 8), new THREE.MeshStandardMaterial({ map: woodTexture({ base: '#8a5a34', dark: '#5c3a22', light: '#a7774a', seed: 12 }), roughness: 0.6 }));
  pole.position.y = 0.42;
  g.add(pole);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 8, 16, Math.PI), toyPaint(THREE, { color: '#8a5a34' }));
  hook.position.set(0.08, 0.02, 0);
  hook.rotation.z = Math.PI / 2;
  g.add(hook);
  const seg = new THREE.SphereGeometry(0.42, 10, 8, 0, Math.PI / 4, 0, Math.PI / 2);
  const canopy = new THREE.InstancedMesh(seg, toyPaint(THREE), 8);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), colors = ['#d8432e', '#fff4e2'];
  for (let i = 0; i < 8; i++) {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (i / 8) * Math.PI * 2);
    m.compose(new THREE.Vector3(0, 0.72, 0), q, new THREE.Vector3(1, 0.55, 1));
    canopy.setMatrixAt(i, m);
    canopy.setColorAt(i, new THREE.Color(colors[i % 2]));
  }
  g.add(canopy);
  return sit(g, { radius: 0.55, restScale: 1.05, lowest: 0 });
}

/** Van: boxy toy van with instanced windows/wheels. */
export function makeVan3D(THREE) {
  const g = new THREE.Group();
  g.name = 'van';
  const parts = [
    { geo: (() => { const x = new THREE.BoxGeometry(0.85, 0.38, 0.48); x.translate(0, 0.32, 0); return x; })(), color: '#3aa0c8' },
    { geo: (() => { const x = new THREE.BoxGeometry(0.4, 0.28, 0.46); x.translate(0.2, 0.55, 0); return x; })(), color: '#4db3d8' },
  ];
  g.add(new THREE.Mesh(mergeColored(THREE, parts), toyPaint(THREE, { vertexColors: true })));
  const wheels = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 14), toyPaint(THREE, { color: '#2a2418' }), 4);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2));
  [[-0.28, 0.1, 0.26], [-0.28, 0.1, -0.26], [0.28, 0.1, 0.26], [0.28, 0.1, -0.26]].forEach((p, i) => {
    m.compose(new THREE.Vector3(...p), q, new THREE.Vector3(1, 1, 1));
    wheels.setMatrixAt(i, m);
  });
  g.add(wheels);
  const wins = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.12), new THREE.MeshStandardMaterial({ color: '#cfe8f6', roughness: 0.3, side: THREE.DoubleSide }), 3);
  [[0.2, 0.55, 0.241], [0.2, 0.55, -0.241], [-0.2, 0.38, 0.241]].forEach((p, i) => {
    const qq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, i === 1 ? Math.PI : 0, 0));
    m.compose(new THREE.Vector3(...p), qq, new THREE.Vector3(1, 1, 1));
    wins.setMatrixAt(i, m);
  });
  g.add(wins);
  g.rotation.y = -0.55;
  return sit(g, { radius: 0.6, restScale: 1.05 });
}

/** Web: radial + ring strands as one InstancedMesh — thicker silk, tipped toward the child. */
export function makeWeb3D(THREE) {
  const g = new THREE.Group();
  g.name = 'web';
  const strand = new THREE.BoxGeometry(1, 0.022, 0.022);
  const places = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    places.push({ pos: [Math.cos(a) * 0.3, 0.45, Math.sin(a) * 0.3], yaw: a, len: 0.6, tilt: 0.05 });
  }
  for (const R of [0.16, 0.3, 0.44, 0.56]) {
    const n = 18;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      const mx = (Math.cos(a0) + Math.cos(a1)) * 0.5 * R, mz = (Math.sin(a0) + Math.sin(a1)) * 0.5 * R;
      const chord = 2 * R * Math.sin(Math.PI / n);
      places.push({ pos: [mx, 0.45, mz], yaw: (a0 + a1) / 2 + Math.PI / 2, len: chord, tilt: 0 });
    }
  }
  const mesh = new THREE.InstancedMesh(strand, toyPaint(THREE, { color: '#f4f8fc', roughness: 0.35, clearcoat: 0.6 }), places.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  places.forEach((p, i) => {
    q.setFromEuler(new THREE.Euler(p.tilt, -p.yaw, 0, 'YXZ'));
    m.compose(new THREE.Vector3(...p.pos), q, new THREE.Vector3(p.len, 1, 1));
    mesh.setMatrixAt(i, m);
  });
  g.add(mesh);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), toyPaint(THREE, { color: '#2a2418' }));
  hub.position.y = 0.45;
  g.add(hub);
  // Tiny spider so the web reads as “web”, not a faint lace disc.
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), toyPaint(THREE, { color: '#3a3030' }));
  body.position.set(0.08, 0.5, 0.12);
  g.add(body);
  g.rotation.x = -0.55;
  return sit(g, { radius: 0.58, restScale: 1.2 });
}

/** Xylophone: instanced rainbow bars on a wooden frame. */
export function makeXylophone3D(THREE) {
  const g = new THREE.Group();
  g.name = 'xylophone';
  // slightly larger toy so it reads at mobile widths
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.4), new THREE.MeshStandardMaterial({ map: woodTexture({ base: '#cdaa7e', dark: '#a88455', light: '#e8d0a8', seed: 17 }), roughness: 0.55 }));
  frame.position.y = 0.06;
  g.add(frame);
  const colors = ['#d8432e', '#ee8a2c', '#f2b33d', '#3f8a3a', '#2f5fb3', '#6b4ea3', '#c45c3e', '#3aa0c8'];
  const bar = new THREE.BoxGeometry(1, 0.06, 0.1);
  const bars = new THREE.InstancedMesh(bar, toyPaint(THREE), 8);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < 8; i++) {
    const len = 0.7 - i * 0.05;
    m.compose(new THREE.Vector3(0, 0.14, -0.14 + i * 0.045), new THREE.Quaternion(), new THREE.Vector3(len, 1, 1));
    bars.setMatrixAt(i, m);
    bars.setColorAt(i, c.set(colors[i]));
  }
  addVariation(THREE, bars, { y0: -0.03, length: 0.06, bend: 0.01, twist: 0.02, seed: 81, key: 'xylo' });
  g.add(bars);
  const mallet = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.35, 8), new THREE.MeshStandardMaterial({ map: woodTexture({ seed: 3 }), roughness: 0.6 }));
  mallet.rotation.z = 0.9;
  mallet.position.set(0.45, 0.28, 0.2);
  g.add(mallet);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), toyPaint(THREE, { color: '#d8432e' }));
  tip.position.set(0.58, 0.4, 0.2);
  g.add(tip);
  g.rotation.y = -0.4;
  return sit(g, { radius: 0.65, restScale: 1.25 });
}

/** Yarn: wound ball with instanced strand loops. */
export function makeYarn3D(THREE) {
  const g = new THREE.Group();
  g.name = 'yarn';
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 14), toyPaint(THREE, { color: '#d8432e' }));
  core.position.y = 0.36;
  g.add(core);
  const loop = new THREE.TorusGeometry(0.34, 0.035, 8, 24);
  const strands = new THREE.InstancedMesh(loop, toyPaint(THREE, { color: '#c92f4a' }), 10);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), r = rng(90);
  for (let i = 0; i < 10; i++) {
    q.setFromEuler(new THREE.Euler(r() * Math.PI, r() * Math.PI, r() * Math.PI));
    m.compose(new THREE.Vector3(0, 0.36, 0), q, new THREE.Vector3(0.85 + r() * 0.25, 0.85 + r() * 0.25, 0.85));
    strands.setMatrixAt(i, m);
    strands.setColorAt(i, new THREE.Color(r() > 0.5 ? '#d8432e' : '#ee6a5a'));
  }
  addVariation(THREE, strands, { y0: -0.4, length: 0.8, bend: 0.05, twist: 0.3, seed: 91, key: 'yarn' });
  g.add(strands);
  return sit(g, { radius: 0.48, restScale: 1.2 });
}

/** Zip: zipper track with instanced teeth + slider. */
export function makeZip3D(THREE) {
  const g = new THREE.Group();
  g.name = 'zip';
  const tape = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.85), toyPaint(THREE, { color: '#2f5fb3' }));
  tape.position.y = 0.06;
  g.add(tape);
  const tooth = new THREE.BoxGeometry(0.07, 0.045, 0.04);
  const teeth = new THREE.InstancedMesh(tooth, toyPaint(THREE, { color: '#e6c35c', metalness: 0.25, roughness: 0.3 }), 18);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 18; i++) {
    const side = i % 2 ? 0.04 : -0.04;
    m.makeTranslation(side, 0.09, -0.34 + ((i / 2) | 0) * 0.08);
    teeth.setMatrixAt(i, m);
  }
  g.add(teeth);
  const slider = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.16), toyPaint(THREE, { color: '#c0c8d0', metalness: 0.3, roughness: 0.35 }));
  slider.position.set(0, 0.14, 0.05);
  g.add(slider);
  const pull = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 8, 16), toyPaint(THREE, { color: '#e6c35c' }));
  pull.position.set(0, 0.2, 0.14);
  g.add(pull);
  g.rotation.y = -0.35;
  return sit(g, { radius: 0.55, restScale: 1.35 });
}

export const RECIPES_AZ_3D = {
  ball: makeBallToy3D,
  cup: makeCupToy3D,
  dog: makeDog3D,
  egg: makeEgg3D,
  fish: makeFish3D,
  goat: makeGoat3D,
  hat: makeHat3D,
  jam: makeJam3D,
  kite: makeKite3D,
  leaf: makeLeaf3D,
  moon: makeMoon3D,
  octopus: makeOctopus3D,
  quilt: makeQuilt3D,
  ring: makeRing3D,
  umbrella: makeUmbrella3D,
  van: makeVan3D,
  web: makeWeb3D,
  xylophone: makeXylophone3D,
  yarn: makeYarn3D,
  zip: makeZip3D,
};

// ---- 2D fallbacks ----
function ball2D(ctx) {
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 0.9, (i / 8) * Math.PI * 2, ((i + 1) / 8) * Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? '#fff4e2' : '#3d7ad6';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.92, 0.08, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#e8c56b';
  ctx.fill();
}
function cup2D(ctx) {
  ctx.beginPath();
  ctx.arc(0.65, 0, 0.35, -1.1, 1.1);
  ctx.strokeStyle = '#edd8b4';
  ctx.lineWidth = 0.14;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-0.5, 0.7); ctx.lineTo(-0.38, -0.65); ctx.lineTo(0.38, -0.65); ctx.lineTo(0.5, 0.7);
  ctx.closePath();
  ctx.fillStyle = '#f3e4c8';
  ctx.fill();
  ctx.fillStyle = '#c45c3e';
  ctx.fillRect(-0.48, -0.05, 0.96, 0.12);
}
function dog2D(ctx) {
  ctx.fillStyle = '#e8d2a8';
  ctx.beginPath(); ctx.ellipse(0, 0.05, 0.55, 0.35, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(0.45, -0.15, 0.28, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a5a34';
  ctx.beginPath(); ctx.ellipse(0.35, -0.35, 0.1, 0.18, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2a2418';
  ctx.beginPath(); ctx.arc(0.62, -0.12, 0.06, 0, Math.PI * 2); ctx.fill();
}
function egg2D(ctx) {
  ctx.fillStyle = '#f7f1e2';
  ctx.beginPath(); ctx.ellipse(0, 0, 0.45, 0.65, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(120,90,60,0.45)';
  for (const [x, y] of [[-0.1, -0.2], [0.15, 0.1], [-0.15, 0.25], [0.05, -0.35]]) {
    ctx.beginPath(); ctx.arc(x, y, 0.04, 0, Math.PI * 2); ctx.fill();
  }
}
function fish2D(ctx) {
  ctx.fillStyle = '#3aa0c8';
  ctx.beginPath(); ctx.ellipse(0.1, 0, 0.55, 0.32, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-0.45, 0); ctx.lineTo(-0.85, -0.28); ctx.lineTo(-0.85, 0.28); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1a2030';
  ctx.beginPath(); ctx.arc(0.45, -0.08, 0.06, 0, Math.PI * 2); ctx.fill();
}
function goat2D(ctx) {
  ctx.fillStyle = '#f0ebe0';
  ctx.beginPath(); ctx.ellipse(0, 0.05, 0.5, 0.32, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(0.4, -0.15, 0.24, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c4b498';
  ctx.lineWidth = 0.08;
  ctx.beginPath(); ctx.moveTo(0.35, -0.35); ctx.lineTo(0.28, -0.55); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0.45, -0.35); ctx.lineTo(0.52, -0.55); ctx.stroke();
}
function hat2D(ctx) {
  ctx.fillStyle = '#2f5fb3';
  ctx.beginPath(); ctx.ellipse(0, 0.35, 0.7, 0.12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(-0.35, -0.25, 0.7, 0.55);
  ctx.fillStyle = '#d8432e';
  ctx.fillRect(-0.38, 0.15, 0.76, 0.1);
}
function jam2D(ctx) {
  ctx.fillStyle = '#c92f4a';
  ctx.fillRect(-0.35, -0.2, 0.7, 0.7);
  ctx.fillStyle = '#d8432e';
  ctx.fillRect(-0.4, -0.45, 0.8, 0.2);
  ctx.strokeStyle = '#e8f2f8';
  ctx.lineWidth = 0.06;
  ctx.strokeRect(-0.38, -0.22, 0.76, 0.75);
}
function kite2D(ctx) {
  ctx.fillStyle = '#d8432e';
  ctx.beginPath(); ctx.moveTo(0, -0.7); ctx.lineTo(0.45, 0); ctx.lineTo(0, 0.7); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2f5fb3';
  ctx.beginPath(); ctx.moveTo(0, -0.7); ctx.lineTo(-0.45, 0); ctx.lineTo(0, 0.7); ctx.closePath(); ctx.fill();
}
function leaf2D(ctx) {
  ctx.fillStyle = '#3f8a3a';
  ctx.beginPath();
  ctx.moveTo(-0.5, 0.3);
  ctx.quadraticCurveTo(0.1, -0.7, 0.7, -0.1);
  ctx.quadraticCurveTo(0.1, 0.2, -0.5, 0.3);
  ctx.fill();
}
function moon2D(ctx) {
  ctx.fillStyle = '#f5e7b8';
  ctx.beginPath(); ctx.arc(0, 0, 0.7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e2d2a0';
  for (const [x, y, r] of [[-0.2, -0.15, 0.12], [0.25, 0.1, 0.08], [0.05, -0.35, 0.06]]) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
}
function octopus2D(ctx) {
  ctx.fillStyle = '#d96b4a';
  ctx.beginPath(); ctx.arc(0, -0.15, 0.45, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 0.2, 0.1);
    ctx.quadraticCurveTo(Math.cos(a) * 0.5, 0.45, Math.cos(a) * 0.55, 0.7);
    ctx.lineWidth = 0.1;
    ctx.strokeStyle = '#c45c3e';
    ctx.stroke();
  }
}
function quilt2D(ctx) {
  const cols = ['#d8432e', '#2f5fb3', '#f2b33d', '#fff4e2'];
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = cols[i % 4];
    ctx.fillRect(-0.7 + (i % 4) * 0.35, -0.7 + ((i / 4) | 0) * 0.35, 0.33, 0.33);
  }
}
function ring2D(ctx) {
  ctx.strokeStyle = '#e6c35c';
  ctx.lineWidth = 0.14;
  ctx.beginPath(); ctx.arc(0, 0.1, 0.45, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#3d7ad6';
  ctx.beginPath(); ctx.arc(0, -0.25, 0.12, 0, Math.PI * 2); ctx.fill();
}
function umbrella2D(ctx) {
  ctx.fillStyle = '#d8432e';
  ctx.beginPath(); ctx.arc(0, -0.1, 0.7, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = '#8a5a34';
  ctx.lineWidth = 0.08;
  ctx.beginPath(); ctx.moveTo(0, -0.1); ctx.lineTo(0, 0.7); ctx.stroke();
}
function van2D(ctx) {
  ctx.fillStyle = '#3aa0c8';
  ctx.fillRect(-0.7, -0.1, 1.3, 0.55);
  ctx.fillRect(-0.1, -0.45, 0.7, 0.4);
  ctx.fillStyle = '#2a2418';
  ctx.beginPath(); ctx.arc(-0.35, 0.45, 0.15, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(0.4, 0.45, 0.15, 0, Math.PI * 2); ctx.fill();
}
function web2D(ctx) {
  ctx.strokeStyle = '#cfe3f1';
  ctx.lineWidth = 0.04;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 0.85, Math.sin(a) * 0.85); ctx.stroke();
  }
  for (const R of [0.3, 0.55, 0.8]) {
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();
  }
}
function xylophone2D(ctx) {
  const cols = ['#d8432e', '#ee8a2c', '#f2b33d', '#3f8a3a', '#2f5fb3', '#6b4ea3'];
  cols.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(-0.7 + i * 0.05, -0.55 + i * 0.08, 1.2 - i * 0.1, 0.12);
  });
}
function yarn2D(ctx) {
  ctx.fillStyle = '#d8432e';
  ctx.beginPath(); ctx.arc(0, 0, 0.7, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ee6a5a';
  ctx.lineWidth = 0.08;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath(); ctx.ellipse(0, 0, 0.65, 0.25 + i * 0.05, i * 0.5, 0, Math.PI * 2); ctx.stroke();
  }
}
function zip2D(ctx) {
  ctx.fillStyle = '#2f5fb3';
  ctx.fillRect(-0.2, -0.7, 0.4, 1.4);
  ctx.fillStyle = '#e6c35c';
  for (let i = 0; i < 10; i++) ctx.fillRect(-0.12, -0.6 + i * 0.12, 0.24, 0.06);
  ctx.fillStyle = '#c0c8d0';
  ctx.fillRect(-0.18, -0.05, 0.36, 0.25);
}

export const RECIPES_AZ_2D = {
  ball: ball2D, cup: cup2D, dog: dog2D, egg: egg2D, fish: fish2D, goat: goat2D, hat: hat2D, jam: jam2D,
  kite: kite2D, leaf: leaf2D, moon: moon2D, octopus: octopus2D, quilt: quilt2D, ring: ring2D,
  umbrella: umbrella2D, van: van2D, web: web2D, xylophone: xylophone2D, yarn: yarn2D, zip: zip2D,
};
