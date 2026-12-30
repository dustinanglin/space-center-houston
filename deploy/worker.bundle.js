// The small API that links the players' phone and the Mission Control page.
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const CODE = /^[A-Z2-9]{6}$/, CID = /^[a-f0-9]{24}$/;
const MAX_PHOTOS = 150, KEEP_PHOTOS = 14 * 86400000;
const TYPES = new Set(['grant', 'revoke', 'retry', 'msg', 'alarm', 'alarm-ok', 'alarm-cancel', 'clear', 'reset']);

async function sameKey(a, b) {
  const h = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  return x.reduce((d, v, i) => d | (v ^ y[i]), 0) === 0;
}

async function handleApi(request, env, path) {
  const db = env.DB, now = Date.now(), method = request.method;
  let body = {};
  if (method === 'POST') {
    const text = await request.text();
    if (text.length > (path === 'photo' ? 1100000 : 60000)) return json({ error: 'too big' }, 413);
    try { body = JSON.parse(text); } catch { return json({ error: 'bad json' }, 400); }
    if (!body || typeof body !== 'object') return json({ error: 'bad json' }, 400);
  }

  if (path === 'sync' && method === 'POST') {
    const s = body.state;
    if (!s || !CODE.test(s.code) || s.v !== 1) return json({ error: 'bad state' }, 400);
    await db.prepare('INSERT INTO games (code, state, created, updated) VALUES (?1, ?2, ?3, ?3) ON CONFLICT(code) DO UPDATE SET state = ?2, updated = ?3').bind(s.code, JSON.stringify(s), now).run();
    const { results } = await db.prepare('SELECT id, type, payload FROM commands WHERE code = ? AND id > ? ORDER BY id LIMIT 100').bind(s.code, Number(body.after) || 0).all();
    return json({ commands: results.map(r => ({ id: r.id, type: r.type, payload: JSON.parse(r.payload) })) });
  }

  const re = path.match(/^restore\/([^/]+)$/);
  if (re && method === 'GET') {
    const g = CODE.test(re[1]) && await db.prepare('SELECT state FROM games WHERE code = ?').bind(re[1]).first();
    return g ? json(JSON.parse(g.state)) : json({ error: 'not found' }, 404);
  }

  // Photos live in the private database. Reading one takes the crew code and the photo's own random id.
  if (path === 'photo' && method === 'POST') {
    const { code, cid, data } = body;
    if (!CODE.test(code) || !CID.test(cid) || !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(data)) return json({ error: 'bad photo' }, 400);
    if (!await db.prepare('SELECT 1 AS x FROM games WHERE code = ?').bind(code).first()) return json({ error: 'not found' }, 404);
    const { n } = await db.prepare('SELECT COUNT(*) AS n FROM photos WHERE code = ?').bind(code).first();
    if (n >= MAX_PHOTOS) return json({ error: 'too many photos' }, 409);
    await db.batch([
      db.prepare('INSERT OR IGNORE INTO photos (code, cid, data, at) VALUES (?, ?, ?, ?)').bind(code, cid, data, now),
      db.prepare('DELETE FROM photos WHERE at < ?').bind(now - KEEP_PHOTOS),
    ]);
    return json({ ok: true });
  }
  const ph = path.match(/^photo\/([^/]+)\/([^/]+)$/);
  if (ph && method === 'GET') {
    const p = CODE.test(ph[1]) && CID.test(ph[2]) && await db.prepare('SELECT data FROM photos WHERE code = ? AND cid = ?').bind(ph[1], ph[2]).first();
    if (!p) return json({ error: 'not found' }, 404);
    return new Response(Uint8Array.from(atob(p.data), c => c.charCodeAt(0)), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' } });
  }

  if (path.startsWith('host/')) {
    if (!env.HOST_KEY) return json({ error: 'HOST_KEY is not set' }, 503);
    if (!await sameKey(request.headers.get('x-host-key') || '', env.HOST_KEY)) return json({ error: 'wrong key' }, 401);
    if (path === 'host/games' && method === 'GET') {
      const { results } = await db.prepare('SELECT state, updated FROM games ORDER BY updated DESC LIMIT 12').all();
      const pend = await db.prepare('SELECT code, MAX(id) AS last FROM commands GROUP BY code').all();
      const last = Object.fromEntries(pend.results.map(r => [r.code, r.last]));
      return json({ now, games: results.map(r => { const s = JSON.parse(r.state); return { ...s, updated: r.updated, queued: (last[s.code] || 0) > (s.lastCmd || 0) }; }) });
    }
    if (path === 'host/command' && method === 'POST') {
      if (!CODE.test(body.code) || !TYPES.has(body.type)) return json({ error: 'bad command' }, 400);
      const payload = JSON.stringify(body.payload || {});
      if (payload.length > 2000) return json({ error: 'message too long' }, 400);
      const r = await db.prepare('INSERT INTO commands (code, type, payload, at) VALUES (?, ?, ?, ?)').bind(body.code, body.type, payload, now).run();
      if (body.type === 'reset') await db.prepare('DELETE FROM photos WHERE code = ?').bind(body.code).run();
      return json({ ok: true, id: r.meta.last_row_id });
    }
    if (path === 'host/delete' && method === 'POST') {
      if (!CODE.test(body.code)) return json({ error: 'bad code' }, 400);
      await db.batch([db.prepare('DELETE FROM games WHERE code = ?').bind(body.code), db.prepare('DELETE FROM commands WHERE code = ?').bind(body.code), db.prepare('DELETE FROM photos WHERE code = ?').bind(body.code)]);
      return json({ ok: true });
    }
  }
  return json({ error: 'not found' }, 404);
}

// Alternative entry for deploying through the Cloudflare API, where uploading the files in public/ is awkward.
// It copies each file once from this repo, at one fixed commit, into D1, then always serves the D1 copy.
// Needs: DB (D1), HOST_KEY (secret), COMMIT (plain text variable with a full commit id).

const BASE = '/jsc';
const REPO = 'dustinanglin/space-center-houston';
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', woff2: 'font/woff2' };
const OK = /^\/(index\.html|control\.html|sw\.js|icon\.svg|(css|js|fonts)\/[\w-]+\.(css|js|woff2))$/;

async function asset(env, path) {
  const key = env.COMMIT + path;
  const row = await env.DB.prepare('SELECT body FROM assets WHERE key = ?').bind(key).first();
  if (row) return Uint8Array.from(atob(row.body), c => c.charCodeAt(0));
  const r = await fetch(`https://raw.githubusercontent.com/${REPO}/${env.COMMIT}/public${path}`);
  if (!r.ok) return null;
  const bytes = new Uint8Array(await r.arrayBuffer());
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  await env.DB.prepare('INSERT OR REPLACE INTO assets (key, body) VALUES (?, ?)').bind(key, btoa(bin)).run();
  return bytes;
}

export default {
  async fetch(request, env) {
    let { pathname, search } = new URL(request.url);
    if (pathname === BASE) return new Response(null, { status: 302, headers: { location: `${BASE}/${search}` } });
    if (!pathname.startsWith(BASE + '/')) return new Response('Lost in space', { status: 404 });
    pathname = pathname.slice(BASE.length);
    try {
      if (pathname.startsWith('/api/')) return await handleApi(request, env, pathname.slice(5));
      if (pathname === '/') pathname = '/index.html';
      if (pathname === '/control') pathname = '/control.html';
      const body = OK.test(pathname) && await asset(env, pathname);
      if (!body) return new Response('Lost in space', { status: 404 });
      return new Response(body, { headers: { 'content-type': MIME[pathname.split('.').pop()], 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' } });
    } catch (e) { console.error(e); return new Response('{"error":"server error"}', { status: 500, headers: { 'content-type': 'application/json' } }); }
  },
};
