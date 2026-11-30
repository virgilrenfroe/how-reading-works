/** Self-made primitive objects for slice 1 keywords: sun, top, pan, igloo, nest.
 *  No models, no textures. Each 3D maker sets userData for layout like the prototype. */

function mat(THREE, color, rough = 0.5, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });
}

export function makeSun3D(THREE) {
  const g = new THREE.Group();
  g.name = 'sun';
  const core = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.36, 28, 20), mat(THREE, '#f2b632', 0.35, { emissive: '#7a4a00', emissiveIntensity: 0.25 }));
  core.add(ball);
  const rayMat = mat(THREE, '#e8913a', 0.4);
  const rayGeo = new THREE.ConeGeometry(0.075, 0.22, 12);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const r = new THREE.Mesh(rayGeo, rayMat);
    r.position.set(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0);
    r.rotation.z = a - Math.PI / 2;
    core.add(r);
  }
  core.position.y = 0.62;
  g.add(core);
  // a small stand so the sun sits on the table
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 10), mat(THREE, '#8a5a3a', 0.7));
  stand.position.y = 0.03;
  stand.visible = false;
  g.add(stand);
  g.userData = { sitY: 0, radius: 0.62, restScale: 1.08, lowest: 0.02 };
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

export function makeNest3D(THREE) {
  const g = new THREE.Group();
  g.name = 'nest';
  const twig = mat(THREE, '#8a5a34', 0.85);
  const twig2 = mat(THREE, '#6e4426', 0.85);
  for (let i = 0; i < 4; i++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.4 - i * 0.02, 0.09, 10, 40), i % 2 ? twig2 : twig);
    t.rotation.x = Math.PI / 2;
    t.position.y = 0.08 + i * 0.055;
    g.add(t);
  }
  const bowl = new THREE.Mesh(new THREE.CircleGeometry(0.36, 28), twig2);
  bowl.rotation.x = -Math.PI / 2;
  bowl.position.y = 0.07;
  g.add(bowl);
  const eggMat = mat(THREE, '#9cc3e6', 0.35);
  const eggGeo = new THREE.SphereGeometry(0.11, 18, 14);
  [[-0.11, 0.0], [0.1, 0.05], [0.0, -0.11]].forEach(([x, z]) => {
    const e = new THREE.Mesh(eggGeo, eggMat);
    e.scale.set(1, 1.3, 1);
    e.position.set(x, 0.2, z);
    g.add(e);
  });
  g.userData = { sitY: 0, radius: 0.55, restScale: 1.15, lowest: 0.02 };
  return g;
}

export const RECIPES_3D = { sun: makeSun3D, top: makeTop3D, pan: makePan3D, igloo: makeIgloo3D, nest: makeNest3D };

// ---- 2D fallback drawings (unit-ish scale around 0,0, y up is negative) ----

function sun2D(ctx) {
  ctx.fillStyle = '#e8913a';
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(0.82, 0);
    ctx.lineTo(1.1, 0);
    ctx.lineTo(0.82, 0.14);
    ctx.closePath();
    ctx.moveTo(0.78, -0.14);
    ctx.lineTo(1.12, 0);
    ctx.lineTo(0.78, 0.14);
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 0.7, 0, Math.PI * 2);
  ctx.fillStyle = '#f2b632';
  ctx.fill();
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
  ctx.fillStyle = '#9cc3e6';
  [[-0.3, -0.2], [0.05, -0.28], [0.32, -0.18]].forEach(([x, y]) => {
    ctx.beginPath();
    ctx.ellipse(x, y, 0.2, 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.beginPath();
  ctx.ellipse(0, 0.1, 0.95, 0.38, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#8a5a34';
  ctx.fill();
  ctx.strokeStyle = '#6e4426';
  ctx.lineWidth = 0.06;
  for (const dy of [-0.05, 0.1, 0.25]) {
    ctx.beginPath();
    ctx.ellipse(0, dy, 0.85, 0.16, 0, 0, Math.PI);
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
