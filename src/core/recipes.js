import { woodTexture } from './look.js';
import { addVariation } from './instancing.js';
import { RECIPES_AZ_3D, RECIPES_AZ_2D } from './recipes-az.js';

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

// ---- Woven twigs: ~420 instances of 4 template shapes in ONE draw call ----
// Geometry is one low-poly twig (5 segments x 4 sides = 40 triangles) along x in [-0.5, 0.5].
// Per instance: matrix (position + rotation only, no scale), tint (instanceColor),
// aDims (length, thickness), aBend (bend y, bend z, twist, template id). The vertex shader
// picks the template's kink profile, adds the instance's own bend and twist, and tapers the tip.
const TWIG_SEGS = 5, TWIG_SIDES = 4;
// 4 templates x 6 control offsets (y, z) along the twig, in units of twig length.
const TWIG_TEMPLATES = [
  [0, 0, 0.01, 0, 0.015, 0.005, 0.01, 0.01, 0.004, 0.005, 0, 0], // nearly straight
  [0, 0, 0.03, 0, 0.05, 0, 0.05, 0, 0.03, 0, 0, 0], // gentle arc
  [0, 0, 0.03, 0.01, 0.0, 0.02, -0.03, 0.0, -0.02, -0.01, 0.01, 0], // S curve
  [0, 0, 0.0, 0.0, 0.05, 0.0, 0.05, 0.02, 0.07, 0.03, 0.12, 0.03], // kinked, bent end
];
function twigGeometry(THREE) {
  const pos = [], nor = [], uv = [], idx = [];
  for (let i = 0; i <= TWIG_SEGS; i++) {
    const x = i / TWIG_SEGS - 0.5;
    for (let k = 0; k <= TWIG_SIDES; k++) {
      const a = (k / TWIG_SIDES) * Math.PI * 2 + 0.4;
      pos.push(x, Math.cos(a), Math.sin(a));
      nor.push(0, Math.cos(a), Math.sin(a));
      uv.push(i / TWIG_SEGS, k / TWIG_SIDES);
    }
  }
  const row = TWIG_SIDES + 1;
  for (let i = 0; i < TWIG_SEGS; i++) {
    for (let k = 0; k < TWIG_SIDES; k++) {
      const a = i * row + k, b = a + row;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  // The shader stretches the unit twig, so bounds are set for the largest twig (length <= 0.6).
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.36);
  g.boundingBox = new THREE.Box3(new THREE.Vector3(-0.32, -0.025, -0.025), new THREE.Vector3(0.32, 0.025, 0.025));
  return g;
}

const TWIG_VERTEX = /* glsl */ `
attribute vec2 aDims;
attribute vec4 aBend;
uniform vec2 uTpl[24];
vec2 twigTpl(float id, float u) {
  float f = clamp(u, 0.0, 1.0) * 5.0;
  int i0 = int(min(floor(f), 4.0));
  int base = int(id + 0.5) * 6;
  return mix(uTpl[base + i0], uTpl[base + i0 + 1], f - float(i0));
}
`;
const TWIG_BEGIN = /* glsl */ `
float tu = position.x + 0.5;
float tw = aBend.z * (tu - 0.5);
mat2 trot = mat2(cos(tw), sin(tw), -sin(tw), cos(tw));
float thick = aDims.y * mix(1.0, 0.55, tu);
vec2 ring = trot * (position.yz * thick);
vec2 bend = (aBend.xy * 4.0 * tu * (1.0 - tu) + trot * twigTpl(aBend.w, tu)) * aDims.x;
vec3 transformed = vec3(position.x * aDims.x, ring + bend);
`;
const TWIG_NORMAL = /* glsl */ `
float tu_n = position.x + 0.5;
float tw_n = aBend.z * (tu_n - 0.5);
vec3 objectNormal = vec3(0.0, mat2(cos(tw_n), sin(tw_n), -sin(tw_n), cos(tw_n)) * normal.yz);
#ifdef USE_TANGENT
vec3 objectTangent = vec3(tangent.xyz);
#endif
`;

function twigMaterial(THREE, map) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.88, metalness: 0, envMapIntensity: 0.6 });
  const tpl = TWIG_TEMPLATES.flatMap((t) => [0, 1, 2, 3, 4, 5].map((i) => new THREE.Vector2(t[i * 2], t[i * 2 + 1])));
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTpl = { value: tpl };
    sh.vertexShader = TWIG_VERTEX + sh.vertexShader
      .replace('#include <begin_vertex>', TWIG_BEGIN)
      .replace('#include <beginnormal_vertex>', TWIG_NORMAL);
  };
  m.customProgramCacheKey = () => 'twig-weave-v1';
  return m;
}

