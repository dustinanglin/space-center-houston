// The small API that links the players' phone and the Mission Control page.
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const CODE = /^[A-Z2-9]{6}$/;
const TYPES = new Set(['grant', 'revoke', 'retry', 'msg', 'alarm', 'alarm-ok', 'alarm-cancel', 'clear', 'reset']);

async function sameKey(a, b) {
  const h = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  return x.reduce((d, v, i) => d | (v ^ y[i]), 0) === 0;
}

export async function handleApi(request, env, path) {
  const db = env.DB, now = Date.now(), method = request.method;
  let body = {};
  if (method === 'POST') {
    const text = await request.text();
    if (text.length > 40000) return json({ error: 'too big' }, 413);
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
      return json({ ok: true, id: r.meta.last_row_id });
    }
    if (path === 'host/delete' && method === 'POST') {
      if (!CODE.test(body.code)) return json({ error: 'bad code' }, 400);
      await db.batch([db.prepare('DELETE FROM games WHERE code = ?').bind(body.code), db.prepare('DELETE FROM commands WHERE code = ?').bind(body.code)]);
      return json({ ok: true });
    }
  }
  return json({ error: 'not found' }, 404);
}
