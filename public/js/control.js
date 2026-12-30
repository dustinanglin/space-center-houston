import { MISSIONS, CORE, ALARMS, ZONES, byId, marsTime } from './missions.js';
import { photoUrl } from './photos.js';
import { LAUNCH_CODE, ALLCLEAR_CODE, latestPhoto, upgrade } from './core.js';

const $ = s => document.querySelector(s), root = $('#ctl');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get: k => localStorage.getItem('jsc713.host.' + k) || '', set: (k, v) => localStorage.setItem('jsc713.host.' + k, v) };
const inLink = new URLSearchParams(location.hash.slice(1)).get('key');
if (inLink) { store.set('key', inLink); history.replaceState(null, '', location.pathname); }

// An alert opens this page with #game=CODE&photo=ID.
let goal = null;
function follow(hash) {
  const q = new URLSearchParams(hash.replace(/^.*#/, '')), code = q.get('game');
  if (!/^[A-Z2-9]{6}$/.test(code || '')) return false;
  store.set('game', code); goal = { photo: q.get('photo'), until: Date.now() + 15000 };
  history.replaceState(null, '', location.pathname); return true;
}
follow(location.hash);

let games = [], now = 0, sel = store.get('game'), problem = '', seenCrew = null, ac, sending = [], alerts = 'checking', asking = null;
const game = () => games.find(g => g.code === sel) || games[0];
const ago = t => { const s = Math.max(0, Math.round((now - t) / 1000)); return s < 60 ? `${s} seconds ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`; };
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2800); }