function makeTwigWeave(THREE, r, BROWNS, STRAW) {
  const bark = canvasTexture(THREE, 128, 32, (ctx, w, h) => {
    ctx.fillStyle = '#f2e2c8'; // light, so the per-instance tint carries the colour
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 140; i++) {
      ctx.strokeStyle = r() > 0.5 ? 'rgba(70, 40, 20, 0.35)' : 'rgba(255, 235, 200, 0.3)';
      ctx.lineWidth = 0.6 + r();
      const y = r() * h, x = r() * w;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 6 + r() * 20, y + (r() - 0.5) * 2); ctx.stroke();
    }
    for (let i = 0; i < 6; i++) { // little nodes
      ctx.fillStyle = 'rgba(60, 35, 18, 0.45)';
      ctx.beginPath(); ctx.ellipse(r() * w, r() * h, 2, 3, 0, 0, Math.PI * 2); ctx.fill();
    }
  });
  bark.wrapS = bark.wrapT = THREE.RepeatWrapping;
  const list = [];
  const radiusAt = (y) => (y < 0.12 ? 0.3 + (y / 0.12) * 0.15 : 0.45 + (y - 0.12) * 0.05); // just outside the cup wall
  const add = (pos, dir, side, len, thick, tint, bendIn) => list.push({ pos, dir, side, len, thick, tint, bendIn });
  // Sides: crossing diagonal layers make the weave (alternating +/- slant).
  const LAYERS = 7;
  for (let L = 0; L < LAYERS; L++) {
    const y = 0.035 + (L / (LAYERS - 1)) * 0.29;
    const R = radiusAt(y);
    const n = Math.round(24 + R * 34);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + L * 0.37 + (r() - 0.5) * 0.25;
      const slant = ((k + L) % 2 ? 1 : -1) * (0.25 + r() * 0.3);
      add(new THREE.Vector3(Math.cos(a) * R, y + (r() - 0.5) * 0.03, Math.sin(a) * R), a, slant, 0.2 + r() * 0.22, 0.011 + r() * 0.008, r() < 0.12 ? STRAW : BROWNS, R);
    }
  }
  // Rim: thicker, flatter twigs piled round the top edge.
  const RIM = ['#b0804e', '#c39a6b', '#a7774a', '#d0aa7a', '#bb8c5a'];
  for (let k = 0; k < 48; k++) {
    const a = r() * Math.PI * 2;
    const R = 0.44 + r() * 0.04;
    add(new THREE.Vector3(Math.cos(a) * R, 0.31 + r() * 0.05, Math.sin(a) * R), a, (r() - 0.5) * 0.2, 0.24 + r() * 0.14, 0.014 + r() * 0.008, RIM, R);
  }
  // Base: a few across the bottom.
  for (let k = 0; k < 14; k++) {
    const a = r() * Math.PI * 2, d = r() * 0.22;
    add(new THREE.Vector3(Math.cos(a) * d, 0.012, Math.sin(a) * d), r() * Math.PI * 2, 0, 0.3 + r() * 0.2, 0.012, BROWNS, 0);
  }
  // Loose straws and sticks poking out of the rim.
  const pokes = [];
  for (let k = 0; k < 10; k++) {
    const a = r() * Math.PI * 2;
    pokes.push({ a, up: 0.05 + r() * 0.25, side: (r() - 0.5) * 0.8, len: 0.12 + r() * 0.1, straw: k % 3 !== 0, y: 0.26 + r() * 0.1 });
  }

  const count = list.length + pokes.length;
  const mesh = new THREE.InstancedMesh(twigGeometry(THREE), twigMaterial(THREE, bark), count);
  const dims = new Float32Array(count * 2), bend = new Float32Array(count * 4);
  const m = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), c = new THREE.Color();
  const UP = new THREE.Vector3(0, 1, 0);
  const setOne = (i, pos, x, len, thick, tint, sagIn) => {
    X.copy(x).normalize();
    Z.set(pos.x, 0, pos.z); // outward, perpendicular to the twig
    if (Z.lengthSq() < 1e-6) Z.set(0, 1, 0);
    Z.addScaledVector(X, -Z.dot(X)).normalize();
    Y.crossVectors(Z, X).normalize();
    m.makeBasis(X, Y, Z).setPosition(pos);
    mesh.setMatrixAt(i, m);
    c.set(tint[Math.floor(r() * tint.length)]).offsetHSL((r() - 0.5) * 0.02, (r() - 0.5) * 0.08, (r() - 0.5) * 0.08);
    mesh.setColorAt(i, c);
    dims[i * 2] = len;
    dims[i * 2 + 1] = thick;
    // Own small random bend and twist, plus a bend toward the cup's centre so twigs hug it.
    bend[i * 4] = (r() - 0.5) * 0.12;
    bend[i * 4 + 1] = -sagIn + (r() - 0.5) * 0.06;
    bend[i * 4 + 2] = (r() - 0.5) * 2.4;
    bend[i * 4 + 3] = Math.floor(r() * 4);
  };
  list.forEach((t, i) => {
    const tan = new THREE.Vector3(-Math.sin(t.dir), 0, Math.cos(t.dir));
    const x = t.bendIn ? tan.multiplyScalar(Math.cos(t.side)).addScaledVector(UP, Math.sin(t.side)) : new THREE.Vector3(Math.cos(t.dir), (r() - 0.5) * 0.1, Math.sin(t.dir));
    setOne(i, t.pos, x, t.len, t.thick, t.tint, t.bendIn ? t.len / (8 * t.bendIn) : 0);
  });
  pokes.forEach((p, j) => {
    const dir = new THREE.Vector3(Math.cos(p.a + p.side), p.up, Math.sin(p.a + p.side)).normalize();
    const start = new THREE.Vector3(Math.cos(p.a) * 0.4, p.y, Math.sin(p.a) * 0.4);
    setOne(list.length + j, start.addScaledVector(dir, p.len * 0.5), dir, p.len, p.straw ? 0.007 : 0.011, p.straw ? STRAW : BROWNS, -0.03);
  });
  mesh.geometry.setAttribute('aDims', new THREE.InstancedBufferAttribute(dims, 2));
  mesh.geometry.setAttribute('aBend', new THREE.InstancedBufferAttribute(bend, 4));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere(); // after placing every instance
  mesh.computeBoundingBox();
  mesh.name = 'twigs';
  mesh.userData.twigCount = count;
  return mesh;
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
  // Rays breathe in the vertex shader (uTime + gl_InstanceID): no per-frame CPU matrix updates.
  const rayUniforms = { uTime: { value: 0 }, uPulse: { value: 1 } };
  const rayMat = paint('#ffffff');
  rayMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, rayUniforms);
    sh.vertexShader = 'uniform float uTime;\nuniform float uPulse;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  transformed.y *= 1.0 + uPulse * 0.09 * sin(uTime * 2.2 + float(gl_InstanceID) * 3.14159);'
    );
  };
  rayMat.customProgramCacheKey = () => 'sun-rays-pulse-v1';
  const rays = new THREE.InstancedMesh(rayGeo, rayMat, 12);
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
  addVariation(THREE, rays, { y0: 0, length: 0.28, bend: 0.12, twist: 0.5, seed: 12, key: 'rays' });
  g.userData = {
    sitY: 0, radius: 0.62, restScale: 1.05, lowest: 0.02,
    tick(t, still) { rayUniforms.uTime.value = t; rayUniforms.uPulse.value = still ? 0 : 1; },
  };
  return g;
}

