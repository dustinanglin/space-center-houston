// Game rules with no screen or network code, so they can be tested on their own.
import { MISSIONS, CORE, ALARMS, byId, normalize, checkAnswer } from './missions.js';

export const LAUNCH_CODE = 'GOFORLAUNCH';
export const ALLCLEAR_CODE = 'ALLCLEAR';
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function newCode(rand = n => crypto.getRandomValues(new Uint32Array(n))) {
  return Array.from(rand(6), x => ALPHA[x % ALPHA.length]).join('');
}

export function newState(code) {
  return { v: 1, code, ship: '', crew: ['', ''], phase: 'intro', parts: {}, waiting: {}, tries: {}, unseen: [],
    hints: {}, log: [], alarm: null, alarmsBeaten: 0, clearance: false, lastCmd: 0, startedAt: 0, launchedAt: 0 };
}

/** Games saved by an earlier version get any fields added since. */
export const upgrade = s => ({ ...newState(s.code), ...s });

export function say(s, text, from = 'MISSION CONTROL', now = Date.now(), extra = {}) {
  s.log.push({ t: now, from, text, ...extra });
  while (s.log.length > 150 || (s.log.length > 1 && JSON.stringify(s.log).length > 24000)) s.log.shift();
}

/** A message from the players. `photo` is the id of a picture that uploads separately. */
export function crewSays(s, text, { photo, ref } = {}, now = Date.now()) {
  text = String(text || '').trim().slice(0, 300);
  if (!text && !photo) return false;
  say(s, text, 'CREW', now, { ...(photo ? { photo, sent: false } : {}), ...(ref ? { ref } : {}) });
  if (photo && byId(ref) && !s.parts[ref]) { s.waiting[ref] = now; delete s.hints[ref]; }
  if (photo && ref === 'alarm' && s.alarm) s.alarm.sent = true;
  return true;
}

export function askHint(s, id, now = Date.now()) {
  if (!byId(id) || s.hints[id]) return false;
  s.hints[id] = now;
  return crewSays(s, `We need a hint for the ${byId(id).part}, please!`, { ref: id }, now);
}

/** The newest picture sent for a mission, or for the current alarm. */
export const latestPhoto = (s, ref) => s.log.findLast?.(l => l.photo && l.ref === ref) ?? s.log.filter(l => l.photo && l.ref === ref).pop();

export function grant(s, id, how, now = Date.now()) {
  const m = byId(id);
  if (!m || s.parts[id]) return false;
  s.parts[id] = { at: now, how };
  delete s.waiting[id]; delete s.hints[id];
  s.unseen.push(id);
  say(s, `${m.part} recovered.`, 'SHIP COMPUTER', now);
  if (!m.bonus && coreDone(s) === CORE.length) say(s, 'All systems repaired. The launch console is unlocked!', 'SHIP COMPUTER', now);
  return true;
}

export const coreDone = s => CORE.filter(m => s.parts[m.id]).length;
export const canLaunch = s => s.clearance || coreDone(s) === CORE.length;
export const slots = s => new Set(MISSIONS.filter(m => s.parts[m.id]).map(m => m.slot));

export function startAlarm(s, a, now = Date.now()) {
  const secs = Math.min(3600, Math.max(20, Number(a.secs) || 180));
  s.alarm = { id: a.id || 'custom', kind: a.kind === 'valves' ? 'valves' : 'photo', title: String(a.title || 'Master alarm').slice(0, 60),
    text: String(a.text || '').slice(0, 400), startedAt: now, endsAt: now + secs * 1000, sent: false };
  say(s, `MASTER ALARM: ${s.alarm.title}`, 'SHIP COMPUTER', now);
}

export function endAlarm(s, won, now = Date.now()) {
  if (!s.alarm) return false;
  say(s, won ? `${s.alarm.title}: crisis averted. Nice work, crew.` : `${s.alarm.title}: alarm cancelled.`, 'MISSION CONTROL', now);
  if (won) s.alarmsBeaten++;
  s.alarm = null;
  return true;
}

/** Apply one command from the Mission Control page. Commands arrive in order and are applied once. */
export function applyCommand(s, cmd, now = Date.now()) {
  if (cmd.id <= s.lastCmd) return null;
  s.lastCmd = cmd.id;
  const p = cmd.payload || {};
  switch (cmd.type) {
    case 'grant': return grant(s, p.mission, 'control', now) ? 'part' : null;
    case 'revoke':
      if (!s.parts[p.mission] && !s.waiting[p.mission]) return null;
      delete s.parts[p.mission]; delete s.waiting[p.mission];
      s.unseen = s.unseen.filter(x => x !== p.mission);
      return 'change';
    case 'retry':
      delete s.waiting[p.mission];
      say(s, p.text || 'We could not confirm that photo. Please try another one.', undefined, now);
      return 'message';
    case 'msg': if (!p.text) return null; delete s.hints[p.mission]; say(s, String(p.text).slice(0, 500), undefined, now); return 'message';
    case 'alarm': {
      const a = p.alarm ? ALARMS.find(x => x.id === p.alarm) : p;
      if (!a || s.phase !== 'play') return null;
      startAlarm(s, { ...a, secs: p.secs || a.secs }, now); return 'alarm';
    }
    case 'alarm-ok': return endAlarm(s, true, now) ? 'saved' : null;
    case 'alarm-cancel': return endAlarm(s, false, now) ? 'change' : null;
    case 'clear': s.clearance = true; say(s, 'You are cleared for launch. Go to the ship when ready.', undefined, now); return 'message';
    case 'reset': { const n = newState(s.code); n.lastCmd = s.lastCmd; for (const k of Object.keys(s)) delete s[k]; Object.assign(s, n); return 'reset'; }
  }
  return null;
}

/** Words typed into the radio. They work with no signal at all. */
export function radioCode(s, text, now = Date.now()) {
  const v = normalize(text);
  if (!v) return null;
  const m = MISSIONS.find(x => normalize(x.code) === v);
  if (m) return grant(s, m.id, 'code', now) ? 'part' : 'already';
  const a = ALARMS.find(x => normalize(x.code) === v);
  if (a) { startAlarm(s, a, now); return 'alarm'; }
  if (v === normalize(LAUNCH_CODE)) { s.clearance = true; say(s, 'You are cleared for launch.', undefined, now); return 'message'; }
  if (v === normalize(ALLCLEAR_CODE)) return endAlarm(s, true, now) ? 'saved' : 'already';
  return null;
}

export function tryAnswer(s, id, text, now = Date.now()) {
  const m = byId(id), r = m && checkAnswer(m, text);
  if (r) { grant(s, id, r, now); return true; }
  s.tries[id] = (s.tries[id] || 0) + 1;
  return false;
}
