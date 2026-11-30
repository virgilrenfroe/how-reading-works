/** Per-instance variation for InstancedMesh copies, so no two look stamped out.
 *  Each instance gets aVary = (bend x, bend z, twist, -) seeded ONCE at load. The vertex shader
 *  bends the shape quadratically along its local y axis (u = (y - y0) / length) and twists it
 *  about y, all in the instance's own space, before the instance matrix applies.
 *  No CPU updates per frame and no negative scale. Chains onto any existing onBeforeCompile. */
export function addVariation(THREE, mesh, { y0 = 0, length = 1, bend = 0.08, twist = 0.4, seed = 1, key = 'vary' } = {}) {
  let s = seed >>> 0;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) - 0.5;
  const n = mesh.count;
  const a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    a[i * 4] = r() * 2 * bend;
    a[i * 4 + 1] = r() * 2 * bend;
    a[i * 4 + 2] = r() * 2 * twist;
  }
  mesh.geometry.setAttribute('aVary', new THREE.InstancedBufferAttribute(a, 4));
  const mat = mesh.material;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey() : '';
  mat.onBeforeCompile = (sh, renderer) => {
    if (prev) prev(sh, renderer);
    sh.vertexShader = 'attribute vec4 aVary;\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
  {
    float vu = clamp((position.y - (${y0.toFixed(4)})) / ${length.toFixed(4)}, 0.0, 1.0);
    float va = aVary.z * vu;
    objectNormal.xz = mat2(cos(va), sin(va), -sin(va), cos(va)) * objectNormal.xz;
  }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    float vu = clamp((position.y - (${y0.toFixed(4)})) / ${length.toFixed(4)}, 0.0, 1.0);
    float va = aVary.z * vu;
    transformed.xz = mat2(cos(va), sin(va), -sin(va), cos(va)) * transformed.xz;
    transformed.xz += aVary.xy * vu * vu * ${length.toFixed(4)};
  }`);
  };
  mat.customProgramCacheKey = () => `${prevKey}|${key}`;
  mesh.computeBoundingSphere(); // after placing instances
  return mesh;
}