async function api(path, body) {
  // On a weak signal a request can hang forever, so give up and let the next one try.
  const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
  try {
  const r = await fetch('api/host/' + path, { signal: c.signal, method: body ? 'POST' : 'GET', headers: { 'x-host-key': store.get('key'), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
  if (r.status === 401) throw new Error('That passcode is not right.');
  if (!r.ok) throw new Error('Mission Control is having trouble. Trying again.');
  return await r.json();
  } finally { clearTimeout(t); }
}
async function send(type, payload = {}, note = 'Sent') {
  const g = game(); if (!g) return toast('No crew is connected yet.');
  try {
    const { id } = await api('command', { code: g.code, type, payload });
    if (payload.text && (type === 'msg' || type === 'retry')) sending.push({ id, code: g.code, text: payload.text });
    toast(note); refresh(); return id;
  } catch { toast('Not sent: no signal. Text the crew instead.'); return false; }
}

// ---------- a text to buzz the crew's phone ----------
// Their number stays on this phone. It is never sent to the server.
let calling = null; try { calling = JSON.parse(store.get('calling')); } catch {}
function call(c) { calling = c; store.set('calling', c ? JSON.stringify(c) : ''); }
const crewPhone = () => store.get('crewPhone').replace(/[^\d+]/g, '');
const buzzLink = () => `<a class="btn" href="${esc(`sms:${crewPhone()}?&body=${encodeURIComponent('MASTER ALARM! Open your ship right now!')}`)}">Text them to buzz their phone</a>${crewPhone() ? '' : '<p class="small">Save the crew\'s number near the bottom of this page and it will be filled in for you.</p>'}`;
async function alarmNow(payload) { const g = game(), id = await send('alarm', payload, 'Alarm triggered'); if (id) { call({ id, code: g.code, at: Date.now(), title: payload.title || ALARMS.find(a => a.id === payload.alarm)?.title }); draw(); $('#calling')?.scrollIntoView({ block: 'center' }); } }

// ---------- push alerts ----------
const isApple = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const canPush = () => 'PushManager' in window && 'Notification' in window && 'serviceWorker' in navigator;
const phone = async () => (await navigator.serviceWorker.ready).pushManager;
async function checkAlerts() {
  if (!canPush()) alerts = isApple ? 'install' : 'unsupported';
  else if (Notification.permission === 'denied') alerts = 'blocked';
  else {
    const s = Notification.permission === 'granted' && await (await phone()).getSubscription();
    alerts = s ? 'on' : 'off';
    if (s) api('push-on', s.toJSON()).catch(() => {}); // keeps the server's copy right
  }
  draw();
}
async function alertsOn() {
  // The question must come straight from the tap, before anything else is awaited.
  if (await Notification.requestPermission() !== 'granted') { await checkAlerts(); return toast('Alerts were not allowed.'); }
  alerts = 'working'; draw();
  try {
    const { key } = await api('push-key'), pm = await phone();
    const raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const opt = { userVisibleOnly: true, applicationServerKey: raw };
    let s; try { s = await pm.subscribe(opt); } catch { await (await pm.getSubscription())?.unsubscribe(); s = await pm.subscribe(opt); }
    await api('push-on', s.toJSON());
    alerts = 'on'; toast('Alerts are on'); draw();
  } catch (e) { await checkAlerts(); toast('Alerts could not be turned on. Check the signal and try again.'); }
}
async function alertsOff() {
  const s = await (await phone()).getSubscription();
  if (s) { await api('push-off', { endpoint: s.endpoint }).catch(() => {}); await s.unsubscribe(); }
  checkAlerts();
}
async function alertsTest() {
  try { const { sent } = await api('push-test', {}); toast(sent.some(x => x >= 200 && x < 300) ? 'Test sent. Lock your phone and watch for it.' : 'The test was refused. Turn alerts off and on again.'); }
  catch { toast('No signal. Try again in a moment.'); }
}
const alertsPanel = () => `<details id="alerts" class="${alerts === 'on' ? 'done' : ''}"><summary><span>Alerts on this phone</span><em>${{ on: 'On', checking: 'Checking', working: 'Turning on' }[alerts] || 'Off'}</em></summary><div class="in">${{
  on: '<p>You get an alert when the crew sends a message, a photo or a hint request, even if your phone is locked.</p><div class="acts"><button class="btn" data-alerts="test">Send test alert</button><button class="btn plain" data-alerts="off">Turn off</button></div>',
  off: '<p>Get an alert when the crew sends something, even if your phone is locked.</p><button class="btn" data-alerts="on">Turn on alerts</button>',
  install: '<p>On an iPhone, alerts only work from the Home Screen:</p><ol><li>Open this page in Safari and tap the Share button.</li><li>Choose Add to Home Screen. If you see Open as Web App, leave it on.</li><li>Open Mission Control from the new icon and enter your passcode again.</li><li>Come back to this panel and tap Turn on alerts.</li></ol><p>This needs iOS 16.4 or later.</p>',
  blocked: '<p>Alerts are blocked for Mission Control. Turn them on in your phone\'s notification settings, then reopen this page.</p>',
  unsupported: '<p>This browser can\'t show alerts. Keep this page open instead.</p>',
}[alerts] || '<p>One moment.</p>'}</div></details>`;

// ---------- list of games ----------
const live = g => now - g.updated < 20000;
const names = g => esc(g.ship || 'Unnamed ship');
const partsOf = g => CORE.filter(m => g.parts[m.id]).length;
function pickGame(code) { sel = code; store.set('game', code); seenCrew = null; asking = null; draw(); refresh(); }
function confirmBox(what, list) {
  const open = list.filter(live);
  return `<div class="sure"><p><b>${what === 'reset' ? `Restart ${names(list[0])}?` : list.length === 1 ? `Delete ${names(list[0])}?` : `Delete these ${list.length} games?`}</b></p>${list.length > 1 ? `<p>${list.map(g => `${names(g)} (${partsOf(g)}/${CORE.length})`).join(', ')}</p>` : ''}
    ${open.length ? `<p class="stale">${list.length === 1 ? 'This game is open on a phone right now.' : `Open on a phone right now: ${open.map(names).join(', ')}.`}</p>` : ''}
    <p>${what === 'reset' ? 'They go back to the title screen. Parts, messages and photos are lost.' : 'Progress, messages and photos are gone for good.'}</p>
    <div class="acts"><button class="btn danger" data-yes>${what === 'reset' ? 'Yes, restart' : 'Yes, delete'}</button><button class="btn plain" data-no>Keep ${list.length > 1 ? 'them' : 'it'}</button></div></div>`;
}
function gamesList() {
  if (!games.length) return '';
  const loose = games.filter(g => !g.protected), cur = game();
  return `<h2>All games</h2><p>Protect the real game so it can't be restarted or deleted by mistake.</p>${games.map(g => `<div class="game ${g === cur ? 'cur' : ''}">
    <p><b>${names(g)}</b> ${g.protected ? '<em>Protected</em>' : ''}${g === cur ? '<em>Showing now</em>' : ''}</p>
    <p>${esc(g.crew.filter(Boolean).join(' and ') || 'No crew names')}. ${g.phase === 'launched' ? 'Launched' : `${partsOf(g)} of ${CORE.length} parts`}.<br>Started ${new Date(g.created).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. <span class="${live(g) ? 'live' : ''}">${live(g) ? 'Open now' : `Last open ${ago(g.updated)}`}</span>.<br>Crew code <span class="mono">${g.code}</span></p>
    ${asking && asking.codes.length === 1 && asking.codes[0] === g.code && !asking.all ? confirmBox(asking.what, [g]) : `<div class="acts">${g === cur ? '' : `<button class="btn plain" data-show="${g.code}">Show this game</button>`}<button class="btn plain" data-protect="${g.code}">${g.protected ? 'Remove protection' : 'Protect'}</button>${g.protected ? '' : `<button class="btn plain" data-ask="reset" data-c="${g.code}">Restart</button><button class="btn plain" data-ask="delete" data-c="${g.code}">Delete</button>`}</div>`}</div>`).join('')}
    ${asking?.all ? confirmBox('delete', games.filter(g => asking.codes.includes(g.code))) : loose.length > 1 ? `<button class="btn danger" data-ask="all">Delete all ${loose.length} unprotected games</button>` : ''}`;
}
async function doAsked() {
  const { what, codes } = asking; asking = null; let done = 0;
  try {
    for (const code of codes) { await (what === 'reset' ? api('command', { code, type: 'reset' }) : api('delete', { code })); done++; }
    toast(what === 'reset' ? 'Restarted. Their phone returns to the title screen.' : done === 1 ? 'Game deleted' : `${done} games deleted`);
  } catch { toast(done ? `${done} deleted, then the signal dropped. Try the rest again.` : 'Nothing changed: no signal, or the game is protected.'); }
  refresh();
}

let timer, turn = 0, began = 0, heard = 0;
async function refresh() {
  clearTimeout(timer);
  const mine = ++turn; began = Date.now(); let ok = false;
  if (store.get('key')) {
    try { const r = await api('games?for=' + encodeURIComponent(sel)); if (mine !== turn) return true; games = r.games.map(upgrade); now = r.now; problem = ''; heard = Date.now(); ok = true;
      // Stay on one crew. Without this the page would jump to whichever phone spoke last.
      if (games.length && !games.some(g => g.code === sel)) { sel = games[0].code; store.set('game', sel); seenCrew = null; }
      ping(); }
    catch (e) { if (mine !== turn) return false; problem = navigator.onLine === false || e instanceof TypeError || e.name === 'AbortError' ? 'No signal. Codes below still work by text.' : e.message; if (/passcode/.test(problem)) store.set('key', ''); }
  }
  draw(); showGoal(); freshness();
  timer = setTimeout(refresh, document.hidden ? 20000 : 4000);
  return ok;
}
function freshness() {
  const e = $('#fresh'); if (!e) return;
  const s = Math.round((Date.now() - heard) / 1000);
  e.textContent = !heard ? 'Connecting' : s < 8 ? 'Up to date' : `Last updated ${s < 90 ? `${s} seconds` : `${Math.round(s / 60)} min`} ago`;
}
// Keeps the page going if the phone paused it, which can stop the timer above.
setInterval(() => { freshness(); if (!document.hidden && Date.now() - began > 16000) refresh(); }, 2000);
for (const ev of ['pageshow', 'focus', 'online']) addEventListener(ev, () => { if (Date.now() - began > 1500) refresh(); });

// The Home Screen app has no reload button, so Refresh also picks up a new version of this page.
let newer = false;
if (navigator.serviceWorker?.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { newer = true; });
async function refreshNow(b) {
  b.disabled = true; b.textContent = 'Checking';
  const [ok] = await Promise.all([refresh(), navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {})]);
  if (ok) await new Promise(r => setTimeout(r, 700));
  if (ok && newer && !$('#msg')?.value) return location.reload();
  const again = $('[data-refresh]'); if (again) { again.disabled = false; again.textContent = 'Refresh'; }
  toast(ok ? 'Up to date' : 'No signal. Try again in a moment.');
}
/** Brings the photo from an alert into view once it is on the page. */
function showGoal() {
  if (!goal) return;
  if (Date.now() > goal.until) { goal = null; return; }
  if (game()?.code !== store.get('game')) return;
  const img = goal.photo && $(`img[data-photo="${CSS.escape(goal.photo)}"]`);
  if (goal.photo && !img) return;
  goal = null; (img || $('#chat'))?.scrollIntoView({ block: 'center' });
}
function goTo(url) { if (follow(url)) { sel = store.get('game'); seenCrew = null; document.activeElement?.blur(); refresh(); } }
addEventListener('hashchange', () => goTo(location.hash));
navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.open) goTo(e.data.open); });
function ping() {
  const g = game(); if (!g) return;
  const crew = g.log.filter(l => l.from === 'CREW').length ? g.log.filter(l => l.from === 'CREW').pop().t : 0;
  if (seenCrew !== null && crew > seenCrew) {
    navigator.vibrate?.([200, 100, 200]);
    try { for (const [f, t] of [[660, 0], [880, 0.18]]) { const o = ac.createOscillator(), v = ac.createGain(); v.gain.value = 0.15; o.frequency.value = f; o.connect(v).connect(ac.destination); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 0.16); } } catch {}
  }
  seenCrew = crew;
  const n = Object.keys(g.waiting).filter(id => !onWay(g, id)).length + Object.keys(g.hints).length + (g.alarm?.sent && !onWay(g) ? 1 : 0);
  document.title = n ? `(${n}) Mission Control` : 'Mission Control';
}

