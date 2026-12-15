// Builds every animated SVG and README.md from profile.json.
// Run: node build.mjs   (no dependencies)
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { sprite, SPRITE } from './sprite.mjs';
import { mock } from './mocks.mjs';

const P = JSON.parse(readFileSync(new URL('./profile.json', import.meta.url)));
mkdirSync(new URL('./assets/', import.meta.url), { recursive: true });

// ---------- design tokens ----------
// IBM Carbon: Gray 100 (dark) and White (light) themes. Neutral layers, one blue
// for focus and emphasis, green only for success. Text pairs meet WCAG AA.
// IBM Carbon: Gray 100 in dark mode, White in light mode.
const THEMES = {
  dark: {
    bg: '#161616', surface: '#262626', line: '#393939', ink: '#f4f4f4', muted: '#a8a8a8',
    term: '#161616', bar: '#262626', tile: '#262626', tileText: '#c6c6c6',
    accent: '#78a9ff', green: '#42be65', blue: '#78a9ff', pink: '#ff7eb6', red: '#fa4d56',
    levels: ['#262626', '#002d9c', '#0043ce', '#4589ff', '#a6c8ff'], snake: '#f4f4f4', snakeBody: '#c6c6c6',
    langs: ['#4589ff', '#08bdba', '#33b1ff', '#6fdc8c', '#ff7eb6', '#d2a106'],
  },
  light: {
    bg: '#ffffff', surface: '#f4f4f4', line: '#e0e0e0', ink: '#161616', muted: '#525252',
    term: '#161616', bar: '#262626', tile: '#262626', tileText: '#c6c6c6',
    accent: '#0f62fe', green: '#198038', blue: '#0f62fe', pink: '#9f1853', red: '#da1e28',
    levels: ['#f4f4f4', '#d0e2ff', '#78a9ff', '#0f62fe', '#002d9c'], snake: '#161616', snakeBody: '#525252',
    langs: ['#0f62fe', '#007d79', '#1192e8', '#198038', '#d02670', '#b28600'],
  },
};
// About only: Carbon Warm Gray with an Orange highlight, so it reads as its own
// section without the electric blue and purple that look "AI".
const ABOUT_THEMES = {
  dark: { ...THEMES.dark, bg: '#171414', surface: '#3c3838', line: '#565151', ink: '#f7f3f2', muted: '#cac5c4', accent: '#ff832b', green: '#42be65',
    langs: ['#ff832b', '#f1c21b', '#f7f3f2', '#6fdc8c', '#ff8389', '#8f8b8b'] },
  light: { ...THEMES.light, bg: '#f7f3f2', surface: '#ffffff', line: '#e5e0df', ink: '#171414', muted: '#3c3838', accent: '#ba4e00', green: '#198038',
    langs: ['#ba4e00', '#b28600', '#3c3838', '#198038', '#a2191f', '#8f8b8b'] },
};
const DISPLAY = "'Segoe UI Variable Display','Segoe UI','Inter','Helvetica Neue',Arial,sans-serif";
const MONO = "ui-monospace,'Cascadia Code','SF Mono',Menlo,Consolas,'Liberation Mono',monospace";

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const pct = (t, T) => Math.max(0, Math.min(100, (t / T) * 100)).toFixed(3) + '%';

// Every animated element's resting style is its FINAL state, so with
// reduced motion (animations off) the picture is complete, not blank.
// outline colour for the figure: light on dark backgrounds, dark on light ones
const INK = (bg) => { const n = parseInt(bg.slice(1), 16); const l = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255); return l < 110 ? '#eef2f6' : null; };
const RM = '@media (prefers-reduced-motion: reduce){*{animation:none!important}}';

function svg(w, h, title, css, body, bg) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img">` +
    `<title>${esc(title)}</title><style>${css}${RM}</style>` +
    `<rect width="${w}" height="${h}" rx="18" fill="${bg}"/>${body}</svg>`;
}

// keyframe helpers -------------------------------------------------------
let kid = 0;
// appear at time t (seconds) inside a cycle of T seconds; loop or play once
function appear(t, T, { loop = false, rise = 0, fade = 0.35 } = {}) {
  const n = 'a' + kid++;
  const a = pct(t, T), b = pct(t + fade, T);
  const from = `opacity:0;transform:translateY(${rise}px)`;
  const to = 'opacity:1;transform:translateY(0)';
  const kf = loop
    ? `@keyframes ${n}{0%,${a}{${from}}${b},96%{${to}}100%{opacity:0}}`
    : `@keyframes ${n}{0%,${a}{${from}}${b},100%{${to}}}`;
  return { cls: n, css: `${kf}.${n}{animation:${n} ${T}s ease-out ${loop ? 'infinite' : '1 both'}}` };
}
// "typing": a cover rect slides off the text in `chars` steps
function typing(t, dur, T, chars, loop) {
  const n = 'k' + kid++;
  const a = pct(t, T), b = pct(t + dur, T);
  const kf = `@keyframes ${n}{0%,${a}{transform:translateX(0)}${b},100%{transform:translateX(var(--w))}}`;
  return { cls: n, css: `${kf}.${n}{animation:${n} ${T}s steps(${chars}) ${loop ? 'infinite' : '1 both'};transform:translateX(var(--w))}` };
}