/** Shared toy paint: glossy clearcoated colour, same feel as the letter. */
function toyPaint(THREE, extra = {}) {
  return new THREE.MeshPhysicalMaterial({ roughness: 0.34, metalness: 0, clearcoat: 0.9, clearcoatRoughness: 0.2, ...extra });
}

/** Top: a painted wooden spinning top with bands; body and handle merged (vertex colours), one draw. */
export function makeTop3D(THREE) {
  const g = new THREE.Group();
  g.name = 'top';
  const profile = [
    [0.0, 0.0], [0.03, 0.01], [0.06, 0.04], [0.2, 0.18], [0.36, 0.36], [0.45, 0.47], [0.46, 0.52], [0.43, 0.6], [0.36, 0.64], [0.22, 0.68], [0.1, 0.7], [0.0, 0.7],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  // Bands painted by height: red tip, cream, cobalt belly, honey stripe, red crown.
  const band = (y) => (y < 0.06 ? '#3a2416' : y < 0.2 ? '#d8432e' : y < 0.34 ? '#fff4e0' : y < 0.46 ? '#2f5fb3' : y < 0.54 ? '#f2b33d' : y < 0.62 ? '#d8432e' : y < 0.68 ? '#fff4e0' : '#2f5fb3');
  const parts = [];
  for (let i = 0; i < profile.length - 1; i++) {
    const seg = new THREE.LatheGeometry([profile[i], profile[i + 1]], 36);
    parts.push({ geo: seg, color: band((profile[i].y + profile[i + 1].y) / 2) });
  }
  const handle = new THREE.CylinderGeometry(0.05, 0.065, 0.26, 16);
  handle.translate(0, 0.82, 0);
  parts.push({ geo: handle, color: '#c98d50' });
  const knob = new THREE.SphereGeometry(0.08, 16, 10);
  knob.translate(0, 0.97, 0);
  parts.push({ geo: knob, color: '#d8432e' });
  const grain = woodTexture({ base: '#ffffff', dark: '#e2cdb8', light: '#ffffff', seed: 21, repeat: [1, 1] });
  const body = new THREE.Mesh(mergeColored(THREE, parts), toyPaint(THREE, { vertexColors: true, map: grain }));
  g.add(body);
  // Crown studs — instanced so the top joins the instancing pass with nest/igloo.
  const studs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 8, 6), toyPaint(THREE, { color: '#f2b33d' }), 6);
  const sm = new THREE.Matrix4();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    sm.makeTranslation(Math.cos(a) * 0.16, 0.7, Math.sin(a) * 0.16);
    studs.setMatrixAt(i, sm);
  }
  g.add(studs);
  g.rotation.z = 0.08;
  g.userData = { sitY: 0, radius: 0.55, restScale: 1.15, lowest: 0.02 };
  return g;
}

