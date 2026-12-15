// Your pixel-art figure (src/me2-pixels.json, made by src/pixelize.py), rigged for actions.
//
// The body never bobs or sways. Life comes from layers on top of it:
//   eyes  look left/right and blink        mouth  talks (closes and opens)
//   hand  the raised fist; opens into a palm to wave
//   prop  held up in the fist: football (spins, gets tossed), coffee (steams),
//         phone (chat pops in), trophy (shine + sparkles), bulb (flickers on)
//
// Resting styles are the normal look, so with reduced motion (animation: none)
// the figure simply stands holding its prop.
import { readFileSync } from 'node:fs';

const J = JSON.parse(readFileSync(new URL('./src/me2-pixels.json', import.meta.url)));
export const SPRITE = { w: J.w, h: J.h };
export const ACTIONS = ['football', 'coffee', 'wave', 'phone', 'trophy', 'bulb'];

const OUT = '#060303', SKIN = J.pal[J.skin], SHADE = '#f8a57c', DARK = '#3a1c15';
const key = (x, y) => x + ',' + y;
const xy = (k) => k.split(',').map(Number);
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

// ---- pixel helpers ------------------------------------------------------------
// cells: Map "x,y" -> colour  =>  one <path> per colour, each row merged into runs
function paths(cells) {
  const by = new Map();
  for (const [k, c] of cells) {
    const [x, y] = xy(k);
    if (!by.has(c)) by.set(c, new Map());
    const rows = by.get(c);
    if (!rows.has(y)) rows.set(y, []);
    rows.get(y).push(x);
  }
  let out = '';
  for (const [c, rows] of by) {
    let d = '';
    for (const [y, xs] of rows) {
      xs.sort((a, b) => a - b);
      for (let i = 0; i < xs.length; ) {
        let j = i;
        while (j + 1 < xs.length && xs[j + 1] === xs[j] + 1) j++;
        d += `M${xs[i]} ${y}h${j - i + 1}v1h${i - j - 1}z`;
        i = j + 1;
      }
    }
    out += `<path d="${d}" fill="${c}"/>`;
  }
  return out;
}
// fill -> fill plus an automatic 1-pixel dark outline, matching the art
function outlined(fill) {
  const cells = new Map(fill);
  for (const k of fill.keys()) {
    const [x, y] = xy(k);
    for (const [u, v] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (!fill.has(key(u, v))) cells.set(key(u, v), OUT);
  }
  return cells;
}
const rect = (m, x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m.set(key(x, y), c); return m; };

// ---- split the art into layers ---------------------------------------------------
const base = new Map();
J.grid.forEach((row, y) => [...row].forEach((ch, x) => ch !== '.' && base.set(key(x, y), J.pal[ch.charCodeAt(0) - 48])));
const at = (x, y) => base.get(key(x, y));

// eyes: each connected dark eye block (found by pixelize.py) -> its bounding box
const eyeSet = new Set(J.eyes.map(([x, y]) => key(x, y)));
const eyeBoxes = [];
{
  const seen = new Set();
  for (const k0 of eyeSet) {
    if (seen.has(k0)) continue;
    const stack = [k0], box = [...xy(k0), ...xy(k0)];
    seen.add(k0);
    while (stack.length) {
      const [a, b] = xy(stack.pop());
      box[0] = Math.min(box[0], a); box[1] = Math.min(box[1], b); box[2] = Math.max(box[2], a); box[3] = Math.max(box[3], b);
      for (const [u, v] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) {
        const k = key(u, v);
        if (eyeSet.has(k) && !seen.has(k)) { seen.add(k); stack.push(k); }
      }
    }
    eyeBoxes.push(box);
  }
}
const eyes = new Map();
for (const [x0, y0, x1, y1] of eyeBoxes)
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { eyes.set(key(x, y), at(x, y)); base.set(key(x, y), SKIN); }

const isSkin = (c) => { if (!c) return false; const [r, g, b] = rgb(c); return r > 190 && g > 80 && b < g + 30; };
// mouth: box around the pink tongue and dark inside, just below the eyes
const MOUTH = (() => {
  const ex0 = Math.min(...eyeBoxes.map((b) => b[0])), ex1 = Math.max(...eyeBoxes.map((b) => b[2])), ey1 = Math.max(...eyeBoxes.map((b) => b[3]));
  // the tongue (pink) anchors it; then grow over the dark mouth cells touching it
  const box = [99, 999, 0, 0], grow = (x, y) => { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); };
  for (const [k, c] of base) {
    const [x, y] = xy(k), [r, g, b] = rgb(c);
    if (y > ey1 && y < ey1 + 12 && x >= ex0 && x <= ex1 && r > 200 && g < 130 && b > 80) grow(x, y);
  }
  for (let pass = 0; pass < 4; pass++)
    for (let y = box[1] - 1; y <= box[3] + 1; y++) for (let x = box[0] - 1; x <= box[2] + 1; x++) {
      const c = at(x, y);
      if (c && !isSkin(c) && rgb(c).every((v) => v < 120)) grow(x, y);
    }
  return box;
})();

