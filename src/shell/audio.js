/** Plays pre-rendered audio files from this site only. Nothing is recorded. */
let manifest = null;
const cache = new Map();
let current = null;
let chain = 0;

export async function loadAudio(base) {
  const res = await fetch(`${base}audio/manifest.json`);
  manifest = await res.json();
  manifest.base = base;
  return manifest;
}

function src(kind, key) {
  const entry = manifest?.[kind]?.[key];
  if (!entry) return null;
  return manifest.base + entry.file;
}

function el(url) {
  let a = cache.get(url);
  if (!a) {
    a = new Audio(url);
    a.preload = 'auto';
    cache.set(url, a);
  }
  return a;
}

export function preload(items) {
  for (const [kind, key] of items) {
    const u = src(kind, key);
    if (u) el(u);
  }
}

export function stop() {
  chain++;
  if (current) {
    current.pause();
    current.currentTime = 0;
    current = null;
  }
}

function playOne(url, token) {
  return new Promise((resolve) => {
    if (!url || token !== chain) return resolve();
    const a = el(url);
    current = a;
    a.currentTime = 0;
    const done = () => {
      a.removeEventListener('ended', done);
      a.removeEventListener('error', done);
      resolve();
    };
    a.addEventListener('ended', done);
    a.addEventListener('error', done);
    const p = a.play();
    if (p && p.catch) p.catch(() => resolve());
  });
}

/** Play [kind, key] pairs in order with a small gap. Returns when all finish. */
export async function play(items, gapMs = 120) {
  stop();
  const token = chain;
  for (let i = 0; i < items.length; i++) {
    const [kind, key] = items[i];
    await playOne(src(kind, key), token);
    if (token !== chain) return false;
    if (i < items.length - 1) await new Promise((r) => setTimeout(r, gapMs));
  }
  return true;
}

export function phoneme(g) {
  return ['phonemes', g];
}
export function word(w) {
  return ['words', w];
}
