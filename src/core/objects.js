/** Procedural letter objects from each letter's recipe. Self-made primitives only. */

import { makeApple3D, drawApple2D } from './apple.js';
import { RECIPES_3D, drawRecipe2D } from './recipes.js';

const BALL = {
  body: '#3d7ad6',
  panel: '#fff4e2',
  stripe: '#e8c56b',
};

const CUP = {
  body: '#f3e4c8',
  lip: '#e8c9a0',
  interior: '#efe0c4',
  handle: '#edd8b4',
  stripe: '#c45c3e',
};

function colors(data, defaults) {
  return { ...defaults, ...(data.object?.colors || {}) };
}

export function makeBall3D(THREE, data) {
  const c = colors(data, BALL);
  const group = new THREE.Group();
  group.name = 'ball';

  const panels = 6;
  for (let i = 0; i < panels; i++) {
    const geom = new THREE.SphereGeometry(
      0.5,
      12,
      20,
      (i * Math.PI * 2) / panels,
      (Math.PI * 2) / panels
    );
    const mat = new THREE.MeshStandardMaterial({
      color: i % 2 === 0 ? c.body : c.panel,
      roughness: 0.42,
      metalness: 0,
    });
    group.add(new THREE.Mesh(geom, mat));
  }

  const stripe = new THREE.Mesh(
    new THREE.TorusGeometry(0.5, 0.038, 8, 32),
    new THREE.MeshStandardMaterial({
      color: c.stripe,
      roughness: 0.4,
      metalness: 0,
    })
  );
  stripe.rotation.x = Math.PI / 2;
  group.add(stripe);

  group.userData.sitY = 0.5;
  group.userData.radius = 0.55;
  group.userData.restScale = 1.12;
  group.userData.lowest = 0.55;
  return group;
}

export function makeCup3D(THREE, data) {
  const c = colors(data, CUP);
  const group = new THREE.Group();
  group.name = 'cup';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: c.body,
    roughness: 0.45,
    metalness: 0,
  });
  const interiorMat = new THREE.MeshStandardMaterial({
    color: c.interior,
    roughness: 0.5,
    metalness: 0,
    side: THREE.BackSide,
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: c.handle,
    roughness: 0.48,
    metalness: 0,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: c.stripe,
    roughness: 0.5,
    metalness: 0,
  });

  const profile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.26, 0.0),
    new THREE.Vector2(0.3, 0.03),
    new THREE.Vector2(0.31, 0.08),
    new THREE.Vector2(0.33, 0.34),
    new THREE.Vector2(0.38, 0.54),
    new THREE.Vector2(0.43, 0.62),
    new THREE.Vector2(0.4, 0.65),
    new THREE.Vector2(0.35, 0.62),
    new THREE.Vector2(0.28, 0.14),
    new THREE.Vector2(0.0, 0.12),
  ];
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 28), bodyMat);
  group.add(body);

  // A shallow inner disc so the opening reads as a cup, not a solid lump.
  const well = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), interiorMat);
  well.rotation.x = -Math.PI / 2;
  well.position.y = 0.58;
  group.add(well);

  const band = new THREE.Mesh(new THREE.TorusGeometry(0.345, 0.02, 8, 28), stripeMat);
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.3;
  group.add(band);

  const arc = Math.PI * 1.25;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.045, 12, 24, arc), handleMat);
  handle.rotation.z = -arc / 2;
  handle.position.set(0.48, 0.35, 0);
  group.add(handle);

  group.userData.sitY = 0;
  group.userData.radius = 0.62;
  group.userData.restScale = 1.35;
  group.userData.lowest = 0.08;
  return group;
}

export function makeObject3D(THREE, data) {
  const recipe = data.object?.recipe || 'apple';
  let group;
  if (RECIPES_3D[recipe]) {
    // Wrap so the scene's roll/bounce pose does not erase the recipe's own tilt.
    const inner = RECIPES_3D[recipe](THREE, data);
    group = new THREE.Group();
    group.name = inner.name;
    group.userData = { ...inner.userData };
    group.add(inner);
  } else {
    // Legacy fallbacks (prefer RECIPES_3D entries above).
    if (recipe === 'ball') group = makeBall3D(THREE, data);
    else if (recipe === 'cup') group = makeCup3D(THREE, data);
    else {
      group = makeApple3D(THREE, data);
      group.userData.sitY = group.userData.sitY ?? 0.48;
      group.userData.radius = group.userData.radius ?? 0.55;
      group.userData.restScale = group.userData.restScale ?? 1.08;
      group.userData.lowest = group.userData.lowest ?? 0.55;
    }
  }
  return group;
}

export function drawBall2D(ctx, x, y, scale, data) {
  const c = colors(data, BALL);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  // two-tone panels
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a0 = (i * Math.PI * 2) / n - Math.PI / 2;
    const a1 = ((i + 1) * Math.PI * 2) / n - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 1, a0, a1);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? c.body : c.panel;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.ellipse(0, 0, 1.02, 0.1, 0, 0, Math.PI * 2);
  ctx.fillStyle = c.stripe;
  ctx.fill();
  ctx.restore();
}

export function drawCup2D(ctx, x, y, scale, data) {
  const c = colors(data, CUP);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  // handle (behind-ish, to the right)
  ctx.beginPath();
  ctx.arc(0.7, 0.05, 0.38, -1.15, 1.15);
  ctx.strokeStyle = c.handle;
  ctx.lineWidth = 0.16;
  ctx.lineCap = 'round';
  ctx.stroke();
  // body
  ctx.beginPath();
  ctx.moveTo(-0.55, 0.7);
  ctx.lineTo(-0.42, -0.7);
  ctx.lineTo(0.42, -0.7);
  ctx.lineTo(0.55, 0.7);
  ctx.closePath();
  ctx.fillStyle = c.body;
  ctx.fill();
  // stripe
  ctx.fillStyle = c.stripe;
  ctx.fillRect(-0.5, -0.08, 1.0, 0.14);
  // lip
  ctx.beginPath();
  ctx.ellipse(0, 0.7, 0.56, 0.16, 0, 0, Math.PI * 2);
  ctx.fillStyle = c.lip;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 0.7, 0.36, 0.1, 0, 0, Math.PI * 2);
  ctx.fillStyle = c.interior;
  ctx.fill();
  ctx.restore();
}

export function drawObject2D(ctx, x, y, scale, data) {
  const recipe = data.object?.recipe || 'apple';
  if (drawRecipe2D(ctx, x, y, scale, recipe)) return;
  if (recipe === 'ball') drawBall2D(ctx, x, y, scale, data);
  else if (recipe === 'cup') drawCup2D(ctx, x, y, scale, data);
  else drawApple2D(ctx, x, y, scale, data);
}

export { makeApple3D, drawApple2D };