// raised fist: the skin blob at the top right, above the watch strap, plus its outline
const fist = new Map();
let wrist, TOP;
{
  let seed = null;
  for (let y = 20; y < J.h * 0.33 && !seed; y++) for (let x = J.w - 1; x > J.w * 0.7; x--) if (isSkin(at(x, y))) { seed = [x, y]; break; }
  const [sx, sy] = seed;
  // the strap: first row below the blob that is mostly not skin
  let strapY = sy + 12;
  for (let y = sy + 6; y < sy + 25; y++) {
    let dark = 0, skin = 0;
    for (let x = sx - 12; x <= sx + 2; x++) { const c = at(x, y); if (!c) continue; isSkin(c) ? skin++ : dark++; }
    if (dark > skin * 1.5) { strapY = y; break; }
  }
  const minX = Math.round(J.w * 0.76);
  const stack = [seed], seen = new Set([key(...seed)]);
  while (stack.length) {
    const [a, b] = stack.pop();
    fist.set(key(a, b), at(a, b));
    for (const [u, v] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) {
      const k = key(u, v);
      if (seen.has(k) || v >= strapY || u < minX) continue;
      seen.add(k);
      if (isSkin(at(u, v))) stack.push([u, v]);
    }
  }
  for (const k of [...fist.keys()]) {
    const [x, y] = xy(k);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const u = x + dx, v = y + dy, c = at(u, v);
      if (c && !fist.has(key(u, v)) && !isSkin(c) && v < strapY && u >= minX - 1) fist.set(key(u, v), c);
    }
  }
  for (const k of fist.keys()) base.delete(k);
  const xs = [...fist.keys()].map((k) => xy(k)[0]), ys = [...fist.keys()].map((k) => xy(k)[1]);
  wrist = [Math.round((Math.min(...xs) + Math.max(...xs)) / 2), strapY];
  TOP = Math.min(...ys);
}
const CX = wrist[0];

// ---- props, in figure pixels, held on top of the fist ----------------------------
// football: a truncated-icosahedron pattern on a sphere turning about the vertical axis.
// It has 5-fold symmetry about that axis, so 6 frames over 72 degrees loop seamlessly.
function ballFrame(theta, r = 7) {
  const s5 = 1 / Math.sqrt(5), ring = 2 * s5, V = [[0, 1, 0], [0, -1, 0]];
  for (let k = 0; k < 5; k++) {
    V.push([ring * Math.cos((k * 2 * Math.PI) / 5), s5, ring * Math.sin((k * 2 * Math.PI) / 5)]);
    V.push([ring * Math.cos(((k + 0.5) * 2 * Math.PI) / 5), -s5, ring * Math.sin(((k + 0.5) * 2 * Math.PI) / 5)]);
  }
  const ct = Math.cos(0.45), st = Math.sin(0.45), m = new Map(), n = Math.ceil(r);
  for (let y = -n; y < n; y++) for (let x = -n; x < n; x++) {
    const px = x + 0.5, py = y + 0.5;
    if (px * px + py * py > r * r) continue;
    let nx = px / r, ny = -py / r, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    [ny, nz] = [ny * ct + nz * st, -ny * st + nz * ct];
    [nx, nz] = [nx * Math.cos(theta) + nz * Math.sin(theta), -nx * Math.sin(theta) + nz * Math.cos(theta)];
    const near = Math.max(...V.map((v) => v[0] * nx + v[1] * ny + v[2] * nz));
    const light = (-px * 0.55 - py * 0.7) / r;
    m.set(key(x, y), near > 0.935 ? '#1d1b22' : light < -0.35 ? '#b9bfcc' : light > 0.35 ? '#ffffff' : '#eceff4');
  }
  return outlined(m);
}

