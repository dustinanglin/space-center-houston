import test from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { MISSIONS, CORE, ALARMS, ZONES, checkAnswer, readTime, marsTime } from '../public/js/missions.js';
import { newState, applyCommand, radioCode, tryAnswer, canLaunch, coreDone, LAUNCH_CODE, crewSays, askHint, latestPhoto, upgrade, pack, merge, endAlarm } from '../public/js/core.js';
import { SPOTS, planetScene, icon } from '../public/js/art.js';
import { handleApi } from '../src/api.js';
import { fakeD1 } from './dev-server.js';

const fresh = () => Object.assign(newState('ABCDEF'), { phase: 'play', ship: 'Comet' });

test('content is complete and codes are unique', () => {
  const codes = [...MISSIONS, ...ALARMS].map(m => m.code);
  assert.equal(new Set(codes).size, codes.length);
  assert.equal(CORE.length, 15);
  for (const m of MISSIONS) { assert.ok(ZONES[m.zone]); assert.ok(m.hint && m.fact && m.task && m.slot); if (m.type === 'answer' && !m.time) assert.ok(m.answers.length && m.placeholder); }
});
test('answers are forgiving but not wrong', () => {
  const m = id => MISSIONS.find(x => x.id === id);
  assert.equal(checkAnswer(m('air'), ' Duct-Tape! '), 'answer');
  assert.equal(checkAnswer(m('wings'), 'NASA 905'), 'answer');
  assert.equal(checkAnswer(m('power'), '4'), null);
  assert.equal(checkAnswer(m('legs'), 'touchdown'), 'code');
  assert.equal(checkAnswer(m('legs'), ''), null);
});
test('film answer: any wording with the pool in it counts', () => {
  const m = MISSIONS.find(x => x.id === 'film');
  for (const a of ['pool', 'In his swimming pool!', 'under water', 'at the bottom of a pool', 'popcorn']) assert.ok(checkAnswer(m, a), a);
  for (const a of ['', 'the moon', 'his bedroom']) assert.equal(checkAnswer(m, a), null);
});
test('crew patch: any crewmate counts, small typos are fine, Ride does not', () => {
  const m = MISSIONS.find(x => x.id === 'sally');
  for (const a of ['Crippen', 'cripen', 'HAUCK', 'Hauk', 'John Fabian', 'Thaggard', 'McBride', 'Mc Bride', 'Scully-Power', 'Ride and Thagard', 'Garneau', 'trailblazer']) assert.ok(checkAnswer(m, a), a);
  for (const a of ['', 'Ride', 'Sally Ride', 'Sally K. Ride', 'Challenger', 'Armstrong', 'NASA', 'bob', 'crew']) assert.equal(checkAnswer(m, a), null, a);
});
test('a retired task disappears cleanly from games that had it', () => {
  const s = fresh(); s.parts.glove = { at: 1, how: 'control' }; s.parts.legs = { at: 1, how: 'code' }; s.waiting.glove = 5; s.hints.glove = 5; s.unseen = ['glove', 'legs'];
  const u = upgrade(s); assert.deepEqual([Object.keys(u.parts), u.waiting, u.hints, u.unseen], [['legs'], {}, {}, ['legs']]);
  const m = merge(u, s, null); assert.ok(!m.parts.glove && !m.waiting.glove && m.parts.legs);
  assert.equal(applyCommand(u, { id: 1, type: 'grant', payload: { mission: 'glove' } }), null);
});
test('mission control can send a rating with its approval', () => {
  const s = fresh();
  assert.equal(applyCommand(s, { id: 1, type: 'grant', payload: { mission: 'secret', note: '10 out of 10' } }), 'part');
  assert.equal(s.log.at(-1).text, '10 out of 10'); assert.equal(s.log.at(-1).from, 'MISSION CONTROL');
});
test('mission control sees a photo that arrived even if the phone never said so', async () => {
  const env = { DB: fakeD1(), HOST_KEY: 'k' }, s = fresh();
  const call = (path, body, key) => handleApi(new Request('http://x/?for=ABCDEF', { method: body ? 'POST' : 'GET', headers: key ? { 'x-host-key': key } : {}, body: body && JSON.stringify(body) }), env, path);
  crewSays(s, 'Proof', { photo: CID });
  await call('sync', { code: s.code, base: -1, state: s, after: 0 });
  const sent = async () => (await (await call('host/games', null, 'k')).json()).games[0].log.at(-1).sent;
  assert.equal(await sent(), false);
  await call('photo', { code: s.code, cid: CID, data: JPEG }); assert.equal(await sent(), true);
});
test('every part has art and a place to fly to', () => {
  for (const m of MISSIONS) {
    assert.ok(SPOTS.ship[m.slot] || SPOTS.ground[m.slot], m.slot);
    assert.ok(icon(m.slot).includes('<path') || icon(m.slot).includes('<circle'), m.slot);
    const have = new Set([m.slot]); have.fresh = have.mark = m.slot; const svg = planetScene(have);
    assert.ok(svg.includes('id="mark"'), m.slot); assert.ok(!/undefined|NaN|\$\{/.test(svg), m.slot);
    if (!['power', 'suits'].includes(m.slot)) assert.ok(svg.includes('class="fresh"'), m.slot);
    assert.notEqual(planetScene(new Set()), planetScene(new Set([m.slot])));
  }
});
test('every page script parses', () => {
  for (const f of readdirSync('public/js')) { const r = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: readFileSync('public/js/' + f) }); assert.equal(r.status, 0, f + r.stderr); }
});
test('mars time: any real clock time counts, and is kept for Mission Control', () => {
  for (const [a, b] of [['14:05', '14:05'], ['2:05 PM', '14:05'], ['12:10 am', '00:10'], ['1405', '14:05'], ['905', '09:05'], ['14.05.33', '14:05:33'], ['24:39:35', '24:39:35'], ['MTC 7:08', '07:08']]) assert.equal(readTime(a), b);
  for (const a of ['', 'mars', '7', '14:75', '30:10', '15:00 pm']) assert.equal(readTime(a), null);
  assert.equal(marsTime(Date.UTC(2000, 0, 6)), '23:59'); // NASA's worked example: 23.99431 hours
  const s = fresh();
  assert.equal(tryAnswer(s, 'clock', 'late'), false); assert.ok(!s.parts.clock);
  assert.ok(tryAnswer(s, 'clock', '3:07')); assert.equal(s.parts.clock.said, '03:07');
  assert.ok(s.log.some(l => l.from === 'CREW' && l.text.includes('03:07'))); assert.equal(coreDone(s), 0);
  assert.equal(merge(s, fresh(), null).parts.clock?.said, '03:07');
  const t = fresh(); radioCode(t, 'ticktock'); assert.ok(t.parts.clock && !t.parts.clock.said);
});
test('every part can be won, then launch opens', () => {
  const s = fresh();
  for (const m of CORE) { assert.equal(canLaunch(s), false); assert.ok(m.type === 'answer' ? tryAnswer(s, m.id, m.names?.[0] || m.answers[0]) : radioCode(s, m.code) === 'part'); }
  assert.equal(coreDone(s), CORE.length); assert.equal(canLaunch(s), true);
});
test('commands apply once and in order', () => {
  const s = fresh();
  assert.equal(applyCommand(s, { id: 5, type: 'grant', payload: { mission: 'legs' } }), 'part');
  assert.equal(applyCommand(s, { id: 5, type: 'grant', payload: { mission: 'robot' } }), null);
  assert.equal(applyCommand(s, { id: 6, type: 'revoke', payload: { mission: 'legs' } }), 'change');
  assert.equal(coreDone(s), 0); assert.deepEqual(s.unseen, []);
  assert.equal(applyCommand(s, { id: 7, type: 'alarm', payload: { alarm: 'selfie' } }), 'alarm');
  assert.equal(applyCommand(s, { id: 8, type: 'alarm-ok' }), 'saved'); assert.equal(s.alarmsBeaten, 1);
  applyCommand(s, { id: 9, type: 'reset' });
  assert.equal(s.phase, 'intro'); assert.equal(s.lastCmd, 9); assert.equal(s.code, 'ABCDEF');
});
test('launch can be cleared by text code', () => { const s = fresh(); radioCode(s, LAUNCH_CODE.toLowerCase()); assert.ok(canLaunch(s)); });

