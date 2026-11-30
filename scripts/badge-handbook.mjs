#!/usr/bin/env node
/**
 * Badge handbook / worksheet print generator.
 *
 * Emits a self-contained A5 HTML file laid out for duplex printing: every page
 * is a fixed 148×210mm box, so the page count is known before anything hits a
 * printer. Binding margin alternates (recto gets the wider inner edge), running
 * heads sit on the outside, and the folio is the physical sheet number.
 *
 * Catalog modes (browse / choose a badge):
 *   node scripts/badge-handbook.mjs --per-page 2|4|6|12 [--sections] [--index]
 *
 * Awards print through worksheet mode too — name them in --badges by slug
 * (discovery, liberty, wow, gem, life-skills …) and each award type gets its
 * own page shape. Teaching pages: --teach DIR, with --voice, --guide
 * kitten|doodle, --guide-name and --style plain|comic|textbook|scientific.
 *
 * Worksheet mode (one kid, the badges they picked, at a chosen level):
 *   node scripts/badge-handbook.mjs --mode worksheet --level level2 \
 *        --badges 7-wonders-of-the-ancient-world-badge,911-emergency-badge
 *
 * Print from Chrome at A5, margins "None", background graphics ON.
 */
import fs from 'node:fs';
import path from 'node:path';
import { renderHandbook } from '../server/src/services/badgePrint/render.js';

const ROOT = path.resolve(import.meta.dirname, '..');

// ── args → options ──────────────────────────────────────────────────────────
// `--name value` and bare `--flag`, passed straight through to the renderer.
const argv = process.argv.slice(2);
const opts = {};
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const name = argv[i].slice(2);
  const next = argv[i + 1];
  if (next === undefined || next.startsWith('--')) opts[name] = true;
  else { opts[name] = next; i++; }
}

const DATA    = path.resolve(ROOT, opts.data || 'seed/badge-library.json');
const IMG_DIR = path.resolve(ROOT, opts.images || 'data/uploads/badges');
const lib = JSON.parse(fs.readFileSync(DATA, 'utf8'));
const haveImg = new Set(fs.existsSync(IMG_DIR) ? fs.readdirSync(IMG_DIR) : []);

// Teaching content from a folder of JSON files, keyed by position:
// req:<badge>:<level>:<sort_order> and opt:<badge>:<req_number>. (The web app
// keeps its own cache in the database, keyed by requirement text.)
const teach = new Map();
if (opts.teach) {
  const tp = path.resolve(ROOT, opts.teach);
  const files = fs.statSync(tp).isDirectory()
    ? fs.readdirSync(tp).filter((f) => f.endsWith('.json')).map((f) => path.join(tp, f))
    : [tp];
  for (const f of files) {
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    const v0 = j.voice ? `@${j.voice}` : '';
    for (const [k, v] of Object.entries(j.entries || j)) {
      teach.set(k + v0, v);
      if (!teach.has(k)) teach.set(k, v);   // fallback when no voice is asked for
    }
  }
}

let result;
try {
  result = renderHandbook(opts, {
    lib, teach,
    imgSrc: (b) => (b.image_file && haveImg.has(b.image_file) ? `file://${path.join(IMG_DIR, b.image_file)}` : null),
  });
} catch (e) { console.error(e.message); process.exit(1); }

const mode = opts.mode || 'catalog';
const OUT = path.resolve(ROOT, opts.out || `out/badge-${mode}-${mode === 'worksheet' ? (opts.level || 'level1') : (opts['per-page'] || 4) + 'up'}.html`);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, result.html);

if (result.unresolved.length) {
  console.warn(`  ! ${result.unresolved.length} award step(s) name a badge that is not in the library:`);
  for (const u of result.unresolved) console.warn(`      ${u}`);
}
console.log(`${mode}${mode === 'catalog' ? ` ${opts['per-page'] || 4}-up` : ` ${opts.level || 'level1'}`}: ${result.badgeCount} badges → ${OUT}`);
if (result.pages) console.log(`  A5 pages: ${result.pages}  (duplex sheets: ${Math.ceil(result.pages / 2)})`);