function mug() {
  const m = new Map(), W = '#f4efe6';
  rect(m, CX - 4, TOP - 9, CX + 3, TOP, W);
  rect(m, CX + 2, TOP - 8, CX + 3, TOP, '#d6cbbb');
  rect(m, CX - 4, TOP - 9, CX + 3, TOP - 9, '#6b3a1f');
  rect(m, CX - 4, TOP - 5, CX + 3, TOP - 4, '#f5a524');
  rect(m, CX - 7, TOP - 7, CX - 5, TOP - 7, W); rect(m, CX - 7, TOP - 2, CX - 5, TOP - 2, W); rect(m, CX - 7, TOP - 6, CX - 7, TOP - 3, W);
  return outlined(m);
}
function phone() {
  const m = new Map();
  rect(m, CX - 4, TOP - 13, CX + 3, TOP + 1, '#2a2f3a');
  rect(m, CX - 3, TOP - 12, CX + 2, TOP - 1, '#0f1720');
  rect(m, CX - 1, TOP - 13, CX, TOP - 13, '#4b5263');
  return outlined(m);
}
function trophy() {
  const m = new Map(), G = '#fbbf24', D = '#d98a06', H = '#fff2b3';
  rect(m, CX - 5, TOP - 15, CX + 5, TOP - 9, G); rect(m, CX - 4, TOP - 8, CX + 4, TOP - 7, G); rect(m, CX - 2, TOP - 6, CX + 2, TOP - 6, G);
  rect(m, CX + 3, TOP - 15, CX + 5, TOP - 9, D); rect(m, CX + 2, TOP - 8, CX + 4, TOP - 7, D);
  rect(m, CX - 4, TOP - 14, CX - 4, TOP - 10, H);
  rect(m, CX - 1, TOP - 5, CX + 1, TOP - 3, D);
  rect(m, CX - 3, TOP - 2, CX + 3, TOP, '#6b4a2b'); rect(m, CX - 3, TOP - 2, CX + 3, TOP - 2, '#8a623a');
  rect(m, CX - 8, TOP - 14, CX - 7, TOP - 14, G); rect(m, CX - 8, TOP - 13, CX - 8, TOP - 11, G); rect(m, CX - 8, TOP - 10, CX - 7, TOP - 10, G);
  rect(m, CX + 7, TOP - 14, CX + 8, TOP - 14, G); rect(m, CX + 8, TOP - 13, CX + 8, TOP - 11, G); rect(m, CX + 7, TOP - 10, CX + 8, TOP - 10, G);
  return outlined(m);
}
function bulb() {
  const m = new Map();
  for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (x * x + y * y <= 18) m.set(key(CX + x, TOP - 9 + y), '#fff7c2');
  rect(m, CX - 2, TOP - 5, CX + 2, TOP - 4, '#fff7c2');
  rect(m, CX - 2, TOP - 3, CX + 2, TOP, '#9aa3b2'); rect(m, CX - 2, TOP - 2, CX + 2, TOP - 2, '#6b7280');
  return outlined(m);
}
// open palm for the wave, relative to the wrist so it can rotate about it
function palm() {
  const m = new Map(), fingers = [[-5, -9], [-2, -11], [1, -10], [4, -8]];
  for (const [fx, tip] of fingers) rect(m, fx, tip, fx + 1, -6, SKIN);
  rect(m, -5, -6, 5, -1, SKIN);
  rect(m, -8, -5, -6, -3, SKIN); m.set(key(-7, -6), SKIN);
  for (const [fx, tip] of fingers) rect(m, fx + 1, tip + 1, fx + 1, -6, SHADE);
  rect(m, 4, -5, 5, -1, SHADE);
  return outlined(m);
}