test('api: sync, host orders, passcode', async () => {
  const env = { DB: fakeD1(), HOST_KEY: 'k' };
  const call = (path, body, key) => handleApi(new Request('http://x/', { method: body ? 'POST' : 'GET', headers: key ? { 'x-host-key': key } : {}, body: body && JSON.stringify(body) }), env, path);
  const s = fresh();
  assert.deepEqual((await (await call('sync', { state: s, after: 0 })).json()).commands, []);
  assert.equal((await call('host/games')).status, 401);
  assert.equal((await call('host/games', null, 'wrong')).status, 401);
  assert.equal((await call('host/command', { code: s.code, type: 'grant', payload: { mission: 'legs' } }, 'k')).status, 200);
  assert.equal((await call('host/command', { code: s.code, type: 'nope' }, 'k')).status, 400);
  assert.equal((await call('host/command', { code: s.code, type: 'msg', payload: { text: 'x'.repeat(3000) } }, 'k')).status, 400);
  const { commands } = await (await call('sync', { state: s, after: 0 })).json();
  assert.equal(commands.length, 1); applyCommand(s, commands[0]);
  assert.equal((await (await call('host/games', null, 'k')).json()).games[0].queued, true);
  assert.deepEqual((await (await call('sync', { state: s, after: s.lastCmd })).json()).commands, []);
  assert.equal((await (await call('restore/ABCDEF')).json()).ship, 'Comet');
  assert.equal((await call('restore/ZZZZZZ')).status, 404);
  assert.equal((await call('sync', { state: { code: 'x' } })).status, 400);
});

