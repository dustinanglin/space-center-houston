import { MISSIONS, CORE, ZONES, byId } from './missions.js';
import { newState, newCode, applyCommand, radioCode, tryAnswer, coreDone, canLaunch, slots, endAlarm, say, crewSays, askHint, latestPhoto, upgrade, pack, merge } from './core.js';
import { planetScene, spaceScene, icon } from './art.js';
import { queue, newCid, shrink, photoUrl } from './photos.js';
import { sfx, wake, toggleSound, soundOn, startSiren, stopSiren, startBuzz } from './audio.js';
import * as film from './film.js';

const $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY = 'jsc713.game';

// ---------- saved state ----------
let S;
try { S = JSON.parse(localStorage.getItem(KEY)); } catch {}
if (!S || S.v !== 1) S = newState(newCode()); else S = upgrade(S);
// The last version this phone and the server agreed on. Anything different from it still has to be sent.
let snap = null;
try { snap = JSON.parse(localStorage.getItem('jsc713.snap')); } catch {}
if (snap?.code !== S.code) snap = null;
function agree(sv, text) { snap = { code: S.code, sv, text }; S.sv = sv; try { localStorage.setItem('jsc713.snap', JSON.stringify(snap)); } catch {} }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
// Mission Control's phone number arrives in the link (#mc=...). It stays on this phone.
const mc = new URLSearchParams(location.hash.slice(1)).get('mc');
if (mc) { localStorage.setItem('jsc713.mc', mc.replace(/[^\d+]/g, '')); history.replaceState(null, '', location.pathname); }
const phone = () => localStorage.getItem('jsc713.mc') || '';
const sms = body => `sms:${phone()}?&body=${encodeURIComponent(body)}`;

const ui = { tab: 'ship', mission: null, step: 0, drafts: {}, flash: '', party: null, min: false, seenLog: +localStorage.getItem('jsc713.seen') || 0, fresh: [], fit: null, launch: null, restore: false, busyPhoto: false };
const pics = new Map(); // pictures taken on this phone since the page opened
let synced = 0;
const shipName = () => S.ship || 'your ship';
const lead = m => { const c = S.crew.filter(Boolean); return c.length ? c[MISSIONS.indexOf(m) % c.length] : ''; };
const unread = () => S.log.filter(l => l.from === 'MISSION CONTROL' && l.t > ui.seenLog).length;

// ---------- screens ----------
const INTRO = [
  { art: () => spaceScene({ y: 95 }), title: 'JSC-713', cls: 'title', text: 'A salvage adventure for a stranded crew', btn: 'Begin mission' },
  { art: () => spaceScene({ y: -105 }), form: true, cap: 'Year unknown. Deep space. You are the crew of a long-range explorer, in orbit around an uncharted planet.', btn: 'Take the helm' },
  { art: () => spaceScene(), cap: () => `The good ship ${esc(shipName())} glides over planet JSC-713. All systems are normal. Somebody is making toast.`, btn: 'Look out the window' },
  { art: () => spaceScene({ meteors: true }), shake: true, sound: 'hit', cap: 'METEORS! A rogue swarm tears through your orbit. The hull is breached. The engines are gone. So is the toast.', btn: 'Brace for impact!' },
  { art: () => planetScene(new Set()), impact: true, sound: 'crash', cap: () => `You are alive. ${esc(shipName())} is not doing as well.`, btn: 'Climb outside' },
  { art: () => planetScene(new Set()), film: true, cap: `Beyond the dunes stands an alien museum, packed with lost rockets from a faraway land called America. Find ${CORE.length} parts inside and you can rebuild the ship and fly home. Mission Control is standing by on the radio.`, btn: 'Play the flight recorder' },
];

function introView() {
  const s = INTRO[ui.step];
  const cap = typeof s.cap === 'function' ? s.cap() : s.cap;
  return `<section class="cinema ${s.shake ? 'shake' : ''} ${s.impact ? 'impact' : ''}">${s.art()}
    ${s.cls === 'title' ? `<div class="logo"><p class="kicker">Stranded on planet</p><h1>JSC-713</h1><p class="sub">${s.text}</p></div>` : ''}
    <div class="caption">${s.cap ? `<p class="tele">${cap}</p>` : ''}
    ${s.form ? `<label>Name your ship<input id="ship" maxlength="22" autocomplete="off" placeholder="The Rusty Comet" value="${esc(ui.drafts.ship ?? S.ship)}"></label>
      <div class="two"><label>Crew member 1<input id="c0" maxlength="14" autocomplete="off" placeholder="Call sign" value="${esc(ui.drafts.c0 ?? S.crew[0])}"></label><label>Crew member 2<input id="c1" maxlength="14" autocomplete="off" placeholder="Call sign" value="${esc(ui.drafts.c1 ?? S.crew[1])}"></label></div>` : ''}
    <button class="btn big" data-act="next">${s.btn}</button>
    ${ui.step === 0 ? (ui.restore ? `<form data-form="restore" class="row"><input id="restore" maxlength="6" autocapitalize="characters" autocomplete="off" placeholder="Crew code" aria-label="Crew code"><button class="btn">Restore</button></form><p class="flash" role="status">${esc(ui.flash)}</p>` : '<button class="link" data-act="show-restore">Continue a game from another phone</button>') : ''}
    ${ui.step > 1 ? '<button class="link" data-act="skip">Skip the story</button>' : ''}</div></section>`;
}

