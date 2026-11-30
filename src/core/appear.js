/** Generic appear pose for any letter object in the recipe layer.
 *  Drop/grow in, then 2–3 decaying squash-and-stretch bounces (~0.85s).
 *  Reduced-motion: snap to rest, no bounce.
 */

export const APPEAR_DURATION = 0.85;

const REST = { scaleX: 1, scaleY: 1, scaleZ: 1, y: 0, shadowScale: 1, opacity: 1 };

export function appearPose(t, reducedMotion = false) {
  if (reducedMotion || t >= 1) return { ...REST };
  const u = Math.max(0, Math.min(1, t));
  // 0..0.32: drop from above while growing; 0.32..1: three decaying bounces, then settle.
  const land = 0.32;
  if (u < land) {
    const p = u / land;
    const p2 = p * p;
    const y = (1 - p2) * 0.72;
    const grow = 0.22 + 0.78 * p;
    // Slight stretch on the way down, ready to squash on impact.
    const sy = grow * (1 + 0.08 * p);
    const sx = grow * (1 - 0.04 * p);
    const shadowScale = 0.4 + 0.35 * p;
    return { scaleX: sx, scaleY: sy, scaleZ: sx, y, shadowScale, opacity: Math.min(1, 0.35 + p * 1.2) };
  }

  const b = (u - land) / (1 - land); // 0..1 after landing
  const periods = [0.36, 0.28, 0.2];
  const heights = [0.16, 0.07, 0.028];
  const squashAmt = [0.16, 0.10, 0.05];
  let acc = 0;
  for (let i = 0; i < periods.length; i++) {
    if (b <= acc + periods[i]) {
      const local = (b - acc) / periods[i];
      const y = 4 * heights[i] * local * (1 - local);
      // 1 at impact (start/end), -1 at the peak → squash then stretch then squash.
      const impact = Math.cos(local * Math.PI * 2);
      const amt = squashAmt[i];
      const sy = 1 - impact * amt;
      const sx = 1 + impact * amt * 0.55;
      // Shadow widens on squash/contact and shrinks while the object is in the air.
      const shadowScale = (1 + impact * amt * 0.55) * (1 - y * 1.35);
      return { scaleX: sx, scaleY: sy, scaleZ: sx, y, shadowScale: Math.max(0.42, shadowScale), opacity: 1 };
    }
    acc += periods[i];
  }
  // Brief settle after the last bounce.
  const local = Math.min(1, (b - acc) / Math.max(0.001, 1 - acc));
  const d = (1 - local) * 0.03;
  return { scaleX: 1 + d * 0.4, scaleY: 1 - d, scaleZ: 1 + d * 0.4, y: 0, shadowScale: 1 + d * 0.25, opacity: 1 };
}
