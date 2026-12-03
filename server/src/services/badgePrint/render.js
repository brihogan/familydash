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
  // The two-up catalogue as a booklet: fold the stack in half and staple the spine.
  const FOLD   = TWO_UP && flag('fold') && MODE === 'catalog';
  // A person's badges, each folded into its own booklet. The pages flow, so the
  // report page does the imposing (client/src/utils/paginateSheets.js); here it
  // only sets the margins: the fold is every page's binding edge.
  const FOLD_PACK = TWO_UP && flag('fold') && MODE === 'worksheet';
  // Margins of the flowing sheets. With room for a hole punch, the binding edge
  // (the left of each page) is wide enough to clear a three-ring hole, which
  // reaches about 17mm in from the paper's edge. Two-sided sheets alternate the
  // edge instead — see client/src/utils/paginateSheets.js, which reads them from the page.
  // A folded booklet gets its foredge trimmed by about ¼″ (6.4mm), so the
  // numbered tabs, which run off the page past a home printer's unprintable ⅛″
  // border, end flush with the cut. That leaves 19 - 6.4 ≈ 12.6mm of margin
  // outside the text. A stapled spine needs far less than a three-hole punch.
  const MARGIN_Y = 13, MARGIN_X = FOLD_PACK ? 19 : 12;
  const BIND = FOLD_PACK ? 10 : flag('punch') && MODE === 'worksheet' ? 20 : MARGIN_X;
  const FLOW_MARGIN = BIND === MARGIN_X
    ? `${MARGIN_Y}mm ${MARGIN_X}mm` : `${MARGIN_Y}mm ${MARGIN_X}mm ${MARGIN_Y}mm ${BIND}mm`;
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
  // Each step's learning section starts a fresh page, instead of following on from the last.
  const STEP_PAGES = flag('step-pages');
  // Whose booklet: their avatar (an emoji on their colour, as in the app) on the front cover.
  const AVATAR    = arg('avatar', '');
  const AVATAR_BG = /^#[0-9a-f]{3,8}$/i.test(arg('avatar-color', '')) ? arg('avatar-color', '') : '#a8a29e';
  const LINES     = Number(arg('lines', 0));
  const PICKS     = new Map(); // slug/id -> Set of chosen optional req numbers
  for (const part of (arg('picks', '') || '').split(';').map((x) => x.trim()).filter(Boolean)) {
    const [key, nums] = part.split(':');
    PICKS.set(key.trim(), new Set((nums || '').split(',').map((n) => Number(n.trim())).filter(Boolean)));
  }
  const STYLE     = arg('style', 'plain');  // plain | comic | textbook | scientific
  const GUIDE     = arg('guide', '');       // a character who does the talking: kitten | doodle | bunny | turtle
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
  // A person's pack prints in its own order (the order its packs were built in).
  const byId = new Map(lib.badges.map((b) => [b.id, b]));
  let badges = PACKS ? [...PACKS.keys()].map((id) => byId.get(id)).filter(Boolean) : lib.badges.filter((b) => b.is_active);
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
  // The catalogue and the command line go by name; a person's pack keeps its own order.
  if (!PACKS) badges.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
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
    // An Area's booklet opens on its picture (the picture carries the Area's name).
    const cover = AREA && data.areaCover ? data.areaCover(AREA) : null;
    if (cover) {
      page(`<div class="area-cover">${data.logo ? `<img class="logo" src="${esc(data.logo)}" alt="Curiosity Untamed">` : ''}`
        + `<img class="pic" src="${esc(cover)}" alt="${esc(AREA)}"></div>`, { folio: false, cls: 'title-page area-cover-page' });
      return;
    }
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
    // A one-Area booklet has no sections to list, so its A–Z list of badges is
    // its contents and starts on the inside of the cover, not at the back.
    // The list's own pages come first, so they are reserved before the cards
    // are numbered and filled in afterwards.
    const entries = [...badges].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
    const PER = 38 * 2;            // two columns, sized to the A5 text block
    const PER_TITLED = 33 * 2;     // the first page of a list that carries a heading
    const listFirst = FOLD && INDEX && !wantContents;
    const listChunks = [];
    for (let i = 0; i < entries.length;) {
      const take = listFirst && i === 0 ? PER_TITLED : PER;
      listChunks.push(entries.slice(i, i + take)); i += take;
    }
    const listHtml = (chunk) => `<ul class="index">${chunk.map((b) =>
      `<li>${esc(b.name)}<span class="dots"></span><span>${pageOf.get(b.id) ?? ''}</span></li>`).join('')}</ul>`;
    const listIdx = listFirst ? listChunks.map(() => page('', { head: 'Contents' }) - 1) : [];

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

    if (listFirst) {
      listIdx.forEach((idx, j) => {
        pages[idx] = pages[idx].replace('<div class="body"></div>',
          `<div class="body">${j === 0 ? '<h1 class="sec">Contents</h1>' : ''}${listHtml(listChunks[j])}</div>`);
      });
    } else if (INDEX) {
      for (const chunk of listChunks) page(listHtml(chunk), { head: 'Index' });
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
    // Sitting, as a real kitten does: the back legs are haunches bulging at the
    // lower sides, behind the body, with just the toes showing at the outside.
    body: `<ellipse cx='25' cy='106' rx='6.5' ry='3.8' fill='#e6e1d9' stroke='#6b645c' stroke-width='1.4'/>`
        + `<ellipse cx='75' cy='106' rx='6.5' ry='3.8' fill='#e6e1d9' stroke='#6b645c' stroke-width='1.4'/>`
        + `<path d='M22,106 C20,96 26,88 34,88 C40,88 42,96 40,106 Z' fill='#bcb5ab' stroke='#6b645c' stroke-width='2' stroke-linejoin='round'/>`
        + `<path d='M78,106 C80,96 74,88 66,88 C60,88 58,96 60,106 Z' fill='#bcb5ab' stroke='#6b645c' stroke-width='2' stroke-linejoin='round'/>`
        + `<path d='M30,105 C28,80 38,60 50,60 C62,60 72,80 70,105 C64,110.5 36,110.5 30,105 Z' fill='#bcb5ab' stroke='#6b645c' stroke-width='2'/>`
        + `<ellipse cx='50' cy='94' rx='12' ry='12' fill='#e6e1d9'/>`,
    tail: `<path d='M70,98 C92,94 95,70 83,60' fill='none' stroke='#9c958b' stroke-width='9' stroke-linecap='round'/>`,
  };
  // the other front leg, standing: straight down to the ground, paw flat in front
  const KITTEN_REST = `<path d='M41,76 C40,86 40,95 41,102' fill='none' stroke='#6b645c' stroke-width='11.6' stroke-linecap='round'/>`
    + `<path d='M41,76 C40,86 40,95 41,102' fill='none' stroke='#bcb5ab' stroke-width='8.4' stroke-linecap='round'/>`
    + `<ellipse cx='42' cy='105' rx='6.6' ry='4.4' fill='#e6e1d9' stroke='#6b645c' stroke-width='1.5'/>`;
  const KITTEN_POSE = {
    point: KITTEN.tail + KITTEN.body + KITTEN_REST
      + `<path d='M68,82 C79,76 84,62 83,54' fill='none' stroke='#6b645c' stroke-width='12.2' stroke-linecap='round'/>`
      + `<path d='M68,82 C79,76 84,62 83,54' fill='none' stroke='#bcb5ab' stroke-width='9' stroke-linecap='round'/>`
      + `<circle cx='83' cy='49' r='6.5' fill='#bcb5ab' stroke='#6b645c' stroke-width='1.6'/>` + KITTEN.head,
    wave: KITTEN.tail + KITTEN.body + KITTEN_REST
      + `<path d='M68,82 C82,80 90,70 90,58' fill='none' stroke='#6b645c' stroke-width='12.2' stroke-linecap='round'/>`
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
  // Notebook-doodle kid: pen line, no fill, drawn like the margin of a school
  // exercise book. Shown from the waist up — the face is the point, and a
  // full figure at this size is mostly legs. An original character — beanie,
  // hoodie, side-eye — not a copy of anyone's.
  const PEN = `fill='none' stroke='#1c1917' stroke-width='2.6' stroke-linecap='round' stroke-linejoin='round'`;
  const INK = `fill='#fff' stroke='#1c1917' stroke-width='2.6' stroke-linecap='round' stroke-linejoin='round'`;
  const THIN = `fill='none' stroke='#1c1917' stroke-width='1.5' stroke-linecap='round'`;
  const pupil = (x, y, r) => `<circle cx='${x}' cy='${y}' r='${r}' fill='#1c1917'/>`;
  const DOODLE = {
    head: `<path d='M31,50 C30,32 44,20 61,21 C78,22 91,34 90,50 C89,66 76,77 60,77 C43,77 32,66 31,50 Z' ${INK}/>`
        // beanie: crown, knit lines, turned-up band, bobble
        + `<path d='M31,41 C30,21 46,10 61,11 C77,12 91,23 89,42 C72,36 48,36 31,41 Z' ${INK}/>`
        + `<path d='M40,26 L46,36 M49,16 L55,35 M59,12 L64,35 M69,14 L73,36 M79,20 L81,38' ${THIN}/>`
        + `<path d='M30,41 C48,35 73,35 90,42 L90,49 C72,43 48,43 30,48 Z' ${INK}/>`
        + `<path d='M57,5 C55,9 57,11 60,11 C63,11 65,9 63,5 C61,3 59,3 57,5 Z' ${INK}/>`
        + `<path d='M32,50 L29,56 M36,49 L34,55 M88,51 L91,57' ${PEN}/>`
        // eyes look sideways, towards whatever he is talking about
        + `<circle cx='52' cy='57' r='5.6' ${INK}/><circle cx='70' cy='56' r='5.6' ${INK}/>`
        + pupil(54, 57, 2.1) + pupil(72, 56, 2.1)
        + `<path d='M46,50 L57,50 M65,49 C68,46 72,46 75,48' ${PEN}/>`
        + `<path d='M61,62 C66,63 66,67 61,67' ${PEN}/>`
        + `<path d='M52,69 C58,73 66,72 70,67 M70,67 L72,64' ${PEN}/>`,
    body: `<path d='M44,82 C38,94 36,108 36,124 L84,124 C84,108 82,94 76,82 Z' ${INK}/>`
        + `<path d='M45,85 C50,94 70,94 75,85' ${PEN}/>`
        + `<path d='M56,91 L55,102 M64,91 L65,102' ${THIN}/>` + pupil(55, 103.5, 1.5) + pupil(65, 103.5, 1.5)
        + `<path d='M48,124 L50,112 L70,112 L72,124' ${PEN}/>`,
    // an arm resting in the hoodie pocket
    restL: `<path d='M41,94 C35,104 39,113 50,116' ${PEN}/>`,
    restR: `<path d='M79,94 C85,104 81,113 70,116' ${PEN}/>`,
  };
  const hand = (x, y) => `<circle cx='${x}' cy='${y}' r='3.8' ${INK}/>`;
  const DOODLE_VB = '0 0 120 124';
  const DOODLE_POSE = {
    point: { vb: DOODLE_VB, svg: DOODLE.body + DOODLE.restL
      + `<path d='M79,93 C90,94 99,87 104,76' ${PEN}/>` + hand(105, 73)
      + `<path d='M107,70 L112,63' ${PEN}/>` + DOODLE.head },
    wave: { vb: DOODLE_VB, svg: DOODLE.body + DOODLE.restL
      + `<path d='M79,93 C92,91 100,79 103,65' ${PEN}/>` + hand(104, 61)
      + `<path d='M111,54 L115,51 M112,62 L117,62' ${PEN}/>` + DOODLE.head },
    shrug: { vb: DOODLE_VB, svg: DOODLE.body
      + `<path d='M41,93 C31,96 23,92 17,84' ${PEN}/>` + hand(15, 81)
      + `<path d='M79,93 C89,96 97,92 103,84' ${PEN}/>` + hand(105, 81) + DOODLE.head },
    hold: { vb: DOODLE_VB, svg: DOODLE.body
      + `<path d='M33,92 L87,90 L88,117 L34,118 Z' ${INK}/>`
      + `<path d='M42,100 L79,99 M42,107 L70,106' ${THIN}/>`
      + hand(33, 105) + hand(88, 103) + DOODLE.head },
    peek: { vb: '0 0 120 94', svg: DOODLE.head + hand(34, 84) + hand(86, 84)
      + `<path d='M6,89 L114,88' ${PEN}/>` },
  };
  // Bunny: soft cream fur, long ears (one with a fold), round cheeks and two
  // front teeth, a cotton tail. Drawn like the kitten; the ears reach above
  // the head, so the drawing is taller.
  const BF = `fill='#efe4d4' stroke='#7a6a58' stroke-width='2' stroke-linejoin='round'`;
  const BUNNY = {
    head: `<path d='M36,22 C28,-4 30,-30 39,-31 C48,-32 50,-6 46,20 Z' ${BF}/>`
        + `<path d='M38,19 C33,-2 35,-22 40,-23 C45,-24 46,-4 43,18 Z' fill='#f4c2c7'/>`
        // the right ear flops over at the tip
        + `<path d='M54,20 C52,-4 58,-24 67,-24 C72,-24 74,-17 70,-12 C66,-6 62,4 64,22 Z' ${BF}/>`
        + `<path d='M57,18 C56,0 60,-15 66,-17 C63,-8 59,2 61,19 Z' fill='#f4c2c7'/>`
        + `<path d='M67,-24 C76,-25 82,-19 80,-12 C78,-7 72,-9 70,-12' ${BF}/>`
        + `<ellipse cx='50' cy='44' rx='27' ry='25' ${BF}/>`
        + `<ellipse cx='32' cy='52' rx='6' ry='4' fill='#f4c2c7' opacity='.7'/><ellipse cx='68' cy='52' rx='6' ry='4' fill='#f4c2c7' opacity='.7'/>`
        + `<ellipse cx='40' cy='41' rx='4.8' ry='6' fill='#3b3733'/><ellipse cx='60' cy='41' rx='4.8' ry='6' fill='#3b3733'/>`
        + `<circle cx='41.7' cy='38.6' r='1.8' fill='#fff'/><circle cx='61.7' cy='38.6' r='1.8' fill='#fff'/>`
        + `<path d='M50,51 C47.5,48.5 47.5,47 50,47 C52.5,47 52.5,48.5 50,51 Z' fill='#e8a7a0'/>`
        + `<path d='M50,51 L50,54 M50,54 C48,57 44.5,57 43.5,54.5 M50,54 C52,57 55.5,57 56.5,54.5' fill='none' stroke='#7a6a58' stroke-width='1.6' stroke-linecap='round'/>`
        + `<rect x='46.6' y='54.6' width='3.2' height='4.2' rx='.8' fill='#fff' stroke='#7a6a58' stroke-width='1'/>`
        + `<rect x='50.2' y='54.6' width='3.2' height='4.2' rx='.8' fill='#fff' stroke='#7a6a58' stroke-width='1'/>`
        + `<g stroke='#a39380' stroke-width='1.1' stroke-linecap='round'><line x1='30' y1='49' x2='14' y2='46'/><line x1='30' y1='53' x2='15' y2='55'/>`
        + `<line x1='70' y1='49' x2='86' y2='46'/><line x1='70' y1='53' x2='85' y2='55'/></g>`,
    body: `<path d='M30,108 C27,84 37,66 50,66 C63,66 73,84 70,108 Z' ${BF}/>`
        + `<ellipse cx='50' cy='94' rx='12.5' ry='13' fill='#fbf7f0'/>`
        + `<ellipse cx='36' cy='107' rx='9' ry='5' ${BF}/><ellipse cx='64' cy='107' rx='9' ry='5' ${BF}/>`,
    tail: `<circle cx='73' cy='96' r='8' fill='#fbf7f0' stroke='#7a6a58' stroke-width='1.8'/>`
        + `<path d='M69,93 C71,91 74,91 76,93' fill='none' stroke='#cbbca8' stroke-width='1.4' stroke-linecap='round'/>`,
  };
  const paw = (x, y, r = 4.8) => `<ellipse cx='${x}' cy='${y}' rx='${r}' ry='${(r * 0.9).toFixed(1)}' ${BF}/>`;
  // an outlined arm: a dark stroke with the fur colour drawn over it
  const arm = (d) => `<path d='${d}' fill='none' stroke='#7a6a58' stroke-width='9.5' stroke-linecap='round'/>`
    + `<path d='${d}' fill='none' stroke='#efe4d4' stroke-width='6' stroke-linecap='round'/>`;
  const BUNNY_VB = '0 -34 100 146';
  // the other arm, resting: a little paw on the tummy
  const BUNNY_REST = arm('M35,81 C32,85 33,89 37,91') + paw(39, 91);
  const BUNNY_POSE = {
    point: { vb: BUNNY_VB, svg: BUNNY.tail + BUNNY.body + BUNNY_REST + arm('M66,82 C71,79 74,75 75,71') + paw(76, 68) + BUNNY.head },
    wave: { vb: BUNNY_VB, svg: BUNNY.tail + BUNNY.body + BUNNY_REST + arm('M66,82 C72,81 76,77 78,72') + paw(79, 68)
      + `<g stroke='#a39380' stroke-width='1.8' fill='none' stroke-linecap='round'><path d='M86,65 L90,62'/><path d='M86,70 L91,70'/></g>` + BUNNY.head },
    shrug: { vb: BUNNY_VB, svg: BUNNY.tail + BUNNY.body + arm('M34,82 C29,81 26,78 25,74') + paw(24, 71)
      + arm('M66,82 C71,81 74,78 75,74') + paw(76, 71) + BUNNY.head },
    hold: { vb: BUNNY_VB, svg: BUNNY.tail + BUNNY.body
      + `<rect x='28' y='76' width='44' height='15' rx='4' fill='#fbf7f0' stroke='#7a6a58' stroke-width='1.8'/>`
      + `<path d='M35,81 L62,81 M35,86 L55,86' stroke='#cbbca8' stroke-width='1.4' stroke-linecap='round'/>`
      + paw(29, 84) + paw(71, 84) + BUNNY.head },
    peek: { vb: '0 -34 100 118', svg: BUNNY.head + paw(32, 72) + paw(68, 72)
      + `<path d='M6,78 L94,78' stroke='#7a6a58' stroke-width='2.6' stroke-linecap='round'/>` },
  };
  // Turtle: a goofy, cute one. Big round head, sleepy half-lidded eyes that
  // don't quite look the same way, a wide grin; a shell behind a creamy belly
  // plate, stubby legs. Same soft style as the kitten and bunny.
  const TO = `stroke='#4f6b3a' stroke-width='2' stroke-linejoin='round'`;
  const TURTLE = {
    shell: `<ellipse cx='50' cy='84' rx='31' ry='26' fill='#7a9a52' ${TO}/>`
        + `<g fill='#5f7d3e'><path d='M22,78 l5,-4 l5,4 l-1,6 l-8,0 Z'/><path d='M68,74 l5,-4 l5,4 l1,6 l-8,1 Z'/>`
        + `<path d='M21,94 l6,-3 l4,5 l-3,5 l-6,-2 Z'/><path d='M73,91 l6,-2 l3,6 l-5,4 l-5,-3 Z'/></g>`,
    feet: `<ellipse cx='37' cy='107' rx='8.5' ry='5' fill='#a7d48f' ${TO}/><ellipse cx='63' cy='107' rx='8.5' ry='5' fill='#a7d48f' ${TO}/>`
        + `<path d='M32,108 l0,2 M36,109 l0,2 M58,109 l0,2 M62,109 l0,2' stroke='#4f6b3a' stroke-width='1.2' stroke-linecap='round'/>`,
    belly: `<ellipse cx='50' cy='86' rx='20' ry='21' fill='#f3e6a6' ${TO}/>`
        + `<path d='M32,80 Q50,84 68,80 M31,92 Q50,96 69,92 M50,66 L50,106' fill='none' stroke='#cdbb72' stroke-width='1.4' stroke-linecap='round'/>`,
    head: `<ellipse cx='50' cy='41' rx='27' ry='24' fill='#a7d48f' ${TO}/>`
        + `<ellipse cx='30' cy='51' rx='5' ry='3.2' fill='#f4b8b0' opacity='.75'/><ellipse cx='70' cy='51' rx='5' ry='3.2' fill='#f4b8b0' opacity='.75'/>`
        // big eyes, half-lidded, pupils a little off from each other
        + `<circle cx='38.5' cy='38' r='8.2' fill='#fff' ${TO}/><circle cx='61.5' cy='38' r='8.2' fill='#fff' ${TO}/>`
        + `<circle cx='39.8' cy='40.6' r='3.6' fill='#2f2b28'/><circle cx='63.4' cy='39.6' r='3.6' fill='#2f2b28'/>`
        + `<circle cx='41' cy='39.4' r='1.2' fill='#fff'/><circle cx='64.6' cy='38.4' r='1.2' fill='#fff'/>`
        + `<path d='M30.3,37 A8.2,8.2 0 0 1 46.7,37 Z' fill='#93c27a' ${TO}/><path d='M53.3,36 A8.2,8.2 0 0 1 69.7,36 Z' fill='#93c27a' ${TO}/>`
        + `<circle cx='47' cy='47' r='.9' fill='#4f6b3a'/><circle cx='53' cy='47' r='.9' fill='#4f6b3a'/>`
        // a wide, goofy grin with the tip of a tongue
        + `<path d='M36,52 Q50,64 64,52' fill='#fff' ${TO}/>`
        + `<path d='M47,58.6 Q51,62.4 55,58' fill='#f08f8f' stroke='#4f6b3a' stroke-width='1.2'/>`,
  };
  const tArm = (d) => `<path d='${d}' fill='none' stroke='#4f6b3a' stroke-width='10.5' stroke-linecap='round'/>`
    + `<path d='${d}' fill='none' stroke='#a7d48f' stroke-width='7' stroke-linecap='round'/>`;
  const tHand = (x, y) => `<circle cx='${x}' cy='${y}' r='5' fill='#a7d48f' ${TO}/>`;
  const TURTLE_BASE = TURTLE.shell + TURTLE.feet + TURTLE.belly;
  const TURTLE_REST = tArm('M31,74 C28,82 28,92 31,99') + tHand(32, 101);   // the other arm hangs down, hand by the foot
  const TURTLE_POSE = {
    point: TURTLE_BASE + TURTLE_REST + tArm('M69,74 C76,70 80,63 81,57') + tHand(82, 53) + TURTLE.head,
    wave: TURTLE_BASE + TURTLE_REST + tArm('M69,74 C77,73 83,67 85,60') + tHand(86, 56)
      + `<g stroke='#7a9a52' stroke-width='1.8' fill='none' stroke-linecap='round'><path d='M93,52 L97,49'/><path d='M93,59 L98,60'/></g>` + TURTLE.head,
    shrug: TURTLE_BASE + tArm('M31,74 C24,72 19,67 17,61') + tHand(16, 57) + tArm('M69,74 C76,72 81,67 83,61') + tHand(84, 57) + TURTLE.head,
    hold: TURTLE_BASE + `<rect x='30' y='76' width='40' height='15' rx='4' fill='#fbf7ea' ${TO}/>`
      + `<path d='M36,81 L62,81 M36,86 L56,86' stroke='#cdbb72' stroke-width='1.4' stroke-linecap='round'/>`
      + tHand(30, 84) + tHand(70, 84) + TURTLE.head,
    peek: { vb: '0 0 100 84', svg: TURTLE.head + tHand(30, 70) + tHand(70, 70)
      + `<path d='M6,76 L94,76' stroke='#4f6b3a' stroke-width='2.6' stroke-linecap='round'/>` },
  };
  const GUIDE_ART = { kitten: () => KITTEN_POSE, doodle: () => DOODLE_POSE, bunny: () => BUNNY_POSE, turtle: () => TURTLE_POSE };

  function guideArt(pose) {
    const set = (GUIDE_ART[GUIDE] || GUIDE_ART.kitten)();
    const p = set[pose] || set.point;
    const { vb, svg } = typeof p === 'string' ? { vb: '0 0 100 112', svg: p } : p;
    return `<svg viewBox='${vb}' xmlns='http://www.w3.org/2000/svg'>${svg}</svg>`;
  }

  function aside(a) {
    if (!GUIDE || GUIDE === 'none') return '';
    return `<div class="aside g-${esc(GUIDE)}${a.easy ? ' easy' : ''}"${a.part ? ` data-part="${a.part}"` : ''}><div class="guide">${guideArt(a.pose)}</div>`
      + (a.easy
        // emojis for the child; underneath, what they mean, for a grown-up to read aloud
        ? `<div class="bwrap"><div class="bubble"><p>${String(a.text || '').split(/\s+/).filter(Boolean).map((e) => `<span>${esc(e)}</span>`).join('')}</p></div>`
          + (a.say ? `<p class="say">${esc(fillName(a.say))}</p>` : '') + `</div></div>`
        : `<div class="bubble"><p>${esc(fillName(a.text))}</p></div></div>`);
  }

  function figure(f, i = 0) {
    return `<figure class="fig" data-part="fig${i}">${f.svg || ''}`
      + (f.caption ? `<figcaption>${esc(fillName(f.caption))}</figcaption>` : '') + `</figure>`;
  }

  // A real picture from Wikimedia Commons, kept on the server, with its credit.
  function photo(f, i = 0) {
    return `<figure class="fig photo" data-part="photo${i}"><img src="/api/uploads/${esc(f.src)}" alt="">`
      + `<figcaption>${f.caption ? esc(fillName(f.caption)) : ''}`
      + (f.credit ? `<span class="credit">${esc(f.credit)}</span>` : '') + `</figcaption></figure>`;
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

  // Which step a learning section belongs to: the step as the checklist words
  // it, quoted under the section title. Long requirement text is cut short —
  // the whole of it is on the sheet.
  const TASK_QUOTE_MAX = 220;
  function taskQuote(r) {
    if (!r) return '';
    const short = String(r.short_text || '').trim();
    let text = String(r.text || '').replace(/\s+/g, ' ').trim();
    if (text === short) text = '';
    if (text.length > TASK_QUOTE_MAX) text = text.slice(0, TASK_QUOTE_MAX).replace(/\s+\S*$/, '') + '…';
    if (!short && !text) return '';
    return `<blockquote class="teach-task">${short ? `<b>${esc(short)}</b>` : ''}`
      + `${text ? `<span>${esc(text)}</span>` : ''}</blockquote>`;
  }

  function teachBody(e, hue, row, bk = null) {
    // data-part names each piece, so a parent can comment on it in the viewer.
    const asides = (e.asides || []).map((a, i) => ({ ...a, part: `aside${i}` }));
    const paras  = e.body || [];
    const at = (i) => asides.filter((a) => (a.after ?? -1) === i).map(aside).join('');
    const body  = at(-1) + paras.map((t, i) => `<p data-part="p${i}">${esc(fillName(t))}</p>` + at(i)).join('');
    const tail  = asides.filter((a) => (a.after ?? -1) >= paras.length).map(aside).join('');
    const figs  = (e.photos || []).map(photo).join('') + (e.figures || []).map(figure).join('');
    const lists = (e.lists || []).map((l, li) =>
      `<div class="tlist">` + (l.head ? `<h4 data-part="l${li}">${esc(l.head)}</h4>` : '')
      + `<ul>${(l.items || []).map((i, ii) =>
          `<li data-part="l${li}i${ii}">${i.name ? `<b>${esc(fillName(i.name))}</b>${i.note ? ' — ' : ''}` : ''}`
          + `${i.note ? esc(fillName(i.note)) : ''}</li>`).join('')}</ul></div>`).join('');
    const srcs  = e.sources?.length ? `<p class="srcs">Checked against Wikipedia: ${e.sources.map(esc).join(' · ')}</p>` : '';
    const ref   = e.ref ? ` data-ref="${esc(e.ref)}"` : '';
    const sk    = e.sketch ? sketchBoxes(e.sketch) : '';
    const stamp = e.checked
      ? `<p class="stamp">Checked ${esc(e.checked)}. Days, prices and opening times change —`
        + ` look it up or call before you drive out.</p>`
      : '';
    // In a booklet the section opens with its step (see bookletFor) and ends with a question.
    if (bk) {
      return `<article class="teach bk-step${STEP_PAGES ? ' newpage' : ''}" id="${bk.id}"${ref} style="--ink:${hue.ink};--wash:${hue.wash}">`
        + bk.head + body + figs + lists + sk + tail + stamp + srcs + bk.check + `</article>`;
    }
    return `<article class="teach"${ref} style="--ink:${hue.ink};--wash:${hue.wash}">`
      + `<p class="teach-eyebrow">${esc(e.eyebrow || 'Learn about it')}</p>`
      + `<h3 class="teach-h" data-part="title">${esc(fillName(e.title))}</h3>` + taskQuote(row)
      + body + figs + lists + sk + tail + stamp + srcs + `</article>`;
  }

  const fromFileCache = (b, r, kind, i) => {
    const k = kind === 'req' ? `req:${b.id}:${r.level}:${r.sort_order ?? i}` : `opt:${b.id}:${r.req_number}`;
    return (VOICE && teach.get(`${k}@${VOICE}`)) || teach.get(k);
  };
  const lookupTeach = data.teachLookup || fromFileCache;
  function teachPages(b, lvl, must, pool, hue, src, cat) {
    if (!data.teachLookup && !teach.size) return '';
    const found = [
      ...must.map((r, i) => ({ e: lookupTeach(b, r, 'req', i), r })),
      ...pool.map((r, i) => ({ e: lookupTeach(b, r, 'opt', i), r })),
    ].filter(({ e }) => e && e.kind !== 'none');
    if (!found.length) return '';
    const art = src ? `<img class="art" src="${esc(src)}" alt="">` : `<div class="art fallback">${esc(b.emoji || '★')}</div>`;
    return `<article class="teach-div" style="--ink:${hue.ink};--ring:${ringOf(lvl)}">`
      + `<div class="teach-top"><div><p class="teach-kicker">${esc(cat || b.name)} · ${esc(lvl.label)}</p>`
      + `<h3>${esc(b.name)}</h3>`
      + `<p class="teach-sub">Learning pages${FOR ? ' · ' + esc(FOR) : ''}</p></div>${art}</div>`
      + `<p class="teach-lede">${esc(TEACH_LEDE)}</p></article>`
      + found.map(({ e, r }) => teachBody(e, hue, r)).join('');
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
  // The badge that earned a step: small, with its name.
  const earnedChip = (x) => `<span class="earned">${thumb(x)}<span class="en">${esc(x.name)}</span></span>`;
  const tile = (x, label, done = false) =>
    `<div class="aw-tile">${thumb(x).replace('class="thumb', 'class="thumb big')}`
    + `<p class="tn">${esc(label)}</p><p class="tl"><span class="box${done ? ' done' : ''}"></span>earned<i></i></p></div>`;

  // Which of an award's printed items the person has done in the app. Each
  // printed item takes the first unused step of theirs with the same words,
  // else the same badge, else the same Area (an award can ask for two badges
  // from one Area, so each step is used once).
  const sameText = (a, b2) => String(a || '').toLowerCase().replace(/[^a-z0-9]+/g, '') === String(b2 || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  function awardDone(b) {
    const mine = (PACKS && PACKS.get(b.id)?.awardSteps) || [];
    const used = new Set();
    const take = (test) => { const i = mine.findIndex((m, j) => !used.has(j) && test(m)); if (i < 0) return null; used.add(i); return mine[i]; };
    return (st) => take((m) => sameText(m.name, st.text))
        || (st.badge && take((m) => m.badgeId === st.badge.id))
        || (st.area && take((m) => m.area === st.area)) || null;
  }

  function awardBody(b, lvl) {
    const { steps, cfg } = awardSteps(b, lvl.key);
    const isDone = awardDone(b);
    for (const st of steps) { const hit = isDone(st); st.done = !!hit?.done; st.earned = st.done ? hit.earned : null; }
    const box = (st) => `<span class="box${st.done ? ' done' : ''}"></span>`;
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
            `<li>${box(st)}${st.kind === 'badge' ? thumb(st.badge) : ''}`
            + `<span class="t">${esc(st.text)}</span>${st.kind === 'area' ? (st.earned ? earnedChip(st.earned) : '<i class="fill"></i>') : ''}</li>`).join('') + `</ul>`;
        }).join('');
      }
      case 'specific_badges':
        return h(`Earn all ${steps.length}, each at ${lvl.label}`)
          + `<div class="aw-tiles">${steps.map((st) => tile(st.badge, st.label, st.done)).join('')}</div>`;
      case 'area_coverage':
        return h(`One badge from every Area, all at ${lvl.label}`)
          + `<div class="aw-areas">` + steps.map((st) => {
            const hue = CATEGORY_HUE[st.area] || { ink: '#78716c' };
            return `<div class="aw-area">${box(st)}<span class="chip" style="background:${hue.ink}"></span>`
              + `<b>${esc(st.text)}</b>${st.earned ? earnedChip(st.earned) : '<span class="lab">badge</span><i></i>'}</div>`;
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

  // ── a badge with learning pages, as a booklet ──────────────────────────────
  // The sheet becomes the cover: the badge, the sign-off, then every step as a
  // contents list — tick box, step number and type, title, the page its
  // learning section starts on, and room for a date and initials. Each
  // learning section then opens with its step and ends with a question. The
  // page numbers are filled in by the report page once the text is laid out
  // (client/src/utils/paginateSheets.js), which also adds a running head and a
  // numbered tab on the outer edge.
  const STEP_TYPES = {
    learn:  { label: 'Learn',  hint: 'read & find out', c: '#1d4ed8', bg: '#eff6ff',
      svg: '<path d="M8 4.2C6.3 3 4.2 2.8 2 3.4v9.2c2.2-.6 4.3-.4 6 .8 1.7-1.2 3.8-1.4 6-.8V3.4c-2.2-.6-4.3-.4-6 .8zM8 4.2v9.2"/>' },
    action: { label: 'Action', hint: 'hands-on', c: '#b45309', bg: '#fffbeb',
      svg: '<path d="M10.6 2.1a3.4 3.4 0 0 0-4 4.5L2.4 10.8a1.35 1.35 0 0 0 1.9 1.9l4.2-4.2a3.4 3.4 0 0 0 4.5-4l-2.1 2.1-1.9-.5-.5-1.9z"/>' },
    visit:  { label: 'Visit',  hint: 'get out there', c: '#be123c', bg: '#fff1f2',
      svg: '<path d="M8 14.2s4.6-4.2 4.6-7.6a4.6 4.6 0 0 0-9.2 0c0 3.4 4.6 7.6 4.6 7.6z"/><circle cx="8" cy="6.5" r="1.7"/>' },
    share:  { label: 'Share',  hint: 'with people', c: '#6d28d9', bg: '#f5f3ff',
      svg: '<path d="M2 3h8.5v5.6H5.2L2 11z M12.4 5.6H14v6.6l-2.4-2H7.4V9.8"/>' },
    earn:   { label: 'Earn',   hint: 'another badge', c: '#0f766e', bg: '#f0fdfa',
      svg: '<circle cx="8" cy="6" r="3.8"/><path d="M5.7 9.1 4.6 14.3 8 12.6l3.4 1.7-1.1-5.2"/>' },
  };
  // The library's finer classification (scripts/classifyBadgeSteps.js) folded into four.
  const TYPE_OF_MODE = { know: 'learn', media: 'learn', make: 'action', do: 'action', go: 'visit', social: 'share' };
  // "Earn the X badge first" is bookkeeping, not an activity, but it is a step
  // to tick off, so it gets a pill of its own.
  const typeOf = (r) => (r && r.ai_mode === 'meta' && /\bearn\b/i.test(r.text || '') ? 'earn' : TYPE_OF_MODE[r && r.ai_mode] || null);
  const shortDate = (d) => {
    const t = d ? new Date(String(d).replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(d) ? '' : 'Z')) : null;
    return t && !isNaN(t) ? t.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
  };
  const typeColours = (t) => (MONO || !t ? { c: '#57534e', bg: '#f5f5f4' } : STEP_TYPES[t]);
  const stepPill = (t, n) => {
    const { c, bg } = typeColours(t);
    return `<span class="ip${t ? '' : ' plain'}" style="--pc:${c};--pb:${bg}">${n ? `<span class="pn">${n}</span>` : ''}`
      + (t ? `<svg viewBox="0 0 16 16" aria-label="${STEP_TYPES[t].label}">${STEP_TYPES[t].svg}</svg>` : '') + `</span>`;
  };
  // The name a step goes by: its short title, or its own words when it has none.
  const stepTitle = (r) => {
    const short = String(r.short_text || '').trim();
    const first = short || (stepTextBlocks(String(r.text || '')).find((x) => x.type === 'p')?.text || String(r.text || ''));
    return first.replace(/\s+/g, ' ').trim().replace(/[.。]$/, '');
  };
  const sameWords = (a, b) => String(a).toLowerCase().replace(/[^a-z0-9]+/g, '') === String(b).toLowerCase().replace(/[^a-z0-9]+/g, '');

  // What a step asks the learner to keep track of, printed after its question:
  //   a bulleted step  → each item with a box to tick
  //   a counted step   → that many numbered lines ("at least three different
  //                      countries"), each with a box
  // A count of time, distance or amount ("30 minutes", "500 yards") is not a
  // list of things to fill in, and more than ten is too many lines.
  const COUNT_WORDS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const COUNT_RE = /\b(?:at least|choose|pick|select|name|list|identify|try|visit|make|read|learn(?: about)?|find|write|draw|collect|interview|cook|plant|play|complete|do|taste|bake|build|create|compare|memori[sz]e)\s+(?:at least\s+)?(\d+|two|three|four|five|six|seven|eight|nine|ten)\b((?:\s+[A-Za-z’'-]+){0,4})/i;
  const NOT_THINGS = /^(minutes?|hours?|days?|weeks?|months?|years?|times?|yards?|feet|foot|miles?|inch(?:es)?|seconds?|pounds?|cups?|percent|degrees?|meters?|metres?|kilometers?|laps?|nights?|games?|rounds?)$/i;
  const STOP = /^(and|or|that|which|who|from|for|in|on|to|with|by|at|as|such|like|you|your|each|per|e\.g|they|we|it|there|are|is|was|were|will|can|used|using|made|found)$/i;
  function trackFor(text) {
    const blocks = stepTextBlocks(String(text || ''));
    // A list that follows "examples might include" or "such as" is suggestions, not things to tick.
    const at = blocks.findIndex((x) => x.type === 'ul');
    const lead = at > 0 ? blocks.slice(0, at).map((x) => x.text || '').join(' ') : '';
    const list = at >= 0 && !/\bexamples?\b|such as|might include|e\.g\./i.test(lead.slice(-160)) ? blocks[at] : null;
    const m = COUNT_RE.exec(String(text || '').replace(/\s+/g, ' '));
    let n = 0, phrase = '';
    if (m) {
      n = COUNT_WORDS[m[1].toLowerCase()] ?? Number(m[1]);
      const words = m[2].trim().split(/\s+/).filter(Boolean);
      const kept = [];
      for (const w of words) {
        const bare = w.replace(/[.,;:!?)]+$/, '');
        if (STOP.test(bare) && kept.length) break;
        kept.push(bare);
        if (bare !== w) break;                                 // the sentence went on past punctuation
      }
      if (/^of$/i.test(kept[0] || '')) kept.splice(0, kept.length, 'of', 'the', 'following');
      if (!kept.length || NOT_THINGS.test(kept[kept.length - 1]) || NOT_THINGS.test(kept[0])) n = 0;
      phrase = `${/at least/i.test(m[0]) ? 'at least ' : ''}${m[1]} ${kept.join(' ')}`.trim();
    }
    if (list && list.items.length && !(n > list.items.length)) {
      return { head: n >= 2 && n <= list.items.length ? `Tick ${/at least/i.test(m[0]) ? 'at least ' : ''}${m[1]}` : 'Tick each one', items: list.items };
    }
    if (n >= 2 && n <= 10) return { head: phrase, lines: n };
    return null;
  }
  const trackBox = (t) => !t ? '' : `<aside class="bk-track"><p class="h">Keep track · <span>${esc(t.head)}</span></p>`
    + (t.items
      ? `<ul>${t.items.map((i) => `<li><span class="box"></span><span>${esc(i)}</span></li>`).join('')}</ul>`
      : `<ol>${Array.from({ length: t.lines }, (_, i) => `<li><span class="box"></span><span class="n">${i + 1}</span><i></i></li>`).join('')}</ol>`)
    + `</aside>`;

  function bookletFor(b, lvl, { must, pool, hue, src, cat, notice, poolHead }) {
    const steps = [
      ...must.map((r, i) => ({ r, group: 'Everyone does this', e: lookupTeach(b, r, 'req', i) })),
      ...pool.map((r, i) => ({ r, group: FOR ? `${FOR} chose this` : 'You chose this', e: lookupTeach(b, r, 'opt', i) })),
    ].map((s, i) => ({ ...s, n: i + 1, type: typeOf(s.r), title: stepTitle(s.r), id: `st-${b.id}-${i + 1}`,
      // a step already done is not printed again: it stays in the contents, marked done
      teach: !s.r.done && !!(s.e && s.e.kind !== 'none') }));
    const used = [...new Set(steps.map((s) => s.type).filter(Boolean))];
    const legend = used.length
      ? `<div class="bk-legend">${Object.keys(STEP_TYPES).filter((k) => used.includes(k)).map((k) =>
        `<span class="it">${stepPill(k)}<span><b style="color:${typeColours(k).c}">${STEP_TYPES[k].label}</b>`
        + `<small>${STEP_TYPES[k].hint}</small></span></span>`).join('')}</div>`
      : '';
    // Rows, not a table: a long list has to break across pages, and not every
    // browser will split a table between the columns the report page lays out.
    const row = (s) => `<div class="tr"><div class="row"><div class="lead"><span class="box${s.r.done ? ' done' : ''}"></span>${stepPill(s.type, s.n)}`
      + `<span class="st">${esc(s.title)}</span></div></div>`
      + (s.r.done
        ? `<span class="doneinfo"><b>✓ Completed${shortDate(s.r.doneAt) ? ' ' + esc(shortDate(s.r.doneAt)) : ''}</b><span>not printed</span></span></div>`
        : `<span class="pg"${s.teach ? ` data-goto="${s.id}"` : ''}>${s.teach ? '' : '–'}</span>`
          + `<span class="gap wide"></span><span class="d"></span><span class="gap"></span><span class="i"></span></div>`);
    const head = (t) => `<h3 class="req-h grp">${t}</h3>`;
    const nMust = must.length;
    const cover = `<article class="sheet bk-cover" data-steps="${steps.length}" style="--ink:${hue.ink};--wash:${hue.wash};--ring:${ringOf(lvl)}">`
      + `<div class="sheet-head">`
      + (src ? `<img class="art" src="${esc(src)}" alt="">` : `<div class="art fallback">${esc(b.emoji || '★')}</div>`)
      + `<div><p class="eyebrow">${esc(cat)} · ${esc(lvl.label)}${FOR ? ' · ' + esc(FOR) : ''}</p>`
      + `<h2 class="name">${esc(b.name)}</h2><p class="desc">${esc(b.description || '')}</p>${notice}</div></div>`
      + `<p class="sign">Earned on <span class="rule"></span> Approved by <span class="rule"></span></p>`
      + legend
      + `<div class="bk-toc"><div class="th"><span class="c-step">Step</span><span class="pg">Page</span><span class="gap wide"></span>`
      + `<span class="d">Date</span><span class="gap"></span><span class="i">Initials</span></div>`
      + (nMust ? head('Everyone does this') + steps.slice(0, nMust).map(row).join('') : '')
      + (steps.length > nMust ? head(poolHead) + steps.slice(nMust).map(row).join('') : '')
      + `</div></article>`;

    const sections = steps.filter((s) => s.teach).map((s) => {
      const t = s.type ? STEP_TYPES[s.type] : null;
      const text = String(s.r.text || '').trim();
      // the step's own words under its title; a bulleted section prints as a list (as on a sheet)
      const full = sameWords(text, s.title) ? '' : `<div class="full">${stepTextBlocks(text).map((x) => (x.type === 'ul'
        ? `<ul>${x.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`
        : `<p>${esc(x.text)}</p>`)).join('')}</div>`;
      const headHtml = `<header class="bk-sec" data-step-head="${s.n}" data-short="${esc(s.title)}" data-colour="${typeColours(s.type).c}">`
        + `<div class="eb" style="--pc:${typeColours(s.type).c}">${stepPill(s.type, s.n)}`
        + (t ? `<span class="ty">${t.label}</span><span>· ${esc(s.group)}</span>` : `<span>${esc(s.group)}</span>`)
        + `<span class="rule"></span></div>`
        + `<h3 data-part="title">${esc(fillName(s.e.title))}</h3>`
        + `<div class="bk-task"><span class="box${s.r.done ? ' done' : ''}"></span><div><b>${esc(s.title)}</b>${full}</div></div></header>`;
      const check = s.e.check
        ? `<aside class="bk-check" data-part="check"><p class="h"><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.2"/>`
          + `<path d="M6.2 6.2a1.9 1.9 0 1 1 2.6 1.8c-.5.2-.8.6-.8 1.1v.5M8 11.6v.1"/></svg>Check yourself</p>`
          + `<p class="q">${esc(fillName(s.e.check))}</p><i></i><i></i><i></i></aside>`
        : '';
      return teachBody(s.e, hue, s.r, { id: s.id, head: headHtml, check: check + trackBox(trackFor(s.r.text)) });
    });
    return cover + sections.join('');
  }

  // A folded badge booklet opens with a cover: the badge large, its name, and
  // whose it is. Page 1 is on the outermost sheet, which prints first, so a
  // sheet of card on top of the paper becomes the cover.
  function frontCover(b, lvl, hue, src, cat) {
    return `<article class="bk-front" style="--ink:${hue.ink};--wash:${hue.wash};--ring:${ringOf(lvl)}">`
      + `<p class="eyebrow">${esc(cat)}</p>`
      + (src ? `<img class="art" src="${esc(src)}" alt="">` : `<div class="art fallback">${esc(b.emoji || '★')}</div>`)
      + `<h1 class="name">${esc(b.name)}</h1>`
      + `<p class="lvl">${esc(lvl.label)}</p>`
      + (data.logo ? `<img class="cu-logo" src="${esc(data.logo)}" alt="Curiosity Untamed">` : '')
      + (FOR ? `<p class="who"><span class="av" style="background:${AVATAR_BG}">`
          + `${AVATAR ? esc(AVATAR) : esc(FOR.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase())}</span>`
          + `<span class="nm">${esc(FOR)}</span></p>` : '')
      + `</article>`;
  }

  function awardsCover(n) {
    const hue = hueOf('Awards');
    const initials = String(FOR || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
    return `<article class="bk-front award aw-front" style="--ink:${hue.ink};--wash:${hue.wash}">`
      + `<p class="eyebrow">Awards</p>`
      + `<div class="avatar-big" style="background:${AVATAR_BG}">${AVATAR ? esc(AVATAR) : `<span class="ini">${esc(initials)}</span>`}</div>`
      + `<h1 class="name">${FOR ? `${esc(FOR)}’s Awards` : 'Awards'}</h1>`
      + `<p class="lvl">${n} award${n === 1 ? '' : 's'}</p>`
      + (data.logo ? `<img class="cu-logo" src="${esc(data.logo)}" alt="Curiosity Untamed">` : '')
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
      const poolHead = picked
        ? `The ${pool.length} ${FOR ? esc(FOR) + ' chose' : 'you chose'}`
        : (pick ? `Then pick ${pick} of these` : 'Then choose from these');
      // With learning pages, the badge prints as a booklet: contents first, then the learning.
      const hasTeaching = (data.teachLookup || teach.size)
        && [...must.map((r, i) => lookupTeach(b, r, 'req', i)), ...pool.map((r, i) => lookupTeach(b, r, 'opt', i))]
          .some((e) => e && e.kind !== 'none');
      const front = FOLD_PACK ? frontCover(b, lvl, hue, src, cat) : '';
      if (hasTeaching) return front + bookletFor(b, lvl, { must, pool, hue, src, cat, notice, poolHead });
      return front + `<article class="sheet" style="--ink:${hue.ink};--wash:${hue.wash};--ring:${ringOf(lvl)}">` +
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
      teachPages(b, lvl, must, pool, hue, src, cat);
    });

    // Folded, the awards make one booklet of their own: it opens with a cover
    // like a badge's, the person's avatar large where the badge would be.
    if (FOLD_PACK) {
      const first = badges.findIndex((b) => b.is_award);
      if (first >= 0) blocks.splice(first, 0, awardsCover(badges.filter((b) => b.is_award).length));
    }

    // Worksheets flow: a badge block keeps itself whole and starts a fresh page,
    // so the real page count comes out of the PDF rather than a slot count.
    // There is no cover or running title — each sheet opens with its badge: the
    // art, the eyebrow (area · level · who) and the name. A badge that is short
    // of optionals says so in its own header.
    pages.push(
      `<section class="page recto flow${TWO_UP ? ' twoup' : ''}" data-page-w="${SHEET.w}" data-page-h="${SHEET.h}"`
      + ` data-margin-x="${MARGIN_X}" data-margin-y="${MARGIN_Y}" data-bind="${BIND}"${TWO_UP ? ' data-two-up="1"' : ''}`
      + `${FOLD_PACK ? ' data-fold="1"' : ''}>`
      + `<div class="body">${blocks.join('')}</div></section>`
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
  .bubble { border-width: 0.6mm; border-radius: 4mm; min-height: 14mm; }
  .bubble::before { left: -2.9mm; border-width: 2.9mm; border-left: 0; top: min(6mm, calc(50% - 2.9mm)); }
  .bubble::after { left: -2mm; border-width: 2.2mm; border-left: 0; top: min(6.7mm, calc(50% - 2.2mm)); }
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
  @page { size: ${PRINT.w}mm ${PRINT.h}mm; margin: ${MODE === 'worksheet' ? FLOW_MARGIN : '0'}; }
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
  .area-cover { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; }
  .area-cover .logo { width: 62%; margin: 2mm 0 0; flex: none; }
  .area-cover .pic { flex: 1; min-height: 0; max-width: 100%; object-fit: contain; }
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
  .page.flow { width: ${(SHEET.w - MARGIN_X - BIND).toFixed(1)}mm; height: auto; min-height: 0; display: block; padding: 0; }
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
  /* the badge that earned a step, in place of the line to write it on */
  .earned { display: inline-flex; align-items: center; gap: 1.4mm; flex: 1; min-width: 0; margin-left: 1mm; }
  .earned .thumb { width: 5.6mm; height: 5.6mm; margin: 0; }
  .earned .thumb.ph { font-size: 7pt; }
  .earned .en { font-family: ui-sans-serif, system-ui, sans-serif; font-size: 7.2pt; font-weight: 600; color: #44403c;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .aw-list li .earned { flex: none; margin-left: 2mm; }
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
    letter-spacing: .12em; text-transform: uppercase; color: var(--ink, #a8a29e); margin: 0 0 2mm;
  }
  .teach-div h3 { margin: 0 0 1.6mm; font-size: 20pt; font-weight: 600; line-height: 1.12; }
  .teach-sub {
    font-family: ui-sans-serif, system-ui, sans-serif; font-size: 9.4pt; font-weight: 600;
    color: #78716c; margin: 0 0 3.8mm;
  }
  /* the badge again, small, so a loose learning page says what it belongs to */
  .teach-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 4mm; }
  .teach-div .art {
    width: 17mm; height: 17mm; margin: 0; float: none; flex: none; box-sizing: border-box;
    border: 1.2mm solid var(--ring, #d6d3d1); padding: 0.8mm; background: #fff;
  }
  .teach-lede { font-size: 9.6pt; line-height: 1.5; color: #57534e; margin: 0; }
  .teach { margin-bottom: 6.5mm; }
  .teach-eyebrow {
    font-family: ui-sans-serif, system-ui, sans-serif; font-size: 6.8pt; font-weight: 700;
    letter-spacing: .12em; text-transform: uppercase; color: var(--ink); margin: 0 0 1.6mm;
    break-after: avoid;
  }
  .teach-h { margin: 0 0 3mm; font-size: 13.5pt; font-weight: 600; line-height: 1.15; break-after: avoid; }
  .teach p { margin: 0 0 2.8mm; font-size: 9pt; line-height: 1.5; }
  .teach-task {
    margin: 0 0 3.4mm; padding: .5mm 0 .5mm 3mm; border-left: 0.7mm solid var(--ink);
    font-family: ui-sans-serif, system-ui, sans-serif; font-size: 7.8pt; line-height: 1.4; color: #57534e;
    break-after: avoid; break-inside: avoid;
  }
  .teach-task b { display: block; font-weight: 700; color: #292524; }
  .teach-task span { display: block; font-style: italic; }

  /* ── a folded badge booklet's front cover ── */
  .bk-front {
    box-sizing: border-box; height: ${(SHEET.h - 2 * MARGIN_Y - 1).toFixed(1)}mm; display: flex; flex-direction: column;
    align-items: center; justify-content: center; text-align: center; padding: 0 4mm 8mm;
    break-after: page; page-break-after: always; break-inside: avoid;
  }
  .bk-front .eyebrow { margin: 0 0 7mm; font-family: ui-sans-serif, system-ui, sans-serif; font-size: 7.4pt; font-weight: 700;
    letter-spacing: .16em; text-transform: uppercase; color: var(--ink); }
  .bk-front .art {
    width: 62mm; height: 62mm; margin: 0 0 8mm; box-sizing: border-box; border-radius: 50%; object-fit: cover;
    border: 4.2mm solid var(--ring, #d6d3d1); padding: 2.9mm; background: #fff;
  }
  .bk-front .art.fallback { display: grid; place-items: center; font-size: 40pt; }
  .bk-front .name { margin: 0 0 3mm; font-size: 26pt; font-weight: 600; line-height: 1.08; color: #1c1917; }
  .bk-front .lvl { margin: 0 0 1.6mm; font-family: ui-sans-serif, system-ui, sans-serif; font-size: 9pt; font-weight: 700;
    letter-spacing: .12em; text-transform: uppercase; color: #57534e; }
  .bk-front .lvl { margin-bottom: 6mm; }
  .aw-front .avatar-big {
    width: 62mm; height: 62mm; margin: 0 0 8mm; box-sizing: border-box; border-radius: 50%;
    border: 4.2mm solid #e7e5e4; display: grid; place-items: center; color: #fff;
    font: 600 108pt/1 "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", ui-sans-serif, system-ui, sans-serif;
  }
  .aw-front .avatar-big .ini { font-size: 54pt; }
  .bk-front { position: relative; }
  .bk-front .cu-logo { position: absolute; left: 50%; bottom: 4mm; transform: translateX(-50%); width: 44mm; }
  .bk-front .who {
    display: inline-flex; align-items: center; gap: 2.6mm; margin: 0; padding: 1.4mm 5mm 1.4mm 1.4mm;
    border: 0.3mm solid #e7e5e4; border-radius: 20mm; background: #fff;
  }
  .bk-front .who .av {
    display: grid; place-items: center; width: 10mm; height: 10mm; border-radius: 50%; color: #fff;
    font: 600 15pt/1 "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", ui-sans-serif, system-ui, sans-serif;
  }
  .bk-front .who .nm { font: 600 13pt/1 ui-sans-serif, system-ui, sans-serif; color: #292524; }

  /* ── a badge as a booklet (with learning pages): the cover is the contents ── */
  .bk-cover .sheet-head { margin-bottom: 3mm; gap: 4mm; }
  .bk-cover .art { width: 25mm; height: 25mm; border-width: 1.7mm; padding: 1.2mm; }
  .bk-cover .desc { font-size: 8.2pt; line-height: 1.36; }
  .bk-cover .sign { margin-bottom: 3.4mm; }
  .bk-cover + .bk-step, .bk-step.newpage { break-before: page; page-break-before: always; }
  .ip {
    display: inline-flex; align-items: center; justify-content: space-between; flex: none; box-sizing: border-box;
    width: 11.4mm; height: 5mm; padding: 0 1.2mm 0 1.8mm; border-radius: 10mm; vertical-align: middle;
    border: 0.2mm solid color-mix(in srgb, var(--pc) 30%, white); background: var(--pb); color: var(--pc);
    font: 700 6.8pt/1 ui-sans-serif, system-ui, sans-serif;
  }
  .ip.plain { justify-content: center; padding: 0; }
  .ip:not(:has(.pn)) { width: 6.2mm; height: 6.2mm; justify-content: center; padding: 0; }
  .ip svg { width: 3.6mm; height: 3.6mm; flex: none; fill: none; stroke: currentColor; stroke-width: 1.6;
    stroke-linejoin: round; stroke-linecap: round; }
  .bk-legend { display: flex; justify-content: space-between; gap: 2mm; margin: 0 0 2.6mm; padding: 1.6mm 2.4mm;
    background: #fafaf9; border-radius: 1.4mm; }
  .bk-legend .it { display: flex; align-items: center; gap: 1.4mm; }
  .bk-legend b { display: block; font: 700 6.4pt/1.15 ui-sans-serif, system-ui, sans-serif; letter-spacing: .08em; text-transform: uppercase; }
  .bk-legend small { display: block; font: 400 6.2pt/1.15 ui-sans-serif, system-ui, sans-serif; color: #78716c; }
  .bk-toc { margin: 0 0 4mm; font-family: ui-sans-serif, system-ui, sans-serif; }
  .bk-toc .th { display: flex; padding: 0 0 1.4mm; break-after: avoid;
    font: 700 5.6pt/1 ui-sans-serif, system-ui, sans-serif; letter-spacing: .1em; text-transform: uppercase; color: #a8a29e; }
  .bk-toc .th .c-step { flex: 1; padding-left: 17.6mm; }
  .bk-toc .tr { display: flex; align-items: stretch; break-inside: avoid; }
  .bk-toc .tr > * { border-bottom: 0.2mm solid #eeebe7; }
  .bk-toc .row { flex: 1; min-width: 0; display: flex; align-items: center; padding: .95mm 0; }
  .bk-toc .lead { display: flex; align-items: flex-start; gap: 2mm; }
  .bk-toc .lead .box { margin: .6mm 0 0; }
  .bk-toc .lead .ip { margin-top: .05mm; }
  .bk-toc .st { padding-top: .5mm; font: 600 7.8pt/1.2 "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; color: #1c1917; }
  .bk-toc .pg { flex: none; width: 7mm; padding-left: 1mm; display: flex; align-items: center; justify-content: flex-end; }
  .bk-toc .tr .pg { font: 700 8pt/1 ui-sans-serif, system-ui, sans-serif; color: var(--ink); }
  .bk-toc .d { flex: none; width: 12mm; } .bk-toc .i { flex: none; width: 8mm; }
  .bk-toc .tr .d, .bk-toc .tr .i { border-bottom: 0.25mm solid #a8a29e; }
  .bk-toc .gap { flex: none; width: 1.6mm; } .bk-toc .gap.wide { width: 4.5mm; }
  /* in place of page, date and initials: the same width, to the right */
  .bk-toc .doneinfo { flex: none; width: 33.1mm; display: flex; flex-direction: column; justify-content: center; align-items: flex-end;
    text-align: right; white-space: nowrap; font: 400 5.6pt/1.15 ui-sans-serif, system-ui, sans-serif; color: #78716c; }
  .bk-toc .doneinfo b { font-weight: 700; color: #15803d; }
  .bk-toc .th > * { border: 0; }
  .bk-toc .grp { margin: 2.2mm 0 .5mm; break-after: avoid; }
  .bk-toc .th + .grp { margin-top: 2.2mm; }
  .bk-sec { break-inside: avoid; break-after: avoid; margin: 0 0 3.6mm; }
  .bk-sec .eb { display: flex; align-items: center; gap: 2mm; margin: 0 0 2.2mm;
    font: 700 6.2pt/1 ui-sans-serif, system-ui, sans-serif; letter-spacing: .11em; text-transform: uppercase; color: #a8a29e; }
  .bk-sec .eb .ty { color: var(--pc); }
  .bk-sec .eb .rule { flex: 1; border-top: 0.3mm solid var(--ink); opacity: .35; }
  .bk-sec h3 { margin: 0 0 2.4mm; font-size: 15pt; font-weight: 600; line-height: 1.14; color: #1c1917; }
  .bk-task { display: flex; gap: 2mm; align-items: flex-start; padding: 2mm 2.4mm; background: var(--wash); border-radius: 1.4mm; }
  .bk-task .box { width: 3.6mm; height: 3.6mm; margin-top: .1mm; border-color: var(--ink); border-width: .35mm; }
  .bk-task b { display: block; font: 700 8.2pt/1.3 ui-sans-serif, system-ui, sans-serif; color: #1c1917; }
  .bk-task .full { margin-top: .6mm; font: 400 7.2pt/1.4 ui-sans-serif, system-ui, sans-serif; color: #57534e; }
  .bk-task .full p { margin: 0; font: inherit; white-space: pre-line; }   /* a line break in the step's words stays one */
  .bk-task .full p + p { margin-top: .8mm; }
  .bk-task .full ul { margin: .6mm 0 0; padding-left: 3.6mm; list-style: disc; }
  .bk-task .full li { margin: 0 0 .4mm; padding: 0; }
  .bk-task .full li::marker { color: var(--ink); }
  .bk-check { break-inside: avoid; margin: 4.5mm 0 2mm; padding: 2.6mm 3mm 3mm; border: 0.3mm dashed var(--ink); border-radius: 1.6mm; }
  .bk-check .h { display: flex; align-items: center; gap: 1.6mm; margin: 0 0 1.2mm; font: 700 6.4pt/1 ui-sans-serif, system-ui, sans-serif;
    letter-spacing: .11em; text-transform: uppercase; color: var(--ink); }
  .bk-check .h svg { width: 3mm; height: 3mm; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
  .teach .bk-check p.q { margin: 0 0 1mm; font-size: 9pt; font-style: italic; line-height: 1.4; }
  .bk-check i { display: block; height: 6.4mm; border-bottom: 0.25mm solid #d6d3d1; }
  .bk-track { break-inside: avoid; margin: 3mm 0 2mm; padding: 2.4mm 3mm 2.6mm; background: var(--wash); border-radius: 1.6mm; }
  .bk-track .h { margin: 0 0 1.6mm; font: 700 6.4pt/1.2 ui-sans-serif, system-ui, sans-serif; letter-spacing: .11em; text-transform: uppercase; color: var(--ink); }
  .bk-track .h span { text-transform: none; letter-spacing: 0; font-weight: 600; font-size: 7.4pt; color: #44403c; }
  .bk-track ul, .bk-track ol { list-style: none; margin: 0; padding: 0; }
  .bk-track li { display: flex; align-items: flex-end; gap: 2mm; padding: .9mm 0; break-inside: avoid;
    font: 400 8pt/1.3 ui-sans-serif, system-ui, sans-serif; color: #292524; }
  .bk-track ul li { align-items: flex-start; }
  .bk-track ul li .box { margin-top: .3mm; }
  .bk-track ol li { padding: 1.4mm 0 .4mm; }
  .bk-track .n { flex: none; width: 3mm; font-weight: 700; color: #a8a29e; text-align: right; }
  .bk-track ol i { flex: 1; height: 5mm; border-bottom: 0.25mm solid #d6d3d1; }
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

  /* a real picture, with the credit its licence asks for */
  .fig.photo img { display: block; width: 100%; max-height: 95mm; object-fit: contain; border-radius: 1.5mm; }
  .fig.photo .credit { display: block; margin-top: .8mm; font-size: 6.5pt; font-style: normal; color: #a8a29e; }
  .teach .srcs { margin: 2mm 0 0; font-size: 7pt; color: #a8a29e; }

  /* ── the guide ── */
  .aside { display: flex; gap: 3mm; align-items: flex-start; margin: 3.5mm 0 4mm; break-inside: avoid; }
  .guide { flex: none; width: 18mm; }
  .guide svg { display: block; width: 100%; height: auto; }
  .bubble {
    flex: 1; min-width: 0; position: relative; background: var(--wash);
    border: 0.3mm solid var(--ink); border-radius: 2.5mm; padding: 2.6mm 3mm;
    /* tall enough that the tail sits on the straight edge, not a rounded corner;
       a one-line remark is centred, with the tail at its middle */
    min-height: 11mm; display: flex; flex-direction: column; justify-content: center;
  }
  .bubble::before, .bubble::after { content: ""; position: absolute; width: 0; height: 0; }
  .bubble::before { top: min(6mm, calc(50% - 2.2mm)); }
  .bubble::after  { top: min(6.4mm, calc(50% - 1.8mm)); }
  .bubble::before { left: -2.2mm; border: 2.2mm solid transparent; border-right-color: var(--ink); border-left: 0; }
  .bubble::after  { left: -1.6mm; border: 1.8mm solid transparent; border-right-color: var(--wash); border-left: 0; }
  .teach .bubble p { margin: 0; font-size: 8.8pt; line-height: 1.46; }
  /* emojis only, for a preschooler: big, in a bubble that fits them */
  .teach .aside.easy .bwrap { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; }
  .teach .aside.easy .bubble { flex: none; }
  .teach .aside.easy .say { margin: 1.6mm 0 0 1mm; font-size: 8pt; line-height: 1.35; font-style: italic; color: #78716c; }
  .teach .aside.easy .bubble p { font: 24pt/1.15 "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif; white-space: nowrap; }
  .teach .aside.easy .bubble p span + span { margin-left: 2.2mm; }
  /* the doodle kid talks in pen, on white, inside a box drawn slightly wonky */
  .g-doodle .bubble {
    background: #fff; border: 0.55mm solid #1c1917;
    border-radius: 3mm 5mm 4mm 6mm / 5mm 3mm 6mm 4mm; min-height: 14mm;
  }
  .g-doodle .bubble::before { border-right-color: #1c1917; }
  .g-doodle .bubble::after  { border-right-color: #fff; }
  .teach .g-doodle .bubble p {
    font-family: "Bradley Hand", "Marker Felt", "Chalkboard SE", "Comic Sans MS", cursive;
    font-size: 10pt; line-height: 1.36; font-weight: 700; color: #1c1917;
  }
  .g-doodle .guide { width: 28mm; }

  ${STYLE_CSS[STYLE] || ''}

  /* ── two-up on Letter ──
     Sheets flow, so the paper is two columns the width of a half-Letter page:
     down the left half, then the right, then the next sheet of paper. The gap
     is the left page's outer margin plus the right page's binding margin; the cut is down its middle, and nothing is
     printed there to mark it.
     Whatever started a new page now starts a new half. On screen it stays one
     column — a preview of the pages, not of the paper. */
  @media print {
    .page.flow.twoup {
      width: auto; overflow: visible; columns: 2; column-gap: ${MARGIN_X + BIND}mm; column-fill: auto;
    }
    /* no page-break-before here: it is an alias of break-before and would undo it */
    .twoup .sheet, .twoup .teach-div, .twoup .bk-cover + .bk-step, .twoup .bk-step.newpage { break-before: column; }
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
    .page.flow { box-sizing: content-box; padding: ${FLOW_MARGIN}; }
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

  // Fold-and-staple for a booklet: print two-sided flipping on the SHORT edge,
  // keep the sheets in the order they print, fold the stack in half and staple
  // the spine. The outermost sheet comes first: back cover beside the cover,
  // and on its other side page 2 beside the next-to-last page. The middle of
  // the book is the last sheet.
  // The last page is the back cover and stays blank; any spare pages go before it.
  function imposeBooklet(list) {
    const all = [...list];
    const blank = `<section class="page blank"></section>`;
    while ((all.length + 1) % 4 !== 0) all.push(blank);
    all.push(blank);
    const n = all.length, out = [];
    for (let k = 0; k < n / 4; k++) {
      out.push(`<div class="sheet2">${all[n - 1 - 2 * k]}${all[2 * k]}</div>`);       // outside
      out.push(`<div class="sheet2">${all[2 * k + 1]}${all[n - 2 - 2 * k]}</div>`);   // inside
    }
    return out;
  }

  const html = `<!doctype html>
  <html lang="en"><head><meta charset="utf-8">
  <title>${esc(TITLE)}</title>
  <style>${css}</style>
  </head><body>
  ${(FOLD ? imposeBooklet(pages) : TWO_UP && MODE === 'catalog' ? impose2up(pages) : pages).join('\n')}
  </body></html>`;

  return {
    html,
    // folded, the pages as printed: whole sheets, the blank back cover included
    pages: MODE === 'catalog' ? (FOLD ? Math.ceil((pages.length + 1) / 4) * 4 : pages.length) : null,
    twoUp: TWO_UP,
    badgeCount: badges.length,
    unresolved: [...new Set(unresolved)],
  };
}