function gauge() {
  const n = coreDone(S), a = -80 + 160 * n / CORE.length;
  return `<svg viewBox="0 0 80 50" class="gauge" role="img" aria-label="${n} of ${CORE.length} parts"><path d="M8 44a32 32 0 0 1 64 0" fill="#f3e6c8" stroke="#b8863b" stroke-width="4"/><path d="M55 18a32 32 0 0 1 15 22" stroke="#2f8f8b" stroke-width="5" fill="none"/><g transform="rotate(${a} 40 44)"><path class="needle" d="M40 44V18" stroke="#d9502b" stroke-width="3" stroke-linecap="round"/></g><circle cx="40" cy="44" r="5" fill="#13212b"/></svg>`;
}

function shipView() {
  if (ui.fit) {
    const m = byId(ui.fit.id), have = slots(S);
    if (ui.fit.stage) have.fresh = m.slot; else have.delete(m.slot);
    have.mark = m.slot;
    return `<section class="home">${planetScene(have)}<div class="dock"><p class="tele">${ui.fit.stage ? 'Installed' : 'Installing'}: ${m.part}</p><p class="small center">Tap to skip</p></div></section>`;
  }
  const n = coreDone(S), next = CORE.find(m => !S.parts[m.id]);
  return `<section class="home">${planetScene(slots(S))}
    <header class="plate"><div><h1>${esc(shipName())}</h1><p>${n} of ${CORE.length} parts recovered</p></div>${gauge()}</header>
    <div class="dock">${canLaunch(S)
      ? `<p class="tele">${n === CORE.length ? 'Every system is green.' : 'Mission Control has cleared you to fly.'} Time to go home.</p><button class="btn big go" data-act="launch">Go to launch console</button>`
      : `<p class="tele">${n === 0 ? 'The ship is a wreck. Pick a part and start searching.' : `Next on the list: ${next.part}.`}</p><button class="btn big" data-act="tab" data-v="parts">Search for parts</button>`}</div></section>`;
}

function partsView() {
  let h = '';
  for (const [z, info] of Object.entries(ZONES)) {
    const ms = MISSIONS.filter(m => m.zone === z);
    h += `<h2 class="zone"><span>${info.name}</span><small>${info.real}</small></h2><ul class="list">` + ms.map(m => {
      const done = S.parts[m.id], wait = S.waiting[m.id];
      return `<li><button class="card ${done ? 'done' : ''} ${wait ? 'wait' : ''}" data-act="open" data-v="${m.id}">${icon(m.slot)}<span><b>${m.part}</b><i>${m.title}</i></span><em>${done ? 'Installed' : wait ? 'Checking' : m.bonus ? 'Bonus' : m.type === 'photo' ? 'Photo' : 'Decode'}</em></button></li>`;
    }).join('') + '</ul>';
  }
  return `<section class="page"><h1>Salvage list</h1><p class="lede">Go in any order. Find ${CORE.length} parts to launch. Bonus items decorate the ship.</p>${h}</section>`;
}

function missionView(m) {
  const done = S.parts[m.id], wait = S.waiting[m.id], who = lead(m), tries = S.tries[m.id] || 0;
  const photo = `${photoButton(m.id, wait ? 'Send a different photo' : 'Take or choose a photo', wait)}${backup(`${shipName()} to Mission Control: here is our photo for the ${m.part}!`, `data-act="sent" data-v="${m.id}"`)}`;
  const pic = wait && latestPhoto(S, m.id);
  return `<section class="page mission"><button class="back" data-act="tab" data-v="parts">Back to list</button>
    <div class="badge ${done ? 'on' : ''}">${icon(m.slot)}</div><h1>${m.title}</h1><p class="part">Part needed: <b>${m.part}</b></p>
    <p class="tele">${m.story}</p>
    <div class="panel"><h2>Where to look</h2><p>${m.where}</p><p class="tag">${ZONES[m.zone].real}: ${m.find}</p></div>
    <div class="panel orange"><h2>${m.type === 'photo' ? 'Photo task' : 'Decode task'}${who ? `<span>Lead: ${esc(who)}</span>` : ''}</h2><p class="task">${m.task}</p>
    ${done ? `<p class="ok">Installed</p><p>${m.fact}</p>`
      : wait ? `<div class="waiting">${pic ? picture(pic) : '<div class="radar"></div>'}<p><b>${pic && !pic.sent ? 'Your photo will send when there is signal.' : 'Mission Control is checking your photo.'}</b><br>You can carry on with other parts while you wait.</p></div>${m.type === 'photo' ? photo : ''}`
      : m.type === 'photo' ? photo
      : `<form data-form="answer" data-v="${m.id}"><input id="answer" autocomplete="off" autocorrect="off" enterkeyhint="go" placeholder="${m.placeholder}" aria-label="${m.placeholder}" value="${esc(ui.drafts['a' + m.id])}"><button class="btn big">Check answer</button></form><p class="flash" role="status">${esc(ui.flash)}</p>${tries >= 2 || m.time ? '<p class="small">' + (m.fallback || 'Sign missing or not sure? Send a photo of what you found instead.') + '</p>' + photo : ''}`}</div>
    ${done ? '' : S.hints[m.id] ? '<p class="asked">Hint requested. The answer will arrive on your radio.</p>' : `<button class="btn ghost" data-act="hint" data-v="${m.id}">Ask Mission Control for a hint</button>`}</section>`;
}

