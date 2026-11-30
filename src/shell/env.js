/** Page environment: motion, fallback, WebGL support, DPR cap. Nothing is stored. */
export function readEnv() {
  const q = new URLSearchParams(location.search);
  const reduceMotion =
    q.get('motion') === 'reduce' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const forceFallback = q.get('fallback') === '1';
  return { q, reduceMotion, forceFallback };
}

export function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** DPR is capped at 1.5 everywhere (phones and desktops). */
export function cappedDpr() {
  return Math.min(window.devicePixelRatio || 1, 1.5);
}

/** Carry the motion choice across links without storing it. */
export function keepParams(href) {
  const q = new URLSearchParams(location.search);
  const u = new URL(href, location.href);
  if (q.get('motion') === 'reduce') u.searchParams.set('motion', 'reduce');
  if (q.get('fallback') === '1') u.searchParams.set('fallback', '1');
  return u.pathname + u.search;
}

/** Swap a WebGL canvas for a fresh one (a lost GL canvas cannot give a 2D context). */
export function freshCanvas(old) {
  const c = document.createElement('canvas');
  c.id = old.id;
  c.className = old.className;
  c.setAttribute('aria-hidden', 'true');
  old.replaceWith(c);
  return c;
}