// ---------- 1. header: a full-colour slide per project ----------
// Each project's slide rises from the bottom and covers the one before
// (cubic-bezier .77,0,.175,1), its app screen trailing a beat behind for depth.
// The last slide is a copy of the first, so the loop restarts without a jump.
// Resting state (reduced motion): the first slide, still.
// one Carbon colour per project, used for its header slide and its card. White text passes AA on each.
const HERO = { pos: '#da1e28', hms: '#007d79', campus: '#0043ce', kanban: '#343a3f', chat: '#198038', flow: '#9f1853', ocr: '#750e13', lens: '#00539a', bars: '#3c3838', truck: '#ba4e00' };
// app screens sit in a neutral white window tinted with the project colour
const MOCKPAL = (h) => ({ win: '#ffffff', ink: '#161616', muted: '#6f6f6f', line: '#e0e0e0', accent: h, accent2: '#161616' });
function header() {
  const W = 1200, H = 700, D = 3.4, N = P.projects.length, T = D * N, TR = 0.9;
  const css = [], hero = P.projects.map((p) => HERO[p.mock] ?? '#c8203a');
  const at = (t) => ((Math.max(0, Math.min(T, t)) / T) * 100).toFixed(3) + '%';
  const EASE = 'cubic-bezier(.77,0,.175,1)', OUTE = 'cubic-bezier(.2,.8,.2,1)';

  const slides = [];
  for (let k = 0; k <= N; k++) {
    const i = k % N, p = P.projects[i], c = p.pal;
    const m = mock(p.mock, 586, 58, 580, 440, MOCKPAL(hero[i]), p.url);
    if (k < N) css.push(m.css);
    let cls = '', mcls = '';
    if (k > 0) {
      const t1 = k * D, t0 = t1 - TR;
      css.push(`@keyframes sl${k}{0%,${at(t0)}{transform:translateY(${H}px);animation-timing-function:${EASE}}${at(t1)},100%{transform:translateY(0)}}.sl${k}{transform:translateY(${H}px);animation:sl${k} ${T}s linear infinite}`);
      css.push(`@keyframes mk${k}{0%,${at(t0 + 0.1)}{transform:translateY(120px);animation-timing-function:${OUTE}}${at(t1 + 0.35)},100%{transform:translateY(0)}}.mk${k}{animation:mk${k} ${T}s linear infinite}`);
      cls = ` class="sl${k}"`; mcls = ` class="mk${k}"`;
    }
    // the copy of slide 0 reuses its screen's animation classes by drawing the same mock again
    slides.push(`<g${cls}><rect width="${W}" height="${H}" rx="18" fill="${hero[i]}"/><g${mcls}>${m.g}</g></g>`);
  }

  // bubble: the project name rolls up inside it as each slide arrives
  const bx = 330, by = 236, bw = 300, bh = 92;
  // each name is sized to fit, and its "typing" dots sit right after it (never on top)
  const names = P.projects.map((p, i) => {
    const s = i * D - TR * 0.45, e = (i + 1) * D - TR * 0.45;
    const inn = `{transform:translateY(0);opacity:1}`, below = `{transform:translateY(34px);opacity:0}`, above = `{transform:translateY(-34px);opacity:0}`;
    const kf = i === 0
      ? `0%,${at(e - 0.01)}${inn}${at(e + 0.3)}${above}${at(T - TR * 0.45)}${below}100%${inn}`
      : `0%,${at(s)}${below}${at(s + 0.35)},${at(e)}${inn}${at(e + 0.3)},100%${above}`;
    css.push(`@keyframes nm${i}{${kf}}.nm${i}{animation:nm${i} ${T}s ${OUTE} infinite${i ? ';opacity:0' : ''}}`);
    const fs = Math.min(36, Math.floor((bw - 44 - 44) / (p.name.length * 0.56))), tw = p.name.length * fs * 0.56;
    return `<g class="nm${i}"><text x="${bx + 22}" y="${by + 50}" font-family="${DISPLAY}" font-size="${fs}" font-weight="800" letter-spacing="-1" fill="${hero[i]}">${esc(p.name)}</text>
      <g class="dt">${[0, 1, 2].map((q) => `<rect x="${(bx + 22 + tw + 10 + q * 9).toFixed(1)}" y="${by + 42}" width="5" height="5" fill="${hero[i]}"/>`).join('')}</g>
      ${P.projects.map((_, q) => `<rect x="${bx + 22 + q * 17}" y="${by + 66}" width="10" height="10" fill="${hero[i]}" opacity="${q === i ? 1 : 0.3}"/>`).join('')}</g>`;
  }).join('');
  css.push(`@keyframes dt{0%,100%{opacity:1}50%{opacity:.25}}.dt{animation:dt 1s step-end infinite}`);
  const bubble = `<clipPath id="bclip"><rect x="${bx}" y="${by}" width="${bw}" height="${bh}"/></clipPath>
    <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="#fff"/>
    <rect x="${bx - 12}" y="${by + bh}" width="14" height="14" fill="#fff"/><rect x="${bx - 26}" y="${by + bh + 16}" width="9" height="9" fill="#fff"/>
    <g clip-path="url(#bclip)">${names}</g>`;

  const fig = sprite(330, { action: 'football', talk: D, ink: null, T: 6.8 });
  css.push(fig.css);

  const body = `<clipPath id="frame"><rect width="${W}" height="${H}" rx="18"/></clipPath>
  <g clip-path="url(#frame)">${slides.join('')}</g>
  <text x="30" y="196" font-family="${DISPLAY}" font-size="208" font-weight="800" letter-spacing="-10" fill="#fff">${esc(P.first)}</text>
  <text x="1172" y="672" font-family="${DISPLAY}" font-size="176" font-weight="800" letter-spacing="-8" fill="#fff" text-anchor="end">${esc(P.last)}</text>
  ${bubble}
  <ellipse cx="205" cy="586" rx="78" ry="10" fill="#000" opacity=".22"/>
  <g transform="translate(205 582)">${fig.g}</g>
  <text x="40" y="640" font-family="${DISPLAY}" font-size="40" font-weight="800" letter-spacing="-1" fill="#fff">${esc(P.numbers[0][0])} builds</text>
  <text x="42" y="672" font-family="${MONO}" font-size="16" fill="#fff" opacity=".85">AI &amp; DS · Flutter · MERN · Agents</text>`;
  return svg(W, H, `${P.first} ${P.last}. ${P.tagline}. ${P.pitch} Each project gets its own colour slide that rises over the last, with its app: ${P.projects.map((p) => p.name).join(', ')}.`, css.join(''), body, hero[0]);
}

