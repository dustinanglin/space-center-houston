import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fakeD1 } from './dev-server.js';
import worker from '../deploy/worker.bundle.js';

test('bundle serves every file from the pinned commit, once', async t => {
  let n = 0; const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async u => { n++; assert.match(u, /\/abc\/public\//); return new Response(readFileSync(new URL('../public/' + u.split('/public/')[1], import.meta.url))); };
  const env = { DB: fakeD1(), HOST_KEY: 'k', COMMIT: 'abc' }, get = p => worker.fetch(new Request('https://x/jsc' + p), env);
  const files = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8').match(/FILES = \[(.*?)\]/s)[1].match(/'[^']+'/g).map(s => s.slice(1, -1));
  for (const f of [...files, 'sw.js']) assert.equal((await get('/' + f.replace('./', ''))).status, 200, f);
  const seen = n;
  const font = await get('/fonts/bungee.woff2');
  assert.equal(n, seen); assert.equal(font.headers.get('content-type'), 'font/woff2');
  assert.deepEqual(Buffer.from(await font.arrayBuffer()), readFileSync(new URL('../public/fonts/bungee.woff2', import.meta.url)));
  assert.equal((await get('/../src/api.js')).status, 404);
  assert.equal((await get('/api/host/games')).status, 401);
  assert.equal((await get('')).headers.get('location'), '/jsc/');
  assert.equal((await worker.fetch(new Request('https://x/'), env)).status, 404);
});
