import * as THREE from '../../vendor/three/three.module.min.js';
import { makeObject3D } from './objects.js';
import { appearPose } from './appear.js';
import { woodTexture, wallTexture, warmEnvironment, currentTheme } from './look.js';

const GHOST_R = 0.11;
const TRAIL_R = 0.125;

function blobTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
  g.addColorStop(0, 'rgba(40, 20, 10, 1)');
  g.addColorStop(0.45, 'rgba(40, 20, 10, 0.45)');
  g.addColorStop(1, 'rgba(40, 20, 10, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function curveOf(points) {
  return new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'catmullrom', 0.1);
}

// Letter body: a flat-fronted wooden profile swept along the stroke (the letter lies in the
// x/y plane, so the frame is stable): flat front and back faces with rounded, bevelled edges.
const PROFILE = (() => {
  const hw = 1, hd = 0.62, cr = 0.38; // half width, half depth, corner radius (radius units)
  const pts = [];
  const corners = [[hw - cr, hd - cr, 0], [-(hw - cr), hd - cr, Math.PI / 2], [-(hw - cr), -(hd - cr), Math.PI], [hw - cr, -(hd - cr), (3 * Math.PI) / 2]];
  for (const [cx, cy, a0] of corners) {
    for (let k = 0; k <= 4; k++) {
      const a = a0 + (k / 4) * (Math.PI / 2);
      pts.push([cx + Math.cos(a) * cr, cy + Math.sin(a) * cr]);
    }
  }
  pts.push(pts[0]);
  return pts; // [u (across the stroke), v (toward the viewer)]
})();

function sweepGeometry(points, radius, samples) {
  const curve = curveOf(points);
  const n = Math.max(8, samples);
  const ring = PROFILE.length;
  const pos = new Float32Array((n + 1) * ring * 3);
  const uv = new Float32Array((n + 1) * ring * 2);
  const idx = [];
  const p = new THREE.Vector3(), t = new THREE.Vector3();
  const len = curve.getLength();
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    curve.getPointAt(s, p);
    curve.getTangentAt(s, t);
    const nx = -t.y, ny = t.x; // in-plane normal
    const nl = Math.hypot(nx, ny) || 1;
    for (let k = 0; k < ring; k++) {
      const [u, v] = PROFILE[k];
      const o = (i * ring + k) * 3;
      pos[o] = p.x + (nx / nl) * u * radius;
      pos[o + 1] = p.y + (ny / nl) * u * radius;
      pos[o + 2] = p.z + v * radius;
      uv[(i * ring + k) * 2] = (s * len) / 0.9;
      uv[(i * ring + k) * 2 + 1] = k / (ring - 1);
    }
  }
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < ring - 1; k++) {
      const a = i * ring + k, b = (i + 1) * ring + k;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function tubeFromPoints(points, radius, material, tubular = 64) {
  const segs = Math.max(8, Math.min(96, tubular));
  const mesh = new THREE.Mesh(sweepGeometry(points, radius, segs), material);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  return mesh;
}

function replaceTube(mesh, points, radius) {
  if (!points || points.length < 2) {
    mesh.visible = false;
    return;
  }
  mesh.visible = true;
  const old = mesh.geometry;
  mesh.geometry = sweepGeometry(points, radius, Math.max(8, Math.min(96, points.length)));
  old.dispose();
}

function cap(material, radius) {
  // Rounded end that matches the flat-fronted profile.
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 12), material);
  m.scale.set(1, 1, 0.62);
  m.castShadow = true;
  return m;
}


