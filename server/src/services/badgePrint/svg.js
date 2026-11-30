/**
 * Allowlist sanitiser for model-written SVG.
 *
 * Teaching pages may carry a small diagram the model drew. That markup ends up
 * inside a page the family opens while signed in, so it is treated as hostile:
 * only plain drawing elements and presentation attributes survive. No script,
 * style, links, images, foreignObject, event handlers or url() references.
 * (The report is also shown in a sandboxed frame that cannot run script at
 * all — this is the first lock, not the only one.)
 */
const TAGS = new Set(['svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon', 'text', 'tspan', 'title', 'desc']);
const ATTRS = new Set([
  'viewbox', 'xmlns', 'd', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'dx', 'dy', 'points',
  'width', 'height',
  'fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'stroke-opacity',
  'fill-opacity', 'opacity', 'font-size', 'font-weight', 'font-family', 'font-style', 'text-anchor',
  'dominant-baseline', 'transform', 'letter-spacing',
]);
const DROP_WITH_CONTENT = new Set(['script', 'style', 'foreignobject', 'iframe', 'object', 'embed', 'a', 'image', 'use', 'animate', 'set', 'animatetransform', 'animatemotion', 'filter', 'defs', 'pattern', 'mask', 'clippath', 'lineargradient', 'radialgradient']);
const SAFE_VALUE = /^[#\w\s(),.%:;+\-*/']*$/;
const MAX_LENGTH = 24000;

const text = (t) => t.replace(/&(?!#?\w+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function sanitizeSvg(input) {
  const src = String(input || '').trim();
  if (!src || src.length > MAX_LENGTH || !/^<svg[\s>]/i.test(src)) return '';
  const out = [];
  const open = [];
  let skipping = null;                     // inside a dropped element: ignore everything to its close tag
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|([^<]+)/g;
  let m;
  while ((m = re.exec(src))) {
    if (m[0].startsWith('<!--')) continue;
    if (m[4] !== undefined) { if (!skipping && open.length) out.push(text(m[4])); continue; }
    const closing = m[1] === '/', name = m[2].toLowerCase(), rest = m[3] || '';
    const selfClose = /\/\s*$/.test(rest);
    if (skipping) { if (closing && name === skipping) skipping = null; continue; }
    if (DROP_WITH_CONTENT.has(name)) { if (!closing && !selfClose) skipping = name; continue; }
    if (!TAGS.has(name)) continue;         // unknown element: drop the tag, keep nothing of it
    if (closing) {
      if (open[open.length - 1] === name) { open.pop(); out.push(`</${name}>`); }
      continue;
    }
    const attrs = [];
    const are = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let a;
    while ((a = are.exec(rest))) {
      const key = a[1].toLowerCase();
      const val = (a[2] ?? a[3] ?? '').trim();
      if (!ATTRS.has(key) || key.startsWith('on')) continue;
      if (!SAFE_VALUE.test(val) || /url\s*\(|javascript:|expression\s*\(/i.test(val)) continue;
      if (key === 'xmlns' && val !== 'http://www.w3.org/2000/svg') continue;
      // The drawing scales to the page; a fixed size on the root would fight that.
      if (name === 'svg' && (key === 'width' || key === 'height')) continue;
      attrs.push(`${key === 'viewbox' ? 'viewBox' : key}='${val.replace(/'/g, '&#39;')}'`);
    }
    out.push(`<${name}${attrs.length ? ' ' + attrs.join(' ') : ''}${selfClose ? '/' : ''}>`);
    if (!selfClose) open.push(name);
  }
  while (open.length) out.push(`</${open.pop()}>`);
  const svg = out.join('');
  // Must still be one drawing with a coordinate system, or it cannot be laid out.
  return /^<svg [^>]*viewBox='[\d\s.,-]+'/.test(svg) ? svg : '';
}