const CID = 'ab'.repeat(12), JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).toString('base64');
test('chat, hints and photos in the crew log', () => {
  const s = fresh();
  assert.equal(crewSays(s, '   '), false);
  assert.ok(crewSays(s, 'Hello'));
  assert.ok(askHint(s, 'legs')); assert.equal(askHint(s, 'legs'), false);
  applyCommand(s, { id: 1, type: 'msg', payload: { text: 'Look up', mission: 'legs' } }); assert.deepEqual(s.hints, {});
  crewSays(s, '', { photo: CID, ref: 'legs' }); assert.ok(s.waiting.legs); assert.equal(latestPhoto(s, 'legs').photo, CID);
  for (let i = 0; i < 400; i++) crewSays(s, 'x'.repeat(300));
  assert.ok(JSON.stringify(s).length < 40000);
});
test('a game saved by the first version still works', () => {
  const old = fresh(); delete old.hints; old.parts.legs = { at: 1, how: 'code' };
  const s = upgrade(old); assert.deepEqual(s.hints, {}); assert.ok(s.parts.legs); assert.ok(askHint(s, 'robot'));
});
test('api: photos need the crew code and id, and go when the game restarts', async () => {
  const env = { DB: fakeD1(), HOST_KEY: 'k' };
  const call = (path, body, key) => handleApi(new Request('http://x/', { method: body ? 'POST' : 'GET', headers: key ? { 'x-host-key': key } : {}, body: body && JSON.stringify(body) }), env, path);
  const up = o => call('photo', { code: 'ABCDEF', cid: CID, data: JPEG, ...o });
  assert.equal((await up()).status, 404);
  await call('sync', { state: fresh(), after: 0 });
  assert.equal((await up({ data: Buffer.from('<html>').toString('base64') })).status, 400);
  assert.equal((await up({ cid: '../x' })).status, 400);
  assert.equal((await up({ data: '/9j/' + 'A'.repeat(1200000) })).status, 413);
  assert.equal((await up()).status, 200); assert.equal((await up()).status, 200);
  const r = await call(`photo/ABCDEF/${CID}`); assert.equal(r.headers.get('content-type'), 'image/jpeg');
  assert.equal(Buffer.from(await r.arrayBuffer()).toString('base64'), JPEG);
  assert.equal((await call(`photo/ABCDEG/${CID}`)).status, 404);
  await call('host/command', { code: 'ABCDEF', type: 'reset' }, 'k');
  assert.equal((await call(`photo/ABCDEF/${CID}`)).status, 404);
});

test('api: protect, delete and no return from deletion', async () => {
  const env = { DB: fakeD1(), HOST_KEY: 'k' };
  const call = (path, body, key) => handleApi(new Request('http://x/' + path, { method: body ? 'POST' : 'GET', headers: key ? { 'x-host-key': key } : {}, body: body && JSON.stringify(body) }), env, path.split('?')[0]);
  const a = fresh(), b = Object.assign(fresh(), { code: 'BBBBBB' }); crewSays(a, 'hi'); crewSays(b, 'yo');
  for (const s of [a, b]) await call('sync', { state: s, after: 0 });
  const list = async q => Object.fromEntries((await (await call('host/games' + q, null, 'k')).json()).games.map(g => [g.code, g]));
  assert.equal((await list('')).ABCDEF.log.length, 1, 'older pages still get everything');
  let l = await list('?for=BBBBBB'); assert.equal(l.ABCDEF.log.length, 0); assert.equal(l.BBBBBB.log.length, 1);
  assert.equal((await call('host/protect', { code: 'ABCDEF', on: true })).status, 401);
  assert.equal((await call('host/protect', { code: 'ABCDEF', on: true }, 'k')).status, 200);
  assert.equal((await list('?for=')).ABCDEF.protected, true);
  assert.equal((await call('host/delete', { code: 'ABCDEF' }, 'k')).status, 423);
  assert.equal((await call('host/command', { code: 'ABCDEF', type: 'reset' }, 'k')).status, 423);
  assert.equal((await call('host/command', { code: 'ABCDEF', type: 'msg', payload: { text: 'x' } }, 'k')).status, 200);
  assert.equal((await call('host/delete', { code: 'BBBBBB' }, 'k')).status, 200);
  assert.equal((await call('sync', { state: b, after: 0 })).status, 410);
  assert.deepEqual(Object.keys(await list('?for=')), ['ABCDEF']);
  await call('host/protect', { code: 'ABCDEF', on: false }, 'k');
  assert.equal((await call('host/delete', { code: 'ABCDEF' }, 'k')).status, 200);
});