function photoButton(ref, label, quiet) {
  return `<label class="btn ${quiet ? 'ghost' : 'big'} pick ${ui.busyPhoto ? 'off' : ''}">${ui.busyPhoto ? 'Preparing photo' : label}<input type="file" accept="image/*" data-photo="${ref}" ${ui.busyPhoto ? 'disabled' : ''}></label>`;
}
const backup = (body, attrs = '') => `<a class="link" href="${esc(sms(body))}" ${attrs}>No signal? Send a text instead</a>`;
const picture = l => { const u = pics.get(l.photo) || photoUrl(S.code, l.photo, () => render(true)); return u ? `<img class="pic" alt="Photo from the crew" src="${u}">` : '<p class="small">Loading the photo</p>'; };
function chatLog() {
  if (!S.log.length) return '<p class="sys">No messages yet. Static. More static.</p>';
  return S.log.slice().reverse().map(l => {
    const time = new Date(l.t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (l.from === 'SHIP COMPUTER') return `<p class="sys">${esc(l.text)} <time>${time}</time></p>`;
    const mine = l.from === 'CREW', stuck = mine && (l.photo ? !l.sent : l.t > synced && document.body.classList.contains('offline'));
    return `<div class="msg ${mine ? 'mine' : ''}"><b>${mine ? 'You' : 'Mission Control'}</b> <time>${stuck ? (l.failed ? 'Not sent. Please try again.' : 'Waiting to send') : time}</time>${l.photo ? picture(l) : ''}${l.text ? `<p>${esc(l.text)}</p>` : ''}</div>`;
  }).join('');
}

function radioView() {
  return `<section class="page"><h1>Radio</h1>
    <form data-form="chat"><textarea id="chat" rows="2" maxlength="300" aria-label="Message to Mission Control" placeholder="Message Mission Control">${esc(ui.drafts.chat)}</textarea><div class="two">${photoButton('chat', 'Send a photo', true)}<button class="btn">Send message</button></div></form>
    ${backup(`${shipName()} calling Mission Control: `)}
    <div class="chat" id="log">${chatLog()}</div>
    <div class="panel"><h2>Secret code</h2><p class="small">Mission Control may give you one if the signal is bad.</p><form data-form="radio" class="row"><input id="radio" autocomplete="off" autocorrect="off" autocapitalize="characters" placeholder="Secret code" aria-label="Secret code" value="${esc(ui.drafts.radio)}"><button class="btn">Enter</button></form><p class="flash" role="status">${esc(ui.flash)}</p></div>
    <details class="fold" id="settings" ${ui.settings ? 'open' : ''}><summary>Ship settings</summary><p>Crew code: <b class="mono">${S.code}</b><br><span class="small">Type this on another phone to carry on there.</span></p>
    <button class="btn ghost" data-act="crash">Rewatch the crash video</button><br>
    <button class="btn ghost" data-act="sound">Sound is ${soundOn() ? 'on' : 'off'}</button>
    <form data-form="phone" class="row"><input id="phone" type="tel" placeholder="Mission Control phone" aria-label="Mission Control phone number" value="${esc(ui.drafts.phone ?? phone())}"><button class="btn">Save</button></form></details></section>`;
}

const pads = label => `<div class="pads"><button class="pad" data-pad="0"><span>${esc(S.crew[0] || 'Crew 1')}</span></button><button class="pad" data-pad="1"><span>${esc(S.crew[1] || 'Crew 2')}</span></button></div><div class="bar"><i id="hold"></i></div><p class="small center">${label}</p>`;

function alarmView() {
  const a = S.alarm;
  if (ui.min) return `<button class="alarm-min" data-act="alarm-max"><b>${esc(a.title)}</b><span class="clock"></span></button>`;
  return `<div class="alarm" role="alertdialog" aria-label="Master alarm"><div class="alarm-in"><div class="beacon" aria-hidden="true"><i></i><b>!</b><i></i></div><p class="kicker">Master alarm</p><h1>${esc(a.title)}</h1><div class="clock big"></div><p class="tele">${esc(a.text)}</p>
    ${a.kind === 'valves' ? pads('Each of you hold one valve. Keep holding!')
      : `${photoButton('alarm', a.sent ? 'Send a different photo' : 'Take or choose a photo', a.sent)}${a.sent ? '<p class="ok">Proof sent. Waiting for the all clear.</p>' : ''}${backup(`${shipName()} EMERGENCY: ${a.title}! Here is our proof!`, 'data-act="alarm-sent"')}`}
    <button class="btn ghost backup" data-act="backup" hidden>Switch to backup systems</button>
    <button class="link" data-act="alarm-min">Shrink this alarm</button><p class="small center">Walk, don't run. Astronauts stay with their crew.</p></div></div>`;
}

function partyView() {
  const m = byId(ui.party);
  return `<div class="party" role="dialog" aria-label="Part recovered"><div class="rays"></div><div class="party-in"><p class="kicker">Part recovered</p><div class="badge on huge">${icon(m.slot)}</div><h1>${m.part}</h1><p class="tele">${m.fact}</p><button class="btn big" data-act="party-ok">Bolt it on</button></div></div>`;
}

function launchView() {
  const l = ui.launch;
  if (l.stage === 'arm') return `<section class="cinema">${planetScene(slots(S), { aboard: true })}<div class="caption"><h1>Launch console</h1><p class="tele">It takes two to fly. Each of you hold one ignition key.</p>${pads('Hold both keys to begin the countdown')}<button class="link" data-act="launch-back">Not yet</button></div></section>`;
  if (l.stage === 'count') return `<section class="cinema rumble">${planetScene(slots(S), { aboard: true })}<div class="count" id="count" role="status">10</div></section>`;
  if (l.stage === 'film') return `<section class="cinema">${spaceScene({ planet: false })}</section>`;
  if (l.stage === 'fly') return `<section class="cinema flying">${spaceScene({ have: new Set([...slots(S), 'engine']) })}<div class="logo"><h1>Liftoff!</h1></div></section>`;
  const mins = Math.max(1, Math.round((S.launchedAt - S.startedAt) / 60000));
  return `<section class="cinema end">${spaceScene({ planet: false, have: new Set([...slots(S), 'engine']) })}<div class="ticket"><p class="kicker">Mission complete</p><h1>${esc(shipName())}</h1><p>has escaped planet JSC-713</p>
    <dl><div><dt>Crew</dt><dd>${esc(S.crew.filter(Boolean).join(' & ') || 'Two brave astronauts')}</dd></div><div><dt>Parts</dt><dd>${Object.keys(S.parts).length}</dd></div><div><dt>Alarms beaten</dt><dd>${S.alarmsBeaten}</dd></div><div><dt>Mission time</dt><dd>${Math.floor(mins / 60)}h ${mins % 60}m</dd></div></dl>
    <p class="voucher">Good for one souvenir of your choice from the gift shop, for each crew member</p><p class="small">Show this ticket to Mission Control.</p></div><div class="again"><button class="link" data-act="replay">Rewatch the launch</button><button class="link" data-act="crash">Rewatch the crash</button></div></section>`;
}

// ---------- draw ----------
let last = '', lastAlarm = '';
function render(soft) {
  // News from Mission Control must not close the keyboard while someone is typing.
  if (soft === true && document.activeElement?.matches('#app input:not([type=file]),#app textarea')) {
    render.stale = true; const l = $('#log'); if (l) l.innerHTML = chatLog();
    drawAlarm(); return;
  }
  render.stale = false;
  let h;
  if (S.phase === 'intro') h = introView();
  else if (ui.launch) h = launchView();
  else {
    const m = ui.mission && byId(ui.mission);
    const body = ui.tab === 'ship' ? shipView() : ui.tab === 'radio' ? radioView() : m ? missionView(m) : partsView();
    const t = (v, label, n = 0) => `<button data-act="tab" data-v="${v}" class="${ui.tab === v ? 'on' : ''}" ${ui.tab === v ? 'aria-current="page"' : ''}><i></i>${label}${n ? `<b>${n}</b>` : ''}</button>`;
    h = `${body}<nav>${t('ship', 'Ship')}${t('parts', 'Parts')}${t('radio', 'Radio', ui.tab === 'radio' ? 0 : unread())}</nav>${ui.party ? partyView() : ''}`;
  }
  if (h !== last) {
    const f = document.activeElement?.id, sc = $('.page')?.scrollTop, lg = $('#log')?.scrollTop, key = ui.tab + ui.mission;
    last = h; app.innerHTML = h;
    if (key === render.key && $('.page')) $('.page').scrollTop = sc;
    if (lg && $('#log')) $('#log').scrollTop = lg;
    render.key = key;
    if (f && document.getElementById(f)?.matches('input,textarea')) document.getElementById(f).focus();
  }
  drawAlarm();
  fitNext();
}
function drawAlarm() {
  film.check();
  const a = S.alarm && S.phase === 'play' ? alarmView() : '';
  document.body.classList.toggle('mini', !!a && ui.min);
  if (a !== lastAlarm) { lastAlarm = a; $('#alarm').innerHTML = a; holds.clear(); }
  tick();
}
function commit(soft) { save(); showNext(); render(soft); }
document.addEventListener('focusout', () => setTimeout(() => { if (render.stale) render(true); }, 400));
// A full-screen alarm comes first. Celebrations wait until it is over or made small.
const waitFor = () => document.hidden || film.showing() || (S.alarm && !ui.min);
function showNext() { if (!ui.party && S.unseen.length && !ui.launch && !ui.fit && !ui.fresh.length && !waitFor()) { ui.party = S.unseen.shift(); save(); sfx.part(); } }

// ---------- fitting a new part to the ship ----------
const calm = matchMedia('(prefers-reduced-motion: reduce)');
function fitNext() {
  if (ui.fit) { if (waitFor() || ui.launch || ui.tab !== 'ship' || S.phase !== 'play') endFit(); return; }
  if (ui.launch || S.phase !== 'play') { ui.fresh = []; return; }
  if (!ui.fresh.length || ui.party || ui.tab !== 'ship' || waitFor()) return;
  const id = ui.fresh.shift(), m = byId(id);
  if (!m || !S.parts[id]) { showNext(); return render(); }
  const run = ui.fit = { id, stage: 0, timers: [] };
  const later = (f, ms) => run.timers.push(setTimeout(() => { if (ui.fit === run) f(); }, ms));
  const at = () => { const r = $('#mark')?.getBoundingClientRect(); return r && { x: Math.min(innerWidth, Math.max(0, r.x + r.width / 2)), y: Math.max(0, r.y + r.height / 2), r: r.width / 2 }; };
  const land = () => {
    run.stage = 1; render(); sfx.bolt();
    const p = at(), ring = `left:${p?.x}px;top:${p?.y}px;width:${p?.r * 2}px;height:${p?.r * 2}px`;
    $('#fit').innerHTML = p ? `<i class="ring" style="${ring}"></i><i class="ring r2" style="${ring}"></i>` : '';
    later(endFit, 2100);
  };
  render(); $('#fit').className = 'on';
  const p = at();
  if (calm.matches || !p) return land();
  // The part starts large near the bottom of the screen and flies to its place.
  $('#fit').innerHTML = `<div class="flyer badge on">${icon(m.slot)}</div>`;
  const from = `translate(${innerWidth / 2}px,${innerHeight * 0.74}px) scale(1.5)`;
  $('.flyer').animate([{ transform: from, opacity: 0 }, { transform: from, opacity: 1, offset: 0.2 }, { transform: from, opacity: 1, offset: 0.4 },
    { transform: `translate(${(innerWidth / 2 + p.x) / 2}px,${Math.min(p.y, innerHeight * 0.74) - 40}px) scale(1.15)`, opacity: 1, offset: 0.75 }, { transform: `translate(${p.x}px,${p.y}px) scale(.35)`, opacity: 0.9 }], { duration: 1300, easing: 'ease-in-out', fill: 'forwards' });
  later(land, 1280);
}
function endFit() {
  if (!ui.fit) return;
  const run = ui.fit; run.timers.forEach(clearTimeout); ui.fit = null;
  // Cut short by an alarm before the part landed: show it again afterwards.
  if (!run.stage && waitFor() && S.parts[run.id]) ui.fresh.unshift(run.id);
  $('#fit').className = ''; $('#fit').innerHTML = '';
  showNext(); render();
}
$('#fit').addEventListener('click', endFit);

function tick() {
  if (!S.alarm) return;
  const left = Math.max(0, Math.ceil((S.alarm.endsAt - Date.now()) / 1000));
  document.querySelectorAll('.clock').forEach(c => { c.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; });
  const b = $('.backup'); if (b) b.hidden = left > 0;
}
setInterval(tick, 500);

// ---------- two-person hold pads ----------
const holds = new Map(); let held = 0;
const holding = () => new Set(holds.values()).size === 2;
document.addEventListener('pointerdown', e => {
  wake();
  const p = e.target.closest('.pad'); if (!p) return;
  e.preventDefault(); holds.set(e.pointerId, p.dataset.pad); p.classList.add('down'); sfx.tap();
});
for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, e => {
  const i = holds.get(e.pointerId); if (i === undefined) return;
  holds.delete(e.pointerId);
  if (![...holds.values()].includes(i)) document.querySelectorAll(`.pad[data-pad="${i}"]`).forEach(p => p.classList.remove('down'));
});
document.addEventListener('contextmenu', e => { if (e.target.closest('.pad')) e.preventDefault(); });
setInterval(() => {
  const bar = $('#hold'); if (!bar) { held = 0; return; }
  const need = S.alarm ? 8000 : 3000;
  held = holding() ? held + 100 : Math.max(0, held - 200);
  bar.style.transform = `scaleX(${Math.min(1, held / need)})`;
  if (held >= need) {
    held = 0; holds.clear();
    if (S.alarm) { endAlarm(S, true); stopSiren(); sfx.part(); commit(); sync(); } else countdown();
  }
}, 100);