/** Pan: a toy enamel frying pan with a wooden handle and a felt fried egg; two draws. */
export function makePan3D(THREE) {
  const g = new THREE.Group();
  g.name = 'pan';
  const profile = [[0, 0], [0.4, 0], [0.46, 0.04], [0.5, 0.2], [0.47, 0.205], [0.43, 0.07], [0, 0.06]].map(([x, y]) => new THREE.Vector2(x, y));
  const parts = [];
  const outer = new THREE.LatheGeometry(profile.slice(0, 4), 40);
  parts.push({ geo: outer, color: '#24508a' });
  const lip = new THREE.LatheGeometry(profile.slice(3, 5), 40);
  parts.push({ geo: lip, color: '#e8eef6' });
  const inner = new THREE.LatheGeometry(profile.slice(4), 40);
  parts.push({ geo: inner, color: '#2f6fb3' }); // blue enamel inside so the felt egg pops
  // Felt fried egg: white puddle and a yolk.
  const white = new THREE.CylinderGeometry(0.26, 0.28, 0.025, 28);
  white.scale(1, 1, 0.85);
  white.translate(-0.04, 0.075, 0.02);
  parts.push({ geo: white, color: '#fbf6ec' });
  const yolk = new THREE.SphereGeometry(0.09, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  yolk.translate(-0.06, 0.085, 0.04);
  parts.push({ geo: yolk, color: '#f5a623' });
  const pan = new THREE.Mesh(mergeColored(THREE, parts), toyPaint(THREE, { vertexColors: true, side: THREE.DoubleSide }));
  g.add(pan);
  const handleGeo = new THREE.CylinderGeometry(0.078, 0.095, 0.6, 16); // chunky toy handle
  handleGeo.rotateZ(Math.PI / 2);
  const handle = new THREE.Mesh(handleGeo, new THREE.MeshStandardMaterial({ map: woodTexture({ base: '#b8793f', dark: '#8a5428', light: '#d9a06a', seed: 13, repeat: [1, 1] }), roughness: 0.55 }));
  handle.position.set(0.8, 0.17, 0);
  handle.rotation.z = 0.12;
  g.add(handle);
  g.rotation.y = -0.5;
  g.rotation.x = 0.35;
  g.userData = { sitY: 0.05, radius: 0.62, restScale: 1.05, lowest: 0.05 };
  return g;
}

/** Igloo: snow blocks laid in rings, ONE InstancedMesh (blocks + tunnel), plus a dark doorway. */
export function makeIgloo3D(THREE) {
  const g = new THREE.Group();
  g.name = 'igloo';
  const r = rng(77);
  const R = 0.5, ROWS = 7;
  const block = new THREE.BoxGeometry(1, 1, 1, 1, 1, 1); // 12 triangles
  const places = [];
  for (let row = 0; row < ROWS; row++) {
    const phi0 = (row / ROWS) * (Math.PI / 2), phi1 = ((row + 1) / ROWS) * (Math.PI / 2);
    const phi = (phi0 + phi1) / 2;
    const ring = R * Math.cos(phi);
    const n = Math.max(4, Math.round((Math.PI * 2 * ring) / 0.13));
    const h = R * (phi1 - phi0) * 0.92;
    for (let k = 0; k < n; k++) {
      const a = ((k + (row % 2) * 0.5) / n) * Math.PI * 2;
      // Leave the doorway open on the front of the bottom two rows.
      if (row < 2 && Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.36) continue;
      places.push({ pos: [Math.cos(a) * ring, R * Math.sin(phi), Math.sin(a) * ring], yaw: -a, tilt: phi, dims: [0.075, h, ((Math.PI * 2 * ring) / n) * 0.9] });
    }
  }
  places.push({ pos: [0, R - 0.02, 0], yaw: 0, tilt: Math.PI / 2, dims: [0.07, 0.16, 0.16] }); // cap
  // Tunnel: two rings of blocks forming a half-arch toward the viewer.
  for (const z of [0.53, 0.63]) {
    for (let k = 0; k <= 6; k++) {
      const a = (k / 6) * Math.PI;
      places.push({ pos: [Math.cos(a) * 0.2, Math.sin(a) * 0.2, z], yaw: Math.PI / 2, tilt: a, dims: [0.06, 0.1, 0.095], tunnel: true });
    }
  }
  const mesh = new THREE.InstancedMesh(block, new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, envMapIntensity: 0.8 }), places.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  places.forEach((p, i) => {
    if (p.tunnel) e.set(0, 0, p.tilt - Math.PI / 2, 'XYZ');
    else e.set(0, p.yaw, p.tilt, 'YXZ');
    q.setFromEuler(e);
    m.compose(new THREE.Vector3(...p.pos), q, new THREE.Vector3(...(p.tunnel ? [p.dims[1], p.dims[0], p.dims[2]] : p.dims)));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.set('#f7f5f0').offsetHSL(0.55, 0.05 + r() * 0.1, -r() * 0.06)); // snow with a faint ice tint
  });
  addVariation(THREE, mesh, { y0: -0.5, length: 1, bend: 0.06, twist: 0.12, seed: 78, key: 'snow-blocks' });
  mesh.computeBoundingBox();
  g.add(mesh);
  // Snow lumps round the base: one instanced draw from one low-poly template.
  const LUMPS = 14;
  const lumpGeo = new THREE.IcosahedronGeometry(1, 1); // 80 triangles
  const lumps = new THREE.InstancedMesh(lumpGeo, new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0 }), LUMPS);
  for (let i = 0; i < LUMPS; i++) {
    const a = (i / LUMPS) * Math.PI * 2 + r() * 0.3;
    if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.5) { lumps.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); continue; }
    const d = R + 0.03 + r() * 0.08, sz = 0.03 + r() * 0.035;
    e.set(r() * 0.5, r() * 6.3, r() * 0.5);
    m.compose(new THREE.Vector3(Math.cos(a) * d, sz * 0.25, Math.sin(a) * d), q.setFromEuler(e), new THREE.Vector3(sz * (1.2 + r() * 0.6), sz * (0.5 + r() * 0.3), sz * (1 + r() * 0.5)));
    lumps.setMatrixAt(i, m);
    lumps.setColorAt(i, c.set('#fbfaf6').offsetHSL(0.55, r() * 0.12, -r() * 0.05));
  }
  addVariation(THREE, lumps, { y0: -1, length: 2, bend: 0.25, twist: 0.8, seed: 79, key: 'snow-lumps' });
  g.add(lumps);
  // Inner shell behind the blocks so gaps read as shadowed snow, and the dark doorway.
  const shell = new THREE.Mesh(new THREE.SphereGeometry(R - 0.04, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#b9c9dc', roughness: 0.8 }));
  g.add(shell);
  const door = new THREE.Mesh(new THREE.CircleGeometry(0.15, 20, 0, Math.PI), new THREE.MeshBasicMaterial({ color: '#1f2b45' }));
  door.position.set(0, 0.005, 0.67);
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
  const twigs = makeTwigWeave(THREE, r, BROWNS, STRAW);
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
  const prof = [[0.0, 0.11], [0.2, 0.12], [0.3, 0.17], [0.35, 0.26], [0.37, 0.31], [0.42, 0.31], [0.43, 0.2], [0.38, 0.08], [0.27, 0.02], [0.0, 0.0]]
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
  addVariation(THREE, eggs, { y0: -0.1, length: 0.2, bend: 0.06, twist: 0.6, seed: 31, key: 'eggs' });
  body.add(eggs);

  body.rotation.x = 0.2; // tip the opening toward the viewer, gently
  body.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(body);
  body.position.y = -box.min.y - 0.02; // seat the front of the base into the desk
  g.add(body);
  g.userData = { sitY: 0, radius: 0.6, restScale: 1.2, lowest: 0.0, shadow: { w: 0.95, d: 0.62, z: 0.02, opacity: 0.5 } };
  return g;
}

/** Apple: a glossy painted wooden toy apple with a wooden stem, leaf, and instanced lacquer flecks. */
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
  // Tiny lacquer flecks — one InstancedMesh so the apple matches the instancing pass.
  const flecks = new THREE.InstancedMesh(new THREE.SphereGeometry(0.018, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffe6d8', transparent: true, opacity: 0.35, depthWrite: false }), 8);
  const m = new THREE.Matrix4(), r = rng(14);
  for (let i = 0; i < 8; i++) {
    const a = r() * Math.PI * 2, h = 0.25 + r() * 0.5, rad = 0.38 * Math.sin((h / 0.9) * Math.PI);
    m.makeTranslation(Math.cos(a) * rad * 0.7 - 0.08, h, Math.sin(a) * rad * 0.5 + 0.28);
    flecks.setMatrixAt(i, m);
  }
  flecks.userData.noShadow = true;
  g.add(flecks);
  g.userData = { sitY: 0, radius: 0.55, restScale: 1.05, lowest: 0.0 };
  return g;
}

export const RECIPES_3D = {
  apple: makeAppleToy3D, sun: makeSun3D, top: makeTop3D, pan: makePan3D, igloo: makeIgloo3D, nest: makeNest3D,
  ...RECIPES_AZ_3D,
};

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
function apple2D(ctx) {
  ctx.fillStyle = '#c92f24';
  ctx.beginPath();
  ctx.ellipse(0, 0.05, 0.7, 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a5a34';
  ctx.lineWidth = 0.08;
  ctx.beginPath();
  ctx.moveTo(0.02, -0.65);
  ctx.lineTo(0.08, -0.9);
  ctx.stroke();
  ctx.fillStyle = '#3f8a3a';
  ctx.beginPath();
  ctx.ellipse(0.28, -0.75, 0.22, 0.12, 0.5, 0, Math.PI * 2);
  ctx.fill();
}
const RECIPES_2D = { sun: sun2D, top: top2D, pan: pan2D, igloo: igloo2D, nest: nest2D, apple: apple2D, ...RECIPES_AZ_2D };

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
