// The small API that links the players' phone and the Mission Control page.
import { news, pushKey, sendPush, validSub } from './push.js';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const CODE = /^[A-Z2-9]{6}$/, CID = /^[a-f0-9]{24}$/;
const MAX_PHOTOS = 150, KEEP_PHOTOS = 14 * 86400000;
const TYPES = new Set(['grant', 'revoke', 'retry', 'msg', 'alarm', 'alarm-ok', 'alarm-cancel', 'clear', 'reset']);

async function sameKey(a, b) {
  const h = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  return x.reduce((d, v, i) => d | (v ^ y[i]), 0) === 0;
}

// 'protected' games refuse restart and delete. 'deleted' games may not come back.
const flagOf = async (db, code) => (await db.prepare('SELECT flag FROM game_flags WHERE code = ?').bind(code).first())?.flag;

/** `later` keeps work going after the reply is sent. */
export async function handleApi(request, env, path, later = p => p) {
  const db = env.DB, now = Date.now(), method = request.method;
  let body = {};
  if (method === 'POST') {
    const text = await request.text();
    if (text.length > (path === 'photo' ? 1100000 : 60000)) return json({ error: 'too big' }, 413);
    try { body = JSON.parse(text); } catch { return json({ error: 'bad json' }, 400); }
    if (!body || typeof body !== 'object') return json({ error: 'bad json' }, 400);
  }

  // Several devices can share one crew code, so every saved state has a version number (sv). A device may only replace
  // the version it last saw. Otherwise it gets the newer one back, adds its own news to it and tries again.
  if (path === 'sync' && method === 'POST') {
    const s = body.state, code = body.code || s?.code;
    if (!CODE.test(code) || (s && (s.code !== code || s.v !== 1))) return json({ error: 'bad state' }, 400);
    // A phone still holding a deleted game is told so, or it would quietly bring the game back.
    if ((await flagOf(db, code)) === 'deleted') return json({ error: 'deleted' }, 410);
    const read = () => db.prepare('SELECT state FROM games WHERE code = ?').bind(code).first();
    const row = await read(), old = row && JSON.parse(row.state), at = old?.sv || 0;
    const stale = state => json({ state, commands: [] });
    let sv = at;
    if (body.base === undefined) {
      // A page opened before versions existed. It may carry on alone, but not overwrite a newer page.
      if (!s) return json({ error: 'bad state' }, 400);
      if (at) return json({ error: 'reload the page' }, 409);
      await db.prepare('INSERT INTO games (code, state, created, updated) VALUES (?1, ?2, ?3, ?3) ON CONFLICT(code) DO UPDATE SET state = ?2, updated = ?3').bind(code, JSON.stringify(s), now).run();
    } else if (!old) {
      if (!s) return json({ error: 'not found' }, 404);
      sv = 1;
      const r = await db.prepare('INSERT OR IGNORE INTO games (code, state, created, updated) VALUES (?, ?, ?, ?)').bind(code, JSON.stringify({ ...s, sv }), now, now).run();
      if (!r.meta.changes) return stale(JSON.parse((await read()).state));
    } else if (body.base !== at) {
      return stale(old);
    } else if (s) {
      sv = at + 1;
      const r = await db.prepare("UPDATE games SET state = ?, updated = ? WHERE code = ? AND COALESCE(json_extract(state, '$.sv'), 0) = ?").bind(JSON.stringify({ ...s, sv }), now, code, at).run();
      if (!r.meta.changes) { const n = await read(); return n ? stale(JSON.parse(n.state)) : json({ error: 'not found' }, 404); }
    } else await db.prepare('UPDATE games SET updated = ? WHERE code = ?').bind(now, code).run();
    const item = s && news(old, s);
    if (item) later(sendPush(db, new URL(request.url).origin + '/jsc/', item).catch(e => console.error(e)));
    const { results } = await db.prepare('SELECT id, type, payload FROM commands WHERE code = ? AND id > ? ORDER BY id LIMIT 100').bind(code, Number(body.after) || 0).all();
    return json({ sv, commands: results.map(r => ({ id: r.id, type: r.type, payload: JSON.parse(r.payload) })) });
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
      // With ?for=CODE only that game comes with its messages, which keeps a long list light.
      const only = new URL(request.url).searchParams.get('for');
      const { results } = await db.prepare(`SELECT state, created, updated FROM games ORDER BY updated DESC LIMIT ${only === null ? 12 : 60}`).all();
      const flags = await db.prepare("SELECT code FROM game_flags WHERE flag = 'protected'").all(), safe = new Set(flags.results.map(r => r.code));
      const pend = await db.prepare('SELECT code, MAX(id) AS last FROM commands GROUP BY code').all();
      const last = Object.fromEntries(pend.results.map(r => [r.code, r.last]));
      const full = results.some(r => JSON.parse(r.state).code === only) ? only : results[0] && JSON.parse(results[0].state).code;
      // Orders the crew's phone has not picked up yet, so Mission Control can show them as on their way.
      const { results: orders } = await db.prepare('SELECT id, type, payload FROM commands WHERE code = ? ORDER BY id DESC LIMIT 40').bind(full || '').all();
      const pending = s => orders.filter(o => o.id > (s.lastCmd || 0)).reverse().map(o => ({ type: o.type, mission: JSON.parse(o.payload).mission }));
      // A phone may go to sleep after a photo arrives but before it reports that, so look at the photos themselves.
      const arrived = new Set((await db.prepare('SELECT cid FROM photos WHERE code = ?').bind(full || '').all()).results.map(r => r.cid));
      return json({ now, games: results.map(r => { const s = JSON.parse(r.state); for (const l of s.log || []) if (l.photo && !l.sent && arrived.has(l.photo)) l.sent = true; return { ...s, ...(only !== null && s.code !== full ? { log: [] } : {}), created: r.created, updated: r.updated, protected: safe.has(s.code), queued: (last[s.code] || 0) > (s.lastCmd || 0), pending: s.code === full ? pending(s) : [] }; }) });
    }
    if (path === 'host/push-key' && method === 'GET') return json({ key: await pushKey(db) });
    if (path === 'host/push-on' && method === 'POST') {
      if (!validSub(body)) return json({ error: 'bad subscription' }, 400);
      await db.prepare('INSERT OR REPLACE INTO push_subs (endpoint, p256dh, auth, at) VALUES (?, ?, ?, ?)').bind(body.endpoint, body.keys.p256dh, body.keys.auth, now).run();
      return json({ ok: true });
    }
    if (path === 'host/push-off' && method === 'POST') {
      await db.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(String(body.endpoint)).run();
      return json({ ok: true });
    }
    if (path === 'host/push-test' && method === 'POST') return json({ sent: await sendPush(db, new URL(request.url).origin + '/jsc/', { title: 'Mission Control test', body: 'Alerts are working. The crew can reach you.' }) });
    if (path === 'host/command' && method === 'POST') {
      if (!CODE.test(body.code) || !TYPES.has(body.type)) return json({ error: 'bad command' }, 400);
      if (body.type === 'reset' && (await flagOf(db, body.code)) === 'protected') return json({ error: 'protected' }, 423);
      const payload = JSON.stringify(body.payload || {});
      if (payload.length > 2000) return json({ error: 'message too long' }, 400);
      const r = await db.prepare('INSERT INTO commands (code, type, payload, at) VALUES (?, ?, ?, ?)').bind(body.code, body.type, payload, now).run();
      if (body.type === 'reset') await db.prepare('DELETE FROM photos WHERE code = ?').bind(body.code).run();
      return json({ ok: true, id: r.meta.last_row_id });
    }
    if (path === 'host/protect' && method === 'POST') {
      if (!CODE.test(body.code) || !await db.prepare('SELECT 1 AS x FROM games WHERE code = ?').bind(body.code).first()) return json({ error: 'not found' }, 404);
      if (body.on) await db.prepare("INSERT OR REPLACE INTO game_flags (code, flag, at) VALUES (?, 'protected', ?)").bind(body.code, now).run();
      else await db.prepare("DELETE FROM game_flags WHERE code = ? AND flag = 'protected'").bind(body.code).run();
      return json({ ok: true });
    }
    if (path === 'host/delete' && method === 'POST') {
      if (!CODE.test(body.code)) return json({ error: 'bad code' }, 400);
      if ((await flagOf(db, body.code)) === 'protected') return json({ error: 'protected' }, 423);
      await db.batch([db.prepare("INSERT OR REPLACE INTO game_flags (code, flag, at) VALUES (?, 'deleted', ?)").bind(body.code, now), db.prepare('DELETE FROM games WHERE code = ?').bind(body.code), db.prepare('DELETE FROM commands WHERE code = ?').bind(body.code), db.prepare('DELETE FROM photos WHERE code = ?').bind(body.code)]);
      return json({ ok: true });
    }
  }
  return json({ error: 'not found' }, 404);
}
