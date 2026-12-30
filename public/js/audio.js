// Every sound is synthesised, so there is nothing to download.
let buzz;
let ctx, on = localStorage.getItem('jsc713.sound') !== 'off', siren;
export const soundOn = () => on;
export function toggleSound() { on = !on; localStorage.setItem('jsc713.sound', on ? 'on' : 'off'); if (!on) quiet(); return on; }
export function wake() { try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state !== 'running') ctx.resume(); } catch {} }
function tone(f, t, d, type = 'square', v = 0.06, f2) {
  if (!on || !ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), a = ctx.currentTime + t;
  o.type = type; o.frequency.setValueAtTime(f, a); if (f2) o.frequency.exponentialRampToValueAtTime(f2, a + d);
  g.gain.setValueAtTime(v, a); g.gain.exponentialRampToValueAtTime(0.0001, a + d);
  o.connect(g).connect(ctx.destination); o.start(a); o.stop(a + d + 0.02);
}
function noise(d, v = 0.3, freq = 300) {
  if (!on || !ctx) return;
  const b = ctx.createBuffer(1, ctx.sampleRate * d, ctx.sampleRate), x = b.getChannelData(0);
  for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length);
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = v; s.connect(f).connect(g).connect(ctx.destination); s.start();
}
export const sfx = {
  tap: () => tone(620, 0, 0.05, 'square', 0.03),
  no: () => { tone(200, 0, 0.16, 'sawtooth'); tone(150, 0.16, 0.25, 'sawtooth'); },
  msg: () => { tone(980, 0, 0.09); tone(1320, 0.11, 0.12); },
  part: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.1, 0.3, 'triangle', 0.14)),
  bolt: () => { noise(0.12, 0.35, 1800); tone(1400, 0.02, 0.18, 'triangle', 0.12, 700); [784, 1175].forEach((f, i) => tone(f, 0.2 + i * 0.09, 0.25, 'triangle', 0.1)); },
  beep: () => tone(880, 0, 0.12, 'square', 0.06),
  crash: () => { noise(2.2, 0.6, 420); tone(160, 0, 1.6, 'sawtooth', 0.1, 35); },
  hit: () => noise(0.5, 0.4, 700),
  launch: () => { noise(8, 0.6, 260); tone(50, 0, 7, 'sawtooth', 0.09, 130); },
};
export function startSiren() { if (siren) return; const f = () => { tone(520, 0, 0.45, 'square', 0.06, 780); tone(780, 0.5, 0.4, 'square', 0.06, 520); }; f(); siren = setInterval(f, 1400); setTimeout(quiet, 9000); }
function quiet() { clearInterval(siren); siren = null; }
export function stopSiren() { quiet(); clearInterval(buzz); buzz = null; try { navigator.vibrate?.(0); } catch {} }
/** Shakes the phone until the crew responds, for a minute at most. iPhones ignore this: their browsers have no vibration. */
export function startBuzz() {
  if (buzz || !navigator.vibrate) return;
  const f = () => { try { navigator.vibrate([500, 150, 500, 150, 900]); } catch {} };
  let n = 0; f(); buzz = setInterval(() => { if (++n > 15) { clearInterval(buzz); buzz = null; } else f(); }, 4000);
}
