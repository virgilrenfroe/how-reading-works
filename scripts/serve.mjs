#!/usr/bin/env node
// Local test server: serves only the shipped files, with the same headers as the Caddyfile.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { SERVED } from './check-content-served.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PORT = Number(process.env.PORT || 4173);
const CSP = fs.readFileSync(path.join(ROOT, 'scripts/csp.txt'), 'utf8').trim() + "; frame-ancestors 'none'";
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };

http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const rel = p.replace(/^\/+/, '');
  const top = rel.split('/')[0];
  const file = path.join(ROOT, rel);
  const headers = {
    'Content-Security-Policy': CSP,
    'Permissions-Policy': 'microphone=(), camera=(), geolocation=()',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  };
  if (!SERVED.includes(top) || !file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    if (fs.existsSync(path.join(file, 'index.html')) && SERVED.includes(top)) {
      res.writeHead(308, { ...headers, Location: p + '/' });
      return res.end();
    }
    res.writeHead(404, headers);
    return res.end('Not found');
  }
  res.writeHead(200, { ...headers, 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log(`serving on http://127.0.0.1:${PORT}/`));
