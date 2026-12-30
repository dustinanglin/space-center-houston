// Runs the whole game locally with Node 22 or later: npm run dev
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleApi } from '../src/api.js';

export function fakeD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const prep = (sql, args = []) => {
    const named = /\?\d/.test(sql), a = () => named ? [Object.fromEntries(args.map((v, i) => [`?${i + 1}`, v]))] : args;
    return { bind: (...x) => prep(sql, x), run: async () => { const r = db.prepare(sql).run(...a()); return { meta: { last_row_id: Number(r.lastInsertRowid), changes: Number(r.changes) } }; },
      all: async () => ({ results: db.prepare(sql).all(...a()) }), first: async () => db.prepare(sql).get(...a()) ?? null };
  };
  return { prepare: prep, batch: async l => { for (const s of l) await s.run(); } };
}
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', png: 'image/png', mp4: 'video/mp4', webmanifest: 'application/manifest+json' };
export function serve(port = 8787, key = 'test') {
  const env = { DB: fakeD1(), HOST_KEY: key };
  return new Promise(ok => { const s = http.createServer(async (q, r) => {
    let path = new URL(q.url, 'http://x').pathname;
    if (path === '/jsc') { r.writeHead(302, { location: '/jsc/' }); return r.end(); }
    if (!path.startsWith('/jsc/')) { r.writeHead(404); return r.end(); }
    path = path.slice(4);
    if (path.startsWith('/api/')) {
      let body = ''; for await (const c of q) body += c;
      const res = await handleApi(new Request('http://x' + q.url, { method: q.method, headers: q.headers, body: q.method === 'POST' ? body : undefined }), env, path.slice(5));
      r.writeHead(res.status, Object.fromEntries(res.headers)); return r.end(Buffer.from(await res.arrayBuffer()));
    }
    let f = path === '/' ? '/index.html' : path === '/control' ? '/control.html' : path;
    try { const d = await readFile(new URL('../public' + f, import.meta.url)); r.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); } catch { r.writeHead(404); r.end(); }
  }).listen(port, () => ok(s)); });
}
if (process.argv[1]?.endsWith('dev-server.js')) { await serve(); console.log('Game: http://localhost:8787/jsc/   Mission Control: http://localhost:8787/jsc/control (passcode: test)'); }
