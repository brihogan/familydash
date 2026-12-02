// Lays a report of badge sheets out into real pages, on the report page, once
// the browser has loaded it. That is what lets each page say "Page 2 of 3",
// and what lets two-up sheets be arranged for two-sided printing.
//
// Why this happens here and not on the server: the sheets flow, so nobody knows
// where one page ends until a browser has laid the text out. And a report runs
// in a sandboxed frame that cannot execute script, so the page that owns the
// frame does the work on the frame's document from outside.
//
// How:
//   1. Each badge (its sheet plus its learning pages) becomes its own strip: a
//      one-column block of fixed height, so the browser's own page-breaking
//      lays the overflow out as further columns to the right — one column per
//      page, exactly a page-width apart.
//   2. A page is then a window the size of the page looking at one column of a
//      copy of that strip, with its number underneath. Pages are numbered
//      within their badge, because that is how they get filed.
//   3. The windows go onto paper one of four ways:
//        single  one page per sheet of paper
//        spread  two-up, single-sided: pages side by side in reading order
//        stack   two-up, two-sided: cut-and-stack. Every badge is padded to an
//                even number of pages so it starts on the front of a leaf.
//                Print flipping on the SHORT edge, cut the stack down the
//                middle, put the left pile on the right pile. A back side is
//                mirrored, because turning the paper over swaps its halves.
//        booklet two-up, two-sided, folded: each badge is its own booklet,
//                padded with Notes pages to a whole number of sheets (four
//                pages each). Its outermost sheet prints first, so the sheets
//                stay in print order: fold the badge's stack in half and
//                staple the spine. A pack's awards share one booklet.
//
// A badge printed as a booklet (render.js, bookletFor) opens with a contents
// list. Once its strip is laid out, the page each learning section starts on
// is known, so it is written into the list (data-goto), and every page after
// the cover gets a running head naming the step it continues and a numbered
// tab on its outer edge, lower down the page the later the step.
//
// The page size and margins come from the report itself (data- attributes on
// the flowing page, written by server/src/services/badgePrint/render.js).
// `bind` is the binding-edge margin: the left of a page — or, two-sided, the
// left of a front and the right of a back, since turning a leaf over puts its
// holes on the other side. In a booklet it is the fold: the left of a
// right-hand (odd) page, the right of a left-hand (even) one.
const PX_PER_MM = 96 / 25.4;
// Reports stored before the page carried its own numbers: two-up half-Letter.
const LEGACY = { w: 139.7, h: 215.9, mx: 12, my: 13 };
const LEGACY_PUNCH = 20;
const TAB_H = 9;           // mm, the numbered tab on a booklet page's outer edge
// It runs off the page and is wide, with its number toward the inside, so a
// home printer's unprintable border and a trimmed foredge still leave it showing.
// A folded booklet's is wider still: its foredge is trimmed by about ¼″, past
// the printer's ⅛″ border, so the tab's colour runs right to the cut and the
// number sits about 6mm inside it.
const TAB_W = 11, TAB_W_FOLD = 17;
const CUT_GAP = 3.2;       // mm, ⅛″: what a home printer leaves unprinted at the paper's edge