// ---------- 2. terminal ----------
// IBM Carbon, Gray 100 theme: neutral greys in layers, one blue for interaction,
// green only for success. No rainbow syntax colours.
const CB = { bg: '#161616', layer: '#262626', layer2: '#393939', border: '#525252', muted: '#8d8d8d', sub: '#c6c6c6', text: '#f4f4f4', blue: '#78a9ff', green: '#42be65' };
function terminal(th) {
  const c = { ...THEMES[th], term: CB.bg, bar: CB.layer }; kid = 0;
  const T = 22, CH = 12.6, FS = 21, LH = 32; // monospace char ~0.6em
  const css = [], add = (x) => (css.push(x.css), x.cls);
  const W = 1200;
  let y = 104, t = 0.4, rows = [];
  const cmd = (s) => {
    const w = Math.ceil((s.length + 2) * CH) + 6;
    const ap = add(appear(t - 0.05, T, { loop: true, fade: 0.05 }));
    const ty = add(typing(t, s.length * 0.07, T, s.length, true));
    rows.push(`<g class="${ap}"><text x="56" y="${y}" font-family="${MONO}" font-size="${FS}"><tspan fill="${CB.blue}">$ </tspan><tspan fill="${CB.text}">${esc(s)}</tspan></text>` +
      `<rect class="${ty}" style="--w:${w}px" x="${56 + 2 * CH}" y="${y - 24}" width="${w}" height="32" fill="${c.term}"/></g>`);
    t += s.length * 0.07 + 0.35; y += LH;
  };
  const out = (html, step = 0.18) => {
    const ap = add(appear(t, T, { loop: true, fade: 0.12 }));
    rows.push(`<g class="${ap}"><text x="56" y="${y}" font-family="${MONO}" font-size="${FS}">${html}</text></g>`);
    t += step; y += LH;
  };
  const gap = () => { y += 14; t += 0.5; };

  cmd('whoami');
  P.whoami.forEach(([k, v]) => out(`<tspan fill="${CB.muted}">${esc(k.padEnd(9))}</tspan><tspan fill="${CB.text}">${esc(v)}</tspan>`));
  gap();
  cmd('cat stack.txt');
  // two rows, so the line never runs under the figure panel
  const half = Math.ceil(P.stack.length / 2);
  [P.stack.slice(0, half), P.stack.slice(half)].forEach((row, r) =>
    out(row.map((s) => `<tspan fill="${CB.sub}">${esc(s)}</tspan>`).join(`<tspan fill="${CB.border}">  ·  </tspan>`)));
  gap();
  cmd('git log --oneline -3');
  P.log.forEach(([h, m]) => out(`<tspan fill="${CB.blue}">${esc(h)}</tspan><tspan fill="${CB.text}">  ${esc(m)}</tspan>`, 0.3));
  gap();
  const ap = add(appear(t, T, { loop: true, fade: 0.05 }));
  rows.push(`<g class="${ap}"><text x="56" y="${y}" font-family="${MONO}" font-size="${FS}" fill="${CB.blue}">$ <tspan class="cur">▌</tspan></text></g>`);
  css.push('@keyframes blink{50%{opacity:0}}.cur{animation:blink 1s steps(1) infinite}');
  const H = Math.max(y + 40, 470);

  // right panel: the figure says hi and waves
  const FT = 11;
  const fig = sprite(H - 250, { ink: INK(CB.layer), action: 'wave', waveAt: [0.06, 0.5], T: FT });
  css.push(fig.css);
  const say = (text, t0, t1, y0) => {
    const k = 'say' + t0.toString().replace('.', '_');
    css.push(`@keyframes ${k}{0%{opacity:0;transform:translateY(6px)}${pct(t0, FT)}{opacity:0;transform:translateY(6px)}${pct(t0 + 0.25, FT)}{opacity:1;transform:translateY(0)}${pct(t1, FT)}{opacity:1;transform:translateY(0)}${pct(t1 + 0.2, FT)}{opacity:0}100%{opacity:0}}.${k}{animation:${k} ${FT}s ease-out infinite}`);
    const bw = text.length * 11 + 36;
    return `<g class="${k}"><rect x="${985 - bw / 2}" y="${y0}" width="${bw}" height="40" rx="8" fill="${CB.text}"/><path d="M${979} ${y0 + 40}l6 9 6-9z" fill="${CB.text}"/><text x="985" y="${y0 + 27}" font-family="${MONO}" font-size="18" font-weight="700" fill="${CB.bg}" text-anchor="middle">${esc(text)}</text></g>`;
  };
  rows.push(`<rect x="820" y="80" width="330" height="${H - 110}" rx="4" fill="${CB.layer}" stroke="${CB.layer2}"/>
  <text x="844" y="112" font-family="${MONO}" font-size="16" fill="${CB.muted}">me.svg · ${SPRITE.w}×${SPRITE.h} px</text>
  ${say(`Hi! I'm ${P.first}.`, 0.3, 5.6, 128)}
  ${say("let's build.", 6.0, 10.5, 128)}
  <ellipse cx="985" cy="${H - 56}" rx="62" ry="8" fill="#000" opacity=".5"/>
  <g transform="translate(985 ${H - 60})">${fig.g}</g>`);

  const body = `<rect width="${W}" height="${H}" rx="6" fill="${c.term}" stroke="${CB.layer2}"/>
  <path d="M6 0h${W - 12}a6 6 0 0 1 6 6v46H0V6a6 6 0 0 1 6-6z" fill="${c.bar}"/><rect y="51" width="${W}" height="1" fill="${CB.layer2}"/>
  ${[0, 1, 2].map((i) => `<circle cx="${30 + i * 22}" cy="26" r="6" fill="${CB.border}"/>`).join('')}
  <text x="${W / 2}" y="32" font-family="${MONO}" font-size="15" fill="${CB.muted}" text-anchor="middle">~/${esc(P.user)} — zsh</text>
  ${rows.join('\n  ')}`;
  return svg(W, H, `A terminal. whoami: ${P.whoami.map((r) => r.join(' ')).join('; ')}. Stack: ${P.stack.join(', ')}. Recent work: ${P.log.map((r) => r[1]).join('; ')}.`, css.join(''), body, c.term);
}

// ---------- 3. project cards (all identical size) ----------
function wrap(s, max) {
  const out = []; let line = '';
  for (const w of s.split(' ')) {
    if ((line + ' ' + w).trim().length > max) { out.push(line); line = w; } else line = (line + ' ' + w).trim();
  }
  return line ? [...out, line] : out;
}

// ---------- 3. big project cards: one full-colour panel each ----------
const BOB = '@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}.bob{animation:bob 2.4s ease-in-out infinite}';

// what the figure does on each card: something that fits the product
const CARD_ACTION = { pos: 'coffee', hms: 'wave', campus: 'bulb', kanban: 'coffee', chat: 'phone', flow: 'bulb', ocr: 'phone', lens: 'trophy', bars: 'trophy', truck: 'football' };
function bigCard(p, i) {
  const h = HERO[p.mock] ?? '#da1e28', c = { bg: h, ink: '#ffffff', sub: '#ffffff', accent: '#ffffff' }, W = 1200, H = 560;
  const size = Math.min(104, Math.floor(560 / (p.name.length * 0.56)));
  const lines = wrap(p.desc, 31).slice(0, 4);
  let cx = 60;
  const chips = p.stack.map((s) => {
    const w = s.length * 10.4 + 30;
    const r = `<rect x="${cx}" y="${470}" width="${w}" height="36" fill="none" stroke="${c.sub}" stroke-opacity=".6" stroke-width="1.5"/><text x="${cx + w / 2}" y="${494}" font-family="${MONO}" font-size="16" fill="${c.ink}" text-anchor="middle">${esc(s)}</text>`;
    cx += w + 10; return r;
  }).join('');
  const m = mock(p.mock, 640, 64, 520, 380, MOCKPAL(h), p.url);
  const f = sprite(232, { ink: INK(c.bg), action: CARD_ACTION[p.mock] ?? 'wave', T: 5.6 + (i % 3) * 0.6 });
  const n = P.projects.length;
  const sw = Math.round(p.status.length * 9.2 + 58);
  const dots = Array.from({ length: n }, (_, k) => `<rect x="${60 + k * 18}" y="52" width="11" height="11" fill="${c.ink}" opacity="${k === i ? 1 : 0.25}"/>`).join('');
  const body = `${dots}
  <text x="${60 + n * 18 + 14}" y="62" font-family="${MONO}" font-size="15" fill="${c.sub}">${esc(p.kind.toUpperCase())}</text>
  <text x="54" y="${120 + size * 0.78}" font-family="${DISPLAY}" font-size="${size}" font-weight="800" letter-spacing="-3" fill="${c.ink}">${esc(p.name)}</text>
  ${lines.map((l, k) => `<text x="60" y="${Math.round(176 + size * 0.78 + k * 46)}" font-family="${DISPLAY}" font-size="35" font-weight="500" fill="${c.ink}" opacity=".92">${esc(l)}</text>`).join('')}
  ${chips}
  ${m.g}
  <rect x="${1160 - sw}" y="${470}" width="${sw}" height="40" fill="${c.ink}"/>
  <circle cx="${1160 - sw + 22}" cy="490" r="5" fill="${h}"/>
  <text x="${1160 - sw + 36}" y="496" font-family="${MONO}" font-size="15" fill="${c.bg}">${esc(p.status)}</text>
  <ellipse cx="706" cy="542" rx="60" ry="8" fill="#000" opacity=".22"/>
  <g transform="translate(706 536)">${f.g}</g>`;
  return svg(W, H, `${p.name}, ${p.kind}. ${p.desc} Built with ${p.stack.join(', ')}.`, m.css + f.css + BOB, body, c.bg);
}

// ---------- 4. about: who I am, with live numbers ----------
// KPI tiles roll their digits into place like an odometer (CSS only), numbers come
// from the GitHub API where they can, and the languages bar is ranked from my repos.
const LANG_COLOURS = ['#4589ff', '#08bdba', '#33b1ff', '#6fdc8c', '#ff7eb6', '#d2a106'];
let odo = 0;
function odometer(value, x, y, size, colour, delay) {
  // digits roll through 0-9 once more before settling; other characters stay still
  const dw = Math.round(size * 0.6), lh = Math.round(size * 1.15), css = [];
  let g = '', cx = x;
  for (const ch of String(value)) {
    if (!/\d/.test(ch)) { g += `<text x="${cx + dw / 2}" y="${y}" font-family="${DISPLAY}" font-size="${size}" font-weight="700" fill="${colour}" text-anchor="middle">${esc(ch)}</text>`; cx += dw; continue; }
    const id = `od${odo++}`, d = +ch, end = -(10 + d) * lh;
    css.push(`@keyframes ${id}{from{transform:translateY(0)}}.${id}{transform:translateY(${end}px);animation:${id} 1.6s ${delay.toFixed(2)}s cubic-bezier(.2,.8,.2,1) both}`);
    const strip = Array.from({ length: 20 }, (_, k) => `<text x="${cx + dw / 2}" y="${y + k * lh}" font-family="${DISPLAY}" font-size="${size}" font-weight="700" fill="${colour}" text-anchor="middle">${k % 10}</text>`).join('');
    g += `<clipPath id="${id}c"><rect x="${cx}" y="${y - size * 0.86}" width="${dw}" height="${lh}"/></clipPath><g clip-path="url(#${id}c)"><g class="${id}">${strip}</g></g>`;
    cx += dw; delay += 0.12;
  }
  return { g, css: css.join('') };
}
function about(th) {
  const c = ABOUT_THEMES[th], W = 1200, H = 790, A = P.about;
  const css = [], cache = existsSync(new URL('./src/stats.json', import.meta.url)) ? JSON.parse(readFileSync(new URL('./src/stats.json', import.meta.url), 'utf8')) : {};
  const st = GH ? { ...GH } : cache;
  const sk = GH ? streaks(GH.cal) : null;
  const f = sprite(250, { ink: INK(c.bg), action: 'bulb', T: 7 });
  css.push(f.css);

  // five KPI tiles
  const kpis = [
    { v: P.numbers[0][0], label: 'projects built', note: 'systems · AI · mobile' },
    { v: st.repos ?? P.numbers[1][0], label: 'GitHub repos', note: st.private ? `${st.private} private (client)` : 'live from GitHub', live: true },
    { v: GH ? GH.cal.totalContributions : '-', label: 'contributions / yr', note: sk ? `best day: ${sk.best.contributionCount}` : '', live: true, spark: sk?.months },
    { v: sk ? sk.longest : '-', label: 'longest streak', note: sk ? `days · ${sk.active} active` : '', live: true },
    { v: P.numbers[2][0], label: 'hackathons in 2026', note: 'Cloudinary, HACKNEX +1' },
  ];
  const tw = 204, tg = 15, ty = 476, th2 = 150;
  const tiles = kpis.map((k, i) => {
    const x = 60 + i * (tw + tg);
    const o = odometer(k.v, x + 22, ty + 66, 46, c.accent, 0.3 + i * 0.15); css.push(o.css);
    let spark = '';
    if (k.spark) {
      const mx = Math.max(...k.spark, 1), sw = 70, sh = 26, sx = x + tw - sw - 18, sy = ty + 22;
      const pts = k.spark.map((v, j) => `${(sx + (j / (k.spark.length - 1)) * sw).toFixed(1)},${(sy + sh - (v / mx) * sh).toFixed(1)}`).join(' ');
      spark = `<polyline points="${pts}" fill="none" stroke="${c.accent}" stroke-width="2" stroke-linejoin="round"/>`;
    }
    return `<rect x="${x}" y="${ty}" width="${tw}" height="${th2}" fill="${c.surface}" stroke="${c.line}"/>
      <rect x="${x}" y="${ty}" width="${tw}" height="3" fill="${k.live ? c.accent : c.line}"/>
      ${k.live ? `<circle cx="${x + tw - 16}" cy="${ty + th2 - 18}" r="4" fill="${c.green}"><animate attributeName="opacity" values="1;.25;1" dur="2s" repeatCount="indefinite"/></circle>` : ''}
      ${o.g}${spark}
      <text x="${x + 22}" y="${ty + 98}" font-family="${MONO}" font-size="13" fill="${c.ink}">${esc(k.label)}</text>
      <text x="${x + 22}" y="${ty + 124}" font-family="${MONO}" font-size="12" fill="${c.muted}">${esc(k.note)}</text>`;
  }).join('');

  // top languages: one stacked bar that grows in, with a legend
  let langs = '';
  if (st.langs?.length) {
    const total = st.langs.reduce((s, l) => s + l.score, 0), bx = 60, by = 680, bw = 1080;
    let x = bx;
    const segs = st.langs.map((l, i) => { const w = (l.score / total) * bw; const r = `<rect x="${x.toFixed(1)}" y="${by}" width="${Math.max(0, w - 2).toFixed(1)}" height="12" fill="${c.langs[i % 6]}"/>`; x += w; return r; }).join('');
    const legend = st.langs.map((l, i) => `<rect x="${bx + i * 180}" y="${by + 32}" width="10" height="10" fill="${c.langs[i % 6]}"/><text x="${bx + 18 + i * 180}" y="${by + 42}" font-family="${MONO}" font-size="14" fill="${c.ink}">${esc(l.name)} <tspan fill="${c.muted}">${Math.round((l.score / total) * 100)}%</tspan></text>`).join('');
    css.push(`@keyframes lg{from{transform:scaleX(0)}}.lg{transform-origin:60px 0;animation:lg 1.4s .9s cubic-bezier(.2,.8,.2,1) both}`);
    langs = `<text x="60" y="${by - 16}" font-family="${MONO}" font-size="14" fill="${c.muted}">TOP LANGUAGES · ranked by code size and number of repos</text><g class="lg">${segs}</g>${legend}`;
  }

  const bw = 300, bx = 800, by = 92;
  const body = `<defs><pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="2" height="2" fill="${c.line}"/></pattern>
    <radialGradient id="fade"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><mask id="dm"><rect x="680" y="0" width="520" height="470" fill="url(#fade)"/></mask></defs>
  <rect x="640" y="0" width="560" height="470" fill="url(#dots)" mask="url(#dm)"/>
  <text x="60" y="80" font-family="${MONO}" font-size="14" fill="${c.muted}">ABOUT</text>
  ${A.headline.map((l, k) => `<text x="56" y="${150 + k * 76}" font-family="${DISPLAY}" font-size="70" font-weight="800" letter-spacing="-2.5" fill="${c.ink}">${esc(l)}</text>`).join('')}
  ${A.body.map((l, k) => `<text x="60" y="${290 + k * 34}" font-family="${DISPLAY}" font-size="24" fill="${c.muted}">${esc(l)}</text>`).join('')}
  <rect x="${bx}" y="${by}" width="${bw}" height="84" fill="${c.surface}" stroke="${c.line}"/><rect x="${bx}" y="${by}" width="3" height="84" fill="${c.accent}"/>
  ${wrap(A.bubble, 24).map((l, k) => `<text x="${bx + 22}" y="${by + 36 + k * 28}" font-family="${DISPLAY}" font-size="21" font-weight="600" fill="${c.ink}">${esc(l)}</text>`).join('')}
  <path d="M${bx + 70} ${by + 84}l12 14 4-14z" fill="${c.surface}" stroke="${c.line}"/><rect x="${bx + 71}" y="${by + 82}" width="14" height="3" fill="${c.surface}"/>
  <ellipse cx="960" cy="452" rx="84" ry="11" fill="#000" opacity=".25"/>
  <g transform="translate(965 446)">${f.g}</g>
  ${tiles}
  ${langs}`;
  return svg(W, H, `About. ${A.headline.join(' ')} ${A.body.join(' ')} ${kpis.map((k) => `${k.v} ${k.label}`).join(', ')}.${st.langs ? ' Top languages: ' + st.langs.map((l) => l.name).join(', ') + '.' : ''}`, css.join(''), body, c.bg);
}

// ---------- 5. journey ----------
function journey(th) {
  const c = THEMES[th], W = 1200, rowH = 150, H = 130 + P.journey.length * rowH;
  kid = 0; const css = [];
  const rows = P.journey.map(([y, t], k) => {
    const a = appear(0.3 + k * 0.5, 4 + P.journey.length * 0.5, { rise: 16, fade: 0.5 }); css.push(a.css);
    const yy = 130 + k * rowH;
    const now = k === P.journey.length - 1;
    return `<g class="${a.cls}"><text x="60" y="${yy + 56}" font-family="${DISPLAY}" font-size="64" font-weight="800" fill="${now ? c.accent : c.ink}" opacity="${now ? 1 : 0.9}">${esc(y)}</text>
    ${wrap(t, 46).slice(0, 3).map((l, j) => `<text x="300" y="${yy + 24 + j * 34}" font-family="${DISPLAY}" font-size="25" fill="${now ? c.ink : c.muted}">${esc(l)}</text>`).join('')}
    <line x1="60" x2="1140" y1="${yy + rowH - 30}" y2="${yy + rowH - 30}" stroke="${c.line}" stroke-width="2"/></g>`;
  }).join('');
  const f = sprite(150, { ink: INK(c.bg), action: 'trophy', T: 6 });
  const body = `<text x="60" y="80" font-family="${MONO}" font-size="16" fill="${c.muted}">HOW I GOT HERE</text>${rows}
  <g transform="translate(1080 ${H - 36})">${f.g}</g>`;
  return svg(W, H, `How I got here. ${P.journey.map((r) => r.join(': ')).join(' ')}`, css.join('') + f.css + BOB, body, c.bg);
}

// ---------- 6. small footer pill ----------
function pill(label) {
  const w = 260, h = 56;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img"><title>${esc(label)}</title>` +
    `<rect width="${w}" height="${h}" fill="#0f62fe"/><text x="18" y="35" font-family="${DISPLAY}" font-size="18" font-weight="600" fill="#ffffff">${esc(label)}</text>` +
    `<path d="M${w - 44} ${h / 2}h20m-7-7 7 7-7 7" fill="none" stroke="#ffffff" stroke-width="2"/></svg>`;
}

// ---------- live data: GitHub GraphQL ----------
// Token order: PROFILE_TOKEN (a read-only token that can see private repos),
// GITHUB_TOKEN (Actions; public data only), then the local `gh` login.
// Repo counts and languages are cached in src/stats.json from the last run that could
// see private repos, so a public-only run never shrinks them. The calendar is always fresh.
async function github() {
  let token = process.env.PROFILE_TOKEN || process.env.GITHUB_TOKEN;
  if (!token) try { token = execSync('gh auth token', { encoding: 'utf8' }).trim(); } catch { return null; }
  const query = `query{user(login:"${P.user}"){
    contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount weekday}}}}
    repositories(ownerAffiliations:OWNER, first:100){totalCount nodes{isPrivate isFork stargazerCount languages(first:10, orderBy:{field:SIZE,direction:DESC}){edges{size node{name}}}}}}}`;
  let u;
  try {
    const r = await fetch('https://api.github.com/graphql', { method: 'POST', headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) });
    u = (await r.json()).data.user;
  } catch { return null; }
  const nodes = u.repositories.nodes.filter((n) => !n.isFork);
  const privateSeen = nodes.some((n) => n.isPrivate);
  // languages ranked like github-readme-stats with size and count weights of 0.5 each
  const SKIP = new Set(['Makefile', 'Dockerfile', 'Shell', 'Batchfile', 'PowerShell', 'Procfile']);
  const by = new Map();
  for (const n of nodes) for (const e of n.languages.edges) {
    if (SKIP.has(e.node.name)) continue;
    const v = by.get(e.node.name) || { size: 0, count: 0 };
    v.size += e.size; v.count += 1; by.set(e.node.name, v);
  }
  const langs = [...by].map(([name, v]) => ({ name, score: Math.sqrt(v.size) * Math.sqrt(v.count), repos: v.count }))
    .sort((a, b) => b.score - a.score).slice(0, 6);
  const fresh = { repos: u.repositories.totalCount, private: nodes.filter((n) => n.isPrivate).length, stars: nodes.reduce((s, n) => s + n.stargazerCount, 0), langs, privateSeen, at: new Date().toISOString().slice(0, 10) };
  const cacheUrl = new URL('./src/stats.json', import.meta.url);
  const cached = existsSync(cacheUrl) ? JSON.parse(readFileSync(cacheUrl, 'utf8')) : null;
  const stats = privateSeen || !cached ? fresh : cached;
  if (privateSeen) writeFileSync(cacheUrl, JSON.stringify(fresh, null, 2));
  else if (cached) console.warn('stats: token sees public repos only; keeping cached repo and language counts from', cached.at);
  return { cal: u.contributionsCollection.contributionCalendar, ...stats };
}

