/**
 * Levels and awards: one sheet, printed both sides, for a binder or
 * the fridge. The front lists the badge levels: colour, animal, ages, and who
 * in the family is at each. The back lists every award with its picture and
 * what it is for.
 *
 * Level colours, animals and ages mirror client/src/constants/badgeLevels.js.
 */
export const LEVELS = [
  { key: 'preschool', name: 'Preschool', animal: 'Penguin',   emoji: '🐧', ages: 'Ages 3–5',   color: '#FCA5A5', border: '#EF4444', text: '#7F1D1D', colorName: 'Red' },
  { key: 'level1',    name: 'Level 1',   animal: 'Otter',     emoji: '🦦', ages: 'Ages 5–8',   color: '#FDE047', border: '#FBBF24', text: '#713F12', colorName: 'Yellow' },
  { key: 'level2',    name: 'Level 2',   animal: 'Dolphin',   emoji: '🐬', ages: 'Ages 8–11',  color: '#60A5FA', border: '#3B82F6', text: '#1E3A8A', colorName: 'Blue' },
  { key: 'level3',    name: 'Level 3',   animal: 'Lizard',    emoji: '🦎', ages: 'Ages 11–14', color: '#86EFAC', border: '#22C55E', text: '#14532D', colorName: 'Green' },
  { key: 'level4',    name: 'Level 4',   animal: 'Eagle',     emoji: '🦅', ages: 'Ages 14–18', color: '#D1D5DB', border: '#6B7280', text: '#1F2937', colorName: 'Silver' },
  { key: 'level5',    name: 'Level 5',   animal: 'Owl',       emoji: '🦉', ages: 'Adults 18+', color: '#374151', border: '#111827', text: '#FFFFFF', colorName: 'Charcoal' },
];

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const okColour = (c) => (/^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#a8a29e');

/**
 *   awards   [{ name, description, img }] — img a URL or null
 *   people   [{ name, avatar_emoji, avatar_color, badge_level }]
 *   logo     URL of the Curiosity Untamed logo, or null
 */
// Page sizes (mm). The sheet is designed on Letter and scaled to fit the others;
// two-up prints two copies to a landscape Letter sheet, to cut in half.
export const LEVEL_PAPERS = {
  letter: [215.9, 279.4], a4: [210, 297], 'half-letter': [139.7, 215.9], a5: [148, 210], 'letter-2up': [139.7, 215.9],
};

export function renderLevelsSheet({ awards, people = [], logo = null, paper = 'letter', punch = false }) {
  if (!LEVEL_PAPERS[paper]) paper = 'letter';
  const [W, H] = LEVEL_PAPERS[paper];
  const twoUp = paper === 'letter-2up';
  // With a hole punch, nothing comes within 20mm of the binding edge: the left
  // on the front and, printed two-sided, the right on the back.
  const BIND = 20, PAD = 17;
  const fit = (avail) => Math.min(avail / 215.9, H / 279.4);
  let k = fit(W), strip = 0;
  if (punch) { strip = Math.max(0, BIND - PAD * k); k = fit(W - strip); strip = Math.max(0, BIND - PAD * k); k = fit(W - strip); }
  const spare = W - strip - 215.9 * k;
  const top = ((H - 279.4 * k) / 2).toFixed(2);
  const leftFront = (strip + spare / 2).toFixed(2), leftBack = (spare / 2).toFixed(2);
  const who = (key) => people.filter((p) => p.badge_level === key)
    .map((p) => `<span class="who"><i style="background:${okColour(p.avatar_color)}">${esc(p.avatar_emoji || (p.name || '?')[0])}</i>${esc(p.name)}</span>`).join('');
  const levels = LEVELS.map((l) => `<div class="lv">
      <div class="disc" style="background:${l.color};border-color:${l.border}"><span>${l.emoji}</span></div>
      <div class="lt"><h2>${esc(l.name)} <span class="an">· ${esc(l.animal)}</span></h2>
        <p class="meta"><span class="sw" style="background:${l.color};border-color:${l.border}"></span>${esc(l.colorName)} · ${esc(l.ages)}</p>
        ${who(l.key) ? `<p class="whos">${who(l.key)}</p>` : ''}</div>
    </div>`).join('');
  const list = awards.map((a) => `<div class="aw">
      ${a.img ? `<img src="${esc(a.img)}" alt="">` : '<div class="noimg">🏅</div>'}
      <div><h3>${esc(a.name)}</h3><p>${esc(a.description)}</p></div>
    </div>`).join('');

  const front = `<header>${logo ? `<img src="${esc(logo)}" alt="Curiosity Untamed">` : ''}<div><h1>Badge levels</h1><p>Each level has its own colour and animal. Badges are earned at the level you are working at.</p></div></header>
    ${levels}`;
  const back = `<header><div><h1>Awards</h1><p>Bigger goals that bring badges together, earned at each level.</p></div></header>
    <div class="awards">${list}</div>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Levels and awards</title><style>
  @page { size: ${twoUp ? '279.4mm 215.9mm' : `${W}mm ${H}mm`}; margin: 0; }
  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; background: #fff; color: #1c1917; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
  .sheet { display: flex; width: ${twoUp ? 279.4 : W}mm; height: ${H}mm; break-after: page; page-break-after: always; overflow: hidden; }
  .sheet:last-child { break-after: auto; page-break-after: auto; }
  .cell { position: relative; width: ${W}mm; height: ${H}mm; overflow: hidden; }
  .pg { position: absolute; top: ${top}mm; box-sizing: border-box; width: 215.9mm; height: 279.4mm; padding: 16mm 17mm 14mm;
    transform: scale(${k.toFixed(4)}); transform-origin: 0 0; }
  header { display: flex; align-items: center; gap: 6mm; margin-bottom: 7mm; }
  header img { width: 38mm; }
  header h1 { margin: 0; font: 600 26pt/1.05 "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; }
  header p { margin: 1.5mm 0 0; font-size: 10pt; color: #57534e; }
  .lv { display: flex; align-items: center; gap: 7mm; padding: 4.2mm 0; border-top: 0.3mm solid #e7e5e4; }
  .lv:last-child { border-bottom: 0.3mm solid #e7e5e4; }
  .disc { flex: none; width: 27mm; height: 27mm; border-radius: 50%; border: 1.6mm solid; display: grid; place-items: center; box-sizing: border-box; }
  .disc span { font: 40pt/1 "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif; }
  .lt h2 { margin: 0; font: 700 19pt/1.1 "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; }
  .lt .an { font-weight: 400; color: #57534e; }
  .meta { margin: 1.4mm 0 0; font-size: 11.5pt; color: #44403c; display: flex; align-items: center; gap: 2mm; }
  .sw { display: inline-block; width: 4.2mm; height: 4.2mm; border-radius: 1mm; border: 0.4mm solid; }
  .whos { margin: 2mm 0 0; display: flex; flex-wrap: wrap; gap: 2mm; }
  .who { display: inline-flex; align-items: center; gap: 1.4mm; font-size: 9.5pt; background: #f5f5f4; border-radius: 99px; padding: .6mm 2.6mm .6mm .6mm; }
  .who i { font-style: normal; width: 5.4mm; height: 5.4mm; border-radius: 50%; display: grid; place-items: center; font-size: 8.5pt; color: #fff; }
  .awards { columns: 2; column-gap: 8mm; }
  .aw { break-inside: avoid; display: flex; gap: 3.2mm; align-items: flex-start; margin-bottom: 5.6mm; }
  .aw img, .aw .noimg { flex: none; width: 19mm; height: 19mm; object-fit: contain; border-radius: 2mm; display: grid; place-items: center; font-size: 22pt; }
  .aw h3 { margin: 0 0 1mm; font-size: 12pt; line-height: 1.2; }
  .aw p { margin: 0; font-size: 9.8pt; line-height: 1.4; color: #44403c; }
  @media screen { html, body { background: #e9e6e0; } body { padding: 10mm; display: flex; flex-direction: column; align-items: center; gap: 8mm; }
    .sheet { background: #fff; box-shadow: 0 2mm 6mm rgba(0,0,0,.18); } }
  </style></head><body>
  ${[[front, leftFront], [back, leftBack]].map(([pg, left]) => `<div class="sheet">${`<div class="cell"><div class="pg" style="left:${left}mm">${pg}</div></div>`.repeat(twoUp ? 2 : 1)}</div>`).join('\n')}
  </body></html>`;
}

