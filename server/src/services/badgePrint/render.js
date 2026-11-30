/**
 * Badge handbook / worksheet renderer.
 *
 * Turns the badge library into print-ready HTML: a catalogue (contents, one
 * section per Area of Discovery, A–Z index) or a pack of working sheets for
 * one person, with award pages and optional teaching pages. Every catalogue
 * page is a fixed-size box, so the page count is known before printing; the
 * binding margin alternates for duplex.
 *
 * Pure: it reads nothing and writes nothing. The caller supplies
 *   data.lib          { badges, levelReqs, optReqs } — rows as the library holds them
 *   data.imgSrc(b)    → a URL for the badge's art, or null
 *   data.packs        Map(badge id → { level, must, pool, unpicked }) to print one
 *                     person's actual enrolled steps (see PACKS below)
 *   data.teach        Map of teaching entries keyed by position (the file cache), or
 *   data.teachLookup  (badge, row, 'req'|'opt') → a teaching entry
 * and gets back { html, pages, badgeCount, unresolved }.
 *
 * Used by the print routes (server/src/routes/print.js) and by the command
 * line (scripts/badge-handbook.mjs). It lives under server/ because the
 * production image ships nothing else.
 *
 * `opts` uses the command line's names: mode, paper, per-page, sections, index,
 * area, no-type, mono, no-awards, level, badges, picks, for, lines, title,
 * subtitle, style, guide, guide-name, voice, limit.
 */
import { stepTextBlocks, hasList } from './stepText.js';

