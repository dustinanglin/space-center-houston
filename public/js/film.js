// The two story videos. Each is downloaded whole while there is signal and kept on the phone, so it plays without any.
import { soundOn } from './audio.js';

const STORE = 'jscfilm-1'; // change the number when a video changes
const el = document.createElement('video');
el.playsInline = true; el.setAttribute('playsinline', ''); el.preload = 'auto'; el.disablePictureInPicture = true;
const box = document.querySelector('#film');
box.innerHTML = '<p class="tele" role="status"></p><button class="btn big" data-film="play" hidden>Play the video</button><button class="btn sound" data-film="sound" hidden>Turn on sound</button><button class="link" data-film="skip">Skip</button>';
box.prepend(el);
const part = n => box.querySelector(n === 'text' ? 'p' : `[data-film=${n}]`);

const urls = {}, loading = {}, progress = {};
async function download(name) {
  const path = `video/${name}.mp4`, store = await globalThis.caches?.open(STORE).catch(() => null);
  let blob = await (await store?.match(path).catch(() => null))?.blob();
  if (!blob) {
    // Slow is fine. Give up only when nothing at all arrives for 15 seconds.
    const c = new AbortController(); let t = setTimeout(() => c.abort(), 15000);
    try {
      const r = await fetch(path, { signal: c.signal });
      if (r.status !== 200) throw new Error('no video');
      const size = +r.headers.get('content-length') || 0, bits = [], from = r.body.getReader(); let got = 0;
      for (;;) {
        const { done, value } = await from.read(); if (done) break;
        clearTimeout(t); t = setTimeout(() => c.abort(), 15000);
        bits.push(value); got += value.length; if (size) { progress[name] = Math.min(99, Math.floor(100 * got / size)); waiting(); }
      }
      if (size && got < size) throw new Error('cut short');
      blob = new Blob(bits, { type: 'video/mp4' });
    } finally { clearTimeout(t); }
    await store?.put(path, new Response(blob, { headers: { 'content-type': 'video/mp4' } })).catch(() => {});
  }
  return urls[name] = URL.createObjectURL(blob);
}
export const ready = name => !!urls[name];
export const load = name => urls[name] ? Promise.resolve(urls[name]) : loading[name] ||= download(name).finally(() => { delete loading[name]; });

let run = null;
export const showing = () => !!run;
function use(name) { if (el.dataset.name !== name) { el.dataset.name = name; el.src = urls[name]; } }
/** Phones only let a page start a video with sound if that player was first started by a tap. Call this from a tap. */
export function prime(name) { if (urls[name]) use(name); try { el.muted = !soundOn(); el.play()?.catch(() => {}); el.pause(); } catch {} }

/** Shows a video over the game. done(how) gets 'end', 'skip' or 'fail'. It is not called when stop() closes the video. */
export function play(name, valid, done) {
  stop();
  const me = run = { name, valid, done };
  box.className = 'on'; for (const b of ['play', 'sound']) part(b).hidden = true;
  if (ready(name)) return start(); // straight from the tap, so sound is allowed
  prime(name); waiting();
  load(name).then(() => { if (run === me) start(); }, () => { if (run === me) finish('fail'); });
}
function waiting() { if (run && !ready(run.name)) part('text').textContent = `Loading the video${progress[run.name] ? `: ${progress[run.name]}%` : ''}`; }
function start() {
  const me = run;
  part('text').textContent = '';
  use(me.name); el.muted = !soundOn(); try { el.currentTime = 0; } catch {}
  me.timer = setTimeout(() => { if (run === me && part('play').hidden) finish('fail'); }, 8000);
  el.play().catch(() => {
    if (run !== me || el.error) return;
    // The phone refused sound, so start silently and offer it.
    el.muted = true;
    return el.play().then(() => { if (run === me) part('sound').hidden = !soundOn(); }, () => { if (run === me && !el.error) part('play').hidden = false; });
  });
}
function finish(how) { const d = run?.done; stop(); d?.(how); }
export function stop() { if (!run) return; clearTimeout(run.timer); run = null; box.className = ''; el.pause(); }
/** Closes the video when the game has moved on underneath it. */
export function check() { if (run && !run.valid()) stop(); }

el.addEventListener('playing', () => { if (el.dataset.name !== run?.name) return el.pause(); clearTimeout(run.timer); box.classList.add('live'); part('play').hidden = true; });
el.addEventListener('ended', () => finish('end'));
el.addEventListener('error', () => { delete el.dataset.name; if (run && ready(run.name)) finish('fail'); });
// A call or a locked screen pauses the video.
el.addEventListener('pause', () => { if (run && box.classList.contains('live') && !el.ended) part('play').hidden = false; });
document.addEventListener('visibilitychange', () => { if (!document.hidden && run && box.classList.contains('live') && el.paused && !el.ended) el.play().catch(() => {}); });
box.addEventListener('click', e => {
  const b = e.target.closest('[data-film]')?.dataset.film;
  if (b === 'skip') finish('skip');
  if (b === 'sound') { el.muted = false; part('sound').hidden = true; }
  if (b === 'play') { el.muted = !soundOn(); el.play().catch(() => {}); }
});
