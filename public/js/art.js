// All artwork is inline SVG so it works offline and stays sharp.
const C = { ink:'#13212b', cream:'#f3e6c8', cream2:'#d9c49a', rust:'#d9502b', rust2:'#a93a1f', gold:'#f2b134', teal:'#2f8f8b', teal2:'#1c5f63', steel:'#8fa3a5', brass:'#b8863b' };

// deterministic scatter, so the sky never jumps between renders
function rnd(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
export function stars(n, w, h, seed = 7) {
  const r = rnd(seed); let o = '';
  for (let i = 0; i < n; i++) {
    const tw = i % 4 === 0;
    o += `<circle ${tw ? `class="twinkle" style="animation-delay:-${(r() * 4).toFixed(1)}s"` : ''} cx="${(r() * w).toFixed(0)}" cy="${(r() * h).toFixed(0)}" r="${(0.5 + r() * 1.3).toFixed(1)}" fill="#fff4d6" opacity="${(0.35 + r() * 0.6).toFixed(2)}"/>`;
  }
  return o;
}

export const HULL = 'M200 112C236 158 264 228 264 300C264 350 250 390 240 416L160 416C150 390 136 350 136 300C136 228 164 158 200 112Z';

/** Where each part sits, as [x, y, radius]. The first group is measured on the ship, the second on the ground. */
export const SPOTS = {
  ship: { legs: [200, 445, 90], engine: [200, 432, 44], wings: [200, 398, 128], shield: [246, 370, 40], fuel: [156, 287, 36], air: [262, 283, 34], power: [200, 256, 48], patch: [187, 373, 30], arm: [292, 204, 56], pilot: [200, 332, 58], stripes: [200, 212, 66], compass: [200, 80, 32], cloak: [200, 268, 165], boosters: [200, 385, 108], star: [200, 162, 30] },
  ground: { robot: [326, 452, 52], suits: [78, 492, 56], pennant: [42, 476, 46], galley: [150, 520, 42], clock: [252, 512, 42], projector: [312, 520, 46], dummy: [203, 526, 42] },
};
// `have.fresh` names a part that was just fitted, so it can pop into place. `have.mark` asks for an invisible marker where a part goes.
const parter = have => (slot, on, off = '') => !have.has(slot) ? off : have.fresh === slot ? `<g class="fresh">${on}</g>` : on;
const marker = (have, where) => { const p = SPOTS[where][have.mark]; return p ? `<circle id="mark" cx="${p[0]}" cy="${p[1]}" r="${p[2]}" fill="none"/>` : ''; };

/** The ship. `have` is a Set of slots that are repaired. ghost draws outlines for missing pieces. */
export function shipSVG(have, { ghost = true, flame = false, id = 's', aboard = false } = {}) {
  const has = s => have.has(s), part = parter(have);
  const g = (slot, d) => !has(slot) && ghost ? `<path d="${d}" class="ghost"/>` : '';
  const finL = 'M143 338C104 356 84 398 80 452L104 440L157 408Z';
  const finR = 'M257 338C296 356 316 398 320 452L296 440L243 408Z';
  const lit = has('power') || aboard;
  return `
  <defs>
    <linearGradient id="${id}h" x1="0" x2="1"><stop offset="0" stop-color="#b9a77f"/><stop offset=".28" stop-color="#fbf1d8"/><stop offset=".62" stop-color="#ead9b2"/><stop offset="1" stop-color="#9c8759"/></linearGradient>
    <linearGradient id="${id}r" x1="0" x2="1"><stop offset="0" stop-color="${C.rust2}"/><stop offset=".3" stop-color="#ef7448"/><stop offset=".65" stop-color="${C.rust}"/><stop offset="1" stop-color="#84290f"/></linearGradient>
    <linearGradient id="${id}m" x1="0" x2="1"><stop offset="0" stop-color="#4c5b60"/><stop offset=".35" stop-color="#c8d2cf"/><stop offset="1" stop-color="#3c4a50"/></linearGradient>
    <clipPath id="${id}w"><circle cx="200" cy="256" r="25.500"/></clipPath><clipPath id="${id}c"><path d="${HULL}"/></clipPath>
  </defs>
  ${flame ? `<g class="flame"><path d="M168 440Q200 640 232 440Z" fill="${C.rust}"/><path d="M178 440Q200 580 222 440Z" fill="${C.gold}"/><path d="M188 440Q200 520 212 440Z" fill="#fff8e0"/></g>` : ''}
  ${part('cloak', `<g class="lamp" fill="none" stroke="#7fe3dc"><path d="${HULL}" stroke-width="26" stroke-linejoin="round" opacity=".22"/><path d="${HULL}" stroke-width="14" stroke-linejoin="round" opacity=".4"/></g>`)}
  ${part('boosters', [96, 276].map(x => `<g><path d="M${x} 330Q${x + 14} 286 ${x + 28} 330V430H${x}Z" fill="url(#${id}r)"/><rect x="${x}" y="352" width="28" height="8" fill="${C.cream}"/><path d="M${x + 4} 430h20l5 14h-30Z" fill="url(#${id}m)"/></g>`).join(''))}
  ${part('legs', `<g stroke="${C.steel}" stroke-width="7" stroke-linecap="round" fill="none"><path d="M168 398L122 486M232 398L278 486"/><path d="M160 440L190 412M240 440L210 412" stroke-width="4"/></g><g fill="${C.brass}"><rect x="102" y="483" width="38" height="8" rx="4"/><rect x="260" y="483" width="38" height="8" rx="4"/></g>`, g('legs', 'M168 398L122 486H104M232 398L278 486H296'))}
  ${part('engine', `<g><path d="M174 414H226L240 452H160Z" fill="url(#${id}m)"/><path d="M167 434H233" stroke="${C.ink}" stroke-width="2" opacity=".5"/><ellipse cx="200" cy="452" rx="40" ry="6" fill="${C.ink}"/><ellipse class="pilot" cx="200" cy="452" rx="26" ry="4" fill="${C.gold}"/></g>`, g('engine', 'M174 418H226L240 452H160Z'))}
  ${part('wings', `<path d="${finL}" fill="url(#${id}r)"/><path d="${finR}" fill="url(#${id}r)"/><path d="M98 412L139 378M302 412L261 378" stroke="${C.cream}" stroke-width="5" opacity=".9"/>`, g('wings', finL) + g('wings', finR))}
  <path d="${HULL}" fill="url(#${id}h)"/>
  <g clip-path="url(#${id}c)">
    <path d="M120 100H280V186Q200 206 120 186Z" fill="url(#${id}r)"/>
    <path d="M120 192Q200 212 280 192" stroke="${C.gold}" stroke-width="6" fill="none"/>
    <path d="M120 318Q200 338 280 318V336Q200 356 120 336Z" fill="${C.teal}"/>
    <path d="M120 343Q200 363 280 343" stroke="${C.gold}" stroke-width="4" fill="none"/>
    <path d="M120 392Q200 410 280 392V420H120Z" fill="${C.teal2}"/>
    ${part('stripes', `<g fill="none" stroke-width="5"><path d="M120 198Q200 218 280 198" stroke="#c8372d"/><path d="M120 203Q200 223 280 203" stroke="#fffaf0"/><path d="M120 208Q200 228 280 208" stroke="#2b4f8c"/></g><g fill="#fff">${[[162, 208], [176, 214], [224, 211], [238, 209], [167, 220], [232, 219]].map(([x, y], i) => `<path class="twinkle" style="animation-delay:-${i * 0.7}s" d="M${x} ${y - 4}l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"/>`).join('')}</g>`)}
    <g stroke="${C.ink}" stroke-width="1" opacity=".28" fill="none"><path d="M120 300Q200 318 280 300M172 200V420M228 200V420"/></g>
    ${part('shield', `<g><path d="M222 350L268 340V392L226 398Z" fill="${C.brass}"/><g fill="#6b4a1c"><path d="M226 354l12-3v11l-12 3zM241 350l12-3v11l-12 3zM227 370l12-3v11l-12 3zM242 366l12-3v11l-12 3zM229 385l12-3v9l-12 3z" opacity=".55"/></g></g>`,
      `<g><path d="M216 352L236 344L244 352L268 338V398L246 392L232 401L222 388L226 374Z" fill="${C.ink}"/><path d="M230 358V392M246 352V392M222 372H264" stroke="#5d4a35" stroke-width="3"/><path class="spark" d="M236 366l6 6-4 3 7 8" stroke="${C.gold}" stroke-width="2" fill="none"/></g>`)}
    ${has('wings') && has('shield') && has('power') ? '' : `<path d="M150 226l12 10-6 9 14 12M158 372l10-12 2 14" stroke="${C.ink}" stroke-width="2" fill="none" opacity=".6"/><ellipse cx="156" cy="290" rx="16" ry="24" fill="${C.ink}" opacity=".14"/>`}
  </g>
  ${part('fuel', `<g><rect x="150" y="262" width="12" height="50" rx="6" fill="${C.ink}" stroke="${C.brass}" stroke-width="2"/><rect class="fuel" x="152.5" y="270" width="7" height="39" rx="3.5" fill="#ff7a45"/></g>`, g('fuel', 'M150 268a6 6 0 0 1 12 0v38a6 6 0 0 1-12 0Z'))}
  ${part('air', `<g><rect x="250" y="262" width="24" height="42" rx="8" fill="url(#${id}m)" stroke="${C.ink}" stroke-width="1"/><path d="M255 274h14M255 282h14M255 290h14" stroke="${C.ink}" stroke-width="2"/><circle class="puff" cx="280" cy="262" r="6" fill="#fff"/><circle class="puff p2" cx="280" cy="262" r="5" fill="#fff"/></g>`, g('air', 'M250 270a8 8 0 0 1 8-8h8a8 8 0 0 1 8 8v26a8 8 0 0 1-8 8h-8a8 8 0 0 1-8-8Z'))}
  <circle cx="200" cy="256" r="35" fill="${C.brass}"/><circle cx="200" cy="256" r="35" fill="none" stroke="#6d4b17" stroke-width="2"/>
  ${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<circle cx="${(200 + 31 * Math.cos(a * Math.PI / 180)).toFixed(1)}" cy="${(256 + 31 * Math.sin(a * Math.PI / 180)).toFixed(1)}" r="1.9" fill="#6d4b17"/>`).join('')}
  <circle cx="200" cy="256" r="26" fill="${lit ? '#ffd873' : '#1c3440'}" ${lit ? 'class="lamp"' : ''}/>
  ${aboard ? `<g clip-path="url(#${id}w)">${has('dummy') ? '<g><circle cx="201" cy="246" r="7" fill="#f0d3b4"/><path d="M194 245a7 6.500 0 0 1 14 0q-7-4-14 0" fill="#5a3a22"/><circle cx="198.500" cy="246.500" r="2" fill="#fff"/><circle cx="203.500" cy="246.500" r="2" fill="#fff"/><circle cx="198.500" cy="246.500" r=".9"/><circle cx="203.500" cy="246.500" r=".9"/><path d="M198 250.500q3 2.500 6 0" stroke="#7a3b26" stroke-width="1" fill="none"/></g>' : ''}<g fill="${C.ink}"><circle cx="188" cy="262" r="8"/><path d="M172 296v-12a16 14 0 0 1 32 0v12Z"/><circle cx="213" cy="266" r="6.500"/><path d="M200 296v-11a13 12 0 0 1 26 0v11Z"/></g></g>` : ''}
  <circle cx="200" cy="256" r="25.500" fill="#bfeaf0" opacity="${lit ? '.16' : '.08'}"/><path d="M200 230.500a25.500 25.500 0 0 1 24 17L190 279.500a25.500 25.500 0 0 1-12-10Z" fill="#fff" opacity="${lit ? '.18' : '.07'}"/>
  <circle cx="200" cy="256" r="26" fill="none" stroke="#6d4b17" stroke-width="2.500"/>
  <path d="M182 246a22 22 0 0 1 16-10" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".7"/>
  ${lit ? '' : `<path d="M196 240l6 14-8 6 10 18" stroke="#9fc0c4" stroke-width="1.6" fill="none"/>`}
  <g>${[172, 200, 228].map((x, i) => `<circle cx="${x}" cy="${307 + (i === 1 ? 3 : 0)}" r="4.5" fill="${lit ? C.gold : '#4d4632'}" ${lit ? `class="blink" style="animation-delay:-${i * 0.5}s"` : ''}/>`).join('')}</g>
  ${part('star', `<path d="M200 142l6.5 13.5 14.500 2-10.500 10.300 2.600 14.700L200 175.500l-13.100 7 2.600-14.700L179 157.500l14.500-2Z" fill="${C.gold}" stroke="#7a4a00" stroke-width="1.500"/>`)}
  ${part('patch', `<g transform="translate(187 373)"><circle r="16" fill="${C.ink}" stroke="${C.gold}" stroke-width="2.500"/><path d="M-13 7a15 15 0 0 0 26 0q-13 -8 -26 0" fill="${C.rust}"/><path d="M0 -11l4 9-1 6h-6l-1-6Z" fill="${C.cream}"/><path d="M-12 3Q0 -7 12 -3" stroke="${C.teal}" stroke-width="2.500" fill="none"/><circle cx="-8" cy="-6" r="1.300" fill="#fff"/><circle cx="8" cy="-8" r="1.300" fill="#fff"/></g>`, g('patch', 'M171 373a16 16 0 1 0 32 0a16 16 0 1 0-32 0'))}
  ${part('arm', `<g><rect x="240" y="212" width="16" height="14" rx="4" fill="${C.brass}" stroke="${C.ink}" stroke-width="1"/><g class="reach"><path d="M250 218L296 184L330 214" stroke="${C.ink}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M250 218L296 184L330 214" stroke="${C.cream}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M266 206l12 -9" stroke="${C.rust}" stroke-width="7"/><circle cx="250" cy="218" r="6" fill="${C.steel}" stroke="${C.ink}"/><circle cx="296" cy="184" r="6" fill="${C.steel}" stroke="${C.ink}"/><path d="M330 214l12 0M330 214l2 13" stroke="${C.steel}" stroke-width="4" stroke-linecap="round"/><circle cx="330" cy="214" r="5" fill="${C.gold}" stroke="${C.ink}"/></g></g>`, g('arm', 'M250 218L296 184L330 214'))}
  ${part('pilot', `<g fill="${C.gold}" stroke="#7a4a00" stroke-width="1"><path d="M192 330Q172 318 152 322Q158 327 164 328Q160 330 162 332Q170 334 174 333Q174 336 178 337Q186 338 192 335Z"/><path d="M208 330Q228 318 248 322Q242 327 236 328Q240 330 238 332Q230 334 226 333Q226 336 222 337Q214 338 208 335Z"/><circle cx="200" cy="332" r="9"/><path d="M200 325l2 5 5 0-4 3 2 5-5-3-5 3 2-5-4-3 5 0Z" fill="${C.cream}" stroke="none"/></g>`, g('pilot', 'M152 322Q172 318 192 330A9 9 0 0 1 208 330Q228 318 248 322Q236 338 208 336A9 9 0 0 1 192 336Q164 338 152 322Z'))}
  ${part('compass', `<g><path d="M200 114V84" stroke="${C.steel}" stroke-width="4"/><g class="spin"><ellipse cx="200" cy="78" rx="19" ry="6" fill="none" stroke="${C.brass}" stroke-width="3"/><circle cx="219" cy="78" r="3" fill="${C.gold}"/></g><circle cx="200" cy="78" r="9" fill="#dfe6e2"/><circle cx="197" cy="76" r="2" fill="#a9b5b2"/><circle cx="203" cy="81" r="1.500" fill="#a9b5b2"/></g>`, g('compass', 'M200 112V88M191 78a9 9 0 1 0 18 0a9 9 0 1 0-18 0'))}
  ${marker(have, 'ship')}
  `;
}

function astronaut(x, y, s, fresh, cls) {
  const suit = fresh ? '#f7f1e1' : '#8b8574', trim = fresh ? C.rust : '#5e594c';
  return `<g transform="translate(${x} ${y}) scale(${s})"><g class="${cls}">
    <rect x="-13" y="-34" width="26" height="22" rx="5" fill="${trim}"/>
    <path d="M-10 -36h20l2 24h-24Z" fill="${suit}"/><path d="M-11 -14h9V2h-10ZM2 -14h9l1 16H2Z" fill="${suit}"/>
    <path d="M-13 0h12v5h-12ZM1 0h13v5H1Z" fill="${trim}"/>
    <path d="M-10 -33l-9 14" stroke="${suit}" stroke-width="7" stroke-linecap="round"/>
    <path class="wave" d="M10 -33l10 -12" stroke="${suit}" stroke-width="7" stroke-linecap="round"/>
    <circle cy="-46" r="13" fill="${suit}"/><path d="M-9 -47a9 8 0 0 1 18 0a9 7 0 0 1-18 0" fill="${fresh ? C.gold : '#2b3a40'}"/>
    ${fresh ? '<path d="M-5 -50q3 -3 6 -2" stroke="#fff" stroke-width="2" fill="none"/>' : '<path d="M-3 -53l4 6-3 6" stroke="#cbd6d4" stroke-width="1.300" fill="none"/>'}
    <rect x="-5" y="-29" width="10" height="7" rx="1.500" fill="${trim}"/></g></g>`;
}

const robot = `<g transform="translate(330 494)"><g class="bob">
  <rect x="-13" y="-38" width="26" height="24" rx="5" fill="${C.cream}" stroke="${C.ink}" stroke-width="1.500"/>
  <circle cy="-49" r="11" fill="${C.gold}"/><path d="M-8 -50a8 6 0 0 1 16 0Z" fill="${C.ink}"/>
  <path d="M0 -60v-8" stroke="${C.steel}" stroke-width="2"/><circle class="blink" cy="-70" r="3" fill="${C.rust}"/>
  <path d="M-13 -30L-32 -40" stroke="${C.steel}" stroke-width="5" stroke-linecap="round"/><path d="M13 -30l9 12" stroke="${C.steel}" stroke-width="5" stroke-linecap="round"/>
  <circle cy="-5" r="9" fill="${C.ink}"/><circle cy="-5" r="4" fill="${C.steel}"/></g>
  <g class="weld" transform="translate(-34 -42)" stroke="#fff3b0" stroke-width="2" stroke-linecap="round"><path d="M0 0l-9 -7M0 0l-11 2M0 0l-6 9M0 0l2 -11"/><circle r="3" fill="#fff" stroke="none"/></g></g>`;

/** `aboard` is true once the crew has climbed in for launch. Until then they are outside and the window is empty. */
export function planetScene(have, { aboard = false } = {}) {
  const up = have.has('legs'), part = parter(have);
  return `<svg viewBox="0 0 400 600" preserveAspectRatio="xMidYMax slice" class="scene planet" role="img" aria-label="Your ship on planet JSC-713">
  <defs>
    <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#0c1c2b"/><stop offset=".45" stop-color="#1b4a58"/><stop offset=".72" stop-color="#d98254"/><stop offset=".8" stop-color="#f4bf72"/></linearGradient>
    <linearGradient id="gnd" x2="0" y2="1"><stop stop-color="#b5512e"/><stop offset="1" stop-color="#54211c"/></linearGradient>
    <pattern id="dots" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="3" cy="3" r="1.500" fill="#4a1a15" opacity=".45"/></pattern>
  </defs>
  <rect y="-400" width="400" height="401" fill="#0c1c2b"/><rect width="400" height="600" fill="url(#sky)"/>${stars(70, 400, 300)}
  <g class="drift"><circle cx="318" cy="118" r="44" fill="#e9a45c"/><path d="M274 118a44 44 0 0 0 88 0q-44 18-88 0" fill="#c4683c"/><path d="M278 98q40 14 80 0" stroke="#f7cf92" stroke-width="5" fill="none" opacity=".7"/><path d="M264 134C220 158 260 160 322 134S420 82 366 100" fill="none" stroke="${C.cream}" stroke-width="5" opacity=".85"/></g>
  <circle class="drift d2" cx="66" cy="86" r="15" fill="#cfe0d8"/><circle class="drift d2" cx="61" cy="82" r="3" fill="#a8bdb5"/>
  <g class="comet"><path d="M0 0l70 -26" stroke="#fff4d6" stroke-width="2" opacity=".8"/><circle r="2.500" fill="#fff"/></g>
  <path d="M0 440L40 396H92L118 430L170 418L230 432L282 386H338L362 420L400 408V520H0Z" fill="#8a4636" opacity=".75"/>
  <g fill="#5b2e2d"><path d="M18 452a48 40 0 0 1 96 0Z"/><path d="M4 452h132v14H4Z"/><path d="M122 452V404l7 -20 7 20v48Z"/><path d="M36 436h8v8h-8zM52 436h8v8h-8zM68 436h8v8h-8zM84 436h8v8h-8z" fill="${C.gold}" class="blink slow"/><circle class="blink" cx="129" cy="381" r="3" fill="#ff6a3d"/></g>
  <path d="M0 462Q90 440 200 462T400 452V600H0Z" fill="url(#gnd)"/><path d="M0 462Q90 440 200 462T400 452V600H0Z" fill="url(#dots)"/>
  <ellipse cx="200" cy="494" rx="${up ? 120 : 150}" ry="13" fill="#2b0f10" opacity=".45"/>
  <g transform="translate(200 492) scale(.82) translate(-200 -492)"><g transform="${up ? 'translate(0 4)' : 'translate(-8 88) rotate(-17 200 430)'}"><g class="${up ? '' : 'groan'}">${shipSVG(have, { aboard })}</g></g></g>
  ${up ? '' : `<path d="M70 508Q140 470 210 492T330 512Q200 540 70 508Z" fill="#a34728"/>`}
  ${have.has('shield') ? '' : `<g fill="#1d1a1c" opacity=".55"><circle class="smoke" cx="${up ? 240 : 262}" cy="${up ? 384 : 430}" r="12"/><circle class="smoke s2" cx="${up ? 240 : 262}" cy="${up ? 384 : 430}" r="14"/><circle class="smoke s3" cx="${up ? 240 : 262}" cy="${up ? 384 : 430}" r="10"/></g>`}
  ${aboard ? '' : astronaut(58, 524, 1.05, have.has('suits'), 'bob') + astronaut(98, 532, .86, have.has('suits'), 'bob b2')}
  ${part('robot', robot)}
  ${part('pennant', `<g transform="translate(24 520)"><path d="M0 0V-80" stroke="${C.steel}" stroke-width="3"/><path class="flag" d="M1 -80L40 -68L1 -54Z" fill="${C.teal}"/><circle cx="12" cy="-67" r="4" fill="${C.gold}"/></g>`)}
  ${part('galley', `<g transform="translate(150 540)"><path d="M-20 -14h40v4h-40ZM-15 -10l-4 14M15 -10l4 14" stroke="${C.cream2}" stroke-width="3" fill="${C.cream2}"/><path d="M-10 -26h12v12h-12Z" fill="${C.rust}"/><path d="M2 -23q7 0 0 6" stroke="${C.rust}" stroke-width="2" fill="none"/><path class="steam" d="M-7 -30q-4 -6 0 -11t0 -10" stroke="#fff" stroke-width="2" fill="none"/></g>`)}
  ${part('clock', `<g transform="translate(252 546)"><path d="M0 0V-30M-10 0H10" stroke="${C.steel}" stroke-width="4" stroke-linecap="round"/><rect x="-26" y="-52" width="52" height="26" rx="13" fill="${C.brass}" stroke="${C.ink}" stroke-width="1.500"/><circle cx="-13" cy="-39" r="10" fill="#bfe3e0"/><circle cx="13" cy="-39" r="10" fill="#f0a07a"/><path d="M-13 -46v7l5 3M13 -39l-5 -4M13 -39l6 -2" stroke="${C.ink}" stroke-width="2" stroke-linecap="round" fill="none"/></g>`)}
  ${part('projector', `<g transform="translate(326 552)"><path d="M0 -20L-12 4M0 -20L12 4M0 -20V4" stroke="${C.steel}" stroke-width="3" stroke-linecap="round"/><path class="lamp" d="M-16 -30L-46 -44V-14Z" fill="#fff3b0" opacity=".45"/><rect x="-14" y="-38" width="30" height="18" rx="4" fill="${C.rust}" stroke="${C.ink}" stroke-width="1.500"/><path d="M-14 -33l-6 -2v12l6 -2Z" fill="${C.ink}"/><circle cx="-5" cy="-45" r="8" fill="${C.brass}" stroke="${C.ink}" stroke-width="1.500"/><circle cx="11" cy="-45" r="8" fill="${C.brass}" stroke="${C.ink}" stroke-width="1.500"/><circle cx="-5" cy="-45" r="2.500" fill="${C.ink}"/><circle cx="11" cy="-45" r="2.500" fill="${C.ink}"/></g>`)}
  ${aboard ? '' : part('dummy', `<g transform="translate(203 556)"><path d="M-9 -34h18l2 20h-22Z" fill="#c9b48a"/><path d="M-9 -14h7V0h-7ZM2 -14h7V0H2Z" fill="#a8946c"/><path d="M-9 -32L-15 -14M9 -32L15 -14" stroke="#c9b48a" stroke-width="5" stroke-linecap="round"/><circle cy="-43" r="10" fill="#f0d3b4"/><path d="M-10 -45a10 9 0 0 1 20 0q-10 -5 -20 0" fill="#5a3a22"/><circle cx="-4" cy="-43" r="2.800" fill="#fff"/><circle cx="4" cy="-43" r="2.800" fill="#fff"/><circle cx="-4" cy="-43" r="1.100"/><circle cx="4" cy="-43" r="1.100"/><path d="M-5 -37q5 4 10 0Z" fill="#fff" stroke="${C.ink}" stroke-width=".800"/></g>`)}
  ${marker(have, 'ground')}
  <g class="critter"><g transform="translate(0 566)"><ellipse rx="12" ry="9" fill="${C.teal}"/><path d="M-4 -8v-9M4 -8v-9" stroke="${C.teal}" stroke-width="2"/><circle cx="-4" cy="-19" r="4" fill="#fff"/><circle cx="4" cy="-19" r="4" fill="#fff"/><circle cx="-3" cy="-19" r="1.800"/><circle cx="5" cy="-19" r="1.800"/><path d="M-6 8v5M0 9v5M6 8v5" stroke="${C.teal2}" stroke-width="3"/></g></g>
  </svg>`;
}

export const ALL_SLOTS = new Set(['legs', 'robot', 'power', 'fuel', 'suits', 'shield', 'air', 'compass', 'wings', 'engine', 'patch', 'arm', 'pilot', 'stripes', 'cloak']);

export function spaceScene({ planet = true, have = ALL_SLOTS, meteors = false, flame = true, y = 0 } = {}) {
  const r = rnd(42); let m = '';
  if (meteors) for (let i = 0; i < 14; i++) {
    const s = 6 + r() * 16;
    m += `<g class="meteor" style="animation-delay:${(-r() * 1.6).toFixed(2)}s;animation-duration:${(0.8 + r()).toFixed(2)}s"><g transform="translate(${(80 + r() * 460).toFixed(0)} ${(r() * 330).toFixed(0)})"><path d="M0 0L${s * 5} ${-s * 5}" stroke="${C.gold}" stroke-width="${s}" opacity=".35" stroke-linecap="round"/><path d="M${-s} 0L${-s * 0.4} ${-s}L${s * 0.7} ${-s * 0.8}L${s} ${s * 0.3}L${s * 0.2} ${s}Z" fill="#7a3b26"/><circle r="${s * 0.25}" fill="#4d2116"/></g></g>`;
  }
  return `<svg viewBox="0 0 400 600" preserveAspectRatio="xMidYMid slice" class="scene">
  <defs><radialGradient id="sp" cy=".3"><stop stop-color="#1d4a5a"/><stop offset="1" stop-color="#081520"/></radialGradient><radialGradient id="pl" cx=".35" cy=".25"><stop stop-color="#f0a45e"/><stop offset=".6" stop-color="#b5512e"/><stop offset="1" stop-color="#4a1a15"/></radialGradient></defs>
  <rect x="-300" y="-300" width="1000" height="1200" fill="url(#sp)"/><g class="starslide">${stars(80, 400, 600, 3)}<g transform="translate(0 -600)">${stars(80, 400, 600, 3)}</g></g>
  ${planet ? `<g class="drift"><circle cx="200" cy="760" r="330" fill="url(#pl)"/><path d="M-60 560q130 40 240 0t280 20" stroke="#f7cf92" stroke-width="10" fill="none" opacity=".25"/><circle cx="110" cy="540" r="26" fill="#7a3322" opacity=".5"/><circle cx="290" cy="520" r="16" fill="#7a3322" opacity=".5"/></g>` : ''}
  <g transform="translate(0 ${y})"><g class="cruise"><g transform="translate(110 60) rotate(24 90 140) scale(.46)">${shipSVG(have, { ghost: false, flame, id: 'x', aboard: true })}</g></g></g>${m}</svg>`;
}

// ---------- icons for the salvage list ----------
const I = {
  legs: '<path d="M14 14h20l4 8H10Z"/><path d="M14 22L6 40M34 22l8 18M2 41h9M37 41h9"/>',
  robot: '<rect x="12" y="10" width="24" height="16" rx="7"/><path d="M17 18h14M24 10V4M14 30h20v12H14ZM8 30v8M40 30v8"/>',
  power: '<circle cx="24" cy="24" r="18"/><path d="M26 10L16 26h8l-3 13 11-17h-8Z"/>',
  fuel: '<path d="M24 4l11 14-11 26-11-26ZM13 18h22M24 4v40"/>',
  suits: '<circle cx="24" cy="15" r="10"/><path d="M16 15a8 6 0 0 1 16 0a8 5 0 0 1-16 0M12 26h24l4 18H8ZM19 34h10v5H19Z"/>',
  shield: '<path d="M6 16Q24 6 42 16Q40 36 24 44Q8 36 6 16ZM24 11v32M8 25h32"/>',
  air: '<rect x="6" y="8" width="36" height="32" rx="4"/><circle cx="24" cy="24" r="10"/><path d="M24 14v20M14 24h20"/>',
  compass: '<circle cx="24" cy="24" r="19"/><path d="M31 15l-4 12-10 6 4-12ZM24 5v4M24 39v4M5 24h4M39 24h4"/>',
  wings: '<path d="M24 4l5 14 15 14v5l-15-5-1 8 5 4H15l5-4-1-8-15 5v-5l15-14Z"/>',
  engine: '<path d="M16 6h16v10l8 16H8l8-16ZM16 16h16M14 36l-2 8M24 36v9M34 36l2 8"/>',
  boosters: '<path d="M8 18q5-16 10 0v20H8ZM30 18q5-16 10 0v20H30ZM18 28h12M10 38l-2 6h12l-2-6M32 38l-2 6h12l-2-6"/>',
  pennant: '<path d="M10 4v40M10 8l30 9-30 10"/>',
  galley: '<path d="M8 18h24v16q0 8-8 8h-8q-8 0-8-8ZM32 22q10 0 8 7t-10 5M15 12q-3-4 0-8M24 12q-3-4 0-8"/>',
  patch: '<circle cx="24" cy="24" r="20"/><path d="M24 9l5 11-2 9h-6l-2-9ZM8 32q16 8 32-6M21 29l-2 6M27 29l2 6"/>',
  clock: '<circle cx="16" cy="24" r="12"/><circle cx="34" cy="24" r="11"/><path d="M16 16v8l5 4M34 24l-5-4M34 24l6-2"/>',
  projector: '<circle cx="16" cy="12" r="8"/><circle cx="33" cy="12" r="8"/><path d="M10 21h28v15H10ZM10 25L3 21v15l7-4M18 36l-4 9M30 36l4 9"/>',
  arm: '<path d="M4 44h16M12 44V32L28 12l12 12M40 24l5 1M40 24l-1 6"/><circle cx="12" cy="32" r="4"/><circle cx="28" cy="12" r="4"/>',
  pilot: '<circle cx="24" cy="25" r="6"/><path d="M18 23Q10 14 2 15q3 6 7 7-1 4 3 5 3 3 7 1M30 23q8-9 16-8-3 6-7 7 1 4-3 5-3 3-7 1"/>',
  stripes: '<path d="M14 5l10 12L34 5l6 4-2 34H10L8 9ZM24 17v26M29 24h5M29 31h5M14 24l5 0M14 31h5"/>',
  dummy: '<circle cx="24" cy="18" r="13"/><circle cx="19" cy="17" r="3"/><circle cx="29" cy="17" r="3"/><path d="M18 24q6 5 12 0ZM10 44q2-11 14-11t14 11"/>',
  cloak: '<path d="M3 20q21-9 42 0M12 17l4-11q8 4 16 0l4 11"/><circle cx="15" cy="31" r="7"/><circle cx="33" cy="31" r="7"/><path d="M22 30q2-2 4 0"/>',
  star: '<path d="M24 4l6 13 14 2-10 10 2 14-12-7-12 7 2-14L4 19l14-2Z"/>',
};
export const icon = slot => `<svg viewBox="0 0 48 48" class="ico" aria-hidden="true">${I[slot] || ''}</svg>`;