const cssFor = ({ w, h, mx, my, bind }, perSheet) => `
  @page { size: ${w * perSheet}mm ${h}mm; margin: 0; }
  .psheet {
    position: relative; display: flex; flex: none; width: ${w * perSheet}mm; height: ${h}mm; background: #fff;
    break-after: page; break-inside: avoid;
  }
  .psheet:last-child { break-after: auto; }
  .hwin {
    position: relative; box-sizing: border-box; flex: none; width: ${w}mm; height: ${h}mm;
    padding: ${my}mm ${mx}mm ${my}mm ${bind}mm; overflow: hidden; background: #fff;
  }
  .hwin.back { padding-left: ${mx}mm; padding-right: ${bind}mm; }
  .pgno {
    position: absolute; right: ${mx}mm; bottom: ${(my * 0.42).toFixed(1)}mm; margin: 0;
    font: 400 6.5pt/1 ui-sans-serif, system-ui, sans-serif; letter-spacing: .02em; color: #a8a29e;
  }
  .hwin.back .pgno { right: ${bind}mm; }
  /* a booklet's folio sits in the outer corner */
  .hwin.fold .pgno { font-weight: 600; font-size: 7pt; }
  .hwin.fold.back .pgno { right: auto; left: ${mx}mm; }
  .pgrun {
    position: absolute; top: ${(my * 0.42).toFixed(1)}mm; right: ${mx}mm; display: flex; align-items: center; gap: 1.6mm;
    max-width: ${(w - mx - bind - 4).toFixed(1)}mm; white-space: nowrap; overflow: hidden;
    font: 600 6.2pt/1 ui-sans-serif, system-ui, sans-serif; letter-spacing: .06em; text-transform: uppercase; color: #a8a29e;
  }
  .pgrun span { overflow: hidden; text-overflow: ellipsis; }
  .hwin.back .pgrun { right: auto; left: ${mx}mm; }
  .pgtab {
    position: absolute; right: 0; box-sizing: border-box; width: ${TAB_W}mm; height: ${TAB_H}mm;
    display: flex; align-items: center; justify-content: flex-start; padding-left: 2.2mm;
    border-radius: 1.6mm 0 0 1.6mm; color: #fff; font: 700 8pt/1 ui-sans-serif, system-ui, sans-serif;
  }
  .hwin.back .pgtab { right: auto; left: 0; justify-content: flex-end; padding: 0 2.2mm 0 0; border-radius: 0 1.6mm 1.6mm 0; }
  /* On loose two-up sheets half the tabs sit at the middle of the paper, which
     is cut. There the tab stops ⅛″ short of the cut, the same gap the printer
     leaves at the paper's edge, so a cut a little off centre does not leave a
     sliver of it on the next page. It is that much shorter, so it still
     ends where the others do, clear of the text. */
  .hwin.cutedge .pgtab { right: ${CUT_GAP}mm; width: ${TAB_W - CUT_GAP}mm; }   /* and ends where the others do */
  .hwin.back.cutedge .pgtab { right: auto; left: ${CUT_GAP}mm; }
  .hwin.fold .pgtab { width: ${TAB_W_FOLD}mm; padding-left: 2.6mm; }
  .hwin.fold.back .pgtab { padding: 0 2.6mm 0 0; }
  .notes h4 { margin: 0 0 3mm; font: 700 7pt/1 ui-sans-serif, system-ui, sans-serif; letter-spacing: .12em;
    text-transform: uppercase; color: var(--ink, #78716c); }
  .notes i { display: block; height: 7.4mm; border-bottom: 0.25mm solid #e7e5e4; }
  /* Keeps the classes of the flowing page it replaces, so the report's own
     styles (fonts, figure numbering) still reach what is inside. */
  .page.flow.hstrip {
    box-sizing: border-box; display: block; position: static;
    width: ${w - mx - bind}mm; height: ${h - 2 * my}mm; min-height: 0; margin: 0; padding: 0;
    overflow: visible; background: none; box-shadow: none;
    column-count: 1; column-width: auto; column-gap: ${mx + bind}mm; column-fill: auto; column-rule: none;
    break-after: auto; counter-reset: figno;
  }
  .hstrip .sheet { break-before: auto; }
  .hstrip .teach-div, .hstrip .bk-cover + .bk-step, .hstrip .bk-step.newpage, .hstrip .bk-front + .sheet { break-before: column; }
  .hmeasure { position: absolute; left: 0; top: 0; visibility: hidden; pointer-events: none; }
  @media screen { .psheet { box-shadow: 0 2mm 6mm rgba(0,0,0,.18); } }
`;

/**
 * @param {Document} doc  the report's document (inside the frame)
 * @param {{ duplex?: boolean, punch?: boolean }} [opts]
 *   duplex: two-up sheets to be printed on both sides.
 *   punch: only read for older reports that do not carry their own margins.
 * @returns {{ pages: number, sides: number, layout: string, booklets: {name: string, sheets: number}[] } | null}
 *   null if there was nothing to do. `booklets` is filled only for the booklet layout.
 */