export async function createScene3D({ canvas, data, strokes, mode }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  // One soft shadow from the window light. Smaller map on phones.
  const phone = Math.min(window.innerWidth, window.innerHeight) < 600;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const theme = currentTheme();
  renderer.setClearColor(theme.bg, 1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(theme.bg);
  scene.fog = new THREE.Fog(theme.bg, 11, 20);
  scene.environment = warmEnvironment(renderer);
  scene.environmentIntensity = theme.env;

  const camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 40);

  const wall = new THREE.Mesh(new THREE.PlaneGeometry(22, 11), new THREE.MeshBasicMaterial({ map: wallTexture(theme), fog: false, toneMapped: false }));
  wall.position.set(0, 4.4, -2.6);
  scene.add(wall);

  // A honey-maple play desk with planks running left to right.
  const deskTex = woodTexture({ ...theme.desk, seed: 3, w: 512, h: 256, planks: 5, repeat: [2, 1], soft: true });
  deskTex.wrapS = THREE.MirroredRepeatWrapping;
  const table = new THREE.Mesh(
    new THREE.BoxGeometry(20, 0.14, 10),
    new THREE.MeshStandardMaterial({ map: deskTex, roughness: 0.62, metalness: 0, envMapIntensity: 0.5 })
  );
  table.position.set(0.4, -0.07, 0.3);
  table.receiveShadow = true;
  scene.add(table);

  const letterRoot = new THREE.Group();
  letterRoot.name = 'letter';
  scene.add(letterRoot);

  // The letter is a wooden toy: bare birch until traced, then glossy painted wood.
  const birch = woodTexture({ base: '#f2dcba', dark: '#d2ad80', light: '#fff1d8', seed: 5, repeat: [1, 1] });
  birch.wrapS = birch.wrapT = THREE.RepeatWrapping;
  const paintGrain = woodTexture({ base: '#ffffff', dark: '#dcc2b0', light: '#ffffff', seed: 9, repeat: [1, 1] });
  paintGrain.wrapS = paintGrain.wrapT = THREE.RepeatWrapping;
  const ghostMat = new THREE.MeshStandardMaterial({ map: birch, roughness: 0.58, metalness: 0, envMapIntensity: 0.7, side: THREE.DoubleSide });
  const trailMat = new THREE.MeshPhysicalMaterial({
    color: theme.letter,
    map: paintGrain,
    roughness: 0.42,
    metalness: 0,
    clearcoat: 0.7,
    clearcoatRoughness: 0.22,
    side: THREE.DoubleSide,
  });
  const trailPulseMat = trailMat.clone();
  const dotMat = new THREE.MeshStandardMaterial({ color: 0x7a4a2c, roughness: 0.5, metalness: 0 });
  const arrowMat = new THREE.MeshStandardMaterial({ color: 0x2a1810, roughness: 0.45, metalness: 0 });

  const strokeViews = strokes.map((s) => {
    const ghost = tubeFromPoints(s.path.pts, GHOST_R, ghostMat, 72);
    letterRoot.add(ghost);
    const ghostCaps = [0, 1].map((tt) => {
      const c = cap(ghostMat, GHOST_R);
      const p = s.path.at(tt);
      c.position.set(p[0], p[1], p[2]);
      letterRoot.add(c);
      return c;
    });
    const trail = tubeFromPoints([s.path.at(0), s.path.at(0.05)], TRAIL_R, trailMat, 16);
    trail.visible = false;
    letterRoot.add(trail);
    const tip = cap(trailMat, TRAIL_R);
    tip.visible = false;
    letterRoot.add(tip);
    const startCap = cap(trailMat, TRAIL_R);
    startCap.visible = false;
    letterRoot.add(startCap);
    const dots = new THREE.Group();
    const sph = new THREE.SphereGeometry(0.07, 12, 10);
    for (let i = 0; i < 8; i++) {
      dots.add(new THREE.Mesh(sph, dotMat));
    }
    letterRoot.add(dots);
    return { ghost, trail, tip, startCap, dots, ghostCaps };
  });

  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.36, 20), arrowMat);
  letterRoot.add(arrow);

  const blobTex = blobTexture();
  const letterShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 1.4),
    new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.16, depthWrite: false })
  );
  letterShadow.rotation.x = -Math.PI / 2;
  letterShadow.position.y = 0.016;
  letterRoot.add(letterShadow);

  const object3d = makeObject3D(THREE, data);
  object3d.traverse((o) => { if (o.isMesh && !o.userData.noShadow) o.castShadow = true; });
  object3d.visible = false;
  scene.add(object3d);
  const objectShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 1.05),
    new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.3, depthWrite: false })
  );
  objectShadow.rotation.x = -Math.PI / 2;
  objectShadow.position.y = 0.016;
  objectShadow.visible = false;
  scene.add(objectShadow);

  const hemi = new THREE.HemisphereLight(theme.hemi[0], theme.hemi[1], 0.35);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(theme.key, 2.1);
  key.position.set(-1.6, 7.5, 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(phone ? 512 : 1024, phone ? 512 : 1024);
  Object.assign(key.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 1, far: 16 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 4;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffd4be, 0.3);
  fill.position.set(4.2, 2.2, 3.2);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xfff6e4, 0.35);
  rim.position.set(1.5, 3.0, -3.2);
  scene.add(rim);

  let objectRoll = 0;
  let objectSpin = 0;
  let letterOffset = new THREE.Vector3();
  let objectHome = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  let portrait = false;
  const sitY = object3d.userData.sitY ?? 0.5;
  const objRadius = object3d.userData.radius ?? 0.55;
  const restScale = object3d.userData.restScale ?? 1.08;
  const objLowest = object3d.userData.lowest ?? 0.55;

  function layout(w, h) {
    portrait = h / w > 1.15;
    if (portrait) {
      letterOffset.set(0, 0.28, -0.25);
      objectHome.set(0.06, sitY, 1.55);
      camera.fov = 34;
      if (mode === 'reveal') {
        camera.position.set(0.06, 4.15, 7.7);
        lookTarget.set(0.02, 0.62, 0.25);
      } else {
        camera.position.set(0.0, 2.55, 5.7);
        lookTarget.set(0.0, 1.1, 0.05);
      }
    } else if (mode === 'reveal') {
      letterOffset.set(-1.15, 0.18, 0);
      objectHome.set(1.55, sitY, -0.08);
      camera.fov = 32;
      camera.position.set(0.18, 3.7, 8.2);
      lookTarget.set(0.15, 0.58, -0.08);
    } else {
      letterOffset.set(0, 0, 0);
      objectHome.set(1.7, sitY, 0.45);
      camera.fov = 32;
      camera.position.set(0.05, 2.45, 7.1);
      lookTarget.set(0.0, 1.05, 0.1);
    }
    letterRoot.position.copy(letterOffset);
    poseObjectRest();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    camera.lookAt(lookTarget);
    pullBackIfNeeded(w, h);
  }

  const _v = new THREE.Vector3();
  const _box = new THREE.Box3();
  function projectWorld(x, y, z, w, h) {
    _v.set(x, y, z).project(camera);
    return { x: (_v.x * 0.5 + 0.5) * w, y: (-_v.y * 0.5 + 0.5) * h };
  }

  function poseObjectRest() {
    object3d.position.copy(objectHome);
    object3d.scale.set(restScale, restScale, restScale);
    object3d.rotation.set(0, 0, 0);
    object3d.visible = true;
    objectShadow.position.set(objectHome.x, 0.016, objectHome.z);
    objectShadow.scale.set(1, 1, 1);
    objectShadow.visible = true;
    object3d.updateWorldMatrix(true, true);
    objectShadow.updateWorldMatrix(true, true);
  }

  function addBoxToBounds(box, w, h, acc) {
    const min = box.min;
    const max = box.max;
    const push = (x, y, z) => {
      const p = projectWorld(x, y, z, w, h);
      if (p.x < acc.left) acc.left = p.x;
      if (p.x > acc.right) acc.right = p.x;
      if (p.y < acc.top) acc.top = p.y;
      if (p.y > acc.bottom) acc.bottom = p.y;
    };
    for (let i = 0; i <= 6; i++) {
      const u = i / 6;
      const x = min.x + u * (max.x - min.x);
      for (let j = 0; j <= 6; j++) {
        const v = j / 6;
        const z = min.z + v * (max.z - min.z);
        // bottom face (perspective makes the front edge the lowest on screen)
        push(x, min.y, z);
        // front face (max z, toward the typical camera)
        const y = min.y + v * (max.y - min.y);
        push(x, y, max.z);
      }
    }
    // all 8 corners
    for (const x of [min.x, max.x]) {
      for (const y of [min.y, max.y]) {
        for (const z of [min.z, max.z]) push(x, y, z);
      }
    }
  }

  function objectScreenBounds(w, h) {
    object3d.updateWorldMatrix(true, true);
    objectShadow.updateWorldMatrix(true, true);
    const acc = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    addBoxToBounds(_box.setFromObject(object3d), w, h, acc);
    addBoxToBounds(_box.setFromObject(objectShadow), w, h, acc);
    return acc;
  }

  function letterPointWorld(p) {
    return [p[0] + letterOffset.x, p[1] + letterOffset.y, p[2] + letterOffset.z];
  }

  function revealBottomReservePx(w, h) {
    // Leave room under the object for: gap + cream pill + gap + stepper.
    const stepper = portrait ? 96 : 112;
    const caption = portrait ? 110 : 184;
    const gaps = portrait ? 34 : 34;
    return stepper + caption + gaps;
  }

  function pullBackIfNeeded(w, h) {
    const margin = 0.12; // NDC margin ~12%
    const marginX = margin;
    const marginTop = margin;
    const reservePx = mode === 'reveal' ? revealBottomReservePx(w, h) : h * margin;
    // Object+shadow foot must stay above this screen Y so the pill can sit under it.
    const footLimit = h - reservePx;
    let tilted = false;
    for (let k = 0; k < 8; k++) {
      const samples = [];
      for (const s of strokes) {
        for (const t of [0, 0.5, 1]) samples.push(letterPointWorld(s.path.at(t)));
        samples.push(letterPointWorld(s.path.start));
      }
      if (mode === 'reveal') {
        samples.push([objectHome.x, objectHome.y + 0.7 * restScale, objectHome.z]);
      }
      let need = false;
      let footLow = false;
      for (const p of samples) {
        _v.set(p[0], p[1], p[2]).project(camera);
        if (
          Math.abs(_v.x) > 1 - marginX ||
          _v.y > 1 - marginTop ||
          _v.z > 1
        ) need = true;
      }
      if (mode === 'reveal') {
        poseObjectRest();
        const b = objectScreenBounds(w, h);
        if (b.bottom > footLimit) {
          need = true;
          footLow = true;
        }
      }
      if (!need) break;
      if (camera.position.distanceTo(lookTarget) > 11) break;
      camera.position.multiplyScalar(1.05);
      // One modest downward look if the object is still sitting too low.
      if (footLow && !tilted && k >= 2) {
        lookTarget.y = Math.max(0.35, lookTarget.y - 0.1);
        tilted = true;
      }
      camera.updateProjectionMatrix();
      camera.lookAt(lookTarget);
    }
  }

  function updateDots(view, path, fromT, toT, visible) {
    const dots = view.dots;
    dots.visible = !!(visible && toT - fromT > 0.05);
    if (!dots.visible) {
      for (const child of dots.children) {
        child.visible = false;
        child.position.set(0, -10, 0);
      }
      return;
    }
    const n = dots.children.length;
    for (let i = 0; i < n; i++) {
      const t = fromT + (toT - fromT) * (n === 1 ? 0.5 : i / (n - 1));
      const p = path.at(t);
      dots.children[i].position.set(p[0], p[1], p[2] + 0.05);
      dots.children[i].visible = true;
    }
  }

  function update(state) {
    const pulseAmp = state.pulse * 0.35;
    trailMat.color.set(theme.letter).offsetHSL(0, 0, pulseAmp * 0.12);
    for (let i = 0; i < strokes.length; i++) {
      const s = strokes[i];
      const view = strokeViews[i];
      const t = state.progress[i];
      if (t > 0.02) {
        replaceTube(view.trail, s.path.pointsUpTo(t), TRAIL_R);
        const p0 = s.path.at(0);
        const p1 = s.path.at(t);
        view.startCap.visible = true;
        view.startCap.position.set(p0[0], p0[1], p0[2]);
        view.tip.visible = true;
        view.tip.position.set(p1[0], p1[1], p1[2]);
        view.ghostCaps[0].visible = t < 0.12;
        view.ghostCaps[1].visible = t < 0.98;
      } else {
        view.trail.visible = false;
        view.tip.visible = false;
        view.startCap.visible = false;
        view.ghostCaps[0].visible = true;
        view.ghostCaps[1].visible = true;
      }
      // Guide dots only on the unfilled part of the active stroke
      const isActive = i === state.active && t < 0.97 && !state.allComplete;
      const from = t < 0.05 ? 0.08 : Math.min(0.97, t + 0.06);
      updateDots(view, s.path, from, 0.97, isActive);
    }

    // Arrow on the active incomplete stroke
    if (!state.allComplete && state.progress[state.active] < 0.97) {
      const s = strokes[state.active];
      const tTip = Math.min(0.92, Math.max(0.08, state.progress[state.active] + 0.1));
      const p = s.path.at(tTip);
      const tan = s.path.tangent(tTip);
      arrow.visible = true;
      arrow.position.set(p[0], p[1], p[2] + 0.1);
      const quat = new THREE.Quaternion();
      quat.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(tan[0], tan[1], tan[2]));
      arrow.setRotationFromQuaternion(quat);
    } else {
      arrow.visible = false;
    }

    // Revealed object (apple / ball / cup)
    if (mode === 'reveal' && state.grow > 0) {
      const pose = appearPose(state.grow, state.reducedMotion);
      const rest = restScale;
      object3d.visible = true;
      objectShadow.visible = true;
      object3d.scale.set(rest * pose.scaleX, rest * pose.scaleY, rest * pose.scaleZ);
      object3d.position.copy(objectHome);
      object3d.position.y = objectHome.y + pose.y;
      object3d.rotation.set(0, objectRoll, objectSpin * 0.15);
      objectShadow.position.set(object3d.position.x, 0.016, object3d.position.z);
      objectShadow.scale.set(pose.shadowScale, 1, pose.shadowScale);
      objectShadow.material.opacity = 0.16 * pose.opacity * Math.min(1, pose.shadowScale);
    } else {
      object3d.visible = false;
      objectShadow.visible = false;
    }
  }

  function setSize(w, h, dpr) {
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    layout(w, h);
  }

  function render() {
    renderer.render(scene, camera);
  }

  function project(point, w, h) {
    const p = letterPointWorld(point);
    return projectWorld(p[0], p[1], p[2], w, h);
  }

  function projectObject(w, h) {
    const center = projectWorld(
      object3d.position.x,
      object3d.position.y,
      object3d.position.z,
      w,
      h
    );
    const bounds = objectScreenBounds(w, h);
    const gap = portrait ? 14 : 16;
    return {
      center,
      bounds,
      word: { x: (bounds.left + bounds.right) / 2, y: bounds.bottom + gap },
      radiusWorld: objRadius * restScale,
    };
  }

  function letterWorldPoints() {
    const out = [];
    for (const s of strokes) {
      for (let i = 0; i < s.path.pts.length; i += 4) out.push(s.path.pts[i]);
    }
    return out;
  }

  function hitObject(sx, sy, w, h) {
    const p = projectWorld(object3d.position.x, object3d.position.y, object3d.position.z, w, h);
    const edge = projectWorld(object3d.position.x + objRadius, object3d.position.y, object3d.position.z, w, h);
    const r = Math.max(56, Math.hypot(edge.x - p.x, edge.y - p.y));
    return Math.hypot(sx - p.x, sy - p.y) <= r;
  }

  function hitLetter(sx, sy, w, h) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const s of strokes) {
      for (const t of [0, 0.5, 1]) {
        const p = project(s.path.at(t), w, h);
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
    renderer,
    scene,
    camera,
    setSize,
    update,
    render,
    project,
    projectObject,
    projectApple: projectObject,
    objectScreenBounds,
    letterWorldPoints,
    hitObject,
    hitApple: hitObject,
    hitLetter,
    rollObject,
    rollApple: rollObject,
    tickRoll,
    get objectVisible() {
      return object3d.visible;
    },
    get appleVisible() {
      return object3d.visible;
    },
  };
}