// Plays one device: the same steps as sync() in game.js.
function device(call, s) {
  const d = { s: structuredClone(s), snap: null, async sync() {
    for (let i = 0; i < 6; i++) {
      const text = pack(d.s), r = await call('sync', { code: d.s.code, base: d.snap ? d.snap.sv : -1, after: d.s.lastCmd, ...(d.snap?.text !== text ? { state: JSON.parse(text) } : {}) });
      const o = await r.json(); assert.equal(r.status, 200);
      if (o.state) { d.s = merge(d.s, o.state, d.snap && JSON.parse(d.snap.text)); d.snap = { sv: o.state.sv || 0, text: pack(upgrade(o.state)) }; continue; }
      d.snap = { sv: o.sv, text }; for (const c of o.commands) applyCommand(d.s, c);
      if (pack(d.s) === d.snap.text) return;
    }
    assert.fail('never settled');
  } };
  return d;
}
test('two devices with one crew code never lose each other\'s photos or progress', async () => {
  const env = { DB: fakeD1(), HOST_KEY: 'k' };
  const call = (path, body, key) => handleApi(new Request('http://x/' + path, { method: 'POST', headers: key ? { 'x-host-key': key } : {}, body: JSON.stringify(body) }), env, path);
  const host = (type, payload) => call('host/command', { code: 'ABCDEF', type, payload }, 'k');
  const s = Object.assign(fresh(), { startedAt: 5 }), a = device(call, s), b = device(call, s);
  await a.sync(); await b.sync();
  crewSays(a.s, 'Photo', { photo: CID, ref: 'legs' }, 100); await a.sync(); a.s.log[0].sent = true; await a.sync();
  crewSays(b.s, 'From the browser', {}, 101); tryAnswer(b.s, 'power', 'six', 102); await b.sync();
  await a.sync();
  for (const d of [a, b]) { assert.equal(latestPhoto(d.s, 'legs').sent, true); assert.ok(d.s.waiting.legs); assert.ok(d.s.parts.power); assert.ok(d.s.log.some(l => l.text === 'From the browser')); }
  assert.deepEqual(a.s.unseen, ['power']);
  // both change something, and both receive the same order, before either saves
  await host('grant', { mission: 'legs' }); crewSays(a.s, 'one', {}, 200); crewSays(b.s, 'two', {}, 201);
  await Promise.all([a.sync(), b.sync()]); await a.sync(); await b.sync(); await a.sync();
  assert.equal(pack(a.s), pack(b.s)); assert.ok(a.s.parts.legs); assert.deepEqual(a.s.waiting, {});
  assert.equal(a.s.log.filter(l => l.text === 'Landing Legs recovered.').length, 1); assert.ok(a.s.log.some(l => l.text === 'one') && a.s.log.some(l => l.text === 'two'));
  // an order to take a part back is not undone by the other device
  await host('revoke', { mission: 'legs' }); await a.sync(); crewSays(b.s, 'late', {}, 300); await b.sync(); await a.sync(); assert.ok(!a.s.parts.legs && !b.s.parts.legs);
  // alarm beaten on one device ends on both
  await host('alarm', { alarm: 'valves' }); await a.sync(); await b.sync(); assert.ok(a.s.alarm && b.s.alarm);
  endAlarm(a.s, true); await a.sync(); await b.sync(); assert.equal(b.s.alarm, null); assert.equal(b.s.alarmsBeaten, 1);
  // restart wins over leftovers
  await host('reset'); await a.sync(); crewSays(b.s, 'ghost', {}, 400); await b.sync(); assert.equal(b.s.phase, 'intro'); assert.deepEqual(b.s.log, []);
  // a page from before this fix can't overwrite
  assert.equal((await call('sync', { state: s, after: 0 })).status, 409);
});
test('a phone updating mid-game keeps what only it knew', async () => {
  const env = { DB: fakeD1(), HOST_KEY: 'k' }, call = (path, body) => handleApi(new Request('http://x/' + path, { method: 'POST', body: JSON.stringify(body) }), env, path);
  const s = Object.assign(fresh(), { startedAt: 5 }); tryAnswer(s, 'power', '6', 50); assert.equal((await call('sync', { state: s, after: 0 })).status, 200);
  tryAnswer(s, 'engine', '9', 60); crewSays(s, 'hi', {}, 61); const d = device(call, upgrade(s)); await d.sync();
  const saved = JSON.parse((await env.DB.prepare('SELECT state FROM games').first()).state); assert.ok(saved.parts.power && saved.parts.engine); assert.equal(saved.log.filter(l => l.text === 'hi').length, 1); assert.equal(saved.sv, 1);
});