// streaks from the calendar (today may still be empty, so the current streak may end yesterday)
function streaks(cal) {
  const days = cal.weeks.flatMap((w) => w.contributionDays);
  let longest = 0, run = 0, best = days[0];
  for (const d of days) { run = d.contributionCount ? run + 1 : 0; longest = Math.max(longest, run); if (d.contributionCount > best.contributionCount) best = d; }
  let current = 0, i = days.length - 1;
  if (!days[i].contributionCount) i--;
  while (i >= 0 && days[i].contributionCount) { current++; i--; }
  const active = days.filter((d) => d.contributionCount).length;
  // contributions per month, for the sparkline
  const months = new Map();
  for (const d of days) { const m = d.date.slice(0, 7); months.set(m, (months.get(m) || 0) + d.contributionCount); }
  return { longest, current, best, active, months: [...months.values()].slice(-12) };
}

// ---------- 6. toolbox: square tiles, grouped ----------
// Icons: skillicons.dev (MIT) with their rounded background removed, n8n from Simple Icons (CC0).
const TOOLS = [
  ['Languages', [['python', 'Python'], ['ts', 'TypeScript'], ['dart', 'Dart']]],
  ['Frontend & mobile', [['react', 'React'], ['nextjs', 'Next.js'], ['flutter', 'Flutter'], ['tailwind', 'Tailwind']]],
  ['Backend & data', [['nodejs', 'Node.js'], ['express', 'Express'], ['fastapi', 'FastAPI'], ['mongodb', 'MongoDB'], ['postgres', 'Postgres'], ['supabase', 'Supabase']]],
  ['Agents & tools', [['n8n', 'n8n'], ['docker', 'Docker'], ['git', 'Git'], ['figma', 'Figma']]],
];
let iconN = 0;
function icon(name, x, y, s) {
  const raw = readFileSync(new URL(`./src/icons/${name}.svg`, import.meta.url), 'utf8');
  const p = `ic${iconN++}`;
  if (name === 'n8n') {
    const d = raw.match(/ d="([^"]+)"/)[1];
    return `<g transform="translate(${x} ${y}) scale(${s / 24})"><path d="${d}" fill="#ea4b71"/></g>`;
  }
  // inner 256x256 drawing, minus its rounded background, with ids made unique
  const open = raw.indexOf('<svg', raw.indexOf('<svg') + 1), start = raw.indexOf('>', open) + 1;
  let inner = raw.slice(start, raw.lastIndexOf('</svg>', raw.lastIndexOf('</g>')));
  // the full-size background rect: a neutral one is dropped; a brand-coloured one
  // becomes the glyph colour instead (FastAPI: white bolt on teal -> teal bolt)
  const bg = inner.match(/<rect(?=[^>]*width="256")(?=[^>]*height="256")[^>]*fill="(#[0-9A-Fa-f]{6})"[^>]*\/>/) || inner.match(/<rect(?=[^>]*width="256")[^>]*\/>/);
  if (bg) {
    inner = inner.replace(bg[0], '');
    const fill = bg[1];
    if (fill && fill.toLowerCase() !== '#242938') inner = inner.replace(/fill="white"/gi, `fill="${fill}"`);
  }
  inner = inner.replace(/id="([^"]+)"/g, `id="${p}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${p}$1)`).replace(/href="#([^"]+)"/g, `href="#${p}$1"`);
  return `<g transform="translate(${x} ${y}) scale(${s / 256})">${inner}</g>`;
}
function toolbox(th) {
  const c = THEMES[th], W = 1200, T0 = 52, rowH = 150, H = T0 + TOOLS.length * rowH + 10;
  const tile = 112, gap = 12, css = [];
  const all = TOOLS.flatMap(([, l]) => l), N = all.length, STEP = 0.7, LOOP = N * STEP;
  let n = 0;
  const rows = TOOLS.map(([group, list], r) => {
    const y = T0 + r * rowH;
    const tiles = list.map(([id, label], k) => {
      const x = 300 + k * (tile + gap), i = n++;
      // tiles rise in once, then a blue focus frame walks across them one by one
      css.push(`@keyframes f${i}{0%{opacity:0}${(i / N * 100).toFixed(2)}%{opacity:1}${(((i + 1) / N) * 100).toFixed(2)}%{opacity:0}100%{opacity:0}}.f${i}{opacity:0;animation:f${i} ${LOOP}s step-end infinite}`);
      css.push(`.t${i}{animation:tin .5s ${(0.05 * i).toFixed(2)}s cubic-bezier(.2,.8,.2,1) both}`);
      return `<g class="t${i}"><rect x="${x}" y="${y}" width="${tile}" height="${tile}" fill="${c.tile}" stroke="${c.line}"/>
        ${icon(id, x + 30, y + 16, 52)}
        <text x="${x + tile / 2}" y="${y + tile - 16}" font-family="${MONO}" font-size="13" fill="${c.tileText}" text-anchor="middle">${esc(label)}</text>
        <rect class="f${i}" x="${x + 1}" y="${y + 1}" width="${tile - 2}" height="${tile - 2}" fill="none" stroke="${c.accent}" stroke-width="2"/>
        <rect class="f${i}" x="${x}" y="${y}" width="${tile}" height="3" fill="${c.accent}"/></g>`;
    }).join('');
    return `<text x="40" y="${y + 50}" font-family="${DISPLAY}" font-size="24" font-weight="700" fill="${c.ink}">${esc(group)}</text>
      <text x="40" y="${y + 78}" font-family="${MONO}" font-size="14" fill="${c.muted}">${list.length} tools</text>${tiles}`;
  }).join('');
  css.push('@keyframes tin{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}');
  const body = `<text x="40" y="30" font-family="${MONO}" font-size="14" fill="${c.muted}">TOOLBOX · ${N} TOOLS</text>${rows}`;
  return svg(W, H, `Toolbox. ${TOOLS.map(([g, l]) => `${g}: ${l.map((t) => t[1]).join(', ')}`).join('. ')}.`, css.join(''), body, c.bg);
}

// ---------- 7. contributions: my real calendar, a snake eats the busy days ----------
// The snake walks the grid column by column at a steady medium pace. Each day it eats
// scores its activity level (1-4 points: busier days are worth more) and makes it longer.
// Graph only: Carbon Orange on the neutral greys, matching About (no electric blue).
const CONTRIB_THEMES = {
  dark: { ...THEMES.dark, accent: '#ff832b', levels: ['#262626', '#5e2900', '#8a3800', '#eb6200', '#ffb784'], snake: '#f4f4f4', snakeBody: '#c6c6c6' },
  light: { ...THEMES.light, accent: '#ba4e00', levels: ['#f4f4f4', '#ffd9be', '#ffb784', '#eb6200', '#8a3800'], snake: '#161616', snakeBody: '#525252' },
};
const fmtDay = (d) => new Date(d + 'T00:00:00Z').toLocaleString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
function contributions(cal, th) {
  const c = CONTRIB_THEMES[th], W = 1200, cell = 16, g = 4, X0 = 70, Y0 = 104;
  const weeks = cal.weeks, H = Y0 + 7 * (cell + g) + 64;
  const counts = weeks.flatMap((w) => w.contributionDays.map((d) => d.contributionCount)).filter((v) => v > 0).sort((a, b) => a - b);
  const q = (f) => counts[Math.floor(f * (counts.length - 1))] ?? 1;
  const cuts = [q(0.25), q(0.5), q(0.75)];
  const level = (v) => (v === 0 ? 0 : v <= cuts[0] ? 1 : v <= cuts[1] ? 2 : v <= cuts[2] ? 3 : 4);

  const order = [];
  weeks.forEach((w, wi) => { const col = [...w.contributionDays].map((d) => [wi, d.weekday, d]); (wi % 2 ? col.reverse() : col).forEach((e) => order.push(e)); });
  const STEP = 0.11, WALK = order.length * STEP, DUR = WALK + 2.5;
  const kt = (t) => (Math.min(t, DUR) / DUR).toFixed(4);
  const pos = (wi, wd) => [X0 + wi * (cell + g), Y0 + wd * (cell + g)];

  // what gets eaten, when, and the running score
  const meals = [];
  let score = 0;
  order.forEach(([, , d], i) => { const lv = level(d.contributionCount); if (lv) { score += lv; meals.push({ i, t: i * STEP, lv, score, d }); } });
  const MAXLEN = 16, START = 3, per = Math.max(1, score / (MAXLEN - START));
  const lenAt = (s) => Math.min(MAXLEN, START + Math.floor(s / per));

  let cells = '';
  order.forEach(([wi, wd, d], i) => {
    const [x, y] = pos(wi, wd), lv = level(d.contributionCount), fill = c.levels[lv];
    const anim = lv ? `<animate attributeName="fill" values="${fill};${c.levels[0]};${fill}" keyTimes="0;${kt(i * STEP)};${kt(DUR - 1)}" dur="${DUR.toFixed(2)}s" calcMode="discrete" repeatCount="indefinite"/>` : '';
    cells += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="${fill}"><title>${d.date}: ${d.contributionCount}</title>${anim}</rect>`;
  });

  // body: segment j trails the head by j cells and appears once the snake is long enough
  const path = 'M' + order.map(([wi, wd]) => pos(wi, wd).map((v) => v + cell / 2).join(' ')).join('L');
  const motion = (lag) => `<animateMotion dur="${DUR.toFixed(2)}s" begin="${(-(DUR - lag)).toFixed(2)}s" repeatCount="indefinite" calcMode="linear" keyPoints="0;1;1" keyTimes="0;${kt(WALK)};1"><mpath href="#snk"/></animateMotion>`;
  const segs = [];
  for (let j = MAXLEN - 1; j >= 0; j--) {
    const s = j === 0 ? cell + 4 : cell - 1, lag = j * STEP;
    const grows = meals.find((m) => lenAt(m.score) > j);
    const vis = j < START ? '' : grows ? `<animate attributeName="opacity" values="0;1;0" keyTimes="0;${kt(grows.t + lag)};${kt(DUR - 1)}" dur="${DUR.toFixed(2)}s" calcMode="discrete" repeatCount="indefinite"/>` : null;
    if (vis === null) continue;
    const fill = j === 0 ? c.snake : c.snakeBody;
    segs.push(`<rect x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s}" fill="${fill}" opacity="${j < START ? 1 : 0}" ${j === 0 ? `stroke="${c.bg}" stroke-width="2"` : ''}>${vis}${motion(lag)}</rect>`);
  }

  // scoreboard: score and length, swapped in step with each meal
  const board = meals.map((m, k) => {
    const end = k + 1 < meals.length ? meals[k + 1].t : DUR - 1;
    return `<g opacity="0"><animate attributeName="opacity" values="0;1;0" keyTimes="0;${kt(m.t)};${kt(end)}" dur="${DUR.toFixed(2)}s" calcMode="discrete" repeatCount="indefinite"/>
      <text x="${W - 40}" y="44" font-family="${MONO}" font-size="22" font-weight="700" fill="${c.accent}" text-anchor="end">${String(m.score).padStart(4, '0')}</text>
      <text x="${W - 40}" y="68" font-family="${MONO}" font-size="12" fill="${c.muted}" text-anchor="end">${fmtDay(m.d.date).toUpperCase()} · ${m.d.contributionCount} CONTRIB · +${m.lv}${m.lv === 4 ? ' BIG DAY' : ''} · LENGTH ${lenAt(m.score)}</text></g>`;
  }).join('');
  const board0 = `<g><animate attributeName="opacity" values="1;0;1" keyTimes="0;${kt(meals[0]?.t ?? 0)};${kt(DUR - 1)}" dur="${DUR.toFixed(2)}s" calcMode="discrete" repeatCount="indefinite"/>
    <text x="${W - 40}" y="44" font-family="${MONO}" font-size="22" font-weight="700" fill="${c.accent}" text-anchor="end">0000</text>
    <text x="${W - 40}" y="68" font-family="${MONO}" font-size="12" fill="${c.muted}" text-anchor="end">LENGTH ${START}</text></g>`;

  const months = [];
  weeks.forEach((w, wi) => {
    const d = new Date(w.contributionDays[0].date);
    if (wi === 0 || d.getUTCDate() <= 7) months.push(`<text x="${X0 + wi * (cell + g)}" y="${Y0 - 12}" font-family="${MONO}" font-size="13" fill="${c.muted}">${d.toLocaleString('en', { month: 'short', timeZone: 'UTC' })}</text>`);
  });
  const legend = c.levels.map((l, k) => `<rect x="${W - 210 + k * 22}" y="${H - 40}" width="${cell}" height="${cell}" fill="${l}"/>`).join('');
  const body = `<text x="40" y="48" font-family="${DISPLAY}" font-size="26" font-weight="700" fill="${c.ink}">${cal.totalContributions.toLocaleString('en')} contributions in the last year</text>
  <text x="40" y="72" font-family="${MONO}" font-size="13" fill="${c.muted}">busier days are worth more: 1 to 4 points, and the snake grows as it scores</text>
  <text x="${W - 150}" y="44" font-family="${MONO}" font-size="12" fill="${c.muted}" text-anchor="end">SCORE</text>
  ${board0}${board}
  ${months.join('')}
  ${['Mon', 'Wed', 'Fri'].map((d, k) => `<text x="40" y="${Y0 + (1 + 2 * k) * (cell + g) + 13}" font-family="${MONO}" font-size="12" fill="${c.muted}" text-anchor="middle">${d}</text>`).join('')}
  <defs><path id="snk" d="${path}"/></defs>${cells}${segs.join('')}
  <text x="70" y="${H - 27}" font-family="${MONO}" font-size="13" fill="${c.muted}">live from GitHub · refreshed daily</text>
  <text x="${W - 222}" y="${H - 27}" font-family="${MONO}" font-size="13" fill="${c.muted}" text-anchor="end">Less</text>${legend}<text x="${W - 92}" y="${H - 27}" font-family="${MONO}" font-size="13" fill="${c.muted}">More</text>`;
  return svg(W, H, `${cal.totalContributions} contributions on GitHub in the last year. A snake eats the busy days and grows as it scores.`, '', body, c.bg);
}

