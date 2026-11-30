#!/usr/bin/env node
/**
 * Diff a snapshot of Curiosity Untamed badge pages against the library we hold.
 *
 *   node server/scripts/diffBadgeSnapshot.js
 *       [--snapshot=../CuriosityUntamed/raw-2026-11-30]   default: newest raw-* folder
 *       [--library=seed/badge-library.json]
 *       [--out=out/badge-refresh]
 *       [--slugs=a,b,c]                                    limit to these page slugs
 *
 * Step two of a library refresh (step one: `scrapeCuBadges.js --mode=snapshot`).
 * Read-only: it parses every saved page with the CURRENT parser, reduces both
 * sides to what importBadges.js stores, and writes a report —
 *
 *   <out>/diff-<snapshot>.md     for a person to read
 *   <out>/diff-<snapshot>.json   every change in full, for the apply step
 *
 * Unlike reparseFromCache.js this is edition-aware: CU rewrites badges, so a
 * page that now has FEWER requirements is a change to review, not a regression
 * to ignore.
 *
 * Per badge:
 *   unchanged     identical once punctuation and spacing are ignored
 *   boilerplate   only the site-wide "Teach someone…" wording differs
 *   edited        same requirements, some reworded
 *   changed       requirements added or removed
 *   restructured  rows moved between levels / the optional pool, or pick counts changed
 *   new           on the site, not in our library
 *   duplicate     a second address for a badge we already hold
 *   gone          in our library, no page in the snapshot
 *   unreadable    in our library, a page was saved but nothing could be read from it
 * and `needs review` for pages with no Instructions block, where the text can
 * be read but the level split cannot.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, statSync } from 'fs';
import { join, dirname, basename, resolve } from 'path';
import { fileURLToPath } from 'url';
import { LEVELS } from './lib/badgeDiff.js';
import { indexLibrary, scanSnapshot } from './lib/badgeSnapshot.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT   = join(__dirname, '../..');
const CU_DIR = join(ROOT, '../CuriosityUntamed');

const args = process.argv.slice(2).reduce((m, a) => {
  if (a.startsWith('--')) { const [k, ...v] = a.slice(2).split('='); m[k] = v.length ? v.join('=') : true; }
  return m;
}, {});

function newestSnapshot() {
  if (!existsSync(CU_DIR)) return null;
  const dirs = readdirSync(CU_DIR).filter((d) => /^raw-\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  return dirs.length ? join(CU_DIR, dirs[dirs.length - 1]) : null;
}

const SNAPSHOT = args.snapshot ? resolve(ROOT, args.snapshot) : newestSnapshot();
const LIBRARY  = resolve(ROOT, args.library || 'seed/badge-library.json');
const OUT_DIR  = resolve(ROOT, args.out || 'out/badge-refresh');
const ONLY     = new Set(String(args.slugs || '').split(',').map((s) => s.trim()).filter(Boolean));

if (!SNAPSHOT || !existsSync(SNAPSHOT) || !statSync(SNAPSHOT).isDirectory()) {
  console.error('No snapshot folder found. Take one first:\n  node server/scripts/scrapeCuBadges.js --mode=snapshot');
  process.exit(1);
}

// ── read both sides ─────────────────────────────────────────────────────────
const lib = JSON.parse(readFileSync(LIBRARY, 'utf8'));
const { held } = indexLibrary(lib);
const { results, files, manifest } = scanSnapshot(SNAPSHOT, held, ONLY);

// ── report ──────────────────────────────────────────────────────────────────
const by = (s) => results.filter((r) => r.status === s);
const ORDER = ['unchanged', 'boilerplate', 'edited', 'changed', 'restructured', 'new', 'duplicate', 'gone', 'unreadable', 'skipped'];
const clip = (t, n = 150) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const where = (w) => String(w || '').split(',').map((x) =>
  x === 'opt' ? 'optional pool' : x === '?' ? 'unassigned'
  : x.replace(/^req:/, 'required at ').replace(/^opt:/, 'optional at ').replace(/level(\d)/, 'Level $1').replace('preschool', 'Preschool')).join(' + ');
const lvl = (k) => k.replace(/level(\d)/, 'L$1').replace('preschool', 'Pre');

const md = [];
md.push(`# Badge refresh diff`, '');
md.push(`Snapshot \`${basename(SNAPSHOT)}\` (${files.length} pages${manifest ? `, taken ${manifest.takenAt.slice(0, 10)}` : ''}) against \`${args.library || 'seed/badge-library.json'}\` (${held.size} badges).`, '');
md.push('| Result | Badges |', '|---|---:|');
for (const s of ORDER) if (by(s).length) md.push(`| ${s} | ${by(s).length} |`);
const review = results.filter((r) => r.needsReview);
const warned = results.filter((r) => r.warnings?.length);
md.push(`| **needs a decision** (no Instructions block) | ${review.length} |`);
md.push(`| parser warnings | ${warned.length} |`, '');
const teach = results.filter((r) => r.teachReworded).length;
if (teach) md.push(`The site-wide "Teach someone…" requirement is reworded on **${teach}** badges; that is counted once here, not listed per badge.`, '');

const detail = (r) => {
  const out = [];
  if (r.picks?.length) out.push(`- picks: ${r.picks.map((p) => `${lvl(p.level)} ${p.from ?? '–'}→${p.to ?? '–'}`).join(', ')}`);
  for (const m of r.moved || []) out.push(`- moved (${where(m.from)} → ${where(m.to)}): ${clip(m.text, 110)}`);
  for (const a of r.added || []) out.push(`- added (${where(a.where)}): ${clip(a.text)}`);
  for (const x of r.removed || []) out.push(`- removed (${where(x.where)}): ${clip(x.text)}`);
  for (const e of r.edited || []) {
    out.push(`- edited${e.wasAt ? ` and moved (${where(e.wasAt)} → ${where(e.where)})` : ''}:`);
    out.push(`    - was: ${clip(e.from)}`, `    - now: ${clip(e.to)}`);
  }
  for (const w of r.warnings || []) out.push(`- ⚠ ${w}`);
  return out;
};
const section = (title, rows, blurb) => {
  if (!rows.length) return;
  md.push(`## ${title} (${rows.length})`, '');
  if (blurb) md.push(blurb, '');
  for (const r of rows.sort((a, b) => String(a.name).localeCompare(String(b.name)))) {
    md.push(`### ${r.name}${r.active === false ? ' _(disabled here)_' : ''}  \`${r.slug}\``);
    md.push(...detail(r), '');
  }
};

if (review.length) {
  md.push(`## Needs a decision (${review.length})`, '',
    'These pages have no Instructions block, so the text can be read but not which requirements are required at which level. Applying them automatically would flatten the badge; the level split has to be chosen by a person or kept as it is.', '');
  for (const r of review) md.push(`- **${r.name}** \`${r.slug}\` — ${r.status}`);
  md.push('');
}
if (by('new').length) {
  md.push(`## New on the site (${by('new').length})`, '');
  md.push('| Badge | Area | Required rows | Optional | Layout |', '|---|---|---:|---:|---|');
  for (const r of by('new').sort((a, b) => String(a.name).localeCompare(String(b.name)))) {
    md.push(`| ${r.name} \`${r.slug}\` | ${r.category || '?'} | ${r.required} | ${r.optional || r.unassigned} | ${r.layout}${r.warnings.length ? ' ⚠' : ''} |`);
  }
  md.push('');
}
if (by('duplicate').length) {
  md.push(`## Second addresses for badges we hold (${by('duplicate').length})`, '', 'The same badge published under another slug. Not new, and not applied separately.', '');
  for (const r of by('duplicate')) md.push(`- \`${r.slug}\` is **${r.ofName}** \`${r.of}\`${r.ofReadable ? '' : ' — our own address no longer serves it'}`);
  md.push('');
}
if (by('gone').length) {
  md.push(`## Gone from the site (${by('gone').length})`, '', 'Deactivate rather than delete — kids may have these in progress.', '');
  for (const r of by('gone')) md.push(`- **${r.name}** \`${r.slug}\` — ${r.reason}`);
  md.push('');
}
if (by('unreadable').length) {
  md.push(`## Could not be read (${by('unreadable').length})`, '', 'A page was saved for these, so they still exist, but no requirements came out of it. Look at each by hand; nothing here should be applied or deactivated automatically.', '');
  for (const r of by('unreadable')) md.push(`- **${r.name}** \`${r.slug}\` — ${r.reason}`);
  md.push('');
}
section('Restructured', by('restructured'),
  'Rows moved between levels or the optional pool, or the number of optionals to pick changed. These change what a kid is asked to do.');
section('Changed', by('changed'), 'Requirements added or removed; the level structure is the same.');
section('Edited', by('edited'), 'Same requirements, reworded.');
if (by('skipped').length) {
  md.push(`## Skipped — pages that are not badges (${by('skipped').length})`, '');
  for (const r of by('skipped')) md.push(`- \`${r.slug}\` — ${r.reason}`);
  md.push('');
}

mkdirSync(OUT_DIR, { recursive: true });
const stem = join(OUT_DIR, `diff-${basename(SNAPSHOT)}`);
writeFileSync(`${stem}.md`, md.join('\n'));
writeFileSync(`${stem}.json`, JSON.stringify({
  snapshot: basename(SNAPSHOT), library: LIBRARY, generatedAt: new Date().toISOString(), levels: LEVELS, results,
}, null, 2));

console.log(`snapshot ${basename(SNAPSHOT)}: ${files.length} pages vs ${held.size} badges held`);
for (const s of ORDER) if (by(s).length) console.log(`  ${s.padEnd(13)} ${String(by(s).length).padStart(4)}`);
const sum = (k) => results.reduce((n, r) => n + (Array.isArray(r[k]) ? r[k].length : 0), 0);
console.log(`  needs a decision ${review.length}   parser warnings ${warned.length}   teach line reworded on ${teach}`);
console.log(`  requirement rows: ${sum('edited')} edited, ${sum('added')} added, ${sum('removed')} removed, ${sum('moved')} moved`);
console.log(`\nreport  ${stem}.md\ndetail  ${stem}.json`);
