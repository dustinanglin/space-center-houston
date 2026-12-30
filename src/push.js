// Web push for Mission Control: signing (RFC 8292) and encryption (RFC 8291) with the built-in crypto.
// The signing key is made on first use and kept in the private database, so there is no secret to set up.
const text = s => new TextEncoder().encode(s);
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const join = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
// Only real push services, so the server can't be pointed at other addresses.
const PUSH_HOST = /^([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8));
}

export async function encryptPush(message, p256dh, auth) {
  const ua = unb64u(p256dh), salt = crypto.getRandomValues(new Uint8Array(16)), EC = { name: 'ECDH', namedCurve: 'P-256' };
  const pair = await crypto.subtle.generateKey(EC, true, ['deriveBits']);
  const mine = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', ua, EC, false, []) }, pair.privateKey, 256));
  const ikm = await hkdf(unb64u(auth), shared, join(text('WebPush: info\0'), ua, mine), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(salt, ikm, text('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await hkdf(salt, ikm, text('Content-Encoding: nonce\0'), 12);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(text(message), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, 65]), mine, sealed);
}

async function signingKey(db) {
  const read = () => db.prepare("SELECT value FROM settings WHERE key = 'push'").first();
  let row = await read();
  if (!row) {
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const value = JSON.stringify({ jwk: await crypto.subtle.exportKey('jwk', pair.privateKey), pub: b64u(await crypto.subtle.exportKey('raw', pair.publicKey)) });
    await db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('push', ?)").bind(value).run();
    row = await read(); // whichever request got there first wins
  }
  return JSON.parse(row.value);
}
export const pushKey = async db => (await signingKey(db)).pub;

export function validSub(s) {
  try {
    const u = new URL(s.endpoint);
    return u.protocol === 'https:' && PUSH_HOST.test(u.hostname) && s.endpoint.length < 1000 && unb64u(s.keys.p256dh).length === 65 && unb64u(s.keys.auth).length === 16;
  } catch { return false; }
}

/** Sends to every phone that turned alerts on. Returns one status per phone, or 0 if the service was unreachable. */
export async function sendPush(db, base, { title, body, at = '' }) {
  const { results } = await db.prepare('SELECT endpoint, p256dh, auth FROM push_subs LIMIT 10').all();
  if (!results.length) return [];
  const { jwk, pub } = await signingKey(db);
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  // The "web_push" form lets newer iPhones show the alert even if the page's background script is gone.
  const message = JSON.stringify({ web_push: 8030, notification: { title, body: body.slice(0, 300), navigate: base + 'control' + at } });
  return Promise.all(results.map(async s => {
    try {
      const head = [{ typ: 'JWT', alg: 'ES256' }, { aud: new URL(s.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: base }].map(x => b64u(text(JSON.stringify(x)))).join('.');
      const sig = b64u(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text(head)));
      const r = await fetch(s.endpoint, { method: 'POST', body: await encryptPush(message, s.p256dh, s.auth),
        headers: { authorization: `vapid t=${head}.${sig}, k=${pub}`, 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '3600', urgency: 'high' } });
      if (r.status === 404 || r.status === 410) await db.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(s.endpoint).run();
      else if (!r.ok) console.error('push refused', r.status, (await r.text()).slice(0, 200));
      return r.status;
    } catch (e) { console.error('push failed', e); return 0; }
  }));
}

/** What Mission Control should hear about, given the game before and after a sync. */
export function news(before, after) {
  const list = s => (s?.log || []).filter(l => l.from === 'CREW' && (!l.photo || l.sent)), id = l => `${l.t}/${l.photo || ''}`;
  const known = new Set(list(before).map(id)), fresh = list(after).filter(l => !known.has(id(l)));
  const ship = after.ship || 'The crew';
  if (after.phase === 'launched' && before && before.phase !== 'launched') return { title: `${ship} has launched!`, body: 'They escaped the planet. Meet them at the gift shop.', at: `#game=${after.code}` };
  if (!fresh.length) return null;
  const l = fresh[fresh.length - 1];
  return { title: l.photo ? `New photo from ${ship}` : `Message from ${ship}`, body: (l.text || 'Open Mission Control to see it.') + (fresh.length > 1 ? ` (and ${fresh.length - 1} more)` : ''), at: `#game=${after.code}${l.photo ? `&photo=${l.photo}` : ''}` };
}