export function renderHandbook(opts = {}, data = {}) {
  const given = (v) => v !== undefined && v !== null && v !== '' && v !== false;
  const arg = (name, dflt) => (given(opts[name]) ? opts[name] : dflt);
  const flag = (name) => !!opts[name];

  const MODE      = arg('mode', 'catalog');
  const PAPER     = arg('paper', 'a5');
  const SHEET = {
    'a5':          { w: 148,   h: 210   },
    'half-letter': { w: 139.7, h: 215.9 },
    'letter':      { w: 215.9, h: 279.4 },
    'a4':          { w: 210,   h: 297   },
    'letter-2up':  { w: 139.7, h: 215.9 },   // each half of a landscape Letter sheet
  }[PAPER];
  if (!SHEET) throw new Error('paper must be one of a5, half-letter, letter, a4, letter-2up');
  // Two-up: two half-Letter pages side by side on a landscape Letter sheet, to
  // be cut down the middle. SHEET stays the size of one page; PRINT is the
  // paper that goes through the printer.
  const TWO_UP = PAPER === 'letter-2up';
  const PRINT  = TWO_UP ? { w: SHEET.w * 2, h: SHEET.h } : SHEET;
  const PER_PAGE  = Number(arg('per-page', 4));
  const LIMIT     = arg('limit') ? Number(arg('limit')) : 0;
  const SECTIONS  = flag('sections');
  const INDEX     = flag('index');
  const AWARDS    = !flag('no-awards');
  const AREA      = arg('area', '');   // print one Area of Discovery as its own booklet
  const NO_TYPE   = flag('no-type');   // drop the category line (redundant in an area booklet)
  const MONO      = flag('mono');      // one ink for the whole book
  const LEVEL     = arg('level', 'level1');
  const BADGES    = (arg('badges', '') || '').split(',').map((s) => s.trim()).filter(Boolean);
  const FOR       = arg('for', '');
  const LINES     = Number(arg('lines', 0));
  const PICKS     = new Map(); // slug/id -> Set of chosen optional req numbers
  for (const part of (arg('picks', '') || '').split(';').map((x) => x.trim()).filter(Boolean)) {
    const [key, nums] = part.split(':');
    PICKS.set(key.trim(), new Set((nums || '').split(',').map((n) => Number(n.trim())).filter(Boolean)));
  }
  const STYLE     = arg('style', 'plain');  // plain | comic | textbook | scientific
  const GUIDE     = arg('guide', '');       // a character who does the talking: kitten | owl
  const GUIDE_NAME = arg('guide-name', 'your helper');
  const VOICE     = arg('voice', '');       // tier+tone; part of the cache key, not the layout

  // Teaching content is cached per REQUIREMENT, not per sheet: a required item is
  // keyed req:<badge>:<level>:<sort_order>, an optional one opt:<badge>:<req_number>.
  // A sheet's learning pages are then just the entries for the boxes on that sheet.
  const teach = data.teach || new Map();
  // One person's real work: badge id → { level, must, pool, unpicked }. When set,
  // a sheet prints the steps that person was enrolled with instead of deriving
  // them from the library — an enrollment keeps its steps across library updates.
  const PACKS = data.packs || null;

  const TITLE     = arg('title', MODE === 'worksheet' ? 'My Badges' : (AREA ? AREA : 'The Badge Book'));
  const SUBTITLE  = arg('subtitle', '');

  // ── data ────────────────────────────────────────────────────────────────────
  const lib = data.lib;

  const LEVELS = [
    { key: 'preschool', short: 'Pre', label: 'Preschool', ring: '#FECACA' },
    { key: 'level1',    short: '1',   label: 'Level 1',   ring: '#FEF08A' },
    { key: 'level2',    short: '2',   label: 'Level 2',   ring: '#BFDBFE' },
    { key: 'level3',    short: '3',   label: 'Level 3',   ring: '#86EFAC' },
    { key: 'level4',    short: '4',   label: 'Level 4',   ring: '#D1D5DB' },
    { key: 'level5',    short: '5',   label: 'Level 5',   ring: '#D1D5DB' },
  ];
  // The outline round a badge on a sheet matches the medallion in the app's
  // badges list (TaskSetCard, minimal): the level's soft track shade (client
  // BADGE_LEVELS.trackColor) as a ring at the edge, a white gap, then the art
  // at 77% of the size. Always a whole ring in the soft shade: a printed page
  // is static, so it shows the level and never the progress.
  const ringOf = (lvl) => (MONO ? '#d6d3d1' : (lvl && lvl.ring) || '#d6d3d1');

  // Category order follows the printed book: the nine Discover areas, then awards.
  const CATEGORY_ORDER = [
    'Discover Agriculture',
    'Discover Art',
    'Discover Character',
    'Discover Health & Safety',
    'Discover the Home',
    'Discover Knowledge',
    'Discover the Outdoors',
    'Discover Science & Technology',
    'Discover the World',
  ];
  // Typos in the library collapse into their real category.
  const CATEGORY_FIX = {
    'Discover the Wrold': 'Discover the World',
    'Discover Characte':  'Discover Character',
  };
  // One hue per area. Chosen to stay distinguishable when the book is run off on
  // a mono laser: the lightness steps as well as the hue.
  const CATEGORY_HUE = {
    'Discover Agriculture':           { ink: '#4d7c0f', wash: '#f4f8ea' },
    'Discover Art':                   { ink: '#a21caf', wash: '#fbf0fb' },
    'Discover Character':             { ink: '#b45309', wash: '#fdf5e9' },
    'Discover Health & Safety':       { ink: '#be123c', wash: '#fdeff2' },
    'Discover the Home':              { ink: '#0f766e', wash: '#edf7f6' },
    'Discover Knowledge':             { ink: '#4338ca', wash: '#f0f1fc' },
    'Discover the Outdoors':          { ink: '#15803d', wash: '#edf7f0' },
    'Discover Science & Technology':  { ink: '#0369a1', wash: '#eaf4fb' },
    'Discover the World':             { ink: '#7c3aed', wash: '#f4f0fe' },
    'Awards':                         { ink: '#92400e', wash: '#fdf6ec' },
    'Other Badges':                   { ink: '#475569', wash: '#f3f5f8' },
  };

  const hueOf = (cat) => (MONO ? { ink: '#44403c', wash: '#f4f4f3' } : CATEGORY_HUE[cat]);

  const catOf = (b) => {
    if (b.is_award) return 'Awards';
    const c = CATEGORY_FIX[b.category] || b.category;
    return CATEGORY_ORDER.includes(c) ? c : 'Other Badges';
  };

  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const imgSrc = (b) => (data.imgSrc ? data.imgSrc(b) : null);

  const pickCounts = (b) => {
    try { return JSON.parse(b.level_opt_counts || '{}'); } catch { return {}; }
  };

  // Requirements, grouped per badge.
  const levelReqs = new Map();
  for (const r of lib.levelReqs) {
    if (!levelReqs.has(r.badge_id)) levelReqs.set(r.badge_id, []);
    levelReqs.get(r.badge_id).push(r);
  }
  const optReqs = new Map();
  for (const r of lib.optReqs) {
    if (!optReqs.has(r.badge_id)) optReqs.set(r.badge_id, []);
    optReqs.get(r.badge_id).push(r);
  }

  // A badge someone is part-way through still prints after it has been retired.
  let badges = PACKS ? lib.badges.filter((b) => PACKS.has(b.id)) : lib.badges.filter((b) => b.is_active);
  if (!PACKS && !AWARDS) badges = badges.filter((b) => !b.is_award);
  if (BADGES.length) {
    const want = new Set(BADGES);
    badges = badges.filter((b) => want.has(b.slug) || want.has(String(b.id)));
  }
  if (AREA) {
    const want = AREA.toLowerCase();
    badges = badges.filter((b) => catOf(b).toLowerCase() === want
      || catOf(b).toLowerCase() === `discover ${want}`
      || catOf(b).toLowerCase() === `discover the ${want}`);
    if (!badges.length) throw new Error(`no badges in area "${AREA}"`);
  }
  badges.sort((a, b) => (PACKS ? (a.is_award ? 1 : 0) - (b.is_award ? 1 : 0) : 0)
    || a.name.localeCompare(b.name, 'en', { numeric: true }));
  if (LIMIT) badges = badges.slice(0, LIMIT);

  // ── density table ───────────────────────────────────────────────────────────
  // Everything that changes between 2-up and 12-up lives here.
  const DENSITY = {
    2:  { cols: 1, rows: 2, img: 36, desc: true,  descMax: 0,   pips: 'none', meta: true,  levels: 150 },
    4:  { cols: 2, rows: 2, img: 26, desc: true,  descMax: 0,   pips: 'table', meta: true,  levels: 0 },
    6:  { cols: 2, rows: 3, img: 19, desc: true,  descMax: 0,   pips: 'none', meta: false, levels: 0, stack: true },
    8:  { cols: 2, rows: 4, img: 19, desc: true,  descMax: 300, pips: 'none', meta: false, levels: 0 },
    9:  { cols: 3, rows: 3, img: 20, desc: true,  descMax: 260, pips: 'none', meta: false, levels: 0, stack: true },
    12: { cols: 3, rows: 4, img: 26, desc: false, descMax: 0,   pips: 'none', meta: false, levels: 0 },
  };
  const D = DENSITY[PER_PAGE];
  if (MODE === 'catalog' && !D) throw new Error(`per-page must be one of ${Object.keys(DENSITY).join(', ')}`);

  // ── pieces ──────────────────────────────────────────────────────────────────
  function clip(s, max) {
    s = String(s || '').trim();
    if (!max || s.length <= max) return s;
    const cut = s.slice(0, max);
    return cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:.]$/, '') + '…';
  }

  function pips(b, style) {
    if (style === 'none') return '';
    const counts = pickCounts(b);
    const reqs = levelReqs.get(b.id) || [];
    const have = LEVELS.filter((l) => counts[l.key] != null || reqs.some((r) => r.level === l.key));
    if (!have.length) return '';
    if (style === 'table') {
      return `<table class="pip-table"><tr><th>Level</th>${have.map((l) => `<td>${esc(l.short)}</td>`).join('')}</tr>` +
             `<tr><th>Pick</th>${have.map((l) => `<td>${counts[l.key] ?? '–'}</td>`).join('')}</tr></table>`;
    }
    if (style === 'mini') {
      return `<div class="pips mini">${have.map((l) => `<span>${esc(l.short)}</span>`).join('')}</div>`;
    }
    return `<div class="pips">${have.map((l) => `<span><b>${esc(l.short)}</b>${counts[l.key] ?? '–'}</span>`).join('')}</div>`;
  }

  // What every level actually asks for — only the roomy 2-up entry has space.
  function levelList(b, maxChars) {
    const reqs = levelReqs.get(b.id) || [];
    const counts = pickCounts(b);
    const rows = LEVELS.map((l) => {
      const items = reqs.filter((r) => r.level === l.key)
        .sort((a, c) => (a.sort_order ?? 0) - (c.sort_order ?? 0))
        .map((r) => r.short_text || r.text);
      if (!items.length && counts[l.key] == null) return '';
      const pick = counts[l.key] ? `<em>pick ${counts[l.key]}</em>` : '';
      const text = items.length ? esc(clip(items.join(' '), maxChars)) : '<span class="muted">choose from the badge list</span>';
      return `<li><span class="lv">${esc(l.short)}</span><span class="lt">${text} ${pick}</span></li>`;
    }).filter(Boolean);
    return rows.length ? `<ul class="levels">${rows.join('')}</ul>` : '';
  }

  function card(b, d) {
    const src = imgSrc(b);
    const cat = catOf(b);
    const hue = hueOf(cat);
    const art = src
      ? `<img class="art" src="${esc(src)}" alt="">`
      : `<div class="art fallback">${esc(b.emoji || '★')}</div>`;
    const label = cat === 'Awards' ? 'Award' : cat.replace(/^Discover (the )?/, '');

    const stacked = d.stack || PER_PAGE === 12;
    const inner = PER_PAGE === 12
      ? `${art}<h2 class="name">${esc(b.name)}</h2>`
      : `${art}${NO_TYPE ? '' : `<p class="eyebrow">${esc(label)}</p>`}<h2 class="name">${esc(b.name)}</h2>` +
        (d.desc ? `<p class="desc">${esc(clip(b.description, d.descMax))}</p>` : '') +
        (d.levels ? levelList(b, d.levels) : '');

    const by = d.meta && b.author ? `<p class="by">${esc(b.author)}</p>` : '';
    const foot = `<div class="foot">${pips(b, d.pips)}${by}</div>`;

    return `<article class="card c${PER_PAGE}${stacked ? ' stacked' : ''}" style="--ink:${hue.ink};--wash:${hue.wash}">` +
      `<div class="inner">${inner}</div>${foot}</article>`;
  }

  // ── page shell ──────────────────────────────────────────────────────────────
  const pages = [];
  const pageOf = new Map(); // badge id -> printed folio, for the index

  function page(inner, { head = '', folio = true, cls = '' } = {}) {
    const n = pages.length + 1;            // physical sheet number
    const side = n % 2 === 1 ? 'recto' : 'verso';
    pages.push(
      `<section class="page ${side} ${cls}">` +
        `<header class="run">${head ? `<span>${esc(head)}</span>` : ''}</header>` +
        `<div class="body">${inner}</div>` +
        `<footer class="folio">${folio ? n : ''}</footer>` +
      `</section>`
    );
    return n;
  }

  function titlePage(count) {
    page(
      `<div class="title">` +
        `<p class="kicker">FamilyDash</p>` +
        `<h1>${esc(TITLE)}</h1>` +
        (SUBTITLE ? `<p class="sub">${esc(SUBTITLE)}</p>` : '') +
        `<p class="count">${count} badges &amp; awards</p>` +
      `</div>`,
      { folio: false, cls: 'title-page' }
    );
  }

  // ── catalog ─────────────────────────────────────────────────────────────────
  function buildCatalog() {
    titlePage(badges.length);
    const wantContents = !AREA;
    const contentsIdx = wantContents
      ? page('', { folio: false, cls: 'contents-page' }) - 1   // placeholder, filled below
      : -1;

    const groups = [];
    if (SECTIONS) {
      const order = [...CATEGORY_ORDER, 'Other Badges', 'Awards'];
      for (const cat of order) {
        const items = badges.filter((b) => catOf(b) === cat);
        if (items.length) groups.push({ cat, items });
      }
    } else {
      groups.push({ cat: null, items: badges });
    }

    const toc = [];
    const slots = D.cols * D.rows;
    for (const g of groups) {
      const start = pages.length + 1;
      for (let i = 0; i < g.items.length; i += slots) {
        const chunk = g.items.slice(i, i + slots);
        const grid = `<div class="grid g${PER_PAGE}">${chunk.map((b) => card(b, D)).join('')}</div>`;
        const n = page(grid, { head: g.cat || TITLE });
        for (const b of chunk) pageOf.set(b.id, n);
      }
      if (g.cat) toc.push({ label: g.cat, n: start, count: g.items.length });
    }

    if (contentsIdx >= 0) pages[contentsIdx] = pages[contentsIdx].replace(
      '<div class="body"></div>',
      `<div class="body"><h1 class="sec">Contents</h1><ul class="toc">` +
        (toc.length
          ? toc.map((t) => `<li><span class="l">${esc(t.label)}</span><span class="d"></span><span class="c">${t.count}</span><span class="n">${t.n}</span></li>`).join('')
          : `<li><span class="l">Badges A–Z</span><span class="d"></span><span class="n">1</span></li>`) +
        `</ul>` +
        `<p class="note">Each entry shows how many requirements you pick from the badge's list at every level. “Pick 3” means choose any three.</p>` +
      `</div>`
    );

    if (INDEX) {
      const entries = [...badges].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
      const PER = 38 * 2; // two columns, sized to the A5 text block
      for (let i = 0; i < entries.length; i += PER) {
        const chunk = entries.slice(i, i + PER);
        page(
          `<ul class="index">${chunk.map((b) => `<li>${esc(b.name)}<span class="dots"></span><span>${pageOf.get(b.id) ?? ''}</span></li>`).join('')}</ul>`,
          { head: 'Index' }
        );
      }
    }

    // Books bind in fours: pad to a multiple of 4 so the signature is whole.
    while (pages.length % 4 !== 0) page('', { folio: false, cls: 'blank' });
  }

  // ── worksheet ───────────────────────────────────────────────────────────────
  // A requirement, with room to write underneath when --lines asks for it.
  // Mirrors the app's stepNameDesc(): short_text is the step's name, the full
  // text its description. Not every requirement has a short_text yet. A step
  // short enough to be its own title (about two lines) prints bold like the
  // titled ones, so the sheet reads evenly; a long one stays a plain paragraph
  // rather than a block of bold or a made-up title.
  const OWN_TITLE_MAX = 140;
  function reqList(items) {
    const blank = LINES > 0 ? `<div class="rules">${'<i></i>'.repeat(LINES)}</div>` : '';
    const cls = LINES > 0 ? 'reqs lined' : 'reqs two';
    // What the person typed when they ticked the step off in the app goes where
    // the writing lines are; the lines stay ruled and never fewer than asked for.
    const answer = (note) => `<div class="rules filled" style="min-height:calc(var(--rh) * ${LINES})">`
      + `<p class="ans">${esc(note).replace(/\n+/g, '<br>')}</p></div>`;
    return `<ul class="${cls}">${items.map((r) => {
      const short = String(r.short_text || '').trim();
      const text = String(r.text || '').trim();
      // A requirement that carries a bulleted section prints it as a list.
      const blocks = stepTextBlocks(text);
      const rich = (bs, cls) => bs.map((b) => (b.type === 'ul'
        ? `<ul class="sub">${b.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`
        : `<p class="${cls}">${esc(b.text)}</p>`)).join('');
      let body;
      if (short) body = `<p class="ishort">${esc(short)}</p>${rich(blocks, 'itxt')}`;
      else if (hasList(blocks)) {
        // The sentence that introduces the list is the step's own title when it is short.
        const [lead, ...rest] = blocks;
        body = lead.type === 'p'
          ? rich([lead], lead.text.length <= OWN_TITLE_MAX ? 'ishort own' : 'itxt solo') + rich(rest, 'itxt solo')
          : rich(blocks, 'itxt solo');
      }
      else if (text.length <= OWN_TITLE_MAX) body = `<p class="ishort own">${esc(text)}</p>`;
      else body = `<p class="itxt solo">${esc(text)}</p>`;
      const note = String(r.note || '').trim();
      return `<li><span class="box${r.done ? ' done' : ''}"></span><div class="item">${body}${note ? answer(note) : blank}</div></li>`;
    }).join('')}</ul>`;
  }

  // ── teaching pages ──────────────────────────────────────────────────────────
  const TEACH_LEDE = 'The next pages explain the ideas behind the list, hand you somewhere to '
    + 'start, and point at places near home. Your answers and sketches still go on the '
    + 'checklist pages — these are just here to teach you what you need.';

  // {{name}} lets one cached entry greet whoever it was printed for.
  const fillName = (t) => String(t == null ? '' : t)
    .replace(/\{\{name\}\}/g, FOR || 'you')
    .replace(/\{\{guide\}\}/g, GUIDE_NAME);

  // The guide is drawn at render time, so swapping the kitten for an owl never
  // invalidates a single cached word.
  const KITTEN = {
    head: `<path d='M24,32 L20,3 L47,21 Z' fill='#bcb5ab' stroke='#6b645c' stroke-width='2' stroke-linejoin='round'/>`
        + `<path d='M76,32 L80,3 L53,21 Z' fill='#bcb5ab' stroke='#6b645c' stroke-width='2' stroke-linejoin='round'/>`
        + `<path d='M29,28 L27,12 L41,22 Z' fill='#f0c5c0'/><path d='M71,28 L73,12 L59,22 Z' fill='#f0c5c0'/>`
        + `<circle cx='50' cy='42' r='26' fill='#bcb5ab' stroke='#6b645c' stroke-width='2'/>`
        + `<path d='M43,19 L45,29 M50,17 L50,28 M57,19 L55,29' stroke='#8d867d' stroke-width='2.4' fill='none' stroke-linecap='round'/>`
        + `<ellipse cx='40' cy='42' rx='5.2' ry='6.2' fill='#3b3733'/><ellipse cx='60' cy='42' rx='5.2' ry='6.2' fill='#3b3733'/>`
        + `<circle cx='41.9' cy='39.4' r='1.9' fill='#fff'/><circle cx='61.9' cy='39.4' r='1.9' fill='#fff'/>`
        + `<path d='M50,52 L46,47 L54,47 Z' fill='#e8a7a0'/>`
        + `<path d='M50,52 C50,57 45.5,57 44.5,54 M50,52 C50,57 54.5,57 55.5,54' fill='none' stroke='#6b645c' stroke-width='1.6' stroke-linecap='round'/>`
        + `<g stroke='#6b645c' stroke-width='1.3' stroke-linecap='round'><line x1='27' y1='48' x2='7' y2='44'/>`
        + `<line x1='27' y1='52' x2='6' y2='53'/><line x1='73' y1='48' x2='93' y2='44'/><line x1='73' y1='52' x2='94' y2='53'/></g>`,
    body: `<path d='M30,106 C28,80 38,60 50,60 C62,60 72,80 70,106 Z' fill='#bcb5ab' stroke='#6b645c' stroke-width='2'/>`
        + `<ellipse cx='50' cy='94' rx='12' ry='13' fill='#e6e1d9'/>`
        + `<ellipse cx='37' cy='105' rx='7' ry='5' fill='#e6e1d9' stroke='#6b645c' stroke-width='1.4'/>`,
    tail: `<path d='M70,98 C92,94 95,70 83,60' fill='none' stroke='#9c958b' stroke-width='9' stroke-linecap='round'/>`,
  };
  const KITTEN_POSE = {
    point: KITTEN.tail + KITTEN.body
      + `<path d='M68,82 C79,76 84,62 83,54' fill='none' stroke='#bcb5ab' stroke-width='9' stroke-linecap='round'/>`
      + `<circle cx='83' cy='49' r='6.5' fill='#bcb5ab' stroke='#6b645c' stroke-width='1.6'/>` + KITTEN.head,
    wave: KITTEN.tail + KITTEN.body
      + `<path d='M68,82 C82,80 90,70 90,58' fill='none' stroke='#bcb5ab' stroke-width='9' stroke-linecap='round'/>`
      + `<circle cx='90' cy='53' r='6.5' fill='#bcb5ab' stroke='#6b645c' stroke-width='1.6'/>`
      + `<g stroke='#9c958b' stroke-width='1.8' fill='none' stroke-linecap='round'><path d='M97,44 L99,40'/><path d='M92,41 L92,36'/></g>`
      + KITTEN.head,
    hold: KITTEN.tail + KITTEN.body
      + `<rect x='28' y='74' width='44' height='15' rx='4' fill='#e6e1d9' stroke='#6b645c' stroke-width='1.8'/>`
      + `<circle cx='28' cy='82' r='6.5' fill='#bcb5ab' stroke='#6b645c' stroke-width='1.6'/>`
      + `<circle cx='72' cy='82' r='6.5' fill='#bcb5ab' stroke='#6b645c' stroke-width='1.6'/>` + KITTEN.head,
    peek: { vb: '0 0 100 84', svg: KITTEN.head
      + `<circle cx='28' cy='69' r='6.5' fill='#bcb5ab' stroke='#6b645c' stroke-width='1.6'/>`
      + `<circle cx='72' cy='69' r='6.5' fill='#bcb5ab' stroke='#6b645c' stroke-width='1.6'/>`
      + `<path d='M6,76 L94,76' stroke='#6b645c' stroke-width='2.6' stroke-linecap='round'/>` },
  };
  // Notebook-doodle kid: wobbly pen line, no fill, drawn like the margin of a
  // school exercise book. An original character — spiky fringe, one raised
  // eyebrow — not a copy of anyone's.
  const PEN = `fill='none' stroke='#1c1917' stroke-width='2.3' stroke-linecap='round' stroke-linejoin='round'`;
  const DOODLE = {
    head: `<path d='M27,35 C25,17 43,8 56,10 C72,12 79,27 75,41 C72,55 60,61 48,60 C35,59 28,49 27,35 Z' fill='#fff' stroke='#1c1917' stroke-width='2.3' stroke-linejoin='round'/>`
        + `<path d='M34,18 L39,7 L44,16 L49,5 L54,15 L60,6 L63,17' ${PEN}/>`
        + `<path d='M27,37 C22,36 22,45 28,44' ${PEN}/>`
        + `<circle cx='44' cy='35' r='2.3' fill='#1c1917'/><circle cx='60' cy='34' r='2.3' fill='#1c1917'/>`
        + `<path d='M39,28 L48,27' ${PEN}/><path d='M56,23 L66,27' ${PEN}/>`
        + `<path d='M52,39 C56,40 56,44 52,44' ${PEN}/>`
        + `<path d='M44,50 C49,53 56,52 61,48' ${PEN}/>`,
    body: `<path d='M41,60 C39,70 37,80 37,89 L65,89 C65,80 63,70 60,60' fill='#fff' stroke='#1c1917' stroke-width='2.3' stroke-linejoin='round'/>`
        + `<path d='M41,74 L46,70 L51,75 L56,70 L61,74' ${PEN}/>`
        + `<path d='M45,89 L44,102' ${PEN}/><path d='M58,89 L59,102' ${PEN}/>`
        + `<path d='M35,105 C35,99 46,99 47,105 Z' fill='#fff' stroke='#1c1917' stroke-width='2.3' stroke-linejoin='round'/>`
        + `<path d='M56,105 C57,99 68,99 68,105 Z' fill='#fff' stroke='#1c1917' stroke-width='2.3' stroke-linejoin='round'/>`,
  };
  const hand = (x, y) => `<circle cx='${x}' cy='${y}' r='3.2' fill='#fff' stroke='#1c1917' stroke-width='2.1'/>`;
  const DOODLE_POSE = {
    point: DOODLE.body + `<path d='M40,66 C34,72 32,78 33,84' ${PEN}/>` + hand(33, 86)
      + `<path d='M62,66 C73,63 79,55 82,46' ${PEN}/>` + hand(83, 43) + DOODLE.head,
    wave: DOODLE.body + `<path d='M40,66 C34,72 32,78 33,84' ${PEN}/>` + hand(33, 86)
      + `<path d='M62,66 C76,62 82,50 84,38' ${PEN}/>` + hand(85, 35)
      + `<path d='M91,30 L95,27 M90,38 L96,38' ${PEN}/>` + DOODLE.head,
    shrug: DOODLE.body + `<path d='M40,65 C30,66 22,62 17,56' ${PEN}/>` + hand(15, 54)
      + `<path d='M62,65 C72,66 80,62 85,56' ${PEN}/>` + hand(87, 54) + DOODLE.head,
    hold: DOODLE.body
      + `<path d='M29,68 L71,66 L72,84 L30,85 Z' fill='#fff' stroke='#1c1917' stroke-width='2.3' stroke-linejoin='round'/>`
      + `<path d='M36,74 L64,73 M36,79 L58,78' fill='none' stroke='#1c1917' stroke-width='1.4' stroke-linecap='round'/>`
      + hand(29, 77) + hand(72, 75) + DOODLE.head,
    peek: { vb: '0 0 100 74', svg: DOODLE.head + hand(26, 64) + hand(76, 64)
      + `<path d='M5,68 L95,67' ${PEN}/>` },
  };
  const GUIDE_ART = { kitten: () => KITTEN_POSE, doodle: () => DOODLE_POSE };

  function guideArt(pose) {
    const set = (GUIDE_ART[GUIDE] || GUIDE_ART.kitten)();
    const p = set[pose] || set.point;
    const { vb, svg } = typeof p === 'string' ? { vb: '0 0 100 112', svg: p } : p;
    return `<svg viewBox='${vb}' xmlns='http://www.w3.org/2000/svg'>${svg}</svg>`;
  }

  function aside(a) {
    if (!GUIDE || GUIDE === 'none') return '';
    return `<div class="aside g-${esc(GUIDE)}"><div class="guide">${guideArt(a.pose)}</div>`
      + `<div class="bubble"><p>${esc(fillName(a.text))}</p></div></div>`;
  }

  function figure(f) {
    return `<figure class="fig">${f.svg || ''}`
      + (f.caption ? `<figcaption>${esc(fillName(f.caption))}</figcaption>` : '') + `</figure>`;
  }

  // A row of blanks to fill in night after night, each with a disc to shade.
  function sketchBoxes(g) {
    const n = g.count || 7;
    return `<div class="sketch">` + Array.from({ length: n }, (_, i) =>
      `<div class="sbox"><p class="sn">${esc((g.labels && g.labels[i]) || `Night ${i + 1}`)}</p>`
      + `<svg viewBox="0 0 40 40" class="sdisc"><circle cx="20" cy="20" r="18" fill="#fff" `
      + `stroke="#c9c5bf" stroke-width="1"/></svg><i></i><i></i></div>`).join('')
      + `</div>`;
  }

  function teachBody(e, hue) {
    const asides = e.asides || [];
    const paras  = e.body || [];
    const at = (i) => asides.filter((a) => (a.after ?? -1) === i).map(aside).join('');
    const body  = at(-1) + paras.map((t, i) => `<p>${esc(fillName(t))}</p>` + at(i)).join('');
    const tail  = asides.filter((a) => (a.after ?? -1) >= paras.length).map(aside).join('');
    const figs  = (e.figures || []).map(figure).join('');
    const lists = (e.lists || []).map((l) =>
      `<div class="tlist">` + (l.head ? `<h4>${esc(l.head)}</h4>` : '')
      + `<ul>${(l.items || []).map((i) =>
          `<li>${i.name ? `<b>${esc(fillName(i.name))}</b>${i.note ? ' — ' : ''}` : ''}`
          + `${i.note ? esc(fillName(i.note)) : ''}</li>`).join('')}</ul></div>`).join('');
    const sk    = e.sketch ? sketchBoxes(e.sketch) : '';
    const stamp = e.checked
      ? `<p class="stamp">Checked ${esc(e.checked)}. Days, prices and opening times change —`
        + ` look it up or call before you drive out.</p>`
      : '';
    return `<article class="teach" style="--ink:${hue.ink};--wash:${hue.wash}">`
      + `<p class="teach-eyebrow">${esc(e.eyebrow || 'Learn about it')}</p>`
      + `<h3 class="teach-h">${esc(fillName(e.title))}</h3>`
      + body + figs + lists + sk + tail + stamp + `</article>`;
  }

  const fromFileCache = (b, r, kind, i) => {
    const k = kind === 'req' ? `req:${b.id}:${r.level}:${r.sort_order ?? i}` : `opt:${b.id}:${r.req_number}`;
    return (VOICE && teach.get(`${k}@${VOICE}`)) || teach.get(k);
  };
  const lookupTeach = data.teachLookup || fromFileCache;
  function teachPages(b, lvl, must, pool, hue) {
    if (!data.teachLookup && !teach.size) return '';
    const found = [
      ...must.map((r, i) => lookupTeach(b, r, 'req', i)),
      ...pool.map((r, i) => lookupTeach(b, r, 'opt', i)),
    ].filter((e) => e && e.kind !== 'none');
    if (!found.length) return '';
    return `<article class="teach-div">`
      + `<p class="teach-kicker">${esc(b.name)} · ${esc(lvl.label)}</p>`
      + `<h3>Learning pages</h3><p class="teach-lede">${esc(TEACH_LEDE)}</p></article>`
      + found.map((e) => teachBody(e, hue)).join('');
  }

  // ── awards ──────────────────────────────────────────────────────────────────
  // Awards have no requirement rows; their steps are derived from award_type +
  // award_config. This is a port of server/src/services/awardSteps.js that reads
  // the seed instead of the DB — keep the two in step.
  const AREAS_ALL = [
    'Discover Agriculture', 'Discover Art', 'Discover Character', 'Discover Health & Safety',
    'Discover the Home', 'Discover Knowledge', 'Discover the Outdoors',
    'Discover Science & Technology', 'Discover the World',
  ];
  const shortArea = (c) => String(c).replace('Discover ', '').replace('the ', '');
  const liveBadges  = lib.badges.filter((x) => x.is_active && !x.is_award);
  const badgeBySlug = new Map(liveBadges.map((x) => [x.slug, x]));
  const badgeByName = new Map(liveBadges.map((x) => [x.name.toLowerCase(), x]));
  const awardBySlug = new Map(lib.badges.filter((x) => x.is_award).map((x) => [x.slug, x]));
  const unresolved = [];

  function awardSteps(b, lvlKey) {
    let cfg = {};
    try { cfg = JSON.parse(b.award_config || '{}'); } catch { /* leave empty */ }
    const out = [];
    const badgeStep = ({ name, slug }, level) => {
      const hit = (slug && badgeBySlug.get(slug)) || (name && badgeByName.get(String(name).toLowerCase())) || null;
      const label = hit?.name || name || String(slug || '').replace(/-badge$/, '').replace(/-/g, ' ');
      if (!hit) unresolved.push(`${b.name}: "${label}"`);
      out.push({ kind: 'badge', text: `Earn the ${label} badge`, label, badge: hit, level });
    };
    if (b.award_type === 'task_list') {
      const per = cfg.per_level || {};
      const emit = (st, level) => {
        if (st.type === 'badge') badgeStep(st, level);
        else if (st.type === 'badge_category') {
          out.push({ kind: 'area', text: st.text || `Earn a badge in ${shortArea(st.category)}`, area: st.category, level });
        } else out.push({ kind: 'activity', text: st.text, level });
      };
      const max = LEVELS.findIndex((l) => l.key === lvlKey);
      for (let i = 0; i <= max; i++) for (const st of per[LEVELS[i].key] || []) emit(st, LEVELS[i].key);
      for (const st of per.all || []) emit(st, 'all');
    } else if (b.award_type === 'specific_badges') {
      for (const name of cfg.badge_names || []) badgeStep({ name }, null);
      for (const en of cfg.badges || []) badgeStep(en, null);
    } else if (b.award_type === 'area_coverage') {
      for (const a of AREAS_ALL) out.push({ kind: 'area', text: shortArea(a), area: a, level: null });
    }
    return { steps: out, cfg };
  }

  const thumb = (x) => {
    const src = x && imgSrc(x);
    return src ? `<img class="thumb" src="${esc(src)}" alt="">` : `<span class="thumb ph">${esc((x && x.emoji) || '★')}</span>`;
  };
  const tile = (x, label) =>
    `<div class="aw-tile">${thumb(x).replace('class="thumb', 'class="thumb big')}`
    + `<p class="tn">${esc(label)}</p><p class="tl"><span class="box"></span>earned<i></i></p></div>`;

  function awardBody(b, lvl) {
    const { steps, cfg } = awardSteps(b, lvl.key);
    const h = (t) => `<h3 class="req-h">${esc(t)}</h3>`;
    switch (b.award_type) {
      case 'task_list': {
        // Cumulative, as enrollment builds it: every earlier level, then this one.
        const groups = new Map();
        for (const st of steps) { if (!groups.has(st.level)) groups.set(st.level, []); groups.get(st.level).push(st); }
        return [...groups.entries()].map(([lv, items]) => {
          const lab = lv === 'all' ? 'At every level'
            : lv === lvl.key ? `${lvl.label} — new at this level`
            : `Carried from ${(LEVELS.find((l) => l.key === lv) || {}).label || lv}`;
          return h(lab) + `<ul class="aw-list${items.length > 8 ? ' cols' : ''}">` + items.map((st) =>
            `<li><span class="box"></span>${st.kind === 'badge' ? thumb(st.badge) : ''}`
            + `<span class="t">${esc(st.text)}</span>${st.kind === 'area' ? '<i class="fill"></i>' : ''}</li>`).join('') + `</ul>`;
        }).join('');
      }
      case 'specific_badges':
        return h(`Earn all ${steps.length}, each at ${lvl.label}`)
          + `<div class="aw-tiles">${steps.map((st) => tile(st.badge, st.label)).join('')}</div>`;
      case 'area_coverage':
        return h(`One badge from every Area, all at ${lvl.label}`)
          + `<div class="aw-areas">` + steps.map((st) => {
            const hue = CATEGORY_HUE[st.area] || { ink: '#78716c' };
            return `<div class="aw-area"><span class="box"></span><span class="chip" style="background:${hue.ink}"></span>`
              + `<b>${esc(st.text)}</b><span class="lab">badge</span><i></i></div>`;
          }).join('') + `</div>`;
      case 'count_at_level': {
        const n = Number(cfg.min) || 100;
        return h(`${n} badges at ${lvl.label} — tick one off each time`)
          + `<div class="aw-tally">` + Array.from({ length: n }, (_, i) =>
            `<span class="${(i + 1) % 10 === 0 ? 'ten' : ''}">${(i + 1) % 10 === 0 ? i + 1 : ''}</span>`).join('') + `</div>`;
      }
      case 'composite': {
        const list = (cfg.award_slugs || []).map((sl) => awardBySlug.get(sl) || { name: sl });
        return h(`Earn all ${list.length} of these awards at ${lvl.label}`)
          + `<div class="aw-tiles">${list.map((a) => tile(a.slug ? a : null, a.name)).join('')}</div>`;
      }
      default:  // manual: a parent confirms, so give them something to confirm against
        return (cfg.hint ? `<p class="aw-note">${esc(cfg.hint)}</p>` : '')
          + h('Keep a record as you go')
          + `<table class="aw-log"><thead><tr><th style="width:17%">Date</th><th>What I did</th>`
          + `<th style="width:20%">Hours / notes</th><th style="width:14%">Initials</th></tr></thead><tbody>`
          + '<tr><td></td><td></td><td></td><td></td></tr>'.repeat(10) + `</tbody></table>`;
    }
  }

  function awardSheet(b, lvl) {
    const hue = hueOf('Awards');
    const src = imgSrc(b);
    return `<article class="sheet award" style="--ink:${hue.ink};--wash:${hue.wash};--ring:${ringOf(lvl)}">`
      + `<div class="sheet-head">`
      + (src ? `<img class="art" src="${esc(src)}" alt="">` : `<div class="art fallback">${esc(b.emoji || '★')}</div>`)
      + `<div><p class="eyebrow">Award · ${esc(lvl.label)}${FOR ? ' · ' + esc(FOR) : ''}</p>`
      + `<h2 class="name">${esc(b.name)}</h2><p class="desc">${esc(b.description || '')}</p></div></div>`
      + `<p class="sign">Earned on <span class="rule"></span> Confirmed by <span class="rule"></span></p>`
      + awardBody(b, lvl)
      + `</article>`;
  }

  function buildWorksheet() {
    const defaultLvl = LEVELS.find((l) => l.key === LEVEL) || LEVELS[1];
    const blocks = badges.map((b) => {
      const pack = PACKS ? PACKS.get(b.id) : null;
      const lvl = (pack && LEVELS.find((l) => l.key === pack.level)) || defaultLvl;
      if (b.is_award) return awardSheet(b, lvl);
      const cat = catOf(b);
      const hue = hueOf(cat);
      const src = imgSrc(b);
      const upto = LEVELS.slice(0, LEVELS.findIndex((l) => l.key === lvl.key) + 1).map((l) => l.key);
      const seenReq = new Set();
      let must = (levelReqs.get(b.id) || [])
        .filter((r) => upto.includes(r.level))
        .sort((a, b2) => (a.sort_order ?? 0) - (b2.sort_order ?? 0))
        .filter((r) => {                       // shared-starred badges repeat text per level
          const k = String(r.text || '').replace(/\s+/g, ' ').trim().toLowerCase();
          if (seenReq.has(k)) return false;
          seenReq.add(k); return true;
        });
      let pool = (optReqs.get(b.id) || []).filter((r) => r.level == null || r.level === lvl.key)
        .sort((a, b2) => (a.req_number ?? 0) - (b2.req_number ?? 0));
      const chosen = PICKS.get(b.slug) || PICKS.get(String(b.id));
      if (chosen && chosen.size) pool = pool.filter((r) => chosen.has(r.req_number));
      if (pack) { must = pack.must; pool = pack.pool; }
      const picked = pack ? true : !!(chosen && chosen.size);
      const counts = pickCounts(b);
      const pick = counts[lvl.key];
      const offered = LEVELS.filter((l) => counts[l.key] != null
        || (levelReqs.get(b.id) || []).some((r) => r.level === l.key));
      const unavailable = !offered.some((l) => l.key === lvl.key);
      const owed = pack ? pack.unpicked || 0 : 0;
      const notice = owed
        ? `<p class="notice">${owed} optional${owed === 1 ? '' : 's'} still to choose — pick ${owed === 1 ? 'it' : 'them'} in the app, then print this sheet again.</p>`
        : unavailable && !pack
        ? `<p class="notice">This badge doesn't run at ${esc(lvl.label)} — it's offered at ${esc(offered.map((l) => l.label.replace('Level ', '')).join(', ') || 'no levels yet')}.</p>`
        : '';
      return `<article class="sheet" style="--ink:${hue.ink};--wash:${hue.wash};--ring:${ringOf(lvl)}">` +
        `<div class="sheet-head">` +
          (src ? `<img class="art" src="${esc(src)}" alt="">` : `<div class="art fallback">${esc(b.emoji || '★')}</div>`) +
          `<div>` +
            `<p class="eyebrow">${esc(cat)} · ${esc(lvl.label)}${FOR ? ' · ' + esc(FOR) : ''}</p>` +
            `<h2 class="name">${esc(b.name)}</h2>` +
            `<p class="desc">${esc(b.description || '')}</p>` + notice +
          `</div>` +
        `</div>` +
        `<p class="sign">Finished on <span class="rule"></span> Checked by <span class="rule"></span></p>` +
        (must.length
          ? `<h3 class="req-h">Everyone does this</h3>${reqList(must)}`
          : '') +
        (pool.length
          ? `<h3 class="req-h">${picked
              ? `The ${pool.length} ${FOR ? esc(FOR) + ' chose' : 'you chose'}`
              : (pick ? `Then pick ${pick} of these` : 'Then choose from these')}</h3>` +
            reqList(pool)
          : '') +
      `</article>` +
      teachPages(b, lvl, must, pool, hue);
    });

    // Worksheets flow: a badge block keeps itself whole and starts a fresh page,
    // so the real page count comes out of the PDF rather than a slot count.
    // There is no cover or running title — each sheet opens with its badge: the
    // art, the eyebrow (area · level · who) and the name. A badge that is short
    // of optionals says so in its own header.
    pages.push(
      `<section class="page recto flow${TWO_UP ? ' twoup' : ''}"><div class="body">${blocks.join('')}</div></section>`
    );
  }

  if (MODE === 'worksheet') buildWorksheet(); else buildCatalog();

  // ── css ─────────────────────────────────────────────────────────────────────
  const STYLE_CSS = {
    plain: '',

    // Ellie: big, rounded, heavy outlines, plenty of air.
    comic: `
  .page.flow, .teach, .teach p, .tlist ul, .reqs, .teach-div h3, .teach-h, .sheet .name {
    font-family: "Chalkboard SE", "Comic Sans MS", ui-rounded, system-ui, sans-serif;
  }
  .teach p { font-size: 10pt; line-height: 1.56; }
  .teach-h { font-size: 15pt; }
  .teach-h::after {
    content: ""; display: block; width: 24mm; height: 1.6mm; margin-top: 1.6mm;
    background: var(--ink); opacity: .28; border-radius: 1mm;
  }
  .fig { border: 0.6mm solid var(--ink); background: #fff; border-radius: 3.5mm; }
  .tlist h4 { border-top-width: 0.8mm; font-size: 7.6pt; }
  .tlist ul { font-size: 9.2pt; line-height: 1.46; }
  .bubble { border-width: 0.6mm; border-radius: 4mm; }
  .bubble::before { left: -2.9mm; border-width: 2.9mm; border-left: 0; }
  .bubble::after { left: -2mm; border-width: 2.2mm; border-left: 0; }
  .guide { width: 23mm; }
  .sbox { border: 0.5mm solid var(--ink); border-radius: 3mm; }
  .reqs.lined { font-size: 9.6pt; }
  .rules { --rh: 6.4mm; --rc: #c9c5bf; --rw: 0.3mm; }
  `,

    // Daniel: a textbook that somebody enjoyed making. Numbered figures, boxed lists.
    textbook: `
  .page.flow { counter-reset: figno; }
  .fig { counter-increment: figno; border-left: 1.2mm solid var(--ink); border-radius: 0 1.5mm 1.5mm 0; }
  .fig figcaption::before { content: "Figure " counter(figno) ". "; font-weight: 700; color: var(--ink); }
  .teach-h { border-bottom: 0.3mm solid #ddd9d4; padding-bottom: 2.2mm; }
  .teach p { font-size: 9.2pt; line-height: 1.52; }
  .tlist { background: #fbfaf8; border: 0.25mm solid #e7e5e4; border-radius: 1.5mm; padding: 3mm 3.5mm 2.2mm; }
  .tlist h4 { border-top: 0; padding-top: 0; }
  `,

    // Brian: dense, hairlines, monospaced figure legends. Gets out of the way.
    scientific: `
  .page.flow { counter-reset: figno; }
  .teach p { font-size: 8.6pt; line-height: 1.44; }
  .teach-h {
    font-family: ui-sans-serif, system-ui, sans-serif; font-size: 11.5pt;
    font-weight: 600; letter-spacing: -0.005em;
  }
  .teach-div h3 { font-family: ui-sans-serif, system-ui, sans-serif; font-size: 16pt; }
  .teach-eyebrow { color: #78716c; }
  .fig { counter-increment: figno; background: #fff; border: 0.25mm solid #d6d3d1; border-radius: 0; padding: 3mm; }
  .fig figcaption {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 6.6pt; line-height: 1.42;
  }
  .fig figcaption::before { content: "FIG " counter(figno) " \u2014 "; }
  .tlist h4 { border-top: 0.2mm solid #44403c; color: #44403c; }
  .tlist ul { font-size: 8pt; line-height: 1.4; }
  `,
  };

  const css = `
  @page { size: ${PRINT.w}mm ${PRINT.h}mm; margin: ${MODE === 'worksheet' ? '13mm 12mm' : '0'}; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; }
  /* ticks, rings and ruled answers are part of the page, not decoration */
  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body {
    font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif;
    color: #1c1917; -webkit-font-smoothing: antialiased;
  }
  .page {
    position: relative; width: ${SHEET.w}mm; height: ${SHEET.h}mm; background: #fff;
    padding: 11mm 10mm 10mm 10mm; overflow: hidden; break-after: page; page-break-after: always;
    display: flex; flex-direction: column;
  }
  .page.recto { padding-left: 15mm; padding-right: 9mm; }
  .page.verso { padding-left: 9mm;  padding-right: 15mm; }
  .page:last-child { break-after: auto; page-break-after: auto; }
  .body { flex: 1; min-height: 0; }
  .run {
    font-family: ui-sans-serif, system-ui, sans-serif; font-size: 6.6pt; letter-spacing: .09em;
    text-transform: uppercase; color: #a8a29e; height: 5mm; display: flex;
  }
  .recto .run { justify-content: flex-end; }
  .folio {
    font-family: ui-sans-serif, system-ui, sans-serif; font-size: 7.6pt; color: #78716c;
    height: 5mm; display: flex; align-items: flex-end;
  }
  .recto .folio { justify-content: flex-end; }

  /* ── grid ── */
  .grid { display: grid; height: 100%; }
  .g2  { grid-template-columns: 1fr;            grid-template-rows: repeat(2, 1fr); gap: 5mm; }
  .g4  { grid-template-columns: repeat(2, 1fr); grid-template-rows: repeat(2, 1fr); gap: 4.5mm; }

  .g6  { grid-template-columns: repeat(2, 1fr); grid-template-rows: repeat(3, 1fr); gap: 3.5mm; }
  .g8  { grid-template-columns: repeat(2, 1fr); grid-template-rows: repeat(4, 1fr); gap: 3mm; }
  .g9  { grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(3, 1fr); gap: 3mm; }
  .g12 { grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(4, 1fr); gap: 3mm; }

  /* A card is a fixed box: text at the top, the level line pinned to the floor,
     so every cell on a page shares a baseline and the slack reads as margin. */
  .card {
    position: relative; display: flex; flex-direction: column; min-height: 0; overflow: hidden;
    border: 0.2mm solid #e7e5e4; border-radius: 1.6mm; padding: 3.4mm 3.4mm 2.4mm;
  }
  .card::before {
    content: ""; position: absolute; left: 0; top: 0; height: 1.1mm; width: 15mm;
    background: var(--ink); border-radius: 1.6mm 0 1.6mm 0;
  }
  .card.c6  { padding: 2.6mm 3mm 1.8mm; }
  .card.c8  { padding: 2.4mm 2.6mm 2mm; }
  .card.c9  { padding: 2.4mm 2.4mm 2mm; }
  .card.c12 { padding: 2.4mm 1.6mm 1.6mm; text-align: center; }
  .inner { min-height: 0; overflow: hidden; }

  .art {
    float: left; shape-outside: circle(); margin: 0.4mm 3mm 1.2mm 0;
    border-radius: 50%; object-fit: cover; background: var(--wash); border: 0.3mm solid var(--ink);
  }
  .c2  .art { width: 34mm; height: 34mm; margin-right: 4mm; }
  .c4  .art { width: 24mm; height: 24mm; }
  .c6  .art { width: 17mm; height: 17mm; margin: .4mm auto 1.2mm; }
  .c8  .art { width: 19mm; height: 19mm; margin: 0.3mm 2.6mm 1mm 0; }
  .card.stacked .art { float: none; display: block; margin-left: auto; margin-right: auto; }
  .c9  .art { width: 20mm; height: 20mm; margin: 1mm auto 1.6mm; }
  .c12 .art { width: 26mm; height: 26mm; margin: 1.4mm auto 2mm; }
  .c9  .eyebrow { text-align: center; font-size: 5.4pt; margin-bottom: .4mm; }
  .c9  .name { font-size: 8.4pt; line-height: 1.12; margin-bottom: 1.2mm; text-align: center; }
  .c9  .desc { font-size: 6.2pt; line-height: 1.26; }
  .art.fallback { display: flex; align-items: center; justify-content: center; font-size: 13pt; color: var(--ink); }

  .eyebrow {
    margin: 0 0 .7mm; font-family: ui-sans-serif, system-ui, sans-serif; font-weight: 600;
    font-size: 6.2pt; letter-spacing: .1em; text-transform: uppercase; color: var(--ink);
  }
  .name { margin: 0 0 1.4mm; font-weight: 600; line-height: 1.1; }
  .c2  .name { font-size: 15pt; }
  .c4  .name { font-size: 11pt; }
  .c6  .eyebrow { text-align: center; font-size: 5.6pt; margin-bottom: .5mm; }
  .c6  .name { font-size: 9.4pt; line-height: 1.08; margin-bottom: 1.2mm; text-align: center; }
  .c8  .name { font-size: 8.8pt; margin-bottom: .9mm; line-height: 1.08; }
  .c12 .name { font-size: 8pt; line-height: 1.2; margin: 0; }
  .desc { margin: 0; color: #44403c; hyphens: auto; }
  .c2 .desc { font-size: 9pt;   line-height: 1.4; }
  .c4 .desc { font-size: 7.6pt; line-height: 1.35; }
  .c6 .desc { font-size: 7pt; line-height: 1.26; }
  .c8 .desc { font-size: 6.4pt; line-height: 1.28; }

  /* per-level summary, 2-up only */
  .levels { list-style: none; margin: 2.4mm 0 0; padding: 0; clear: both; }
  .levels li { display: flex; gap: 2mm; padding: 1mm 0; border-top: 0.2mm solid #f0efed; }
  .levels .lv {
    flex: none; width: 7mm; font-family: ui-sans-serif, system-ui, sans-serif; font-size: 6.2pt;
    font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--ink); padding-top: .6mm;
  }
  .levels .lt { font-size: 7.6pt; line-height: 1.3; color: #44403c; }
  .c4 .levels { margin-top: 2mm; }
  .c4 .levels li { padding: .7mm 0; gap: 1.5mm; }
  .c4 .levels .lv { width: 5mm; font-size: 5.8pt; }
  .c4 .levels .lt { font-size: 6.6pt; line-height: 1.26; }
  .c4 .levels em { font-size: 5.8pt; }
  .levels em {
    font-style: normal; color: #a8a29e; font-family: ui-sans-serif, system-ui, sans-serif;
    font-size: 6.4pt; white-space: nowrap;
  }
  .levels .muted { color: #a8a29e; }

  .foot {
    margin-top: auto; clear: both; display: flex; align-items: baseline; justify-content: space-between;
    gap: 2mm; padding-top: 1.6mm;
  }
  .foot > :first-child { flex: none; }
  .c12 .foot { justify-content: center; padding-top: 1mm; }
  .foot:empty { display: none; }
  .by {
    margin: 0; font-family: ui-sans-serif, system-ui, sans-serif; font-size: 5.8pt;
    color: #a8a29e; text-align: right; min-width: 0; overflow: hidden;
    text-overflow: ellipsis; white-space: nowrap;
  }
  .pip-table { border-collapse: collapse; font-family: ui-sans-serif, system-ui, sans-serif; }
  .pip-table th {
    text-align: left; font-size: 5.8pt; font-weight: 600; letter-spacing: .08em;
    text-transform: uppercase; color: #a8a29e; padding-right: 1.6mm; line-height: 1.5;
  }
  .pip-table td {
    width: 5.6mm; text-align: center; font-size: 7pt; color: #292524;
    border-left: 0.2mm solid #eceae8; padding: .3mm 0; line-height: 1.5;
  }
  .pip-table tr:first-child td { color: var(--ink); font-weight: 600; background: var(--wash); }
  .c6 .pip-table td { width: 5mm; font-size: 6.4pt; }
  .c8 .eyebrow { font-size: 5.6pt; margin-bottom: .5mm; }
  .c6 .pip-table th { font-size: 5.4pt; }
  .pips { display: flex; gap: 1.2mm; flex-wrap: wrap; font-family: ui-sans-serif, system-ui, sans-serif; }
  .pips span {
    display: inline-flex; align-items: baseline; gap: .5mm; font-size: 6.2pt; color: #57534e;
    background: var(--wash); border-radius: 1mm; padding: .5mm 1.1mm;
  }
  .pips b { color: var(--ink); font-size: 6.2pt; }
  .pips.mini { gap: .8mm; justify-content: center; }
  .pips.mini span { font-size: 5.2pt; padding: .3mm .7mm; color: var(--ink); }

  /* front matter */
  .title-page, .contents-page { background: #fff; }
  .title { height: 100%; display: flex; flex-direction: column; justify-content: center; }
  .kicker {
    margin: 0 0 3mm; font-family: ui-sans-serif, system-ui, sans-serif; font-size: 7.4pt;
    letter-spacing: .22em; text-transform: uppercase; color: #a8a29e;
  }
  .title h1 { margin: 0; font-size: 30pt; line-height: 1.04; font-weight: 600; }
  .title .sub { margin: 4mm 0 0; font-size: 11pt; color: #57534e; }
  .title .count {
    margin: 6mm 0 0; font-family: ui-sans-serif, system-ui, sans-serif; font-size: 8pt;
    color: #a8a29e; letter-spacing: .06em;
  }
  .sec { margin: 0 0 5mm; font-size: 17pt; font-weight: 600; }
  .toc { list-style: none; margin: 0; padding: 0; }
  .toc li { display: flex; align-items: baseline; gap: 1.5mm; font-size: 9.4pt; padding: 1.6mm 0; }
  .toc .d { flex: 1; border-bottom: 0.2mm dotted #d6d3d1; }
  .toc .c { font-family: ui-sans-serif, system-ui, sans-serif; font-size: 6.8pt; color: #a8a29e; }
  .toc .n { font-family: ui-sans-serif, system-ui, sans-serif; font-size: 8.4pt; min-width: 7mm; text-align: right; }
  .note { margin-top: 8mm; font-size: 8pt; line-height: 1.45; color: #78716c; }
  .index { list-style: none; margin: 0; padding: 0; columns: 2; column-gap: 6mm; font-size: 7.4pt; }
  .index li { display: flex; align-items: baseline; gap: 1mm; break-inside: avoid; padding: .55mm 0; line-height: 1.28; }
  .index li span:last-child { font-family: ui-sans-serif, system-ui, sans-serif; font-size: 6.6pt; color: #78716c; }
  .index .dots { flex: 1; border-bottom: 0.2mm dotted #d6d3d1; }

  /* ── worksheet ── */
  .page.flow { width: ${(SHEET.w - 24).toFixed(1)}mm; height: auto; min-height: 0; display: block; padding: 0; }
  .notice {
    margin: 2mm 0 0; font-family: ui-sans-serif, system-ui, sans-serif; font-size: 7.4pt;
    color: #92400e; background: #fdf6ec; border-radius: 1mm; padding: 1.4mm 2mm;
  }
  .sheet { break-before: page; page-break-before: always; }
  .sheet:first-of-type { break-before: auto; page-break-before: auto; }
  .sheet-head { display: flex; gap: 5mm; align-items: flex-start; margin-bottom: 4.5mm; }
  /* 34mm medallion: 2.3mm ring (8/120), 1.6mm white gap, 26.2mm art (77%) — the app's proportions */
  .sheet .art {
    width: 34mm; height: 34mm; margin: 0; float: none; flex: none; box-sizing: border-box;
    border: 2.3mm solid var(--ring, #d6d3d1); padding: 1.6mm; background: #fff;
  }
  .sheet .name { font-size: 16pt; margin-bottom: 1.5mm; }
  .sheet .desc { font-size: 8.6pt; line-height: 1.4; -webkit-line-clamp: unset; display: block; }
  .req-h {
    margin: 0 0 2mm; font-family: ui-sans-serif, system-ui, sans-serif; font-size: 7pt;
    font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: var(--ink);
    border-top: 0.3mm solid var(--ink); padding-top: 1.6mm;
  }
  .reqs { list-style: none; margin: 0 0 5mm; padding: 0; font-size: 8.4pt; line-height: 1.34; }
  .reqs.two { columns: 2; column-gap: 5mm; font-size: 7.6pt; }
  .reqs li { display: flex; gap: 1.8mm; padding: .9mm 0; break-inside: avoid; }
  .reqs.lined { columns: 1; font-size: 8.6pt; }
  .reqs.lined > li { padding: 0 0 3.4mm; }
  .item { flex: 1; min-width: 0; }
  .ishort { margin: 0 0 .7mm; font-weight: 700; font-size: 1.06em; line-height: 1.22; color: #1c1917; }
  .itxt { margin: 0 0 1.4mm; color: #57534e; }
  .itxt.solo { color: inherit; }
  .ishort.own { margin-bottom: 1.4mm; }
  .reqs .sub { list-style: disc; margin: -.4mm 0 1.6mm; padding-left: 4.4mm; color: #44403c; }
  .reqs .sub li { display: list-item; padding: 0 0 .5mm; break-inside: avoid; }
  .reqs .sub li::marker { color: var(--ink); }
  .rules { --rh: 5.4mm; --rc: #ddd9d4; --rw: 0.2mm; }
  .rules i { display: block; height: var(--rh); border-bottom: var(--rw) solid var(--rc); }
  .rules.filled {
    background: repeating-linear-gradient(to bottom,
      transparent 0, transparent calc(var(--rh) - var(--rw)), var(--rc) calc(var(--rh) - var(--rw)), var(--rc) var(--rh));
  }
  .ans {
    margin: 0; padding: 0 1mm; line-height: var(--rh); font-size: 9.4pt; color: #1e3a5f;
    font-family: "Bradley Hand", "Segoe Print", "Chalkboard SE", "Comic Sans MS", cursive;
    overflow-wrap: anywhere;
  }
  .box {
    flex: none; width: 3.1mm; height: 3.1mm; margin-top: .5mm; border: 0.3mm solid #a8a29e;
    border-radius: .6mm; background: #fff;
  }
  .box.done { background: var(--ink); border-color: var(--ink); position: relative; }
  .box.done::after {
    content: ""; position: absolute; left: 0.85mm; top: 0.25mm; width: 0.8mm; height: 1.6mm;
    border: solid #fff; border-width: 0 0.4mm 0.4mm 0; transform: rotate(45deg);
  }
  .sign {
    font-family: ui-sans-serif, system-ui, sans-serif; font-size: 7.4pt; color: #78716c;
    display: flex; align-items: baseline; gap: 2mm; margin: 0 0 5.5mm;
  }
  .sign .rule { flex: 1; border-bottom: 0.25mm solid #d6d3d1; }


  /* ── awards ── */
  .aw-note {
    font-family: ui-sans-serif, system-ui, sans-serif; font-size: 7.6pt; line-height: 1.4;
    color: #57534e; background: var(--wash); border-radius: 1.2mm; padding: 2mm 2.6mm; margin: 0 0 4mm;
  }
  .aw-list { list-style: none; margin: 0 0 4.5mm; padding: 0; font-size: 8.3pt; line-height: 1.32; }
  .aw-list.cols { columns: 2; column-gap: 5mm; }
  .aw-list li { display: flex; gap: 1.8mm; align-items: flex-start; padding: .85mm 0; break-inside: avoid; }
  .aw-list .t { min-width: 0; }
  .aw-list .fill { flex: 1; min-width: 12mm; height: 3.6mm; border-bottom: 0.2mm solid #cfcac3; }
  .thumb { flex: none; width: 6.2mm; height: 6.2mm; border-radius: 50%; object-fit: cover; margin-top: -.7mm; }
  .thumb.ph {
    display: inline-flex; align-items: center; justify-content: center; background: var(--wash);
    color: var(--ink); font-size: 7pt;
  }
  .aw-tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; margin: 0 0 4.5mm; }
  .aw-tile {
    border: 0.25mm solid #ddd9d4; border-radius: 1.5mm; padding: 2.6mm 2mm 2mm; text-align: center;
    break-inside: avoid;
  }
  .thumb.big { display: block; width: 16mm; height: 16mm; margin: 0 auto 1.6mm; font-size: 16pt; }
  .aw-tile .tn { margin: 0 0 1.8mm; font-size: 8.4pt; font-weight: 600; line-height: 1.15; }
  .aw-tile .tl {
    display: flex; align-items: center; gap: 1.4mm; margin: 0;
    font-family: ui-sans-serif, system-ui, sans-serif; font-size: 6.4pt; color: #78716c;
  }
  .aw-tile .tl i { flex: 1; height: 3mm; border-bottom: 0.2mm solid #cfcac3; }
  .aw-areas { margin: 0 0 4.5mm; }
  .aw-area {
    display: flex; align-items: center; gap: 2mm; padding: 2.1mm 0; font-size: 9pt;
    border-bottom: 0.15mm solid #eeebe7; break-inside: avoid;
  }
  .aw-area .chip { flex: none; width: 2.8mm; height: 2.8mm; border-radius: 50%; }
  .aw-area b { flex: none; width: 36mm; font-weight: 600; }
  .aw-area .lab { font-family: ui-sans-serif, system-ui, sans-serif; font-size: 6.4pt; color: #a8a29e; }
  .aw-area i { flex: 1; height: 4mm; border-bottom: 0.2mm solid #cfcac3; }
  .aw-tally { display: grid; grid-template-columns: repeat(10, 1fr); gap: 1.4mm; margin: 0 0 4.5mm; }
  .aw-tally span {
    aspect-ratio: 1; border: 0.25mm solid #a8a29e; border-radius: .9mm; display: flex;
    align-items: flex-end; justify-content: flex-end; padding: .3mm .6mm;
    font-family: ui-sans-serif, system-ui, sans-serif; font-size: 5.4pt; font-weight: 700; color: var(--ink);
  }
  .aw-tally span.ten { border-color: var(--ink); background: var(--wash); }
  .aw-log { width: 100%; border-collapse: collapse; margin: 0 0 4.5mm; font-family: ui-sans-serif, system-ui, sans-serif; }
  .aw-log th {
    text-align: left; padding: 0 1mm 1.2mm; font-size: 6.2pt; letter-spacing: .08em;
    text-transform: uppercase; color: var(--ink); border-bottom: 0.3mm solid var(--ink);
  }
  .aw-log td { height: 7.6mm; border-bottom: 0.2mm solid #ddd9d4; }

  /* ── teaching pages ── */
  .teach-div { break-before: page; page-break-before: always; margin-bottom: 7mm; }
  .teach-kicker {
    font-family: ui-sans-serif, system-ui, sans-serif; font-size: 7pt; font-weight: 700;
    letter-spacing: .12em; text-transform: uppercase; color: #a8a29e; margin: 0 0 2.5mm;
  }
  .teach-div h3 { margin: 0 0 3.5mm; font-size: 20pt; font-weight: 600; }
  .teach-lede { font-size: 9.6pt; line-height: 1.5; color: #57534e; margin: 0; }
  .teach { margin-bottom: 6.5mm; }
  .teach-eyebrow {
    font-family: ui-sans-serif, system-ui, sans-serif; font-size: 6.8pt; font-weight: 700;
    letter-spacing: .12em; text-transform: uppercase; color: var(--ink); margin: 0 0 1.6mm;
    break-after: avoid;
  }
  .teach-h { margin: 0 0 3mm; font-size: 13.5pt; font-weight: 600; line-height: 1.15; break-after: avoid; }
  .teach p { margin: 0 0 2.8mm; font-size: 9pt; line-height: 1.5; }
  .fig {
    margin: 3mm 0 4mm; padding: 3.5mm; background: var(--wash); border-radius: 1.5mm;
    break-inside: avoid;
  }
  .fig svg { display: block; width: 100%; height: auto; }
  .fig figcaption {
    font-family: ui-sans-serif, system-ui, sans-serif; font-size: 7.2pt; line-height: 1.38;
    color: #57534e; margin-top: 2.4mm;
  }
  .tlist { margin: 0 0 4mm; break-inside: avoid; }
  .tlist h4 {
    font-family: ui-sans-serif, system-ui, sans-serif; font-size: 7pt; font-weight: 700;
    letter-spacing: .1em; text-transform: uppercase; color: var(--ink);
    border-top: 0.3mm solid var(--ink); padding-top: 1.6mm; margin: 0 0 2.2mm;
  }
  .tlist ul { margin: 0; padding: 0; list-style: none; font-size: 8.4pt; line-height: 1.42; }
  .tlist li { padding: .9mm 0 .9mm 3.8mm; text-indent: -3.8mm; break-inside: avoid; }
  .tlist li::before { content: "▪"; color: var(--ink); margin-right: 1.8mm; font-size: 6pt; }
  .sketch {
    display: grid; grid-template-columns: repeat(4, 1fr); gap: 3mm; margin: 1mm 0 4mm;
    break-inside: avoid;
  }
  .sbox { border: 0.25mm solid #ddd9d4; border-radius: 1.2mm; padding: 2mm 2mm 1mm; }
  .sn {
    font-family: ui-sans-serif, system-ui, sans-serif; font-size: 6.6pt; color: #78716c;
    margin: 0 0 1.2mm;
  }
  .sdisc { display: block; width: 13mm; height: 13mm; margin: 0 auto 1.5mm; }
  .sbox i { display: block; height: 4.2mm; border-bottom: 0.2mm solid #e7e5e4; }
  .teach p.stamp {
    font-family: ui-sans-serif, system-ui, sans-serif; font-size: 7.2pt; line-height: 1.35;
    color: #92400e; background: #fdf6ec; border-radius: 1mm; padding: 1.8mm 2.2mm; margin: 0;
  }

  /* ── the guide ── */
  .aside { display: flex; gap: 3mm; align-items: flex-start; margin: 3.5mm 0 4mm; break-inside: avoid; }
  .guide { flex: none; width: 18mm; }
  .guide svg { display: block; width: 100%; height: auto; }
  .bubble {
    flex: 1; min-width: 0; position: relative; background: var(--wash);
    border: 0.3mm solid var(--ink); border-radius: 2.5mm; padding: 2.6mm 3mm;
  }
  .bubble::before, .bubble::after { content: ""; position: absolute; top: 6mm; width: 0; height: 0; }
  .bubble::before { left: -2.2mm; border: 2.2mm solid transparent; border-right-color: var(--ink); border-left: 0; }
  .bubble::after  { left: -1.6mm; border: 1.8mm solid transparent; border-right-color: var(--wash); border-left: 0; }
  .teach .bubble p { margin: 0; font-size: 8.8pt; line-height: 1.46; }
  /* the doodle kid talks in pen, on white, inside a box drawn slightly wonky */
  .g-doodle .bubble {
    background: #fff; border: 0.55mm solid #1c1917;
    border-radius: 3mm 5mm 4mm 6mm / 5mm 3mm 6mm 4mm;
  }
  .g-doodle .bubble::before { border-right-color: #1c1917; }
  .g-doodle .bubble::after  { border-right-color: #fff; }
  .teach .g-doodle .bubble p {
    font-family: "Bradley Hand", "Marker Felt", "Chalkboard SE", "Comic Sans MS", cursive;
    font-size: 10pt; line-height: 1.36; font-weight: 700; color: #1c1917;
  }
  .g-doodle .guide { width: 25mm; }

  ${STYLE_CSS[STYLE] || ''}

  /* ── two-up on Letter ──
     Sheets flow, so the paper is two columns the width of a half-Letter page:
     down the left half, then the right, then the next sheet of paper. The gap
     is the two inner margins; the cut is down its middle, and nothing is
     printed there to mark it.
     Whatever started a new page now starts a new half. On screen it stays one
     column — a preview of the pages, not of the paper. */
  @media print {
    .page.flow.twoup {
      width: auto; overflow: visible; columns: 2; column-gap: 24mm; column-fill: auto;
    }
    /* no page-break-before here: it is an alias of break-before and would undo it */
    .twoup .sheet, .twoup .teach-div { break-before: column; }
    .twoup .sheet:first-of-type { break-before: auto; }
  }
  /* The catalogue has fixed pages, so two of them sit side by side on each
     side of the paper, in cut-and-stack order (see impose2up). */
  .sheet2 {
    position: relative; display: flex; width: ${PRINT.w}mm; height: ${PRINT.h}mm;
    break-after: page; page-break-after: always;
  }
  .sheet2:last-child { break-after: auto; page-break-after: auto; }
  .sheet2 > .page { break-after: auto; page-break-after: auto; }

  /* screen preview only — the printer sees the pages bare */
  @media screen {
    html, body { background: #e9e6e0; }
    body { padding: 10mm; display: flex; flex-direction: column; align-items: center; gap: 8mm; }
    .page { box-shadow: 0 2mm 6mm rgba(0,0,0,.18); }
    /* flowing sheets get their margin from @page on paper; show the same on screen */
    .page.flow { box-sizing: content-box; padding: 13mm 12mm; }
  }
  `;

  // Cut-and-stack for a two-sided book: print two-sided flipping on the SHORT
  // edge, cut the stack down the middle, put the left pile on the right pile,
  // and the pages run 1…N with each leaf's back being the next page. So the
  // left halves carry the first half of the book and the right halves the
  // second; a back side is mirrored, because turning the paper over swaps its
  // halves.
  function impose2up(list) {
    const all = [...list];
    const blank = `<section class="page blank"></section>`;
    while (all.length % 4 !== 0) all.push(blank);
    const half = all.length / 2, out = [];
    for (let k = 0; k < half / 2; k++) {
      out.push(`<div class="sheet2">${all[2 * k]}${all[half + 2 * k]}</div>`);           // front
      out.push(`<div class="sheet2">${all[half + 2 * k + 1]}${all[2 * k + 1]}</div>`);   // back
    }
    return out;
  }

  const html = `<!doctype html>
  <html lang="en"><head><meta charset="utf-8">
  <title>${esc(TITLE)}</title>
  <style>${css}</style>
  </head><body>
  ${(TWO_UP && MODE === 'catalog' ? impose2up(pages) : pages).join('\n')}
  </body></html>`;

  return {
    html,
    pages: MODE === 'catalog' ? pages.length : null,
    twoUp: TWO_UP,
    badgeCount: badges.length,
    unresolved: [...new Set(unresolved)],
  };
}
