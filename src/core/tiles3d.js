/** Screen-space tile scene for Sound Boxes and Blend Slide.
 *  An orthographic camera maps 1 world unit to 1 CSS pixel, so DOM text placed
 *  at an item's x/y sits exactly on its 3D tile. three.js draws the lit, bevelled
 *  tiles, trays, tokens and soft shadows; every readable letter stays in the DOM.
 *  Budget: one mesh per item plus one shadow quad, a handful of lights, no post. */
import * as THREE from '../../vendor/three/three.module.min.js';

const SHADOW_OPACITY = 0.26;

function roundedRect(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function blobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(60,30,15,1)');
  g.addColorStop(0.55, 'rgba(60,30,15,0.5)');
  g.addColorStop(1, 'rgba(60,30,15,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createTileScene({ canvas, background = '#f0c79a' }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(background, 1);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(background);
  const camera = new THREE.OrthographicCamera(0, 1, 0, -1, -2000, 2000);
  camera.position.set(0, 0, 1000);

  scene.add(new THREE.HemisphereLight(0xfff1dc, 0xb46a40, 0.95));
  const key = new THREE.DirectionalLight(0xfff4e0, 1.6);
  key.position.set(-0.45, 0.6, 1);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffd8c0, 0.35);
  fill.position.set(0.6, -0.2, 0.8);
  scene.add(fill);

  const blob = blobTexture();
  const geoCache = new Map();
  const matCache = new Map();
  const nodes = new Map(); // id -> { mesh, shadow, key }

  function material(color, rough = 0.5) {
    const k = `${color}|${rough}`;
    if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 }));
    return matCache.get(k);
  }

  function geometry(item) {
    const w = Math.round(item.w);
    const h = Math.round(item.h);
    const d = Math.round(item.depth ?? 18);
    const k = `${item.kind}|${w}|${h}|${d}`;
    if (geoCache.has(k)) return geoCache.get(k);
    let g;
    if (item.kind === 'token') {
      g = new THREE.CylinderGeometry(w / 2, w / 2, d, 40);
      g.rotateX(Math.PI / 2);
    } else if (item.kind === 'tray') {
      const r = Math.min(w, h) * 0.18;
      const shape = roundedRect(w, h, r);
      const wall = Math.max(8, Math.min(w, h) * 0.09);
      const hole = roundedRect(w - wall * 2, h - wall * 2, Math.max(2, r - wall * 0.6));
      shape.holes.push(hole);
      g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelThickness: 4, bevelSize: 3, bevelSegments: 3, curveSegments: 10 });
      g.translate(0, 0, -d / 2);
    } else {
      const r = Math.min(w, h) * 0.2;
      g = new THREE.ExtrudeGeometry(roundedRect(w - 8, h - 8, r), { depth: d, bevelEnabled: true, bevelThickness: 5, bevelSize: 4, bevelSegments: 4, curveSegments: 10 });
      g.translate(0, 0, -d / 2);
    }
    geoCache.set(k, g);
    return g;
  }

  function node(item) {
    let n = nodes.get(item.id);
    const gk = `${item.kind}|${Math.round(item.w)}|${Math.round(item.h)}|${Math.round(item.depth ?? 18)}`;
    if (!n) {
      const mesh = new THREE.Mesh(geometry(item), material(item.color, item.rough));
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: blob, transparent: true, opacity: SHADOW_OPACITY, depthWrite: false })
      );
      scene.add(shadow, mesh);
      n = { mesh, shadow, gk };
      nodes.set(item.id, n);
    }
    if (n.gk !== gk) {
      n.mesh.geometry = geometry(item);
      n.gk = gk;
    }
    n.mesh.material = material(item.color, item.rough);
    return n;
  }

  function setItems(items) {
    const seen = new Set();
    for (const item of items) {
      seen.add(item.id);
      const n = node(item);
      const lift = item.lift || 0;
      const sx = item.sx ?? 1;
      const sy = item.sy ?? 1;
      const visible = item.visible !== false;
      n.mesh.visible = n.shadow.visible = visible;
      n.mesh.position.set(item.x, -(item.y - lift), item.z ?? 0);
      n.mesh.scale.set(sx, sy, 1);
      n.mesh.rotation.z = item.rot || 0;
      const sw = item.w * sx * (1 + lift / 300);
      const sh = item.h * 0.5 * (1 + lift / 300);
      n.shadow.position.set(item.x + 6 + lift * 0.15, -(item.y + item.h * 0.42 * sy + 4), -50);
      n.shadow.scale.set(sw * 1.15, sh, 1);
      n.shadow.material.opacity = SHADOW_OPACITY * (item.opacity ?? 1) * Math.max(0.35, 1 - lift / 160);
      n.shadow.visible = visible && item.kind !== 'ramp' && item.shadow !== false;
    }
    for (const [id, n] of nodes) {
      if (!seen.has(id)) {
        scene.remove(n.mesh, n.shadow);
        n.shadow.material.dispose();
        n.shadow.geometry.dispose();
        nodes.delete(id);
      }
    }
  }

  function setSize(w, h, dpr) {
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.left = 0;
    camera.right = w;
    camera.top = 0;
    camera.bottom = -h;
    camera.updateProjectionMatrix();
  }

  function render() {
    renderer.render(scene, camera);
  }

  function info() {
    return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
  }

  return { setItems, setSize, render, info, renderer, kind: 'webgl' };
}
