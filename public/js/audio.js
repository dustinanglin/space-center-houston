// Every sound is synthesised, so there is nothing to download.
let ctx, on = localStorage.getItem('jsc713.sound') !== 'off', siren;
export const soundOn = () => on;
export function toggleSound() { on = !on; localStorage.setItem('jsc713.sound', on ? 'on' : 'off'); if (!on) stopSiren(); return on; }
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
  beep: () => tone(880, 0, 0.12, 'square', 0.06),
  crash: () => { noise(2.2, 0.6, 420); tone(160, 0, 1.6, 'sawtooth', 0.1, 35); },
  hit: () => noise(0.5, 0.4, 700),
  launch: () => { noise(8, 0.6, 260); tone(50, 0, 7, 'sawtooth', 0.09, 130); },
};
export function startSiren() { if (siren) return; const f = () => { tone(520, 0, 0.45, 'square', 0.06, 780); tone(780, 0.5, 0.4, 'square', 0.06, 520); }; f(); siren = setInterval(f, 1400); setTimeout(stopSiren, 9000); }
export function stopSiren() { clearInterval(siren); siren = null; }
