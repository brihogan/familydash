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
//   3. The windows go onto paper one of three ways:
//        single  one page per sheet of paper
//        spread  two-up, single-sided: pages side by side in reading order
//        stack   two-up, two-sided: cut-and-stack. Every badge is padded to an
//                even number of pages so it starts on the front of a leaf.
//                Print flipping on the SHORT edge, cut the stack down the
//                middle, put the left pile on the right pile. A back side is
//                mirrored, because turning the paper over swaps its halves.
//
// The page size and margins come from the report itself (data- attributes on
// the flowing page, written by server/src/services/badgePrint/render.js).
// `bind` is the binding-edge margin: the left of a page — or, two-sided, the
// left of a front and the right of a back, since turning a leaf over puts its
// holes on the other side.
const PX_PER_MM = 96 / 25.4;
// Reports stored before the page carried its own numbers: two-up half-Letter.
const LEGACY = { w: 139.7, h: 215.9, mx: 12, my: 13 };
const LEGACY_PUNCH = 20;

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
  .hstrip .teach-div { break-before: column; }
  .hmeasure { position: absolute; left: 0; top: 0; visibility: hidden; pointer-events: none; }
  @media screen { .psheet { box-shadow: 0 2mm 6mm rgba(0,0,0,.18); } }
`;

/**
 * @param {Document} doc  the report's document (inside the frame)
 * @param {{ duplex?: boolean, punch?: boolean }} [opts]
 *   duplex: two-up sheets to be printed on both sides.
 *   punch: only read for older reports that do not carry their own margins.
 * @returns {{ pages: number, sides: number, layout: string } | null}  null if there was nothing to do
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
  const layout = !twoUp ? 'single' : duplex ? 'stack' : 'spread';
  const holder = flow.querySelector(':scope > .body') || flow;

  // 1. one group of blocks per badge or award
  const groups = [];
  for (const el of [...holder.children]) {
    if (el.classList.contains('sheet') || groups.length === 0) groups.push([]);
    groups[groups.length - 1].push(el);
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
  const pages = [];                                  // { strip, index, n, of } or null for a blank side
  for (const blocks of groups) {
    const strip = doc.createElement('section');
    strip.className = 'page flow hstrip';
    for (const b of blocks) strip.appendChild(b);
    measure.appendChild(strip);
    const count = Math.max(1, Math.round((strip.scrollWidth - colPx) / pitch) + 1);
    for (let i = 0; i < count; i++) pages.push({ strip, index: i, n: i + 1, of: count });
    if (layout === 'stack' && count % 2) pages.push(null);   // the next badge starts on a front
  }
  const per = layout === 'stack' ? 4 : layout === 'spread' ? 2 : 1;
  while (pages.length % per !== 0) pages.push(null);

  const windowFor = (p, back) => {
    const win = doc.createElement('div');
    win.className = back ? 'hwin back' : 'hwin';
    if (p) {
      const copy = p.strip.cloneNode(true);
      if (p.index) copy.style.transform = `translateX(-${(p.index * geo.w).toFixed(2)}mm)`;
      const no = doc.createElement('p');
      no.className = 'pgno';
      no.textContent = `Page ${p.n} of ${p.of}`;
      win.append(copy, no);
    }
    return win;
  };
  const sheet = (back, ...ps) => {
    const s = doc.createElement('div');
    s.className = 'psheet';
    s.append(...ps.map((p) => windowFor(p, back)));
    return s;
  };

  // 3. onto paper
  const out = doc.createDocumentFragment();
  if (layout === 'single') {
    for (const p of pages) out.appendChild(sheet(false, p));
  } else if (layout === 'spread') {
    for (let i = 0; i < pages.length; i += 2) out.appendChild(sheet(false, pages[i], pages[i + 1]));
  } else {
    const half = pages.length / 2;
    for (let k = 0; k < half / 2; k++) {
      out.appendChild(sheet(false, pages[2 * k], pages[half + 2 * k]));            // front
      out.appendChild(sheet(true, pages[half + 2 * k + 1], pages[2 * k + 1]));     // back, mirrored
    }
  }
  const sides = out.childElementCount;
  flow.replaceWith(out);
  measure.remove();
  return { pages: pages.length, sides, layout };
}
