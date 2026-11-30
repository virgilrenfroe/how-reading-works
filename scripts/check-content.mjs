#!/usr/bin/env node
/**
 * Release gate for how-reading-works. Runs in CI and inside the Docker build,
 * so a failing check means no image and no deploy.
 *
 *   node scripts/check-content.mjs                 # release channel (strict)
 *   node scripts/check-content.mjs --channel=preview
 *
 * Preview builds may carry placeholder phoneme audio; they are listed as
 * NOT RELEASE-READY. The release channel fails on any placeholder.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const arg = process.argv.find((a) => a.startsWith('--channel='));
const CHANNEL = (arg ? arg.split('=')[1] : process.env.RELEASE_CHANNEL || 'release').trim();
if (!['release', 'preview'].includes(CHANNEL)) {
  console.error(`Unknown channel "${CHANNEL}". Use release or preview.`);
  process.exit(2);
}

/** Files and folders that are copied into the served image (must match the Dockerfile). */
import { SERVED } from './check-content-served.mjs';

const failures = [];
const notReady = [];
const passes = [];
let section = '';
function begin(name) { section = name; }
function fail(msg) { failures.push(`[${section}] ${msg}`); }
function pass(msg) { passes.push(`[${section}] ${msg}`); }

const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const readJson = (p) => JSON.parse(read(p));
const exists = (p) => fs.existsSync(path.join(ROOT, p));
const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, p))).digest('hex');
function walk(rel) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) return [];
  if (fs.statSync(abs).isFile()) return [rel];
  return fs.readdirSync(abs).flatMap((f) => walk(path.join(rel, f)));
}

// ---------- 1. Pinned sources ----------
begin('sources');
const sources = readJson('data/SOURCES.json');
for (const s of sources.files) {
  if (!exists(s.path)) { fail(`${s.path} is missing`); continue; }
  const got = sha256(s.path);
  if (got !== s.sha256) fail(`${s.path} does not match its pinned source (sha256 ${got.slice(0, 12)}… vs ${s.sha256.slice(0, 12)}…)`);
  else pass(`${s.path} matches ${s.source}`);
}

// ---------- 2. CMUdict ----------
begin('cmudict');
const ARPABET = new Set('AA AE AH AO AW AY B CH D DH EH ER EY F G HH IH IY JH K L M N NG OW OY P R S SH T TH UH UW V W Y Z ZH'.split(' '));
const VOWELS = new Set('AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW'.split(' '));
const dict = new Map();
for (const line of read('data/cmudict.dict').split('\n')) {
  const clean = line.split('#')[0].trim();
  if (!clean) continue;
  const [head, ...ph] = clean.split(/\s+/);
  const w = head.replace(/\(\d+\)$/, '');
  if (!dict.has(w)) dict.set(w, []);
  dict.get(w).push(ph.map((p) => p.replace(/[012]$/, '')));
}
if (dict.size < 100000) fail(`CMUdict looks truncated (${dict.size} words)`);
else pass(`${dict.size} headwords loaded`);
const pron = (w) => dict.get(w) || [];

// ---------- 3. Sequence ----------
begin('sequence');
const seq = readJson('content/sequence.json');
const g2p = new Map();
for (const g of seq.graphemes) {
  if (g2p.has(g.g)) fail(`grapheme "${g.g}" is listed twice`);
  if (!ARPABET.has(g.phoneme)) fail(`grapheme "${g.g}" maps to unknown phoneme ${g.phoneme}`);
  g2p.set(g.g, g.phoneme);
}
pass(`taught graphemes: ${[...g2p.keys()].join(' ')}`);

