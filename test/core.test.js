import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS, CORE, ALARMS, ZONES, checkAnswer } from '../public/js/missions.js';
import { newState, applyCommand, radioCode, tryAnswer, canLaunch, coreDone, LAUNCH_CODE } from '../public/js/core.js';
import { handleApi } from '../src/api.js';
import { fakeD1 } from './dev-server.js';

const fresh = () => Object.assign(newState('ABCDEF'), { phase: 'play', ship: 'Comet' });

test('content is complete and codes are unique', () => {
  const codes = [...MISSIONS, ...ALARMS].map(m => m.code);
  assert.equal(new Set(codes).size, codes.length);
  assert.equal(CORE.length, 10);
  for (const m of MISSIONS) { assert.ok(ZONES[m.zone]); assert.ok(m.hint && m.fact && m.task && m.slot); if (m.type === 'answer') assert.ok(m.answers.length && m.placeholder); }
});
test('answers are forgiving but not wrong', () => {
  const m = id => MISSIONS.find(x => x.id === id);
  assert.equal(checkAnswer(m('air'), ' Duct-Tape! '), 'answer');
  assert.equal(checkAnswer(m('wings'), 'NASA 905'), 'answer');
  assert.equal(checkAnswer(m('power'), '4'), null);
  assert.equal(checkAnswer(m('legs'), 'touchdown'), 'code');
  assert.equal(checkAnswer(m('legs'), ''), null);
});
test('every part can be won, then launch opens', () => {
  const s = fresh();
  for (const m of CORE) { assert.equal(canLaunch(s), false); assert.ok(m.type === 'answer' ? tryAnswer(s, m.id, m.answers[0]) : radioCode(s, m.code) === 'part'); }
  assert.equal(coreDone(s), 10); assert.equal(canLaunch(s), true);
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
  assert.deepEqual(await (await call('sync', { state: s, after: 0 })).json(), { commands: [] });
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