export function paginateSheets(doc, { duplex = false, punch = false } = {}) {
  const flow = doc?.querySelector('.page.flow');
  if (!flow || doc.documentElement.classList.contains('paged')) return null;
  const d = flow.dataset;
  let geo, twoUp;
  if (d.pageW) {
    geo = { w: +d.pageW, h: +d.pageH, mx: +d.marginX, my: +d.marginY, bind: +d.bind };
    twoUp = d.twoUp === '1';
  } else if (duplex) {
    geo = { ...LEGACY, bind: punch ? LEGACY_PUNCH : LEGACY.mx };
    twoUp = true;
  } else {
    return null;                                     // an older report: it prints as it always did
  }
  const fold = twoUp && d.fold === '1';
  const layout = !twoUp ? 'single' : fold ? 'booklet' : duplex ? 'stack' : 'spread';
  const holder = flow.querySelector(':scope > .body') || flow;

  // 1. one group of blocks per badge or award (in a booklet, all the awards
  //    together). A booklet's front cover opens its badge's group.
  const groups = [];
  let prev = null;
  for (const el of [...holder.children]) {
    const award = el.classList.contains('award');
    const joinAwards = fold && award && groups.length && groups[groups.length - 1].award;
    const afterFront = prev && prev.classList.contains('bk-front');
    const starts = el.classList.contains('bk-front') || (el.classList.contains('sheet') && !joinAwards && !afterFront);
    if (starts || groups.length === 0) groups.push(Object.assign([], { award }));
    groups[groups.length - 1].push(el);
    prev = el;
  }
  if (groups.length === 0) return null;

  const style = doc.createElement('style');
  style.textContent = cssFor(geo, twoUp ? 2 : 1);
  doc.head.appendChild(style);
  doc.documentElement.classList.add('paged');

  // 2. lay each group out as a strip and count its pages
  const measure = doc.createElement('div');
  measure.className = 'hmeasure';
  doc.body.appendChild(measure);
  const pitch = geo.w * PX_PER_MM, colPx = (geo.w - geo.mx - geo.bind) * PX_PER_MM;
  const groupPages = [];                             // per group: [{ strip, index, n, of, … } | null for a blank side]
  const booklets = [];
  for (const blocks of groups) {
    const strip = doc.createElement('section');
    strip.className = 'page flow hstrip';
    for (const b of blocks) strip.appendChild(b);
    measure.appendChild(strip);
    forceBreaks(doc, strip, geo);
    const count = Math.max(1, Math.round((strip.scrollWidth - colPx) / pitch) + 1);
    const steps = stepsOf(strip, pitch, geo);
    const ink = getComputedStyle(blocks[0]).getPropertyValue('--ink').trim();
    const list = [];
    for (let i = 0; i < count; i++) list.push({ strip, index: i, n: i + 1, of: count, steps, ink });
    if (layout === 'stack' && count % 2) list.push(null);         // the next badge starts on a front
    if (layout === 'booklet') {
      // The last page is the back cover and stays blank (it is the outside of
      // the card the booklet is printed on); Notes pages fill to whole sheets.
      while ((list.length + 1) % 4) list.push({ notes: true, n: list.length + 1, ink });
      list.push({ blank: true, n: list.length + 1 });
      booklets.push({ name: blocks.award ? 'Awards' : blocks[0].querySelector('.name')?.textContent || 'Badge', sheets: list.length / 4 });
    }
    groupPages.push(list);
  }
  const pages = groupPages.flat();
  const per = layout === 'stack' || layout === 'booklet' ? 4 : layout === 'spread' ? 2 : 1;
  while (pages.length % per !== 0) pages.push(null);

  const windowFor = (p, back) => {
    const win = doc.createElement('div');
    win.className = `hwin${back ? ' back' : ''}${layout === 'booklet' ? ' fold' : ''}`;
    if (p && p.notes) {
      win.classList.add('notes');
      if (p.ink) win.style.setProperty('--ink', p.ink);
      win.innerHTML = `<h4>Notes</h4>${'<i></i>'.repeat(22)}`;
    } else if (p && !p.blank) {
      const copy = p.strip.cloneNode(true);
      if (p.index) copy.style.transform = `translateX(-${(p.index * geo.w).toFixed(2)}mm)`;
      win.append(copy);
      if (p.steps.length) decorate(doc, win, p, geo);
    }
    if (p && !p.blank && !(p.index === 0 && p.strip?.firstElementChild?.classList.contains('bk-front'))) {
      const no = doc.createElement('p');
      no.className = 'pgno';
      no.textContent = layout === 'booklet' ? String(p.n) : `Page ${p.n} of ${p.of}`;
      win.append(no);
    }
    return win;
  };
  const sheet = (...wins) => {
    // Two-up and cut: the left page's outer edge is the cut when it is bound on
    // its left (a front), and the right page's when it is bound on its right (a back).
    if (twoUp && layout !== 'booklet' && wins.length === 2) {
      if (!wins[0].classList.contains('back')) wins[0].classList.add('cutedge');
      if (wins[1].classList.contains('back')) wins[1].classList.add('cutedge');
    }
    const s = doc.createElement('div');
    s.className = 'psheet';
    s.append(...wins);
    return s;
  };

  // 3. onto paper
  const out = doc.createDocumentFragment();
  if (layout === 'single') {
    for (const p of pages) out.appendChild(sheet(windowFor(p, false)));
  } else if (layout === 'spread') {
    for (let i = 0; i < pages.length; i += 2) out.appendChild(sheet(windowFor(pages[i], false), windowFor(pages[i + 1], false)));
  } else if (layout === 'stack') {
    const half = pages.length / 2;
    for (let k = 0; k < half / 2; k++) {
      out.appendChild(sheet(windowFor(pages[2 * k], false), windowFor(pages[half + 2 * k], false)));               // front
      out.appendChild(sheet(windowFor(pages[half + 2 * k + 1], true), windowFor(pages[2 * k + 1], true)));         // back, mirrored
    }
  } else {
    // booklet: per badge, outside of the outermost sheet first; even pages are left-hand pages, bound on their right
    for (const list of groupPages) {
      const n = list.length;
      for (let k = 0; k < n / 4; k++) {
        out.appendChild(sheet(windowFor(list[n - 1 - 2 * k], true), windowFor(list[2 * k], false)));               // outside
        out.appendChild(sheet(windowFor(list[2 * k + 1], true), windowFor(list[n - 2 - 2 * k], false)));           // inside
      }
    }
  }
  const sides = out.childElementCount;
  flow.replaceWith(out);
  measure.remove();
  return { pages: pages.length, sides, layout, booklets };
}