// ---------- 4. Words: decodable, in order, box counts ----------
begin('words');
const { words } = readJson('content/words.json');
const seen = new Set();
const boxTable = [];
for (const w of words) {
  if (seen.has(w)) fail(`"${w}" is listed twice`);
  seen.add(w);
  if (!/^[a-z]+$/.test(w)) { fail(`"${w}" must be lowercase letters only`); continue; }
  const untaught = [...w].filter((ch) => !g2p.has(ch));
  if (untaught.length) { fail(`"${w}" uses untaught letters: ${untaught.join(' ')}`); continue; }
  const prons = pron(w);
  if (!prons.length) { fail(`"${w}" is not in CMUdict`); continue; }
  const expected = [...w].map((ch) => g2p.get(ch));
  const match = prons.find((p) => p.length === expected.length && p.every((ph, i) => ph === expected[i]));
  if (!match) {
    fail(`"${w}" does not decode with taught sounds: expected ${expected.join(' ')}, CMUdict has ${prons.map((p) => p.join(' ')).join(' | ')}`);
    continue;
  }
  boxTable.push(`${w}=${match.length} (${match.join(' ')})`);
}
if (words.length !== 12) fail(`slice 1 needs 12 words, found ${words.length}`);
if (!failures.some((f) => f.startsWith('[words]'))) pass(`12 decodable CVC words; Sound Boxes counts: ${boxTable.join(', ')}`);

// ---------- 5. Letters (Trace and Sound) ----------
begin('letters');
const BADGES = new Set(['up-left', 'up-right', 'left', 'right', 'down']);
for (const [g, ph] of g2p) {
  const file = `content/letters/${g}.json`;
  if (!exists(file)) { fail(`${file} is missing`); continue; }
  const d = readJson(file);
  if (d.letter !== g) fail(`${file}: letter is "${d.letter}", expected "${g}"`);
  if (d.sound !== ph) fail(`${file}: sound ${d.sound} does not match the sequence (${ph})`);
  const kp = pron(d.word);
  if (!kp.length) fail(`${file}: keyword "${d.word}" is not in CMUdict`);
  else if (!kp.some((p) => p[0] === ph)) fail(`${file}: keyword "${d.word}" starts with ${kp.map((p) => p[0]).join('/')} in CMUdict, not ${ph}`);
  if (d.word[0] !== g) fail(`${file}: keyword "${d.word}" does not start with the letter ${g}`);
  if (d.object?.word !== d.word) fail(`${file}: object word must equal the keyword`);
  const strokes = d.strokes || [];
  if (!strokes.length) fail(`${file}: no strokes`);
  strokes.forEach((s, i) => {
    if (s.id !== i + 1) fail(`${file}: stroke ${i + 1} has id ${s.id}`);
    if (!BADGES.has(s.badge)) fail(`${file}: stroke ${s.id} badge "${s.badge}" is not allowed`);
    if (!Array.isArray(s.points) || s.points.length < 2) fail(`${file}: stroke ${s.id} needs at least 2 points`);
    for (const p of s.points || []) {
      if (p.length !== 3 || !p.every(Number.isFinite)) fail(`${file}: stroke ${s.id} has a bad point`);
      else if (Math.abs(p[0]) > 1.2 || p[1] < 0 || p[1] > 2.6) fail(`${file}: stroke ${s.id} point ${p} is outside the stage`);
    }
    if (s.dot) {
      const [a, b] = [s.points[0], s.points[s.points.length - 1]];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.2) fail(`${file}: dot stroke ${s.id} is too long for a tap`);
    }
  });
  // Orientation: the scene is y-up (baseline 0.7, x-height 1.95). Every letter here starts its
  // first stroke in the top half, so a flipped path (font y-down copied as-is) fails.
  if (strokes[0]?.points?.[0] && strokes[0].points[0][1] < 1.325) fail(`${file}: stroke 1 starts in the bottom half; is the y axis flipped?`);
  // Smoothness: no sharp kinks inside a curved stroke.
  for (const st of strokes) {
    const P = st.points || [];
    if (st.dot || P.length < 5) continue;
    for (let k = 1; k < P.length - 1; k++) {
      const a = Math.atan2(P[k][1] - P[k - 1][1], P[k][0] - P[k - 1][0]);
      const b = Math.atan2(P[k + 1][1] - P[k][1], P[k + 1][0] - P[k][0]);
      let d = Math.abs(b - a);
      if (d > Math.PI) d = 2 * Math.PI - d;
      if (d > (40 * Math.PI) / 180) { fail(`${file}: stroke ${st.id} has a sharp kink at point ${k}`); break; }
    }
  }
  pass(`${g}: ${strokes.length} stroke(s), keyword "${d.word}" starts with ${ph}`);
}