function countdown() {
  ui.launch = { stage: 'count' }; render();
  let n = 10; sfx.beep();
  const t = setInterval(() => {
    n--;
    if (n > 0) { const c = $('#count'); if (c) c.textContent = n; sfx.beep(); return; }
    clearInterval(t);
    if (S.phase !== 'launched') { S.phase = 'launched'; S.launchedAt = Date.now(); say(S, `${shipName()} has cleared the tower!`); }
    save(); sync();
    // Nobody should wait for a download at zero, so a missing video means the drawn launch.
    if (film.ready('launch')) launchFilm(); else flyAway();
  }, 1000);
}
function launchFilm() {
  if (ui.launch?.stage !== 'done') { ui.launch = { stage: 'film' }; render(); }
  film.play('launch', () => S.phase === 'launched' && !!ui.launch, how => how === 'fail' ? flyAway() : ticket());
}
function flyAway() { const l = ui.launch = { stage: 'fly' }; sfx.launch(); render(); setTimeout(() => { if (ui.launch === l) ticket(); }, 8000); }
function ticket() { ui.launch = { stage: 'done' }; render(); sfx.part(); }

// ---------- taps ----------
// Remember whether the settings are open, because the page redraws when news arrives.
document.addEventListener('toggle', e => { if (e.target.id === 'settings') ui.settings = e.target.open; }, true);
function go(step) { ui.step = step; const s = INTRO[step]; if (s.sound) sfx[s.sound](); render(); }
function begin() { S.phase = 'play'; S.startedAt = Date.now(); say(S, `Mission Control to ${shipName()}. We read you! Find those parts, and radio if you get stuck.`); ui.tab = 'ship'; commit(); sync(); }
const acts = {
  next() {
    if (INTRO[ui.step].form) { S.ship = ($('#ship').value.trim() || 'The Rusty Comet'); S.crew = [$('#c0').value.trim(), $('#c1').value.trim()]; save(); sync(); }
    if (INTRO[ui.step].film) film.play('crash', () => S.phase === 'intro', begin); else go(ui.step + 1);
  },
  skip: () => begin(),
  crash() { film.play('crash', () => S.phase !== 'intro' && !S.alarm, how => { if (how === 'fail') notify('The video could not load. Try again when the signal is better.'); showNext(); render(); }); },
  'show-restore'() { ui.restore = true; render(); },
  tab(v) { ui.tab = v; ui.mission = null; ui.flash = ''; if (v === 'radio') { $('#note').innerHTML = ''; ui.seenLog = Date.now(); localStorage.setItem('jsc713.seen', ui.seenLog); } render(); },
  open(v) { ui.tab = 'parts'; ui.mission = v; ui.flash = ''; render(); $('.page').scrollTop = 0; },
  sent(v) { if (!S.parts[v]) { S.waiting[v] = Date.now(); setTimeout(() => { commit(); sync(); }, 50); } },
  hint(v) { if (askHint(S, v)) { sfx.msg(); commit(); sync(); } },
  note() { $('#note').innerHTML = ''; if (S.phase === 'play') acts.tab('radio'); },
  sound() { toggleSound(); render(); },
  'party-ok'() { ui.fresh.push(ui.party); ui.party = null; ui.tab = 'ship'; ui.mission = null; render(); },
  'alarm-min'() { ui.min = true; stopSiren(); showNext(); render(); },
  'alarm-max'() { ui.min = false; render(); },
  'alarm-sent'() { S.alarm.sent = true; stopSiren(); setTimeout(() => { commit(); sync(); }, 50); },
  backup() { S.endedAlarm = S.alarm.startedAt; say(S, `${S.alarm.title}: backup systems are holding. That was close!`, 'SHIP COMPUTER'); S.alarm = null; stopSiren(); commit(); sync(); },
  launch() { film.load('launch').catch(() => {}); film.prime('launch'); ui.launch = { stage: 'arm' }; render(); },
  'launch-back'() { ui.launch = null; render(); },
  replay() { launchFilm(); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b) return; sfx.tap(); acts[b.dataset.act]?.(b.dataset.v); });