// ---- pre-built layers -------------------------------------------------------------
const BASE = paths(base), EYES = paths(eyes), FIST = paths(fist), PALM = paths(palm());
const LIDS = (() => {
  const m = new Map();
  for (const [x0, y0, x1, y1] of eyeBoxes) { rect(m, x0 - 1, y0, x1 + 1, y1, SKIN); rect(m, x0, y1 - 1, x1, y1 - 1, DARK); }
  return paths(m);
})();
const SHUT = (() => {
  const [x0, y0, x1, y1] = MOUTH, m = rect(new Map(), x0, y0, x1, y1, SKIN), mid = Math.round((y0 + y1) / 2);
  rect(m, x0 + 2, mid, x1 - 2, mid, DARK); m.set(key(x0 + 1, mid - 1), DARK); m.set(key(x1 - 1, mid - 1), DARK);
  return paths(m);
})();
const BALL = [0, 1, 2, 3, 4, 5].map((i) => paths(ballFrame((i * 2 * Math.PI) / 30)));

let uid = 0;
const pc = (t, T) => +((t / T) * 100).toFixed(2);

// height: display height in px; feet at (0,0), centred on x.
// opt.ink     outline colour (light on dark backgrounds) or null
// opt.action  one of ACTIONS, or 'none'
// opt.talk    seconds per phrase: the mouth moves at the start of each
// opt.T       loop length in seconds
export function sprite(height, opt = {}) {
  const id = 's' + uid++;
  const k = height / J.h, w = J.w * k, T = opt.T ?? 6, act = opt.action ?? 'none';
  const css = [];
  const anim = (name, dur, frames, timing = 'step-end', extra = '') =>
    css.push(`@keyframes ${id}${name}{${frames}}.${id}${name}{animation:${id}${name} ${dur}s ${timing} infinite${extra}}`);

  anim('l', T, `0%,100%{transform:translate(0,0)}${pc(T * 0.3, T)}%{transform:translate(-1px,0)}${pc(T * 0.42, T)}%{transform:translate(0,0)}${pc(T * 0.62, T)}%{transform:translate(1px,0)}${pc(T * 0.74, T)}%{transform:translate(0,0)}`);
  anim('e', T, `0%{opacity:0}${pc(T - 0.16, T)}%{opacity:1}100%{opacity:1}`);
  css.push(`.${id}e{opacity:0}`);

  let fistCls = '', prop = '';
  const [wx, wy] = wrist;
  if (act === 'football') {
    BALL.forEach((_, i) => anim('b' + i, 0.42, `0%{visibility:hidden}${pc(i, 6)}%{visibility:visible}${pc(i + 1, 6)}%{visibility:hidden}100%{visibility:hidden}`));
    css.push(`.${id}b0{visibility:visible}` + [1, 2, 3, 4, 5].map((i) => `.${id}b${i}{visibility:hidden}`).join(''));
    anim('t', T, `0%,${pc(T * 0.55, T)}%{transform:translateY(0);animation-timing-function:cubic-bezier(.2,.7,.4,1)}${pc(T * 0.67, T)}%{transform:translateY(-18px);animation-timing-function:cubic-bezier(.6,0,.8,.3)}${pc(T * 0.79, T)}%{transform:translateY(0)}${pc(T * 0.82, T)}%{transform:translateY(-1px)}${pc(T * 0.85, T)}%,100%{transform:translateY(0)}`, 'linear');
    prop = `<g class="${id}t"><g transform="translate(${CX} ${TOP - 6})">${BALL.map((p, i) => `<g class="${id}b${i}">${p}</g>`).join('')}</g></g>`;
  } else if (act === 'coffee') {
    const steam = [[-3, 0], [0, 0.7], [2, 1.4]].map(([dx, delay], i) => {
      anim('s' + i, 2.1, `0%{opacity:0;transform:translateY(0)}25%{opacity:.9}100%{opacity:0;transform:translateY(-6px)}`, 'steps(6)', `;animation-delay:${delay}s`);
      const x = CX + dx, y = TOP - 12;
      const m = new Map([[key(x, y), '#e9edf3'], [key(x + 1, y - 1), '#e9edf3'], [key(x, y - 2), '#e9edf3'], [key(x + 1, y - 3), '#e9edf3']]);
      return `<g class="${id}s${i}" style="opacity:0">${paths(m)}</g>`;
    }).join('');
    prop = paths(mug()) + steam;
  } else if (act === 'phone') {
    const bub = (x0, y0, x1, y1, c) => paths(rect(new Map(), x0, y0, x1, y1, c));
    const show = (n, t0) => anim(n, T, `0%{opacity:0}${pc(T * t0, T)}%{opacity:1}${pc(T * 0.9, T)}%{opacity:0}100%{opacity:0}`);
    show('p1', 0.18); show('p2', 0.38); show('p3', 0.56);
    anim('z', T, `0%{opacity:0}${pc(T * 0.1, T)}%{opacity:1}${pc(T * 0.16, T)}%{opacity:0}100%{opacity:0}`);
    const buzz = new Map();
    for (const s of [-1, 1]) { const x = CX + (s < 0 ? -7 : 6); buzz.set(key(x, TOP - 10), '#9ee6a8'); buzz.set(key(x + s, TOP - 8), '#9ee6a8'); buzz.set(key(x, TOP - 6), '#9ee6a8'); }
    css.push(`.${id}p1,.${id}p2,.${id}p3{opacity:1}`);
    prop = paths(phone()) +
      `<g class="${id}p1">${bub(CX - 3, TOP - 10, CX, TOP - 9, '#e5e7eb')}</g>` +
      `<g class="${id}p2">${bub(CX - 1, TOP - 7, CX + 2, TOP - 6, '#25d366')}</g>` +
      `<g class="${id}p3">${bub(CX - 3, TOP - 4, CX + 1, TOP - 3, '#e5e7eb')}</g>` +
      `<g class="${id}z" style="opacity:0">${paths(buzz)}</g>`;
  } else if (act === 'trophy') {
    anim('h', T, `0%{transform:translateX(0)}${pc(T * 0.22, T)}%,100%{transform:translateX(13px)}`, 'steps(13)');
    const stripe = new Map();
    for (let i = 0; i < 6; i++) stripe.set(key(CX - 7 + Math.floor(i / 2), TOP - 9 - i), '#fffbe6');
    const clip = `<clipPath id="${id}cc"><rect x="${CX - 5}" y="${TOP - 15}" width="11" height="7"/><rect x="${CX - 4}" y="${TOP - 8}" width="9" height="2"/></clipPath>`;
    const sp = [[CX - 10, TOP - 17], [CX + 9, TOP - 19], [CX + 10, TOP - 7]].map(([x, y], i) => {
      anim('k' + i, T / 2, `0%{opacity:0}${30 + i * 15}%{opacity:1}${44 + i * 15}%{opacity:0}100%{opacity:0}`);
      const m = new Map([[key(x, y), '#fff6c8'], [key(x - 1, y), '#ffd75e'], [key(x + 1, y), '#ffd75e'], [key(x, y - 1), '#ffd75e'], [key(x, y + 1), '#ffd75e']]);
      return `<g class="${id}k${i}" style="opacity:0">${paths(m)}</g>`;
    }).join('');
    prop = paths(trophy()) + `<defs>${clip}</defs><g clip-path="url(#${id}cc)"><g class="${id}h">${paths(stripe)}</g></g>` + sp;
  } else if (act === 'bulb') {
    anim('g', T, `0%{opacity:0}${pc(T * 0.2, T)}%{opacity:1}${pc(T * 0.23, T)}%{opacity:0}${pc(T * 0.26, T)}%{opacity:1}${pc(T * 0.92, T)}%{opacity:0}100%{opacity:0}`);
    anim('r', T, `0%{opacity:0}${pc(T * 0.3, T)}%{opacity:1}${pc(T * 0.92, T)}%{opacity:0}100%{opacity:0}`);
    css.push(`.${id}g,.${id}r{opacity:1}`);
    const glow = new Map();
    for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (x * x + y * y <= 11) glow.set(key(CX + x, TOP - 9 + y), '#fde047');
    glow.set(key(CX - 1, TOP - 11), '#fffbe0'); glow.set(key(CX - 2, TOP - 10), '#fffbe0');
    const rays = new Map();
    for (const [dx, dy] of [[0, -16], [-7, -13], [7, -13], [-8, -8], [8, -8]]) { rays.set(key(CX + dx, TOP + dy), '#fde047'); rays.set(key(CX + dx + Math.sign(dx), TOP + dy - (dx ? 0 : 1)), '#fde047'); }
    prop = paths(bulb()) + `<g class="${id}g">${paths(glow)}</g><g class="${id}r">${paths(rays)}</g>`;
  } else if (act === 'wave') {
    // the fist opens into a palm, waves three times from the wrist, then closes
    const t0 = opt.waveAt?.[0] ?? 0.08, t1 = opt.waveAt?.[1] ?? 0.42;
    anim('f', T, `0%{opacity:1}${pc(T * t0, T)}%{opacity:0}${pc(T * t1, T)}%{opacity:1}100%{opacity:1}`);
    anim('w', T, `0%{opacity:0}${pc(T * t0, T)}%{opacity:1}${pc(T * t1, T)}%{opacity:0}100%{opacity:0}`);
    let sw = '';
    for (let i = 0; i <= 6; i++) sw += `${pc(T * (t0 + ((t1 - t0) * i) / 6), T)}%{transform:rotate(${i === 0 || i === 6 ? 0 : i % 2 ? -16 : 16}deg)}`;
    anim('q', T, `0%{transform:rotate(0)}${sw}100%{transform:rotate(0)}`, 'ease-in-out');
    css.push(`.${id}w{opacity:0}.${id}q{transform-origin:0 0;transform-box:view-box}`);
    fistCls = `${id}f`;
    prop = `<g class="${id}w"><g transform="translate(${wx} ${wy})"><g class="${id}q">${PALM}</g></g></g>`;
  }

  if (opt.talk) {
    const P = opt.talk, s = (t) => pc(t, P);
    anim('m', P, `0%{opacity:0}${s(0.12)}%{opacity:1}${s(0.24)}%{opacity:0}${s(0.36)}%{opacity:1}${s(0.48)}%{opacity:0}${s(0.6)}%{opacity:1}${s(0.72)}%{opacity:0}100%{opacity:0}`);
    css.push(`.${id}m{opacity:0}`);
  }

  const turnDefs = '', turnUses = '', normalCls = '';

  const filter = opt.ink
    ? `<filter id="${id}o" x="-20%" y="-20%" width="140%" height="140%"><feMorphology in="SourceAlpha" operator="dilate" radius="${Math.max(1.5, k * 0.9).toFixed(1)}" result="d"/><feFlood flood-color="${opt.ink}"/><feComposite in2="d" operator="in" result="o"/><feMerge><feMergeNode in="o"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
    : '';
  const layers = [BASE, `<g class="${id}l">${EYES}</g>`, `<g class="${id}e">${LIDS}</g>`];
  if (opt.talk) layers.push(`<g class="${id}m">${SHUT}</g>`);
  layers.push(fistCls ? `<g class="${fistCls}">${FIST}</g>` : FIST, prop);

  const normal = normalCls ? `<g class="${normalCls}">${layers.join('')}</g>` : layers.join('');
  const body = `<g transform="translate(${(-w / 2).toFixed(1)} ${(-height).toFixed(1)}) scale(${k.toFixed(4)})">${normal}${turnUses}</g>`;
  const defs = filter + turnDefs;
  const g = `${defs ? `<defs>${defs}</defs>` : ''}<g${opt.ink ? ` filter="url(#${id}o)"` : ''} shape-rendering="crispEdges">${body}</g>`;
  return { g, css: css.join(''), w, h: height };
}

export const RIG = { eyeBoxes, MOUTH, TOP, wrist };
