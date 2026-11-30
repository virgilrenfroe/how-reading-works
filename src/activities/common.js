import { keepParams } from '../shell/env.js';
import { ICONS, iconButton } from '../shell/icons.js';

export const BASE = '../';

export async function loadContent() {
  const [seq, words] = await Promise.all([
    fetch(`${BASE}content/sequence.json`).then((r) => r.json()),
    fetch(`${BASE}content/words.json`).then((r) => r.json()),
  ]);
  return { seq, words: words.words };
}

export function pickWord(words, q) {
  const w = (q.get('w') || '').toLowerCase();
  return words.includes(w) ? w : words[0];
}

export function nextWord(words, w) {
  return words[(words.indexOf(w) + 1) % words.length];
}

export function homeLink() {
  const a = document.createElement('a');
  a.className = 'round-btn';
  a.href = keepParams('../');
  a.setAttribute('aria-label', 'All activities');
  a.innerHTML = ICONS.home;
  return a;
}

export function nextLink(word) {
  const a = document.createElement('a');
  a.className = 'round-btn';
  a.href = keepParams(`?w=${word}`);
  a.setAttribute('aria-label', 'Next word');
  a.innerHTML = ICONS.next;
  return a;
}

export { iconButton };

/** Cubic ease and a simple arc for flying tokens. */
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