// ---------- 6. Audio ----------
begin('audio');
const man = exists('audio/manifest.json') ? readJson('audio/manifest.json') : (fail('audio/manifest.json is missing'), { phonemes: {}, words: {} });
const VOICES = new Set(['ljspeech', 'kristin']);
const MAX_BYTES = 80 * 1024;
const used = new Set();
function checkAudio(kind, key, needVoice) {
  const e = man[kind]?.[key];
  if (!e) { fail(`no ${kind} audio for "${key}"`); return; }
  used.add(e.file);
  if (!exists(e.file)) { fail(`${e.file} is missing`); return; }
  const size = fs.statSync(path.join(ROOT, e.file)).size;
  if (size < 500) fail(`${e.file} is empty or too short (${size} bytes)`);
  if (size > MAX_BYTES) fail(`${e.file} is over the ${MAX_BYTES / 1024} KB budget (${Math.round(size / 1024)} KB)`);
  if (needVoice && !VOICES.has(e.voice)) fail(`${e.file}: voice "${e.voice}" is not an approved public-domain-data voice`);
  if (e.placeholder) {
    if (!/PLACEHOLDER/.test(e.file)) fail(`${e.file} is a placeholder but its file name does not say PLACEHOLDER`);
    notReady.push(`${e.file} (placeholder ${kind.slice(0, -1)} "${key}", waiting for the human recording)`);
  } else if (/PLACEHOLDER/.test(e.file)) fail(`${e.file} is named PLACEHOLDER but is not marked as one`);
  if (kind === 'phonemes' && !e.placeholder && !e.release) fail(`${e.file}: a real phoneme clip must name its signed CC0 release`);
}
for (const g of g2p.keys()) checkAudio('phonemes', g, false);
for (const w of words) checkAudio('words', w, true);
for (const g of g2p.keys()) {
  const d = exists(`content/letters/${g}.json`) ? readJson(`content/letters/${g}.json`) : null;
  if (d && !words.includes(d.word)) checkAudio('words', d.word, true);
}
for (const f of [...walk('audio/phonemes'), ...walk('audio/words')]) {
  if (!used.has(f.split(path.sep).join('/'))) fail(`${f} is not in the manifest (orphan file)`);
}
if (!failures.some((f) => f.startsWith('[audio]'))) pass(`${used.size} clips present, sized, and in the manifest`);

