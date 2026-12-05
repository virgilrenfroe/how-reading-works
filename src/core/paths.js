/** Hand-authored polylines → arc-length samples, closest point, tangents. */

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function catmullRom(p0, p1, p2, p3, t, i) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1[i] +
      (-p0[i] + p2[i]) * t +
      (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 +
      (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3)
  );
}

function atCtrl(pts, i) {
  if (i < 0) return pts[0];
  if (i >= pts.length) return pts[pts.length - 1];
  return pts[i];
}

function sampleCatmull(points, n) {
  const out = [];
  const segs = points.length - 1;
  if (segs <= 0) return points.map((p) => p.slice());
  for (let s = 0; s < segs; s++) {
    const p0 = atCtrl(points, s - 1);
    const p1 = atCtrl(points, s);
    const p2 = atCtrl(points, s + 1);
    const p3 = atCtrl(points, s + 2);
    const count = s === segs - 1 ? n + 1 : n;
    for (let k = 0; k < count; k++) {
      const t = k / n;
      out.push([
        catmullRom(p0, p1, p2, p3, t, 0),
        catmullRom(p0, p1, p2, p3, t, 1),
        catmullRom(p0, p1, p2, p3, t, 2),
      ]);
    }
  }
  return out;
}

export function makeStroke(points, samples = 80) {
  const pts = sampleCatmull(points, Math.max(8, Math.round(samples / Math.max(1, points.length - 1))));
  const cum = [0];
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0];
    const dy = pts[i][1] - pts[i - 1][1];
    const dz = pts[i][2] - pts[i - 1][2];
    len += Math.hypot(dx, dy, dz);
    cum.push(len);
  }
  const total = len || 1;

  function at(t) {
    const s = clamp(t, 0, 1) * total;
    if (!pts.length) return [0, 0, 0];
    if (s <= 0 || pts.length === 1) return pts[0].slice();
    if (s >= total) return pts[pts.length - 1].slice();
    let i = 1;
    while (i < cum.length && cum[i] < s) i++;
    if (i >= pts.length) return pts[pts.length - 1].slice();
    const a = cum[i - 1];
    const b = cum[i] ?? a;
    const u = b === a ? 0 : (s - a) / (b - a);
    return [
      lerp(pts[i - 1][0], pts[i][0], u),
      lerp(pts[i - 1][1], pts[i][1], u),
      lerp(pts[i - 1][2], pts[i][2], u),
    ];
  }

  function tangent(t) {
    const d = 0.02;
    const a = at(t - d);
    const b = at(t + d);
    const x = b[0] - a[0];
    const y = b[1] - a[1];
    const z = b[2] - a[2];
    const m = Math.hypot(x, y, z) || 1;
    return [x / m, y / m, z / m];
  }

  function closestTFromScreen(sx, sy, project) {
    let bestD = Infinity;
    let bestT = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = project(pts[i]);
      const d = dist2(sx, sy, p.x, p.y);
      if (d < bestD) {
        bestD = d;
        bestT = cum[i] / total;
      }
    }
    // refine between neighbors
    const i = pts.findIndex((_, k) => cum[k] / total >= bestT);
    const lo = Math.max(0, (i === -1 ? pts.length - 1 : i) - 1);
    const hi = Math.min(pts.length - 1, lo + 2);
    const t0 = cum[lo] / total;
    const t1 = cum[hi] / total;
    const steps = 12;
    for (let k = 0; k <= steps; k++) {
      const t = lerp(t0, t1, k / steps);
      const p = project(at(t));
      const d = dist2(sx, sy, p.x, p.y);
      if (d < bestD) {
        bestD = d;
        bestT = t;
      }
    }
    return { t: clamp(bestT, 0, 1), dist: Math.sqrt(bestD) };
  }

  function pointsUpTo(t, minCount = 2) {
    const end = clamp(t, 0, 1);
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      if (cum[i] / total <= end) out.push(pts[i]);
    }
    const last = at(end);
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(prev[0] - last[0], prev[1] - last[1], prev[2] - last[2]) > 1e-4) {
      out.push(last);
    }
    if (out.length < minCount) {
      out.length = 0;
      out.push(at(0), last);
    }
    return out;
  }

  return {
    pts,
    length: total,
    at,
    tangent,
    closestTFromScreen,
    pointsUpTo,
    start: pts[0].slice(),
    end: pts[pts.length - 1].slice(),
  };
}

export function buildStrokes(data) {
  return data.strokes.map((s) => ({
    id: s.id,
    badge: s.badge,
    dot: !!s.dot,
    raw: s.points,
    path: makeStroke(s.points, 80),
  }));
}
