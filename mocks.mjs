// Small animated app mockups, one per kind of product, drawn inside a browser window.
// mock(kind, X, Y, W, H, pal) -> { g, css }. pal: { win, ink, muted, line, accent, accent2 }
const F = "'Segoe UI','Inter','Helvetica Neue',Arial,sans-serif";
const M = "ui-monospace,'Cascadia Code',Consolas,monospace";
let n = 0;
const id = (p) => `${p}${n++}`;

function chrome(X, Y, W, H, pal, url) {
  return `<rect x="${X + 8}" y="${Y + 10}" width="${W}" height="${H}" rx="14" fill="#000" opacity=".18"/>
  <rect x="${X}" y="${Y}" width="${W}" height="${H}" rx="14" fill="${pal.win}" stroke="${pal.line}" stroke-width="2"/>
  <path d="M${X} ${Y + 40} h${W}" stroke="${pal.line}" stroke-width="2"/>
  ${[0, 1, 2].map((i) => `<circle cx="${X + 22 + i * 18}" cy="${Y + 20}" r="5.5" fill="${pal.line}"/>`).join('')}
  <rect x="${X + 86}" y="${Y + 10}" width="${W - 110}" height="20" rx="10" fill="${pal.line}" opacity=".6"/>
  <text x="${X + 100}" y="${Y + 25}" font-family="${M}" font-size="12" fill="${pal.muted}">${url}</text>`;
}
const T = (x, y, s, size, fill, w = 400, fam = F) => `<text x="${x}" y="${y}" font-family="${fam}" font-size="${size}" font-weight="${w}" fill="${fill}">${s}</text>`;