// ---------- 7. Contrast ----------
begin('contrast');
const tokens = Object.fromEntries([...read('src/shell/tokens.css').matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
function lum(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const PAIRS = [
  ['ink', 'paper', 4.5], ['ink', 'peach', 4.5], ['ink-soft', 'paper', 4.5], ['ink-soft', 'peach', 4.5],
  ['paper', 'sound-blue', 4.5], ['paper', 'tomato', 4.5], ['paper', 'plum', 4.5], ['ink', 'honey', 4.5],
  ['paper', 'night', 4.5], ['tomato', 'paper', 4.5], ['paper', 'ink', 4.5],
  ['sound-blue', 'paper', 3], ['sound-blue', 'scene', 3], ['ink', 'scene', 4.5],
  ['ink', 'wood', 4.5], ['ink', 'wood-light', 4.5], ['ink-soft', 'wood-light', 4.5], ['paper', 'tomato', 4.5], ['ink', 'wood-edge', 3],
  ['paper', 'navy', 4.5], ['paper', 'cobalt', 4.5], ['ink', 'coral', 4.5], ['ink-soft', 'paper', 4.5],
];
for (const [f, b, min] of PAIRS) {
  if (!tokens[f] || !tokens[b]) { fail(`token --${f} or --${b} is missing`); continue; }
  const r = ratio(tokens[f], tokens[b]);
  if (r < min) fail(`--${f} on --${b} is ${r.toFixed(2)}:1, needs ${min}:1`);
}
if (!failures.some((f) => f.startsWith('[contrast]'))) pass(`${PAIRS.length} token pairs meet their floors`);

// ---------- 8. Served files: privacy, copy, names ----------
const served = SERVED.flatMap(walk).map((f) => f.split(path.sep).join('/'));
const textFiles = served.filter((f) => /\.(html|js|css|json|txt|md)$/.test(f));
const ownCode = textFiles.filter((f) => !f.startsWith('vendor/'));
const htmlFiles = served.filter((f) => f.endsWith('.html'));

begin('privacy');
const BANNED_API = /\b(localStorage|sessionStorage|indexedDB|document\.cookie|sendBeacon|getUserMedia|mediaDevices|SpeechRecognition|webkitSpeechRecognition|speechSynthesis|geolocation|serviceWorker|WebSocket|EventSource|RTCPeerConnection)\b/;
for (const f of served.filter((x) => /\.(html|js)$/.test(x))) {
  const t = read(f);
  const m = t.match(BANNED_API);
  if (m) fail(`${f} uses ${m[1]}`);
}
for (const f of ownCode.filter((x) => /\.(html|js|css|json)$/.test(x))) {
  const t = read(f);
  const urls = [...t.matchAll(/(?:https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}[^\s"'`)<]*/gi)].map((m) => m[0]);
  if (urls.length) fail(`${f} names an outside address: ${urls[0]}`);
}
const CSP = read('scripts/csp.txt').trim();
if (!/connect-src 'self'/.test(CSP) || /unsafe-(inline|eval)/.test(CSP)) fail('scripts/csp.txt must keep connect-src \'self\' and forbid unsafe-inline/eval');
for (const f of htmlFiles) {
  const t = read(f);
  const meta = t.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
  if (!meta || meta[1] !== CSP) fail(`${f} is missing the exact CSP meta tag`);
  if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(t)) fail(`${f} has an inline script`);
  if (/\sstyle="/i.test(t)) fail(`${f} has an inline style attribute (blocked by CSP)`);
  if (/<(script|link|img|audio|source|iframe)[^>]+(src|href)="(https?:)?\/\//i.test(t)) fail(`${f} loads something from another site`);
}
const caddy = read('Caddyfile');
if (!caddy.includes(`Content-Security-Policy "${CSP}; frame-ancestors 'none'"`)) fail('Caddyfile must send the same CSP plus frame-ancestors \'none\'');
if (!/Permissions-Policy "[^"]*microphone=\(\)/.test(caddy)) fail('Caddyfile must send Permissions-Policy with microphone=()');
if (/^\s*log\b/m.test(caddy)) fail('Caddyfile must not enable access logs');
if (!failures.some((f) => f.startsWith('[privacy]'))) pass(`${served.length} served files: no storage, mic, speech or tracking APIs; no outside addresses; CSP on ${htmlFiles.length} pages and in the server headers`);

begin('gpl');
const pkg = readJson('package.json');
const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
const bad = deps.filter((d) => /piper|kokoro|phonemizer|espeak|onnxruntime/i.test(d));
if (bad.length) fail(`package.json must not depend on ${bad.join(', ')}`);
const gplFiles = served.filter((f) => /espeak|piper|onnx|\.wasm$/i.test(f));
if (gplFiles.length) fail(`served tree contains speech-engine files: ${gplFiles.join(', ')}`);
if (!failures.some((f) => f.startsWith('[gpl]'))) pass('only audio files ship; no speech engine code or models');

begin('copy');
const blockHashes = new Set(read('scripts/name-blocklist.sha256').split('\n').filter((l) => /^[0-9a-f]{64}$/.test(l)));
for (const f of ownCode) {
  const tokensIn = read(f).toLowerCase().match(/[a-z0-9]+/g) || [];
  for (const tok of new Set(tokensIn)) {
    if (blockHashes.has(crypto.createHash('sha256').update(tok).digest('hex'))) fail(`${f} contains a blocked personal name`);
  }
}
// Learner frames: no developer or status words in what a child can see or hear.
const STATUS = /\b(todo|fixme|debug|fps|beta|alpha|prototype|placeholder|lorem|preview|test mode|draft|status|loading|error|webgl|wip)\b/i;
function visibleStrings(file) {
  const t = read(file);
  if (file.endsWith('.html')) {
    return [
      ...t.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, '\n').split('\n'),
      ...[...t.matchAll(/(aria-label|title|alt)="([^"]*)"/g)].map((m) => m[2]),
    ].map((s) => s.trim()).filter(Boolean);
  }
  // JS: strings that become text, labels, or announcements.
  const out = [];
  for (const m of t.matchAll(/(?:textContent\s*=|announce\(|setAttribute\('aria-(?:label|valuetext)',|label:)\s*(`[^`]*`|'[^']*'|"[^"]*")/g)) out.push(m[1]);
  return out;
}
const learner = [...htmlFiles.filter((f) => f !== 'index.html'), ...ownCode.filter((f) => /^src\/(activities|shell)\/.*\.js$/.test(f))];
for (const f of learner) {
  for (const s of visibleStrings(f)) {
    const m = s.match(STATUS);
    if (m) fail(`${f}: learner-facing text contains "${m[1]}": ${s.slice(0, 60)}`);
  }
}
const home = read('index.html');
if (!/Education use:<\/strong> early reading practice for pre-K to grade 3/.test(home)) fail('index.html must state the education use (early reading, pre-K to grade 3)');
if (!failures.some((f) => f.startsWith('[copy]'))) pass('no blocked names, no status words in learner frames, education use stated');

// ---------- 9. Dockerfile ships exactly the served tree, after this check ----------
begin('deploy');
const docker = read('Dockerfile');
if (!/RUN node scripts\/check-content\.mjs --channel=\$\{?RELEASE_CHANNEL\}?/.test(docker)) fail('Dockerfile must run this check before building the image');
for (const s of SERVED) if (!new RegExp(`COPY --from=check /app/${s.replace('.', '\\.')} `).test(docker)) fail(`Dockerfile does not copy ${s} from the checked stage`);
const copies = [...docker.matchAll(/COPY --from=check \/app\/(\S+) /g)].map((m) => m[1]);
const extra = copies.filter((c) => !SERVED.includes(c));
if (extra.length) fail(`Dockerfile ships files outside the served list: ${extra.join(', ')}`);
if (!failures.some((f) => f.startsWith('[deploy]'))) pass('image is built only after this check passes, from the checked files');

// ---------- Report ----------
console.log(`how-reading-works content check · channel: ${CHANNEL}`);
for (const p of passes) console.log(`PASS ${p}`);
for (const f of failures) console.log(`FAIL ${f}`);
if (notReady.length) {
  console.log(`\nNOT RELEASE-READY (${notReady.length}):`);
  for (const n of notReady) console.log(`  - ${n}`);
}
const releaseBlock = CHANNEL === 'release' && notReady.length > 0;
if (failures.length || releaseBlock) {
  console.log(`\nRESULT: BLOCKED (${failures.length} failure(s)${releaseBlock ? `, ${notReady.length} placeholder(s) on the release channel` : ''})`);
  process.exit(1);
}
console.log(`\nRESULT: OK for ${CHANNEL}${notReady.length ? ' (preview only: not release-ready)' : ''}`);