// The page may redraw while the camera is open, so each picker keeps its own listener.
document.addEventListener('click', e => { const i = e.target.closest?.('input[data-photo]'); if (i) i.onchange = () => { if (i.files[0]) sendPhoto(i.files[0], i.dataset.photo); i.value = ''; }; });
async function sendPhoto(file, ref) {
  ui.busyPhoto = true; ui.flash = ''; render();
  let url;
  try { url = await shrink(file); } catch { ui.busyPhoto = false; render(); notify('That photo could not be read. Please try another one.'); sfx.no(); return; }
  ui.busyPhoto = false;
  const cid = newCid(), m = byId(ref);
  await queue.add({ cid, code: S.code, data: url.slice(23) });
  pics.set(cid, url);
  let text = '';
  if (ref === 'chat') { text = ui.drafts.chat || ''; ui.drafts.chat = ''; } else if (m) text = `Photo for the ${m.part}`; else if (S.alarm) text = `Proof for ${S.alarm.title}`;
  crewSays(S, text, { photo: cid, ref: ref === 'chat' ? undefined : ref });
  if (ref === 'alarm') stopSiren();
  sfx.msg(); commit(); sync();
}
function notify(text, title = '') {
  $('#note').innerHTML = `<button data-act="note">${title ? `<b>${esc(title)}</b> ` : ''}${esc(text)}</button>`;
  clearTimeout(notify.t); notify.t = setTimeout(() => { $('#note').innerHTML = ''; }, 9000);
}
document.addEventListener('input', e => { const i = e.target.id; ui.drafts[i === 'answer' ? 'a' + ui.mission : i] = e.target.value; });

