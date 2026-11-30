// Rearranges a "Letter, two-up" report of badge sheets for TWO-SIDED printing,
// so that after the paper is cut down the middle each half-sheet is a leaf:
// page 1 on its front, page 2 on its back.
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
//      half-page, exactly a page-width apart.
//   2. A page is then a window the size of a half-Letter page looking at one
//      column of a copy of that strip.
//   3. Every badge is padded to an even number of pages, so it always starts on
//      the front of a leaf.
//   4. The pages are placed cut-and-stack: print two-sided flipping on the
//      SHORT edge, cut the stack down the middle, put the left pile on the
//      right pile. A back side is mirrored, because turning the paper over
//      swaps its halves.
//
// The numbers are the half-Letter page and the margins the sheets are designed
// for (server/src/services/badgePrint/render.js: SHEET for 'letter-2up', and
// the worksheet @page margin).
const PAGE_W = 139.7, PAGE_H = 215.9, MARGIN_Y = 13, MARGIN_X = 12;   // mm
const COL_W = PAGE_W - 2 * MARGIN_X, COL_H = PAGE_H - 2 * MARGIN_Y;
const PX_PER_MM = 96 / 25.4;

const CSS = `
  @page { size: ${PAGE_W * 2}mm ${PAGE_H}mm; margin: 0; }
  .sheet2 {
    position: relative; display: flex; flex: none; width: ${PAGE_W * 2}mm; height: ${PAGE_H}mm; background: #fff;
    break-after: page; break-inside: avoid;
  }
  .sheet2:last-child { break-after: auto; }
  .hwin {
    box-sizing: border-box; flex: none; width: ${PAGE_W}mm; height: ${PAGE_H}mm;
    padding: ${MARGIN_Y}mm ${MARGIN_X}mm; overflow: hidden; background: #fff;
  }
  /* Keeps the classes of the flowing page it replaces, so the report's own
     styles (fonts, figure numbering) still reach what is inside. */
  .page.flow.hstrip {
    box-sizing: border-box; display: block; position: static;
    width: ${COL_W}mm; height: ${COL_H}mm; min-height: 0; margin: 0; padding: 0;
    overflow: visible; background: none; box-shadow: none;
    column-count: 1; column-width: auto; column-gap: ${2 * MARGIN_X}mm; column-fill: auto; column-rule: none;
    break-after: auto; counter-reset: figno;
  }
  .hstrip .sheet { break-before: auto; }
  .hstrip .teach-div { break-before: column; }
  .hmeasure { position: absolute; left: 0; top: 0; visibility: hidden; pointer-events: none; }
  @media screen { .sheet2 { box-shadow: 0 2mm 6mm rgba(0,0,0,.18); } }
`;

/**
 * @param {Document} doc  the report's document (inside the frame)
 * @returns {{ pages: number, sides: number } | null}  null if there was nothing to do
 */
export function imposeTwoUpDuplex(doc) {
  const flow = doc?.querySelector('.page.flow');
  if (!flow || doc.documentElement.classList.contains('imposed')) return null;
  const holder = flow.querySelector(':scope > .body') || flow;

  // 1. one group of blocks per badge or award
  const groups = [];
  for (const el of [...holder.children]) {
    if (el.classList.contains('sheet') || groups.length === 0) groups.push([]);
    groups[groups.length - 1].push(el);
  }
  if (groups.length === 0) return null;

  const style = doc.createElement('style');
  style.textContent = CSS;
  doc.head.appendChild(style);
  doc.documentElement.classList.add('imposed');

  // 2. lay each group out as a strip and count its half-pages
  const measure = doc.createElement('div');
  measure.className = 'hmeasure';
  doc.body.appendChild(measure);
  const pitch = PAGE_W * PX_PER_MM, colPx = COL_W * PX_PER_MM;
  const pages = [];                                  // { strip, index } or null for a blank side
  for (const blocks of groups) {
    const strip = doc.createElement('section');
    strip.className = 'page flow hstrip';
    for (const b of blocks) strip.appendChild(b);
    measure.appendChild(strip);
    const count = Math.max(1, Math.round((strip.scrollWidth - colPx) / pitch) + 1);
    for (let i = 0; i < count; i++) pages.push({ strip, index: i });
    if (count % 2) pages.push(null);                 // 3. the next badge starts on a front
  }
  while (pages.length % 4 !== 0) pages.push(null);

  // 4. cut-and-stack
  const windowFor = (p) => {
    const win = doc.createElement('div');
    win.className = 'hwin';
    if (p) {
      const copy = p.strip.cloneNode(true);
      if (p.index) copy.style.transform = `translateX(-${(p.index * PAGE_W).toFixed(2)}mm)`;
      win.appendChild(copy);
    }
    return win;
  };
  const side = (left, right) => {
    const s = doc.createElement('div');
    s.className = 'sheet2';
    s.append(windowFor(left), windowFor(right));
    return s;
  };
  const half = pages.length / 2;
  const out = doc.createDocumentFragment();
  for (let k = 0; k < half / 2; k++) {
    out.appendChild(side(pages[2 * k], pages[half + 2 * k]));              // front
    out.appendChild(side(pages[half + 2 * k + 1], pages[2 * k + 1]));      // back, mirrored
  }
  flow.replaceWith(out);
  measure.remove();
  return { pages: pages.length, sides: half };
}