// What has to start a new page. Column breaks in CSS would say it, but not
// every browser honours them inside columns (Firefox ignores them), so each of
// these is pushed down to the top of the next page by a spacer that fills what
// is left of the one it would have started on.
// (In a booklet the awards share one strip, and each starts a page of its own.)
const NEW_PAGE = '.bk-front + *, .bk-cover + .bk-step, .bk-step.newpage, .teach-div, .sheet.award ~ .sheet.award';

function forceBreaks(doc, strip, geo) {
  const colH = (geo.h - 2 * geo.my) * PX_PER_MM;
  for (const el of strip.querySelectorAll(NEW_PAGE)) {
    // Measure where the element's first line falls: an element that runs on
    // into the next column reports a box spanning both, so use a probe.
    const probe = doc.createElement('i');
    probe.style.cssText = 'display:block;height:0;margin:0;padding:0';
    el.prepend(probe);
    const top = probe.getBoundingClientRect().top - strip.getBoundingClientRect().top;
    probe.remove();
    if (top < 2) continue;                                       // already at the top of a page
    const push = doc.createElement('div');
    push.className = 'pgpush';
    push.style.cssText = `height:${Math.max(0, colH - top - 1).toFixed(1)}px;margin:0;padding:0;break-inside:avoid`;
    el.before(push);
  }
}

// Where each step's learning section starts in a laid-out strip, and its page
// number written into the contents list.
function stepsOf(strip, pitch, geo) {
  const heads = [...strip.querySelectorAll('[data-step-head]')];
  if (!heads.length) return [];
  const box = strip.getBoundingClientRect();
  const total = +(strip.querySelector('[data-steps]')?.dataset.steps || heads.length);
  const steps = heads.map((h) => {
    const r = h.getBoundingClientRect();
    return {
      n: +h.dataset.stepHead, id: h.parentElement?.id, total,
      page: Math.floor((r.left - box.left + 1) / pitch),
      atTop: r.top - box.top < 8 * PX_PER_MM,
      short: h.dataset.short || '', colour: h.dataset.colour || '#57534e',
      pill: h.querySelector('.ip')?.outerHTML || '',
    };
  });
  for (const cell of strip.querySelectorAll('[data-goto]')) {
    const s = steps.find((x) => x.id === cell.dataset.goto);
    if (s) cell.textContent = String(s.page + 1);
  }
  return steps;
}

// A page after a booklet's cover: a running head naming the step it continues,
// and a tab on the outer edge for each step on it.
function decorate(doc, win, p, geo) {
  const i = p.index;
  let top = null;
  for (const s of p.steps) if (s.page < i || (s.page === i && s.atTop)) top = s;
  if (top && top.page < i) {
    const run = doc.createElement('div');
    run.className = 'pgrun';
    run.innerHTML = `<span></span>${top.pill}`;
    run.firstChild.textContent = top.short;
    win.append(run);
  }
  const here = p.steps.filter((s) => s === top || s.page === i);
  for (const s of here) {
    const total = Math.max(2, s.total);
    const tab = doc.createElement('div');
    tab.className = 'pgtab';
    tab.style.top = `${(geo.my + (s.n - 1) * ((geo.h - 2 * geo.my - TAB_H) / (total - 1))).toFixed(2)}mm`;
    tab.style.background = s.colour;
    tab.textContent = String(s.n);
    win.append(tab);
  }
}