function feedback(kind) {
  if (kind === 'alarm') { ui.min = false; startSiren(); startBuzz(); }
  if (kind === 'message') sfx.msg();
  if (kind === 'saved') { stopSiren(); sfx.part(); }
  if (kind === 'change' && !S.alarm) stopSiren();
}
document.addEventListener('submit', async e => {
  e.preventDefault(); wake();
  const f = e.target.dataset.form;
  if (f === 'answer') {
    const id = e.target.dataset.v, v = $('#answer').value; if (!v.trim()) return;
    if (tryAnswer(S, id, v)) { ui.flash = ''; document.activeElement.blur(); }
    else { ui.flash = byId(id).time ? 'Type it like a clock, such as 14:05.' : byId(id).oops ? byId(id).oops : ['That does not match our scanner. Look again!', 'Not quite. Check the signs nearby.', 'Still no match. Mission Control can help.'][Math.min(2, S.tries[id] - 1)]; sfx.no(); }
    commit(); sync();
  } else if (f === 'radio') {
    const r = radioCode(S, $('#radio').value); ui.drafts.radio = '';
    ui.flash = r === 'already' ? 'That code has already been used.' : r ? 'Code accepted.' : 'Only static. Check the code and try again.';
    r && r !== 'already' ? feedback(r) : sfx.no(); $('#radio').value = ''; commit(); sync();
  } else if (f === 'chat') {
    if (crewSays(S, $('#chat').value)) { ui.drafts.chat = ''; $('#chat').value = ''; sfx.msg(); commit(); sync(); }
  } else if (f === 'phone') { localStorage.setItem('jsc713.mc', $('#phone').value.replace(/[^\d+]/g, '')); delete ui.drafts.phone; render(); notify('Number saved on this phone.'); }
  else if (f === 'restore') {
    const code = $('#restore').value.trim().toUpperCase();
    try {
      const r = await fetch(`api/restore/${encodeURIComponent(code)}`);
      if (r.status === 404) throw new Error('No game has that crew code.');
      if (!r.ok) throw new Error('No signal. Try again in a moment.');
      const got = await r.json();
      S = upgrade(got); S.unseen = []; agree(S.sv || 0, pack(S)); ui.flash = ''; ui.launch = S.phase === 'launched' ? { stage: 'done' } : null; commit();
    } catch (err) { ui.flash = err.message || 'No signal. Try again in a moment.'; render(); }
  }
});

