// Game rules with no screen or network code, so they can be tested on their own.
import { RETIRED, MISSIONS, CORE, ALARMS, byId, normalize, checkAnswer, readTime } from './missions.js';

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
export function upgrade(s) {
  const n = { ...newState(s.code), ...s };
  for (const id of RETIRED) {
    for (const k of ['parts', 'waiting', 'tries', 'hints']) if (n[k]?.[id]) { n[k] = { ...n[k] }; delete n[k][id]; }
    n.unseen = n.unseen.filter(x => x !== id);
  }
  return n;
}

export function say(s, text, from = 'MISSION CONTROL', now = Date.now(), extra = {}) {
  s.log.push({ t: now, from, text, ...extra });
  while (s.log.length > 150 || (s.log.length > 1 && JSON.stringify(s.log).length > 24000)) s.log.shift();
}

// ---------- one game on several devices ----------
/** The shared part of a game. Celebrations still to show, and the version number, belong to one device. */
export const pack = s => { const { unseen, sv, ...rest } = s; return JSON.stringify(rest); };
const keyOf = l => `${l.t}|${l.from}|${l.photo || l.text}`;

/**
 * Another device saved first. Start from its version and add what happened here since `snap`, the last version both agreed on.
 * Orders from Mission Control are not copied: the shared version says which ones it has, and the rest arrive again.
 */
export function merge(mine, theirs, snap) {
  const out = upgrade(copy(theirs)), old = snap || { log: [], parts: {}, waiting: {}, hints: {} };
  out.unseen = [];
  if (mine.startedAt === theirs.startedAt && mine.phase !== 'intro') {
    const known = new Set((old.log || []).map(keyOf)), have = new Map(out.log.map(l => [keyOf(l), l]));
    for (const l of mine.log) {
      const same = have.get(keyOf(l));
      if (same) { if (l.sent) same.sent = true; if (l.failed) same.failed = true; continue; }
      if (l.from !== 'CREW' || known.has(keyOf(l))) continue;
      out.log.push({ ...l });
      if (l.ref === 'alarm' && out.alarm) out.alarm.sent = true;
    }
    for (const [id, p] of Object.entries(mine.parts)) if (!out.parts[id] && !old.parts[id] && p.how !== 'control') { grant(out, id, p.how, p.at); if (p.said && out.parts[id]) out.parts[id].said = p.said; }
    out.unseen = [];
    for (const k of ['waiting', 'hints']) for (const [id, t] of Object.entries(mine[k])) if (!out.parts[id] && !out[k][id] && old[k]?.[id] !== t) out[k][id] = t;
    for (const [id, n] of Object.entries(mine.tries)) out.tries[id] = Math.max(n, out.tries[id] || 0);
    if (out.alarm && mine.endedAlarm === out.alarm.startedAt) { out.alarm = null; out.endedAlarm = mine.endedAlarm; }
    if (mine.alarm?.local && !out.alarm && out.endedAlarm !== mine.alarm.startedAt && old.alarm?.startedAt !== mine.alarm.startedAt) out.alarm = { ...mine.alarm };
    out.alarmsBeaten = Math.max(out.alarmsBeaten, mine.alarmsBeaten);
    out.clearance ||= mine.clearance;
    if (mine.phase === 'launched' && out.phase !== 'launched') { out.phase = 'launched'; out.launchedAt = mine.launchedAt; }
    out.log.sort((a, b) => a.t - b.t);
    // Celebrate here too when the other device found something.
    out.unseen = [...mine.unseen.filter(id => out.parts[id]), ...Object.keys(out.parts).filter(id => !mine.parts[id] && byId(id))];
  }
  return out;
}
const copy = o => JSON.parse(JSON.stringify(o));

/** A message from the players. `photo` is the id of a picture that uploads separately. */
export function crewSays(s, text, { photo, ref } = {}, now = Date.now()) {
  text = String(text || '').trim().slice(0, 300);
  if (!text && !photo) return false;
  say(s, text, 'CREW', now, { ...(photo ? { photo, sent: false } : {}), ...(ref ? { ref } : {}), ...(ref === 'alarm' && s.alarm ? { alarm: s.alarm.startedAt } : {}) });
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
  s.endedAlarm = s.alarm.startedAt;
  s.alarm = null;
  return true;
}

/** Apply one command from the Mission Control page. Commands arrive in order and are applied once. */
export function applyCommand(s, cmd, now = Date.now()) {
  if (cmd.id <= s.lastCmd) return null;
  s.lastCmd = cmd.id;
  const p = cmd.payload || {};
  switch (cmd.type) {
    case 'grant':
      if (!grant(s, p.mission, 'control', now)) return null;
      if (p.note) say(s, String(p.note).slice(0, 300), undefined, now);
      return 'part';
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
  if (a) { startAlarm(s, a, now); s.alarm.local = true; return 'alarm'; }
  if (v === normalize(LAUNCH_CODE)) { s.clearance = true; say(s, 'You are cleared for launch.', undefined, now); return 'message'; }
  if (v === normalize(ALLCLEAR_CODE)) return endAlarm(s, true, now) ? 'saved' : 'already';
  return null;
}

export function tryAnswer(s, id, text, now = Date.now()) {
  const m = byId(id), r = m && checkAnswer(m, text);
  if (r) {
    if (m.time && r === 'answer' && !s.parts[id]) crewSays(s, `The Mars watch says ${readTime(text)}.`, {}, now);
    if (grant(s, id, r, now) && m.time && r === 'answer') s.parts[id].said = readTime(text);
    return true;
  }
  s.tries[id] = (s.tries[id] || 0) + 1;
  return false;
}
