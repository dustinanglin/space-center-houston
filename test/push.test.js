import test from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, hkdfSync, createDecipheriv, randomBytes, createPublicKey, verify } from 'node:crypto';
import { handleApi } from '../src/api.js';
import { news, validSub } from '../src/push.js';
import { newState, crewSays } from '../public/js/core.js';
import { fakeD1 } from './dev-server.js';

// Plays the part of the phone, using Node's own crypto rather than the code under test.
function phone() {
  const ec = createECDH('prime256v1'); ec.generateKeys(); const auth = randomBytes(16);
  return { sub: { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: ec.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } },
    open(buf) {
      const salt = buf.subarray(0, 16), len = buf[20], as = buf.subarray(21, 21 + len), data = buf.subarray(21 + len);
      const ikm = Buffer.from(hkdfSync('sha256', ec.computeSecret(as), auth, Buffer.concat([Buffer.from('WebPush: info\0'), ec.getPublicKey(), as]), 32));
      const k = i => Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from(i[0]), i[1]));
      const d = createDecipheriv('aes-128-gcm', k(['Content-Encoding: aes128gcm\0', 16]), k(['Content-Encoding: nonce\0', 12])); d.setAuthTag(data.subarray(-16));
      const out = Buffer.concat([d.update(data.subarray(0, -16)), d.final()]); assert.equal(out.at(-1), 2); return JSON.parse(out.subarray(0, -1));
    } };
}

test('crew messages reach a subscribed phone, signed and encrypted', async t => {
  const env = { DB: fakeD1(), HOST_KEY: 'k' }, ph = phone(), sent = []; let status = 201;
  const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (u, o) => { sent.push([u, o]); return new Response('', { status }); };
  const jobs = [], call = (path, body, key = 'k') => handleApi(new Request('https://space.example/jsc/api/' + path, { method: body ? 'POST' : 'GET', headers: { 'x-host-key': key }, body: body && JSON.stringify(body) }), env, path, p => jobs.push(p));
  const s = Object.assign(newState('ABCDEF'), { ship: 'Comet', phase: 'play' });
  assert.equal((await call('host/push-on', ph.sub, 'bad')).status, 401);
  assert.equal((await call('host/push-on', { ...ph.sub, endpoint: 'https://evil.example/x' })).status, 400);
  assert.equal((await call('host/push-on', ph.sub)).status, 200);
  const { key } = await (await call('host/push-key')).json(); assert.equal((await (await call('host/push-key')).json()).key, key);
  await call('sync', { state: s, after: 0 }); assert.equal(jobs.length, 0);
  crewSays(s, 'Where is the robot?'); await call('sync', { state: s, after: 0 }); await Promise.all(jobs);
  assert.equal(sent.length, 1);
  const [url, o] = sent[0], m = ph.open(Buffer.from(o.body));
  assert.equal(url, ph.sub.endpoint); assert.equal(m.notification.title, 'Message from Comet'); assert.equal(m.notification.body, 'Where is the robot?'); assert.equal(m.notification.navigate, 'https://space.example/jsc/control#game=ABCDEF'); assert.equal(m.web_push, 8030);
  const [, jwt, k] = o.headers.authorization.match(/^vapid t=(.+), k=(.+)$/); assert.equal(k, key);
  const raw = Buffer.from(key, 'base64url'), [h, c, sig] = jwt.split('.');
  const pub = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') } });
  assert.ok(verify('sha256', Buffer.from(`${h}.${c}`), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url')));
  assert.equal(JSON.parse(Buffer.from(c, 'base64url')).aud, 'https://web.push.apple.com');
  await call('sync', { state: s, after: 0 }); assert.equal(jobs.length, 1, 'no repeat alert');
  assert.deepEqual(await (await call('host/push-test', {})).json(), { sent: [201] });
  status = 410; await call('host/push-test', {}); assert.deepEqual(await (await call('host/push-test', {})).json(), { sent: [] });
});
test('photos alert once they have arrived, and launch alerts too', () => {
  const s = Object.assign(newState('ABCDEF'), { ship: 'Comet', phase: 'play' }), copy = () => structuredClone(s);
  const a = copy(); crewSays(s, 'Photo for the Landing Legs', { photo: 'ab'.repeat(12), ref: 'legs' });
  const b = copy(); assert.equal(news(a, b), null);
  s.log[0].sent = true; assert.match(news(b, s).title, /photo/i);
  const c = copy(); s.phase = 'launched'; assert.match(news(c, s).title, /launched/);
  assert.equal(validSub({ endpoint: 'https://push.apple.com.evil.example/' }), false);
});