// ---------- link to Mission Control (the game carries on without it) ----------
let busy = false, again = false;

/** Another device with this crew code saved something newer. Take it, and keep what was done here since. */
function adopt(theirs) {
  const before = S.phase, alarm = S.alarm, had = new Set(S.log.map(l => l.t + l.text));
  S = merge(S, theirs, snap && JSON.parse(snap.text));
  agree(theirs.sv || 0, pack(upgrade(theirs)));
  if (S.phase !== before) Object.assign(ui, { tab: 'ship', mission: null, step: 0, party: null, fresh: [], drafts: {}, launch: S.phase === 'launched' ? { stage: 'done' } : null });
  if (S.alarm && S.alarm.startedAt !== alarm?.startedAt) feedback('alarm'); else if (!S.alarm && alarm) stopSiren();
  const l = S.log[S.log.length - 1];
  if (l && !had.has(l.t + l.text) && l.from === 'MISSION CONTROL' && ui.tab !== 'radio' && S.phase === 'play') notify(l.text, 'Mission Control:');
  commit(true);
}
async function sync() {
  if (S.phase === 'intro' && !S.ship && !snap) return; // nothing to share until the ship has a name
  if (busy) { again = true; return; }
  busy = true;
  try {
    const code = S.code, text = pack(S), fresh = snap?.text !== text;
    const began = Date.now(), r = await fetchFor(12000, 'api/sync', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code, base: snap ? snap.sv : -1, after: S.lastCmd, ...(fresh ? { state: JSON.parse(text) } : {}) }) });
    if (r.status === 404 && snap) { snap = null; again = true; throw 1; } // the server lost this game, so send all of it
    if (r.status === 410) { busy = again = false; if (code === S.code) closed(); return; }
    if (!r.ok) throw 0;
    const { commands, sv, state } = await r.json();
    if (code !== S.code) { busy = false; return; }
    if (state) { adopt(state); again = true; } else agree(sv, text);
    synced = began;
    if (code === S.code && commands.length) {
      const seen = S.log.at?.(-1);
      for (const c of commands) {
        const k = applyCommand(S, c);
        if (k === 'reset') { queue.clear(); pics.clear(); Object.assign(ui, { tab: 'ship', mission: null, step: 0, party: null, fresh: [], launch: null, drafts: {} }); }
        if (k) feedback(k);
      }
      if (ui.tab === 'radio') { ui.seenLog = Date.now(); localStorage.setItem('jsc713.seen', ui.seenLog); }
      const l = S.log[S.log.length - 1];
      if (l && l !== seen && l.from === 'MISSION CONTROL' && ui.tab !== 'radio' && S.phase === 'play') notify(l.text, 'Mission Control:');
      commit(true); again = true;
    }
    if (document.body.classList.contains('offline')) { document.body.classList.remove('offline'); render(true); }
    upload();
  } catch { if (!document.body.classList.contains('offline')) { document.body.classList.add('offline'); render(true); } }
  busy = false;
  if (again) { again = false; setTimeout(sync, 150); }
}
function fetchFor(ms, url, opt) { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); 
  // The limit covers the whole reply. A reply that stops halfway would otherwise block every later sync until a reload.
  return fetch(url, { ...opt, signal: c.signal }).then(async r => { const body = await r.text(); return { ok: r.ok, status: r.status, json: () => JSON.parse(body) }; }).finally(() => clearTimeout(t));
}

