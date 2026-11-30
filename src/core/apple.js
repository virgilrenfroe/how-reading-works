/** Procedural apple from the letter's object recipe. */

const DEFAULTS = {
  skin: '#c83a2a',
  shadow: '#9a261c',
  stem: '#5a3a22',
  leaf: '#3f7a3c',
  highlight: '#ffc9b0',
};

export function recipeColors(data) {
  return { ...DEFAULTS, ...(data.object?.colors || {}) };
}

export function makeApple3D(THREE, data) {
  const c = recipeColors(data);
  const group = new THREE.Group();
  group.name = 'apple';

  const skin = new THREE.MeshStandardMaterial({
    color: c.skin,
    roughness: 0.38,
    metalness: 0,
  });
  const skinDark = new THREE.MeshStandardMaterial({
    color: c.shadow,
    roughness: 0.45,
    metalness: 0,
  });
  const stemMat = new THREE.MeshStandardMaterial({
    color: c.stem,
    roughness: 0.7,
    metalness: 0,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    color: c.leaf,
    roughness: 0.55,
    metalness: 0,
    side: THREE.DoubleSide,
  });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.46, 32, 24), skin);
  body.scale.set(1.05, 0.98, 1);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const dimple = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), skinDark);
  dimple.position.set(0, 0.38, 0);
  dimple.scale.set(1, 0.35, 1);
  group.add(dimple);

  const highlight = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 16, 12),
    new THREE.MeshStandardMaterial({
      color: c.highlight,
      roughness: 0.2,
      metalness: 0,
      transparent: true,
      opacity: 0.55,
    })
  );
  highlight.position.set(-0.2, 0.16, 0.32);
  highlight.scale.set(1.1, 0.7, 0.4);
  group.add(highlight);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.038, 0.2, 10), stemMat);
  stem.position.set(0.02, 0.52, 0);
  stem.rotation.z = 0.18;
  stem.castShadow = true;
  group.add(stem);

  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.16, 0.12, 0.38, 0.02);
  leafShape.quadraticCurveTo(0.18, -0.1, 0, 0);
  const leafGeom = new THREE.ExtrudeGeometry(leafShape, {
    depth: 0.025,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  leafGeom.center();
  const leaf = new THREE.Mesh(leafGeom, leafMat);
  leaf.position.set(0.2, 0.54, 0.02);
  leaf.rotation.set(-0.9, 0.4, 0.85);
  leaf.castShadow = true;
  group.add(leaf);

  group.userData.radius = 0.55;
  return group;
}

export function drawApple2D(ctx, x, y, scale, data) {
  const c = recipeColors(data);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  // body
  ctx.beginPath();
  ctx.ellipse(0, 0, 1.05, 0.98, 0, 0, Math.PI * 2);
  ctx.fillStyle = c.skin;
  ctx.fill();
  // dimple
  ctx.beginPath();
  ctx.ellipse(0, -0.72, 0.28, 0.12, 0, 0, Math.PI * 2);
  ctx.fillStyle = c.shadow;
  ctx.fill();
  // highlight
  ctx.beginPath();
  ctx.ellipse(-0.35, -0.25, 0.18, 0.12, -0.4, 0, Math.PI * 2);
  ctx.fillStyle = c.highlight;
  ctx.globalAlpha = 0.55;
  ctx.fill();
  ctx.globalAlpha = 1;
  // stem
  ctx.save();
  ctx.translate(0.04, -1.05);
  ctx.rotate(0.18);
  ctx.fillStyle = c.stem;
  ctx.fillRect(-0.05, -0.22, 0.1, 0.28);
  ctx.restore();
  // leaf
  ctx.save();
  ctx.translate(0.22, -1.08);
  ctx.rotate(-0.5);
  ctx.beginPath();
  ctx.ellipse(0.22, 0, 0.32, 0.14, 0, 0, Math.PI * 2);
  ctx.fillStyle = c.leaf;
  ctx.fill();
  ctx.restore();
  ctx.restore();
}