// ---------- 7b. hover graph: one small image per week, its link title lists every day ----------
// GitHub strips image maps and runs README SVGs with pointer events off, but it keeps
// the title on a link, so each week column is a linked image with a native tooltip.
// Colours read on both GitHub themes, so one set of files serves dark and light.
const WEEK_LEVELS = ['#8d8d8d', '#ffb784', '#ff832b', '#eb6200', '#ba4e00'];
function weekStrip(cal) {
  const counts = cal.weeks.flatMap((w) => w.contributionDays.map((d) => d.contributionCount)).filter((v) => v > 0).sort((a, b) => a - b);
  const q = (f) => counts[Math.floor(f * (counts.length - 1))] ?? 1, cuts = [q(0.25), q(0.5), q(0.75)];
  const level = (v) => (v === 0 ? 0 : v <= cuts[0] ? 1 : v <= cuts[1] ? 2 : v <= cuts[2] ? 3 : 4);
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  // start clean so week files from older runs do not pile up in the repo
  rmSync(new URL('./assets/weeks/', import.meta.url), { recursive: true, force: true });
  mkdirSync(new URL('./assets/weeks/', import.meta.url), { recursive: true });
  const made = new Set();
  WEEK_LEVELS.forEach((f, k) => writeFileSync(new URL(`./assets/weeks/l${k}.svg`, import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 13 13"><rect x="1" y="1" width="11" height="11" rx="2" fill="${f}"${k ? '' : ' fill-opacity=".3"'}/></svg>`));
  return cal.weeks.map((w, wi) => {
    const days = w.contributionDays, total = days.reduce((s, d) => s + d.contributionCount, 0);
    const cells = days.map((d) => { const lv = level(d.contributionCount); return `<rect x="1" y="${d.weekday * 13 + 1}" width="11" height="11" rx="2" fill="${WEEK_LEVELS[lv]}"${lv ? '' : ' fill-opacity=".3"'}/>`; }).join('');
    // name the file by its pattern (weekday + level per day) so identical weeks share one image
    const key = days.map((d) => `${d.weekday}${level(d.contributionCount)}`).join('');
    const file = `weeks/${key}.svg`;
    if (!made.has(file)) { made.add(file); writeFileSync(new URL(`./assets/${file}`, import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="91" viewBox="0 0 13 91">${cells}</svg>`); }
    const first = days[0].date, last = days[days.length - 1].date;
    const title = `${fmtDay(first)} to ${fmtDay(last)}: ${total} contribution${total === 1 ? '' : 's'}&#10;` + days.map((d) => `${DAYS[d.weekday]} ${fmtDay(d.date)}: ${d.contributionCount}`).join('&#10;');
    return `<a href="https://github.com/${P.user}?tab=overview&amp;from=${first}&amp;to=${last}" title="${title}"><img src="${RAW}${file}" width="13" height="91" alt="Week of ${fmtDay(first)}: ${total} contributions"></a>`;
  }).join('');
}

// ---------- write files ----------
const files = [];
const GH = await github();
const CAL = GH?.cal;
if (!GH) console.warn('github: no token or API error; contributions and live numbers keep their last values');
const put = (n, s) => { writeFileSync(new URL(`./assets/${n}.svg`, import.meta.url), s); files.push([`${n}.svg`, s.length]); };
for (const th of ['dark', 'light']) {
  put(`header-${th}`, header());
  put(`terminal-${th}`, terminal(th));
  put(`about-${th}`, about(th));
  put(`journey-${th}`, journey(th));
  put(`hello-${th}`, pill('Say hello'));
  put(`toolbox-${th}`, toolbox(th));
  if (CAL) put(`contrib-${th}`, contributions(CAL, th));
}
P.projects.forEach((p, i) => put(`project-${i + 1}`, bigCard(p, i)));

// ---------- README ----------
// README images point straight at raw.githubusercontent.com: relative paths make GitHub
// answer each one with a 302 redirect to that host first (about 0.3 s per image).
const RAW = `https://raw.githubusercontent.com/${P.user}/${P.user}/main/assets/`;
const pic = (name, alt, extra = 'width="100%"') =>
  `<picture><source media="(prefers-color-scheme: dark)" srcset="${RAW}${name}-dark.svg"><source media="(prefers-color-scheme: light)" srcset="${RAW}${name}-light.svg"><img src="${RAW}${name}-dark.svg" ${extra} alt="${esc(alt)}"></picture>`;
const L = P.links;
const contact = [
  L.linkedin && `<a href="${L.linkedin}">LinkedIn</a>`,
  L.site && `<a href="${L.site}">Website</a>`,
  L.email && `<a href="mailto:${L.email}">Email</a>`,
].filter(Boolean).join(' &nbsp;·&nbsp; ');
const total = P.projects.length + Object.values(P.also).reduce((s, a) => s + a.length, 0);

const readme = `<!-- Generated by build.mjs from profile.json. Edit those, not this file. -->
<p>${pic('header', `${P.first} ${P.last}. ${P.tagline}. ${P.pitch}`)}</p>

<p>${pic('terminal', 'A terminal types whoami, my stack and my latest commits, while a small pixel-art figure of me says hi and waves.')}</p>

<p>${pic('about', `${P.about.headline.join(' ')} ${P.about.body.join(' ')}`)}</p>

<details>
<summary>Read the top as plain text</summary>

**${P.first} ${P.last}.** ${P.pitch}

${P.about.body.join(' ')}

${P.whoami.map(([k, v]) => `**${k}** ${v}`).join('  \n')}

**Stack** ${P.stack.join(' · ')}

${P.numbers.map(([v, l]) => `**${v}** ${l}`).join(' · ')}

</details>

### The work

${P.projects.map((p, i) => `<a href="${p.href}"><img src="${RAW}project-${i + 1}.svg" width="100%" alt="${esc(`${p.name}, ${p.kind}. ${p.desc}`)}"></a>`).join('\n')}

<details>
<summary>The work as plain text</summary>

${P.projects.map((p) => `- **[${p.name}](${p.href})** (${p.kind}) ${p.desc} _${p.stack.join(', ')}_`).join('\n')}

</details>

### Also built

${Object.entries(P.also).map(([cat, list]) => `<details${cat === 'Business systems' ? ' open' : ''}>
<summary><b>${cat}</b> · ${list.length}</summary>

| Project | What it does | Built with |
|:--|:--|:--|
${list.map(([a, b, s]) => `| **${a}** | ${b} | ${s} |`).join('\n')}

</details>`).join('\n\n')}

<sub>${total} projects on this page. Most repositories are private client work; ask me for a demo.</sub>

<p>${pic('journey', P.journey.map((r) => r.join(': ')).join(' '))}</p>

### Toolbox
<p>${pic('toolbox', TOOLS.map(([g, l]) => `${g}: ${l.map((t) => t[1]).join(', ')}`).join('. '))}</p>

### Contributions, eaten
<p>${pic('contrib', 'My GitHub contribution graph for the last year; a small snake eats the busy days.')}</p>
${CAL ? `
<details>
<summary><b>Hover any week to see each day's count</b> &nbsp;·&nbsp; click one to open that week's activity</summary>
<br>
<p>${weekStrip(CAL)}</p>
<sub>Less ${[0, 1, 2, 3, 4].map((k) => `<img src="${RAW}weeks/l${k}.svg" width="13" height="13" alt="">`).join('')} More &nbsp;·&nbsp; same scale as the graph above</sub>
</details>
` : ''}
<p>${contact ? contact + ' &nbsp;&nbsp; ' : ''}<a href="https://github.com/${P.user}">${pic('hello', 'Say hello', 'height="56"')}</a></p>
`;
writeFileSync(new URL('./README.md', import.meta.url), readme);
console.table(files.map(([n, s]) => ({ file: n, kb: (s / 1024).toFixed(1) })));