/** Mission Control deleted this game, so the phone goes back to the title screen with a new crew code. */
function closed() {
  // Still in the intro: nothing is lost, so carry on under a new crew code.
  if (S.phase === 'intro') { S.code = newCode(); S.lastCmd = 0; snap = null; save(); return void setTimeout(sync, 200); }
  S = newState(newCode()); snap = null; queue.clear(); pics.clear(); stopSiren();
  Object.assign(ui, { tab: 'ship', mission: null, step: 0, party: null, fresh: [], launch: null, drafts: {}, min: false, flash: '' });
  document.activeElement?.blur(); commit(); notify('Mission Control closed that game. You can start a new one.');
}

let uploading = false;
async function upload() {
  if (uploading) return;
  uploading = true;
  try {
    for (const it of await queue.all()) {
      const r = await fetchFor(60000, 'api/photo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(it) });
      if (!r.ok && ![400, 409, 413].includes(r.status)) break; // try again on the next sync
      await queue.remove(it.cid);
      const l = S.log.find(x => x.photo === it.cid);
      if (l) { if (r.ok) l.sent = true; else l.failed = true; commit(true); sync(); }
    }
  } catch {}
  uploading = false;
}
setInterval(() => { if (!document.hidden) sync(); }, 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { fromOtherTab(); showNext(); render(true); sync(); tick(); } });
/** Two tabs of one browser share the saved copy, so a tab that wakes up starts from it. */
function fromOtherTab() {
  try {
    const t = JSON.parse(localStorage.getItem(KEY)), n = JSON.parse(localStorage.getItem('jsc713.snap'));
    if (!t || t.v !== 1 || pack(t) === pack(S)) return;
    S = upgrade(t); S.unseen = []; snap = n?.code === S.code ? n : null;
    ui.launch = S.phase === 'launched' ? { stage: 'done' } : null; render(true);
  } catch {}
}
addEventListener('storage', e => { if (e.key === KEY) setTimeout(fromOtherTab, 50); });

if (S.phase === 'launched') ui.launch = { stage: 'done' };
showNext(); render(); sync();
// Fetch the videos while there is signal: the crash during the story, the launch as soon as possible after that.
async function films() { if (document.hidden) return; for (const f of S.phase === 'intro' ? ['crash', 'launch'] : S.phase === 'play' ? ['launch'] : []) await film.load(f).catch(() => {}); }
films(); setInterval(films, 45000);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