// The last order about a photo or an alarm that their phone has not picked up yet.
const onWay = (g, id) => (g.pending || []).filter(o => id ? o.mission === id && ['grant', 'retry', 'revoke'].includes(o.type) : o.type === 'alarm-ok' || o.type === 'alarm-cancel').pop()?.type;
const waitNote = 'It is saved and will reach their phone when the game is open on their screen with a signal. You do not need to send it again.';
const nudge = text => `<div class="acts"><a class="btn" href="${esc(`sms:${crewPhone()}?&body=${encodeURIComponent(text)}`)}">Text them to open the game</a></div>`;
const picture = (g, l) => !l ? '<p>Look in your text messages for this one.</p>' : l.failed ? '<p><b>The photo could not be sent.</b> Ask for another.</p>' : !l.sent ? '<p><b>Photo on its way.</b> It appears here when it arrives.</p>'
  : (u => u ? `<button class="shot" data-zoom aria-label="Enlarge photo"><img class="pic" alt="Photo from the crew" data-photo="${l.photo}" src="${u}"></button>` : '<p><b>Loading the photo.</b></p>')(photoUrl(g.code, l.photo, draw));
function chat(g) {
  const wait = sending.filter(x => x.code === g.code && x.id > g.lastCmd).reverse().map(x => `<div class="msg mine"><b>You</b> <time>On its way</time><p>${esc(x.text)}</p></div>`).join('');
  return wait + (g.log.slice().reverse().map(l => {
    const time = new Date(l.t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (l.from === 'SHIP COMPUTER') return `<p class="sys">${esc(l.text)} <time>${time}</time></p>`;
    const crew = l.from === 'CREW';
    return `<div class="msg ${crew ? '' : 'mine'}"><b>${crew ? 'Crew' : 'You'}</b> <time>${time}</time>${l.photo ? picture(g, l) : ''}${l.text ? `<p>${esc(l.text)}</p>` : ''}</div>`;
  }).join('') || '<p class="sys">Quiet so far.</p>');
}

const playerLink = () => { const p = store.get('phone').replace(/[^\d+]/g, ''); return new URL('./', location.href).href + (p ? '#mc=' + p : ''); };

const clock = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const timeNote = p => p?.said ? `<p><b>They entered:</b> ${esc(p.said)} at ${clock(p.at)}</p><p><b>Calculated Mars time then:</b> ${marsTime(p.at)}</p>`
  : `<p><b>Answer:</b> any clock time is accepted, because the display may not match exactly.</p><p><b>Calculated Mars time now:</b> about ${marsTime()}</p>`;

function missionCard(m, g) {
  const p = g?.parts[m.id], sent = !p && g && onWay(g, m.id) === 'grant', w = g?.waiting[m.id], n = g?.tries[m.id];
  return `<details id="d-${m.id}" class="${p ? 'done' : w ? 'wait' : ''}"><summary><span>${m.part}</span><em>${p ? 'Installed' : sent ? 'On its way' : w ? 'Photo sent' : n ? `${n} wrong` : 'Not yet'}</em></summary><div class="in">
    <p><b>${ZONES[m.zone].real}:</b> ${m.really || m.find}</p><p>${m.task}</p>${m.time ? timeNote(p) : m.type === 'answer' ? `<p><b>Answer:</b> ${m.answers[0]}</p>` : ''}
    <p><b>Hint:</b> ${m.hint}</p><p><b>Code to text if there is no signal:</b> <span class="mono">${m.code}</span></p>
    <div class="acts"><button class="btn plain" data-hint="${m.id}">Send hint</button>${p ? `<button class="btn plain" data-cmd="revoke" data-m="${m.id}">Take back</button>` : sent ? '' : `<button class="btn" data-cmd="grant" data-m="${m.id}">Give them this part</button>`}</div></div></details>`;
}

const extras = MISSIONS.filter(m => m.bonus);
const tag = m => `<p class="tag ${m.bonus ? 'opt' : ''}">${m.bonus ? 'Optional' : 'Required'}</p>`;
let last = '', chatShown = '';
function draw() {
  let h;
  if (!store.get('key')) h = `<h1>Mission Control</h1><p>Enter your passcode to run the mission.</p><form data-form="key"><input id="key" type="password" aria-label="Passcode" autocomplete="current-password"><button class="btn" style="margin-top:10px">Open Mission Control</button></form><p class="flash">${esc(problem)}</p>`;
  else {
    const g = game(), done = g ? CORE.filter(m => g.parts[m.id]).length : 0, fresh = g && now - g.updated < 20000;
    h = `<h1>Mission Control</h1>${problem ? `<p class="flash">${esc(problem)}</p>` : ''}`;
    if (games.length > 1) h += `<label>Crew<select id="pick">${games.map(x => `<option value="${x.code}" ${x === g ? 'selected' : ''}>${esc(x.ship || 'Unnamed ship')} (${x.code}), ${ago(x.updated)}</option>`).join('')}</select></label>`;
    if (g) {
      h += `<div class="status"><div><p><b>${esc(g.ship || 'Unnamed ship')}</b>, ${esc(g.crew.filter(Boolean).join(' and ') || 'no crew names')}</p><p class="${fresh ? 'live' : 'stale'}">${fresh ? 'Connected now' : `Last heard ${ago(g.updated)}`}</p><p>${g.phase === 'launched' ? 'They launched! Time for the gift shop.' : g.phase === 'intro' ? 'Watching the intro' : g.queued ? 'Your last order is on its way' : 'Searching for parts'}</p></div><strong>${done}/${CORE.length}</strong></div>`;
      const other = !fresh && games.find(x => x !== g && live(x));
      if (other) h += `<div class="need"><h3>Another crew is playing: ${names(other)}</h3><p>You are looking at ${names(g)}, which is not open right now.</p><div class="acts"><button class="btn" data-show="${other.code}">Switch to ${names(other)}</button></div></div>`;
      if (calling?.code === g.code && (g.lastCmd >= calling.id || Date.now() - calling.at > 1800000)) call(null);
      if (calling?.code === g.code) h += `<div class="need" id="calling"><h3>Alarm sent: ${esc(calling.title)}</h3><p>Their phone has not shown it yet. The countdown starts when it does.</p>${buzzLink()}</div>`;
      const ended = onWay(g);
      if (g.alarm && ended) h += `<div class="need sent"><h3>${ended === 'alarm-ok' ? 'Crisis averted' : 'Alarm cancelled'}: on its way</h3><p>${waitNote}</p>${nudge('Crisis update from Mission Control! Open your ship.')}</div>`;
      else if (g.alarm) { const s = Math.round((g.alarm.endsAt - Date.now()) / 1000); h += `<div class="need"><h3>Alarm: ${esc(g.alarm.title)}</h3><p>${s > 0 ? `About ${s > 90 ? Math.round(s / 60) + ' min' : Math.ceil(s / 10) * 10 + ' seconds'} left.` : 'Time is up. You can still save them.'} ${g.alarm.sent ? '<b>The crew sent proof.</b>' : ''}</p>${g.alarm.sent ? picture(g, latestPhoto({ log: g.log.filter(l => l.alarm ? l.alarm === g.alarm.startedAt : l.t >= g.alarm.startedAt) }, 'alarm')) : ''}${g.alarm.sent ? '' : buzzLink()}<div class="acts"><button class="btn" data-cmd="alarm-ok">Crisis averted</button><button class="btn ghost" data-cmd="alarm-cancel">Cancel alarm</button></div></div>`; }
      for (const id of Object.keys(g.waiting)) { const m = byId(id), sent = onWay(g, id);
        if (m && sent) { h += `<div class="need sent">${tag(m)}<h3>${sent === 'grant' ? 'Approved' : sent === 'retry' ? 'Asked for another photo' : 'Taken back'}: ${m.part}</h3><p>${waitNote}</p>${nudge('News from Mission Control about your photo! Open your ship.')}</div>`; continue; }
        if (m) h += `<div class="need">${tag(m)}<h3>Photo to check: ${m.part}</h3><p>${m.task}</p>${picture(g, latestPhoto(g, id))}<div class="acts">${m.ratings ? m.ratings.map(([label], i) => `<button class="btn" data-cmd="grant" data-m="${id}" data-rate="${i}">${label}</button>`).join('') : `<button class="btn" data-cmd="grant" data-m="${id}">Approve photo</button>`}<button class="btn ghost" data-cmd="retry" data-m="${id}">Ask for another</button></div></div>`; }
      for (const id of Object.keys(g.hints)) { const m = byId(id); if (m) h += `<div class="need">${tag(m)}<h3>Hint wanted: ${m.part}</h3><p>${m.hint}</p><div class="acts"><button class="btn" data-hint="${id}">Send this hint</button></div></div>`; }
      h += alertsPanel() + `<div class="feed"><h2>Radio</h2><span id="fresh"></span><button class="btn plain" data-refresh>Refresh</button></div><form data-form="msg"><textarea id="msg" rows="2" maxlength="400" aria-label="Message to the crew" placeholder="Message the crew"></textarea><button class="btn">Send</button></form><div class="chat scroll" id="chat">${chat(g)}</div>`;
    } else h += '<div class="need"><h3>No crew yet</h3><p>Send the game link to their phone. They will appear here once they name the ship.</p></div>' + alertsPanel();
    h += `<h2>Master alarm</h2>${ALARMS.map(a => `<details id="a-${a.id}"><summary><span>${a.title}</span><em>${a.secs >= 120 ? a.secs / 60 + ' min' : a.secs + ' sec'}</em></summary><div class="in"><p>${a.text}</p><p><b>Code to text if there is no signal:</b> <span class="mono">${a.code}</span></p><button class="btn danger" data-alarm="${a.id}">Trigger alarm</button></div></details>`).join('')}
      <details id="a-custom"><summary><span>Make your own</span></summary><div class="in"><form data-form="custom"><label>Name<input id="ct" maxlength="50" placeholder="Snack emergency"></label><label>What must they do?<textarea id="cx" rows="2" maxlength="300"></textarea></label><label>Minutes<input id="cm" type="number" inputmode="numeric" min="1" max="60" value="3"></label><button class="btn danger">Trigger alarm</button></form></div></details>
      <h2>Parts, answers and overrides</h2><h3 class="kind">Required: ${done} of ${CORE.length} found</h3>${CORE.map(m => missionCard(m, g)).join('')}<h3 class="kind">Optional: ${g ? extras.filter(m => g.parts[m.id]).length : 0} of ${extras.length} found</h3><p>They can launch without these.</p>${extras.map(m => missionCard(m, g)).join('')}
      <h2>Launch</h2><p>The launch console opens at ${CORE.length} parts. You can also clear them early. Code to text: <span class="mono">${LAUNCH_CODE}</span></p><button class="btn" data-cmd="clear">Clear them for launch now</button><p style="margin-top:14px">To end an alarm by text, send <span class="mono">${ALLCLEAR_CODE}</span>.</p>
      <h2>Send the game to their phone</h2><form data-form="phone" class="row"><input id="phone" type="tel" placeholder="Your phone number" aria-label="Your phone number" value="${esc(store.get('phone'))}"><button class="btn">Save</button></form><p class="small">Messages and photos arrive on this page. Your number is only for the backup text button they can use when the signal is bad. It travels in the link and is never sent to the server.</p>
      <form data-form="crew-phone" class="row"><input id="crew-phone" type="tel" placeholder="The crew's phone number" aria-label="The crew's phone number" value="${esc(store.get('crewPhone'))}"><button class="btn">Save</button></form><p class="small">Lets you text them in one tap when you trigger an alarm. It is saved on this phone only.</p>
      <div class="acts"><button class="btn" data-share>Share game link</button></div>
      ${gamesList()}`;
  }
  if (h === last) return;
  // Never redraw under someone who is typing or choosing.
  const act = document.activeElement;
  if (last && act?.matches('input,textarea,select') && root.contains(act) && store.get('key')) { const c = $('#chat'), g = game(); if (c && g) { const t = chat(g); if (t !== chatShown) { chatShown = t; c.innerHTML = t; } } return; }
  const open = [...root.querySelectorAll('details[open]')].map(d => d.id);
  const vals = [...root.querySelectorAll('#msg,#ct,#cx,#cm')].map(i => [i.id, i.value]), lg = $('#chat')?.scrollTop;
  last = h; chatShown = ''; root.innerHTML = h; freshness();
  open.forEach(i => document.getElementById(i)?.setAttribute('open', '')); vals.forEach(([i, v]) => { const e = document.getElementById(i); if (e) e.value = v; });
  if (lg && $('#chat')) $('#chat').scrollTop = lg;
}

document.addEventListener('click', async e => {
  try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch {}
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if ('refresh' in d) refreshNow(b);
  else if ('zoom' in d) b.classList.toggle('full');
  else if (d.cmd) { b.disabled = true; const m = d.m && byId(d.m); await send(d.cmd, m ? { mission: d.m, ...(d.rate ? { note: m.ratings[d.rate][1] } : {}), ...(d.cmd === 'retry' && m.retry ? { text: m.retry } : {}) } : {}, d.cmd === 'grant' ? 'Part approved' : d.cmd === 'retry' ? 'Asked for another photo' : 'Sent'); b.disabled = false; }
  else if (d.show) { pickGame(d.show); scrollTo(0, 0); }
  else if (d.protect) { const g = games.find(x => x.code === d.protect); try { await api('protect', { code: d.protect, on: !g.protected }); toast(g.protected ? 'Protection removed' : 'Protected'); } catch { toast('No signal. Try again in a moment.'); } refresh(); }
  else if (d.ask) { asking = d.ask === 'all' ? { what: 'delete', all: true, codes: games.filter(g => !g.protected).map(g => g.code) } : { what: d.ask, codes: [d.c] }; draw(); $('.sure')?.scrollIntoView({ block: 'nearest' }); }
  else if ('no' in d) { asking = null; draw(); }
  else if ('yes' in d) { b.disabled = true; await doAsked(); }
  else if (d.alerts) ({ on: alertsOn, off: alertsOff, test: alertsTest })[d.alerts]();
  else if (d.hint) send('msg', { mission: d.hint, text: `Hint for the ${byId(d.hint).part}: ${byId(d.hint).hint}` }, 'Hint sent to their radio');
  else if (d.alarm) alarmNow({ alarm: d.alarm });
  else if ('share' in d) {
    const url = playerLink();
    if (navigator.share) navigator.share({ url }).catch(() => {}); else { await navigator.clipboard.writeText(url).catch(() => {}); toast('Link copied'); }
  }
});
document.addEventListener('change', e => { if (e.target.id === 'pick') { e.target.blur(); pickGame(e.target.value); } });
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target.dataset.form; document.activeElement.blur();
  if (f === 'key') { store.set('key', $('#key').value.trim()); refresh().then(checkAlerts); }
  if (f === 'crew-phone') { store.set('crewPhone', $('#crew-phone').value.trim()); toast('Saved on this phone'); draw(); }
  if (f === 'phone') { store.set('phone', $('#phone').value.trim()); toast('Saved on this phone'); draw(); }
  if (f === 'msg') { const t = $('#msg').value.trim(); if (t) { $('#msg').value = ''; send('msg', { text: t }, 'Message sent').then(ok => { if (!ok && $('#msg') && !$('#msg').value) $('#msg').value = t; }); } }
  if (f === 'custom') { const t = $('#cx').value.trim(); if (!t) return toast('Say what they must do.'); alarmNow({ title: $('#ct').value.trim() || 'Master alarm', text: t, secs: (+$('#cm').value || 3) * 60 }); }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
draw(); refresh();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
checkAlerts();