const KINDS = {
  // restaurant floor plan: tables turn busy and free
  pos(X, Y, W, H, p) {
    const k = id('tb'); let g = T(X + 20, Y + 70, 'Floor · Ground', 15, p.ink, 700);
    for (let r = 0; r < 4; r++) for (let q = 0; q < 5; q++) {
      const i = r * 5 + q, d = ((i * 7) % 20) * 0.3;
      g += `<rect class="${k}" style="animation-delay:${d}s" x="${X + 20 + q * 56}" y="${Y + 90 + r * 54}" width="44" height="40" rx="8" fill="${p.line}"/>`;
    }
    const bx = X + W - 190;
    g += `<rect x="${bx}" y="${Y + 56}" width="170" height="${H - 76}" rx="10" fill="${p.line}" opacity=".45"/>` +
      T(bx + 14, Y + 82, 'TABLE 12', 12, p.muted, 700, M) +
      [['Paneer tikka', 240], ['Biryani', 210], ['Coffee', 60], ['Jamun', 90]].map(([a, b], i) => T(bx + 14, Y + 112 + i * 28, a, 14, p.ink) + `<text x="${bx + 156}" y="${Y + 112 + i * 28}" font-family="${M}" font-size="13" fill="${p.ink}" text-anchor="end">${b}</text>`).join('') +
      T(bx + 14, Y + 246, 'Total', 16, p.ink, 800) + `<text x="${bx + 156}" y="${Y + 246}" font-family="${M}" font-size="16" font-weight="700" fill="${p.accent}" text-anchor="end">₹600</text>` +
      `<rect x="${bx + 14}" y="${Y + 262}" width="142" height="30" rx="8" fill="${p.accent}"/><text x="${bx + 85}" y="${Y + 282}" font-family="${F}" font-size="13" font-weight="700" fill="${p.win}" text-anchor="middle">Print KOT</text>`;
    return { g, css: `@keyframes ${k}{0%,40%{fill:${p.line}}50%,82%{fill:${p.accent}}92%,100%{fill:${p.line}}}.${k}{animation:${k} 6s ease-in-out infinite}` };
  },
  // hospital: stat tiles, a heart-rate line, a patient queue
  hms(X, Y, W, H, p) {
    const k = id('ln'), q = id('q');
    let g = `<rect x="${X}" y="${Y + 40}" width="56" height="${H - 40}" fill="${p.line}" opacity=".5"/>` +
      [0, 1, 2, 3, 4].map((i) => `<rect x="${X + 18}" y="${Y + 62 + i * 40}" width="20" height="20" rx="5" fill="${i === 1 ? p.accent : p.muted}" opacity="${i === 1 ? 1 : 0.45}"/>`).join('');
    [['OPD today', '128'], ['Beds free', '14'], ['Lab pending', '9']].forEach(([a, b], i) => {
      const x = X + 72 + i * 140;
      g += `<rect x="${x}" y="${Y + 56}" width="128" height="62" rx="10" fill="${p.line}" opacity=".45"/>` + T(x + 12, Y + 78, a, 12, p.muted) + T(x + 12, Y + 106, b, 24, p.ink, 800);
    });
    g += `<path class="${k}" d="M${X + 74} ${Y + 180} h60 l12 -30 l14 52 l12 -40 l10 18 h70 l12 -34 l14 50 l12 -30 h80" fill="none" stroke="${p.accent}" stroke-width="3" stroke-linejoin="round" stroke-dasharray="520" stroke-dashoffset="0"/>`;
    ['R. Kumar · Cardio', 'S. Devi · Lab', 'A. Raj · Pharmacy'].forEach((s, i) => {
      g += `<rect x="${X + 72}" y="${Y + 230 + i * 34}" width="${W - 92}" height="28" rx="7" fill="${p.line}" opacity=".35"/>` + T(X + 84, Y + 249 + i * 34, s, 13, p.ink) +
        `<rect class="${q}" style="animation-delay:${i * 0.8}s" x="${X + W - 104}" y="${Y + 235 + i * 34}" width="76" height="18" rx="9" fill="${p.muted}" opacity=".5"/>`;
    });
    return { g, css: `@keyframes ${k}{0%{stroke-dashoffset:520}60%,100%{stroke-dashoffset:0}}.${k}{animation:${k} 4s ease-out infinite}@keyframes ${q}{0%,45%{fill:${p.muted};opacity:.5}55%,100%{fill:${p.accent};opacity:1}}.${q}{animation:${q} 4s ease infinite}` };
  },
  // campus: a week's timetable filling in, attendance ring
  campus(X, Y, W, H, p) {
    let g = '', css = '';
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].forEach((d, c) => { g += T(X + 70 + c * 66, Y + 68, d, 12, p.muted, 700, M); });
    for (let c = 0; c < 5; c++) for (let r = 0; r < 4; r++) {
      const k = id('c'), i = c * 4 + r, col = [p.accent, p.accent2, p.muted][i % 3];
      css += `@keyframes ${k}{0%,${5 + i * 3}%{opacity:0;transform:scale(.6)}${10 + i * 3}%,90%{opacity:1;transform:scale(1)}100%{opacity:0}}.${k}{transform-box:fill-box;transform-origin:center;animation:${k} 7s ease-out infinite}`;
      if ((c + r) % 4 !== 3) g += `<rect class="${k}" x="${X + 66 + c * 66}" y="${Y + 80 + r * 52}" width="58" height="44" rx="8" fill="${col}"/>`;
    }
    [0, 1, 2, 3].forEach((r) => { g += T(X + 18, Y + 108 + r * 52, `P${r + 1}`, 12, p.muted, 700, M); });
    g += T(X + 20, Y + H - 18, 'Attendance this week', 13, p.muted) + `<text x="${X + W - 20}" y="${Y + H - 18}" font-family="${M}" font-size="16" font-weight="700" fill="${p.accent}" text-anchor="end">92%</text>`;
    return { g, css };
  },
  // office: a kanban card travels To do -> Doing -> Done
  kanban(X, Y, W, H, p) {
    const k = id('kb'), cw = (W - 50) / 3;
    let g = '';
    ['To do', 'Doing', 'Done'].forEach((s, i) => {
      const x = X + 14 + i * (cw + 11);
      g += `<rect x="${x}" y="${Y + 54}" width="${cw}" height="${H - 70}" rx="10" fill="${p.line}" opacity=".35"/>` + T(x + 12, Y + 76, s, 13, p.ink, 700);
      for (let j = 0; j < (i === 1 ? 1 : 2); j++) g += `<rect x="${x + 10}" y="${Y + 90 + j * 62}" width="${cw - 20}" height="52" rx="8" fill="${p.win}" stroke="${p.line}"/><rect x="${x + 20}" y="${Y + 102 + j * 62}" width="${cw - 60}" height="8" rx="4" fill="${p.ink}" opacity=".6"/><rect x="${x + 20}" y="${Y + 118 + j * 62}" width="40" height="12" rx="6" fill="${[p.accent2, p.muted][j]}"/>`;
    });
    const x0 = X + 24, step = cw + 11;
    g += `<g class="${k}"><rect x="${x0}" y="${Y + 230}" width="${cw - 20}" height="58" rx="8" fill="${p.win}" stroke="${p.accent}" stroke-width="2.5"/><rect x="${x0 + 10}" y="${Y + 243}" width="${cw - 60}" height="8" rx="4" fill="${p.ink}"/><rect x="${x0 + 10}" y="${Y + 259}" width="54" height="14" rx="7" fill="${p.accent}"/><circle cx="${x0 + cw - 40}" cy="${Y + 266}" r="9" fill="${p.accent2}"/></g>`;
    return { g, css: `@keyframes ${k}{0%,18%{transform:translateX(0)}32%,58%{transform:translateX(${step}px)}72%,100%{transform:translateX(${step * 2}px)}}.${k}{animation:${k} 6s ease-in-out infinite}` };
  },
  // whatsapp ops: messages arrive, ticks go blue, counters
  chat(X, Y, W, H, p) {
    let g = '', css = '';
    const lines = [[0, 'Hi! Is my appointment confirmed?'], [1, 'Yes, Dr. Rao · 4:30 PM today ✓'], [0, 'Can I pay at the desk?'], [1, 'Sure. Receipt sent on WhatsApp.']];
    const cx = X + 16, cwid = W - 190;
    lines.forEach(([me, s], i) => {
      const k = id('m'), w = Math.min(cwid, s.length * 7.4 + 24), x = me ? cx + cwid - w : cx;
      css += `@keyframes ${k}{0%,${8 + i * 18}%{opacity:0;transform:translateY(10px)}${14 + i * 18}%,92%{opacity:1;transform:translateY(0)}100%{opacity:0}}.${k}{animation:${k} 7s ease-out infinite}`;
      g += `<g class="${k}"><rect x="${x}" y="${Y + 56 + i * 52}" width="${w}" height="38" rx="12" fill="${me ? p.accent : p.line}" opacity="${me ? 1 : 0.7}"/>${T(x + 12, Y + 80 + i * 52, s, 13, me ? p.win : p.ink)}</g>`;
    });
    const sx = X + W - 160;
    [['Sent', '2,481'], ['Delivered', '2,402'], ['Read', '1,977'], ['Failed', '12']].forEach(([a, b], i) => {
      g += `<rect x="${sx}" y="${Y + 56 + i * 66}" width="144" height="56" rx="10" fill="${p.line}" opacity=".4"/>` + T(sx + 12, Y + 76 + i * 66, a, 12, p.muted) + T(sx + 12, Y + 101 + i * 66, b, 20, i === 3 ? p.accent2 : p.ink, 800);
    });
    return { g, css };
  },
  // n8n-style flow: nodes with data dots running along the wires
  flow(X, Y, W, H, p) {
    const nodes = [[30, 150, 'Webhook'], [170, 80, 'AI Agent'], [170, 220, 'Sheets'], [320, 150, 'WhatsApp']];
    let g = '';
    const wires = [[0, 1], [0, 2], [1, 3], [2, 3]];
    wires.forEach(([a, b], i) => {
      const [x1, y1] = nodes[a], [x2, y2] = nodes[b];
      const d = `M${X + x1 + 120} ${Y + y1 + 26} C ${X + x1 + 150} ${Y + y1 + 26}, ${X + x2 - 30} ${Y + y2 + 26}, ${X + x2} ${Y + y2 + 26}`;
      g += `<path d="${d}" fill="none" stroke="${p.muted}" stroke-width="2.5" opacity=".6"/>` +
        `<circle r="5" fill="${p.accent}"><animateMotion dur="2.2s" begin="${i * 0.5}s" repeatCount="indefinite" path="${d}"/></circle>`;
    });
    nodes.forEach(([x, y, s], i) => {
      g += `<rect x="${X + x}" y="${Y + y}" width="120" height="52" rx="12" fill="${p.win}" stroke="${i === 1 ? p.accent : p.line}" stroke-width="2.5"/><rect x="${X + x + 10}" y="${Y + y + 14}" width="24" height="24" rx="6" fill="${[p.accent2, p.accent, p.muted, p.accent2][i]}"/>${T(X + x + 42, Y + y + 31, s, 13, p.ink, 700)}`;
    });
    g += T(X + 20, Y + H - 16, 'runs: 1,204 today · 0 failed', 13, p.muted, 400, M);
    return { g, css: '' };
  },
  // OCR: a page of handwriting, a scan line, boxes and readings with confidence
  ocr(X, Y, W, H, p) {
    const s = id('sc'), b = id('bx');
    let g = `<rect x="${X + 20}" y="${Y + 56}" width="230" height="${H - 76}" rx="6" fill="#fffdf7" stroke="${p.line}"/>`;
    for (let i = 0; i < 7; i++) g += `<path d="M${X + 36} ${Y + 92 + i * 32} q 14 -10 28 0 t 28 0 t 28 0 t 28 0 t 28 0 t 28 0" fill="none" stroke="#3a3a3a" stroke-width="2.2" opacity=".75"/>`;
    g += `<rect class="${b}" x="${X + 30}" y="${Y + 112}" width="130" height="26" rx="3" fill="none" stroke="${p.accent}" stroke-width="2.5"/>`;
    g += `<rect class="${s}" x="${X + 20}" y="${Y + 56}" width="230" height="4" fill="${p.accent}" opacity=".8"/>`;
    [['patient', 'R. Meena', '0.97'], ['dose', '500 mg', '0.91'], ['date', '12/11/26', '0.88'], ['note', '[illegible]', '—']].forEach(([a, v, c], i) => {
      g += `<rect x="${X + 266}" y="${Y + 56 + i * 64}" width="${W - 286}" height="54" rx="8" fill="${p.line}" opacity=".4"/>` + T(X + 278, Y + 76 + i * 64, a, 11, p.muted, 700, M) + T(X + 278, Y + 99 + i * 64, v, 16, p.ink, 700) + `<text x="${X + W - 32}" y="${Y + 99 + i * 64}" font-family="${M}" font-size="13" fill="${i === 3 ? p.accent : p.muted}" text-anchor="end">${c}</text>`;
    });
    return { g, css: `@keyframes ${s}{0%{transform:translateY(0)}100%{transform:translateY(${H - 80}px)}}.${s}{animation:${s} 3.5s linear infinite}@keyframes ${b}{0%,100%{transform:translateY(0)}33%{transform:translateY(64px)}66%{transform:translateY(128px)}}.${b}{animation:${b} 3.5s steps(1) infinite}` };
  },
  // budget agent: bars move to where results are
  bars(X, Y, W, H, p) {
    let g = '', css = '';
    [[0.8, 0.95], [0.6, 0.2], [0.3, 0.7], [0.9, 0.55], [0.45, 0.85]].forEach(([a, b], i) => {
      const k = id('b');
      css += `@keyframes ${k}{0%,15%{transform:scaleX(${a})}45%,70%{transform:scaleX(${b})}100%{transform:scaleX(${a})}}.${k}{transform-box:fill-box;transform-origin:left;animation:${k} 6s ease-in-out infinite}`;
      g += T(X + 20, Y + 86 + i * 48, `Client ${String(i + 1).padStart(2, '0')}`, 12, p.muted, 700, M) + `<rect x="${X + 120}" y="${Y + 72 + i * 48}" width="${W - 150}" height="20" rx="10" fill="${p.line}"/><rect class="${k}" x="${X + 120}" y="${Y + 72 + i * 48}" width="${W - 150}" height="20" rx="10" fill="${i % 2 ? p.accent2 : p.accent}"/>`;
    });
    g += T(X + 20, Y + H - 18, 'fund 3 · pause 1 · test 1 · evidence linked', 13, p.muted, 400, M);
    return { g, css };
  },
  // image-size test: the same picture at four widths, pass/fail
  lens(X, Y, W, H, p) {
    let g = '', css = '';
    [[1600, 1], [1024, 1], [640, 1], [320, 0]].forEach(([w, ok], i) => {
      const k = id('l'), x = X + 20 + i * 116, s = 100 - i * 14;
      css += `@keyframes ${k}{0%,${15 + i * 15}%{opacity:0}${22 + i * 15}%,92%{opacity:1}100%{opacity:0}}.${k}{animation:${k} 6s ease infinite}`;
      g += `<rect x="${x}" y="${Y + 70 + (100 - s)}" width="${s}" height="${s}" rx="8" fill="${p.line}"/><circle cx="${x + s / 2}" cy="${Y + 70 + (100 - s) + s * 0.42}" r="${s * 0.2}" fill="${p.accent2}"/><path d="M${x + 6} ${Y + 170 - 6} l${s * 0.35} -${s * 0.3} l${s * 0.25} ${s * 0.18} l${s * 0.3} -${s * 0.22} V${Y + 164} z" fill="${p.muted}" opacity=".6"/>` +
        `<text x="${x + s / 2}" y="${Y + 196}" font-family="${M}" font-size="13" fill="${p.ink}" text-anchor="middle">${w}px</text>` +
        `<g class="${k}"><circle cx="${x + s / 2}" cy="${Y + 226}" r="14" fill="${ok ? p.accent : '#d64545'}"/><text x="${x + s / 2}" y="${Y + 231}" font-family="${F}" font-size="15" font-weight="800" fill="#fff" text-anchor="middle">${ok ? '✓' : '✕'}</text></g>`;
    });
    g += T(X + 20, Y + H - 22, 'smallest passing width: 640px', 15, p.ink, 700, M);
    return { g, css };
  },
  // logistics: a truck fills with cargo along a route
  truck(X, Y, W, H, p) {
    let g = `<path d="M${X + 30} ${Y + H - 60} C ${X + 140} ${Y + H - 140}, ${X + 280} ${Y + H - 20}, ${X + W - 40} ${Y + H - 110}" fill="none" stroke="${p.muted}" stroke-width="3" stroke-dasharray="3 9" stroke-linecap="round"/>`;
    g += `<circle cx="${X + 30}" cy="${Y + H - 60}" r="8" fill="${p.accent2}"/><circle cx="${X + W - 40}" cy="${Y + H - 110}" r="8" fill="${p.accent}"/>`;
    const tx = X + 90, ty = Y + 70;
    g += `<rect x="${tx}" y="${ty}" width="230" height="110" rx="8" fill="${p.line}" opacity=".5" stroke="${p.ink}" stroke-width="2"/><rect x="${tx + 236}" y="${ty + 40}" width="70" height="70" rx="10" fill="${p.accent}"/><rect x="${tx + 252}" y="${ty + 52}" width="36" height="24" rx="4" fill="${p.win}"/>` +
      [tx + 30, tx + 200, tx + 280].map((x) => `<circle cx="${x}" cy="${ty + 118}" r="15" fill="${p.ink}"/><circle cx="${x}" cy="${ty + 118}" r="6" fill="${p.win}"/>`).join('');
    let css = '';
    for (let i = 0; i < 8; i++) {
      const k = id('cg');
      css += `@keyframes ${k}{0%,${8 + i * 9}%{opacity:0;transform:translateY(-30px)}${14 + i * 9}%,90%{opacity:1;transform:translateY(0)}100%{opacity:0}}.${k}{animation:${k} 7s ease-out infinite}`;
      g += `<rect class="${k}" x="${tx + 10 + (i % 4) * 54}" y="${ty + 8 + Math.floor(i / 4) * 50}" width="48" height="44" rx="4" fill="${i % 3 ? p.accent2 : p.accent}"/>`;
    }
    g += T(X + 20, Y + 62, 'capacity used', 12, p.muted, 700, M) + `<text x="${X + W - 20}" y="${Y + 62}" font-family="${M}" font-size="15" font-weight="700" fill="${p.accent}" text-anchor="end">87%</text>`;
    return { g, css };
  },
};

export function mock(kind, X, Y, W, H, pal, url) {
  const m = (KINDS[kind] || KINDS.pos)(X, Y, W, H, pal);
  return { g: chrome(X, Y, W, H, pal, url) + m.g, css: m.css };
}
