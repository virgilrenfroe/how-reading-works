/** Screen-space tile scene for Sound Boxes and Blend Slide.
 *  An orthographic camera maps 1 world unit to 1 CSS pixel, so DOM text placed
 *  at an item's x/y sits exactly on its 3D tile. three.js draws the lit, bevelled
 *  tiles, trays, tokens and soft shadows; every readable letter stays in the DOM.
 *  Budget: one InstancedMesh per tile shape (every same-size tile in one draw), one instanced
 *  draw for all blob shadows, a 2x2 finish atlas picked per instance, a handful of lights, no post.
 *  Letters are NOT in the atlas on purpose: readable letters stay crisp DOM text in Andika. */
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

/** 2x2 finish atlas, near-white so instanceColor carries the hue:
 *  0 fine wood grain (tiles, ramp), 1 soft paint sheen (tokens), 2 felt (trays), 3 smooth (bin). */
function finishAtlas() {
  const S = 256, H = S / 2;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  let seed = 7;
  const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, S, S);
  // 0: wood grain (top left)
  for (let i = 0; i < 46; i++) {
    ctx.strokeStyle = `rgba(170, 130, 80, ${0.03 + r() * 0.05})`;
    ctx.lineWidth = 0.6 + r() * 1.6;
    const y = r() * H;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(H * 0.3, y + (r() - 0.5) * 8, H * 0.7, y + (r() - 0.5) * 8, H, y + (r() - 0.5) * 4);
    ctx.stroke();
  }
  // 1: paint sheen (top right)
  const g = ctx.createRadialGradient(H * 1.35, H * 0.3, 4, H * 1.5, H * 0.5, H * 0.7);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(225,225,225,1)');
  ctx.fillStyle = g;
  ctx.fillRect(H, 0, H, H);
  // 2: felt (bottom left)
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = `rgba(120, 90, 50, ${r() * 0.035})`;
    ctx.fillRect(r() * H, H + r() * H, 1.2, 1.2);
  }
  // 3: smooth (bottom right) stays white
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createTileScene({ canvas, background = '#d3e5f2' }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(background, 1);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(background);
  const camera = new THREE.OrthographicCamera(0, 1, 0, -1, -2000, 2000);
  camera.position.set(0, 0, 1000);

  scene.add(new THREE.HemisphereLight(0xeaf4ff, 0xc9a77e, 0.95));
  const key = new THREE.DirectionalLight(0xfff4e0, 1.6);
  key.position.set(-0.45, 0.6, 1);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffd8c0, 0.35);
  fill.position.set(0.6, -0.2, 0.8);
  scene.add(fill);

  const blob = blobTexture();
  const atlas = finishAtlas();
  const geoCache = new Map();
  const groups = new Map(); // geometry key -> { mesh, cap }
  const ATLAS_CELL = { tile: 0, ramp: 0, token: 1, tray: 2, bin: 3 };

  // Tile bodies: colour via instanceColor, finish via a per-instance atlas cell.
  const tileMat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.5, metalness: 0 });
  // Light tiles and trays: a warm emissive lift so white/cream read as white/cream, not grey-beige.
  const lightMat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.55, metalness: 0, emissive: 0xfff3e0, emissiveIntensity: 0.26 });
  tileMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec4 aCell;\n' + sh.vertexShader.replace(
      '#include <uv_vertex>',
      '#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv = aCell.xy + vMapUv * aCell.zw;\n#endif'
    );
  };
  tileMat.customProgramCacheKey = () => 'tile-atlas-v1';
  lightMat.onBeforeCompile = tileMat.onBeforeCompile;
  lightMat.customProgramCacheKey = () => 'tile-atlas-light-v1';

  // All blob shadows: one instanced quad with a per-instance opacity, depthWrite off.
  const SHADOW_CAP = 64;
  const shadowMat = new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false });
  shadowMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aOpacity;\nvarying float vOpacity;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vOpacity = aOpacity;');
    sh.fragmentShader = 'varying float vOpacity;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.a *= vOpacity;');
  };
  shadowMat.customProgramCacheKey = () => 'tile-shadow-v1';
  const shadowGeo = new THREE.PlaneGeometry(1, 1);
  const shadowOpacity = new THREE.InstancedBufferAttribute(new Float32Array(SHADOW_CAP), 1);
  shadowGeo.setAttribute('aOpacity', shadowOpacity);
  const shadows = new THREE.InstancedMesh(shadowGeo, shadowMat, SHADOW_CAP);
  shadows.count = 0;
  shadows.renderOrder = -1;
  scene.add(shadows);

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
    // Normalise UVs to the tile face (0..1) so one atlas cell covers it.
    const P = g.attributes.position, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i) / w + 0.5, P.getY(i) / h + 0.5);
    U.needsUpdate = true;
    geoCache.set(k, g);
    return g;
  }

  function group(key, item, need) {
    let gr = groups.get(key);
    if (!gr || gr.cap < need) {
      if (gr) { scene.remove(gr.mesh); gr.mesh.dispose(); }
      const cap = Math.max(8, need * 2);
      const geo = geometry(item).clone();
      geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
      // Tiles, trays and the ramp are the light pieces; tokens keep the plain material.
      const mesh = new THREE.InstancedMesh(geo, item.kind === 'token' ? tileMat : lightMat, cap);
      mesh.setColorAt(0, new THREE.Color());
      scene.add(mesh);
      gr = { mesh, cap };
      groups.set(key, gr);
    }
    return gr;
  }

  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
  const Z = new THREE.Vector3(0, 0, 1);

  function setItems(items) {
    const byKey = new Map();
    for (const item of items) {
      if (item.visible === false) continue;
      const key = `${item.kind}|${Math.round(item.w)}|${Math.round(item.h)}|${Math.round(item.depth ?? 18)}`;
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push(item);
    }
    for (const [key, gr] of groups) if (!byKey.has(key)) gr.mesh.count = 0;
    let sc = 0;
    for (const [key, list] of byKey) {
      const gr = group(key, list[0], list.length);
      const cell = gr.mesh.geometry.attributes.aCell;
      list.forEach((item, i) => {
        const lift = item.lift || 0;
        const sx = Math.abs(item.sx ?? 1);
        const sy = Math.abs(item.sy ?? 1);
        _p.set(item.x, -(item.y - lift), item.z ?? 0);
        _q.setFromAxisAngle(Z, item.rot || 0);
        _s.set(sx, sy, 1);
        gr.mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
        gr.mesh.setColorAt(i, _c.set(item.color));
        const c = ATLAS_CELL[item.id === 'bin' ? 'bin' : item.kind] ?? 0;
        cell.setXYZW(i, (c % 2) * 0.5 + 0.01, Math.floor(c / 2) * 0.5 + 0.01, 0.48, 0.48); // inset: no bleed between cells
        if (item.kind !== 'ramp' && item.shadow !== false && sc < SHADOW_CAP) {
          const sw = item.w * sx * (1 + lift / 300);
          const sh = item.h * 0.5 * (1 + lift / 300);
          _p.set(item.x + 6 + lift * 0.15, -(item.y + item.h * 0.42 * sy + 4), -50);
          shadows.setMatrixAt(sc, _m.compose(_p, _q.identity(), _s.set(sw * 1.15, sh, 1)));
          shadowOpacity.setX(sc, SHADOW_OPACITY * (item.opacity ?? 1) * Math.max(0.35, 1 - lift / 160));
          sc++;
        }
      });
      gr.mesh.count = list.length;
      gr.mesh.instanceMatrix.needsUpdate = true;
      gr.mesh.instanceColor.needsUpdate = true;
      cell.needsUpdate = true;
      gr.mesh.computeBoundingSphere(); // after placing instances
    }
    shadows.count = sc;
    shadows.instanceMatrix.needsUpdate = true;
    shadowOpacity.needsUpdate = true;
    shadows.computeBoundingSphere();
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
