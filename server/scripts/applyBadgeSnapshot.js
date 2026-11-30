#!/usr/bin/env node
/**
 * Apply a snapshot of Curiosity Untamed badge pages to the library.
 *
 *   node server/scripts/applyBadgeSnapshot.js            # dry run — writes a plan, changes nothing
 *   node server/scripts/applyBadgeSnapshot.js --write    # rewrite seed/badge-library.json (+ badges.json)
 *       [--snapshot=../CuriosityUntamed/raw-2026-11-30]  default: newest raw-* folder
 *       [--library=seed/badge-library.json]
 *       [--out=out/badge-refresh]
 *       [--slugs=a,b,c]        apply only these pages
 *       [--activate-new]       add new badges switched on (default: off, until they have art + a description)
 *       [--skip-source]        with --write: leave CuriosityUntamed/badges.json alone (for trial runs on a copy)
 *
 * Step three of a library refresh (1: scrapeCuBadges.js --mode=snapshot,
 * 2: diffBadgeSnapshot.js). It rewrites the LIBRARY SNAPSHOT, not a database:
 * the seed is what importBadgeLibrary.js loads into dev and prod, and it holds
 * things no CU page does (step titles, descriptions, emoji, images, awards).
 *
 * What happens to each badge:
 *   update      rows replaced with the page's; step titles carried over where
 *               the text is unchanged or merely reworded
 *   keep        unchanged
 *   skip        left exactly as it is — unreadable page, a failed fetch, or a
 *               page with no Instructions block whose text changed
 *   deactivate  page returns 404: is_active → 0, rows kept
 *   rename      our address for a badge has stopped serving it but the badge
 *               lives on at another: point it there and update from that page
 *   add         genuinely new: appended with a fresh id, switched off by default
 *
 * Kids' work in progress is not touched here or by the importer: a task set
 * keeps the steps it was created with. Reworded optionals carry `was` so the
 * importer can keep a kid's pick linked to them.
 *
 * After --write:  node server/scripts/importBadgeLibrary.js   (dev, then prod)
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, statSync } from 'fs';
import { join, dirname, basename, resolve } from 'path';
import { fileURLToPath } from 'url';
import { indexLibrary, scanSnapshot } from './lib/badgeSnapshot.js';
import { rebuildRows, newBadgeRow, decide, cleanBadgeName } from './lib/badgeApply.js';
import { LEVELS } from './lib/badgeDiff.js';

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
const WRITE    = !!args.write;
if (!SNAPSHOT || !existsSync(SNAPSHOT) || !statSync(SNAPSHOT).isDirectory()) {
  console.error('No snapshot folder found. Take one first:\n  node server/scripts/scrapeCuBadges.js --mode=snapshot');
  process.exit(1);
}
const SNAP_DATE = (basename(SNAPSHOT).match(/\d{4}-\d{2}-\d{2}/) || [new Date().toISOString().slice(0, 10)])[0];

const lib = JSON.parse(readFileSync(LIBRARY, 'utf8'));
const { held } = indexLibrary(lib);
const { results, pages, manifest } = scanSnapshot(SNAPSHOT, held, ONLY);

// ── plan ────────────────────────────────────────────────────────────────────
const plan = new Map();                    // held page-slug → { action, reason, built?, page?, sourceUrl? }

const build = (slug, pageSlugUsed) => {
  const h = held.get(slug), page = pages.get(pageSlugUsed);
  const built = rebuildRows(h.badge, h.rows, page.shape);
  if (h.rows.levelRows.length && !built.levelRows.length) {
    return { action: 'skip', reason: 'the page yields no required rows where we hold some — refusing to empty the badge' };
  }
  return { action: 'update', built, page };
};

for (const r of results) {
  if (r.status === 'new' || r.status === 'skipped' || r.status === 'duplicate') continue;
  const d = decide(r);
  plan.set(r.slug, d.action === 'update' ? { ...d, ...build(r.slug, r.slug), result: r } : { ...d, result: r });
}

const adds = [];
for (const r of results.filter((x) => x.status === 'new').sort((a, b) => a.slug.localeCompare(b.slug))) {
  const page = pages.get(r.slug);
  if (page.shape.layout === 'unstructured') { adds.push({ slug: r.slug, action: 'skip', reason: 'new page with no Instructions block', name: cleanBadgeName(r.name) }); continue; }
  adds.push({ slug: r.slug, action: 'add', page, name: cleanBadgeName(r.name) });
}
// A second address for a badge we hold. While our own address still serves the
// badge there is nothing to do; if it has stopped, follow the badge to the
// address that works.
const duplicates = results.filter((x) => x.status === 'duplicate');
for (const r of duplicates) {
  if (r.ofReadable) continue;
  const b = build(r.of, r.slug);
  plan.set(r.of, b.action === 'skip' ? { ...b, result: plan.get(r.of)?.result }
    : { ...b, action: 'rename', reason: `our address no longer serves it; now at /badges/${r.slug}/`,
        sourceUrl: `https://curiosityuntamed.com/badges/${r.slug}/`, result: plan.get(r.of)?.result });
}

// ── apply to a copy ─────────────────────────────────────────────────────────
const out = structuredClone(lib);
const badgeById = new Map(out.badges.map((b) => [b.id, b]));
const replace = new Map();                 // badge_id → { levelRows, optRows }
for (const [slug, p] of plan) {
  const b = badgeById.get(held.get(slug).badge.id);
  if (p.action === 'deactivate') b.is_active = 0;
  if (p.action === 'update' || p.action === 'rename') {
    replace.set(b.id, p.built);
    b.level_opt_counts = p.built.level_opt_counts;
    if (p.sourceUrl) b.source_url = p.sourceUrl;
  }
}
let nextId = Math.max(...out.badges.map((b) => b.id));
const appended = { level: [], opt: [] };
for (const a of adds.filter((x) => x.action === 'add')) {
  const row = newBadgeRow({ id: ++nextId, slug: a.slug, parsed: a.page.parsed, shape: a.page.shape,
    snapshotDate: SNAP_DATE, active: !!args['activate-new'] });
  a.id = row.id;
  out.badges.push(row);
  a.page.shape.reqs.forEach((r, i) => appended.level.push({ badge_id: row.id, level: r.level, sort_order: i, text: r.text, short_text: null }));
  a.page.shape.opts.forEach((o, i) => appended.opt.push({ badge_id: row.id, req_number: o.number ?? i + 1, text: o.text, level: o.level || null, short_text: null }));
}
// Replace each badge's block where it already sits, so the file's order — and
// its diff — stays as quiet as a rewrite this size can be.
const swap = (rows, key) => {
  const done = new Set(), res = [];
  for (const r of rows) {
    const rep = replace.get(r.badge_id);
    if (!rep) { res.push(r); continue; }
    if (!done.has(r.badge_id)) { done.add(r.badge_id); res.push(...rep[key]); }
  }
  for (const [id, rep] of replace) if (!done.has(id)) res.push(...rep[key]);   // held no rows before
  return res;
};
out.levelReqs = [...swap(out.levelReqs, 'levelRows'), ...appended.level];
out.optReqs   = [...swap(out.optReqs, 'optRows'), ...appended.opt];
out.metadata = { ...out.metadata, badgeCount: out.badges.length, levelReqCount: out.levelReqs.length,
  optReqCount: out.optReqs.length, refreshedFrom: basename(SNAPSHOT), refreshedAt: new Date().toISOString() };

// ── report ──────────────────────────────────────────────────────────────────
const of = (a) => [...plan.entries()].filter(([, p]) => p.action === a);
const count = (rows, pred) => rows.filter(pred).length;
const titled = (rows) => count(rows, (r) => r.short_text);
const before = { lvl: lib.levelReqs.length, opt: lib.optReqs.length, titled: titled(lib.levelReqs) + titled(lib.optReqs) };
const after  = { lvl: out.levelReqs.length, opt: out.optReqs.length, titled: titled(out.levelReqs) + titled(out.optReqs) };
const relinked = count(out.optReqs, (r) => r.was);
const morePicks = [];
for (const [slug, p] of plan) {
  if (p.action !== 'update' && p.action !== 'rename') continue;
  const was = held.get(slug).shape.picks, now = JSON.parse(p.built.level_opt_counts);
  const up = LEVELS.filter((l) => was[l] != null && now[l] != null && now[l] > was[l]).map((l) => `${l} ${was[l]}→${now[l]}`);
  if (up.length) morePicks.push({ name: held.get(slug).badge.name, slug, up });
}
const warned = [...plan.entries()].filter(([, p]) => (p.action === 'update' || p.action === 'rename') && p.page.shape.warnings.length);
const addList = adds.filter((a) => a.action === 'add');

const md = [`# Badge refresh — ${WRITE ? 'applied' : 'plan (dry run, nothing written)'}`, '',
  `Snapshot \`${basename(SNAPSHOT)}\` → \`${args.library || 'seed/badge-library.json'}\``, '',
  '| Action | Badges |', '|---|---:|',
  `| update | ${of('update').length} |`, `| rename (update from a new address) | ${of('rename').length} |`,
  `| keep (unchanged) | ${of('keep').length} |`, `| skip (left as it is) | ${of('skip').length + adds.filter((a) => a.action === 'skip').length} |`,
  `| deactivate (page is gone) | ${of('deactivate').length} |`,
  `| add (new${args['activate-new'] ? '' : ', switched off'}) | ${addList.length} |`, '',
  '| | Before | After |', '|---|---:|---:|',
  `| badges | ${lib.badges.length} | ${out.badges.length} |`,
  `| required rows | ${before.lvl} | ${after.lvl} |`, `| optional rows | ${before.opt} | ${after.opt} |`,
  `| rows with a short step title | ${before.titled} | ${after.titled} |`, '',
  `${relinked} reworded optionals carry their old text, so kids who picked them stay linked.`, ''];
const list = (title, rows, blurb) => { if (!rows.length) return; md.push(`## ${title} (${rows.length})`, ''); if (blurb) md.push(blurb, ''); md.push(...rows, ''); };
list('Left as they are', [
  ...of('skip').map(([slug, p]) => `- **${held.get(slug).badge.name}** \`${slug}\` — ${p.reason}`),
  ...adds.filter((a) => a.action === 'skip').map((a) => `- **${a.name}** \`${a.slug}\` — ${a.reason}`),
], 'Nothing changes for these. Each needs a person to look at it.');
list('Deactivated', of('deactivate').map(([slug, p]) => `- **${held.get(slug).badge.name}** \`${slug}\` — ${p.reason}`),
  'Hidden from the library; rows and any work in progress are kept.');
list('Renamed', of('rename').map(([slug, p]) => `- **${held.get(slug).badge.name}** \`${slug}\` — ${p.reason}`));
list('Second addresses, ignored', duplicates.filter((r) => r.ofReadable).map((r) => `- \`${r.slug}\` is **${r.ofName}** \`${r.of}\``),
  'The site serves these badges under two slugs. Ours still works, so nothing changes.');
list('Added', addList.map((a) => `- **${a.name}** \`${a.slug}\` (id ${a.id}) — ${a.page.shape.reqs.length} required, ${a.page.shape.opts.length} optional${a.page.shape.warnings.length ? ' ⚠' : ''}`),
  args['activate-new'] ? 'Switched on.' : 'Switched off until they have an image, a description and step titles.');
list('Pick counts that go UP', morePicks.map((m) => `- **${m.name}** \`${m.slug}\` — ${m.up.join(', ')}`),
  'The app reads the pick count from the badge, not from the enrollment. A kid already working one of these at that level will be asked for more optionals after the import. Run `refreshImpact.js` against the live database to see whether anyone is.');
list('Updated despite a parser warning', warned.map(([slug, p]) => `- **${held.get(slug).badge.name}** \`${slug}\` — ${p.page.shape.warnings.join('; ')}`),
  'The page itself is inconsistent. Worth a glance after applying.');

mkdirSync(OUT_DIR, { recursive: true });
const planFile = join(OUT_DIR, `apply-${basename(SNAPSHOT)}.md`);
writeFileSync(planFile, md.join('\n'));

if (WRITE) {
  writeFileSync(LIBRARY, JSON.stringify(out, null, 2));
  // Keep the scrape source in step, or the next importBadges.js run would put
  // the old edition back.
  const BADGES_JSON = join(CU_DIR, 'badges.json');
  if (existsSync(BADGES_JSON) && !args['skip-source']) {
    const cu = JSON.parse(readFileSync(BADGES_JSON, 'utf8'));
    const bySlug = new Map(cu.badges.map((b) => [b.slug, b]));
    const put = (slug, page, url) => {
      const fields = { levels: page.parsed.levels, optionalRequirements: page.parsed.optionalRequirements,
        layout: page.parsed.layout, refreshedFrom: basename(SNAPSHOT) };
      const e = bySlug.get(slug);
      if (e) Object.assign(e, fields, url ? { url } : {});
      else cu.badges.push({ ...page.parsed, name: cleanBadgeName(page.parsed.name || slug), slug, url: url || `https://curiosityuntamed.com/badges/${slug}/`, ...fields });
    };
    for (const [slug, p] of plan) {
      if (p.action === 'update' || p.action === 'rename') put(slug, p.page, p.sourceUrl);
      // A badge the SEED already has right may still be stale here (it was
      // corrected in the library without touching this file), so bring every
      // readable, structured page across — not only the ones that changed.
      else if (p.action === 'keep' && pages.has(slug) && pages.get(slug).shape.layout !== 'unstructured') put(slug, pages.get(slug));
    }
    for (const a of addList) put(a.slug, a.page);
    cu.metadata = { ...cu.metadata, totalBadges: cu.badges.length,
      lastRefresh: { date: new Date().toISOString().slice(0, 10), source: basename(SNAPSHOT), updated: of('update').length + of('rename').length, added: addList.length } };
    writeFileSync(BADGES_JSON, JSON.stringify(cu, null, 2));
  }
}

console.log(`${WRITE ? 'APPLIED' : 'DRY RUN'} — snapshot ${basename(SNAPSHOT)}${manifest ? '' : ' (no manifest: snapshot may be incomplete)'}`);
console.log(`  update ${of('update').length}   rename ${of('rename').length}   keep ${of('keep').length}   skip ${of('skip').length + adds.filter((a) => a.action === 'skip').length}   deactivate ${of('deactivate').length}   add ${addList.length}`);
console.log(`  required rows ${before.lvl} → ${after.lvl}   optional rows ${before.opt} → ${after.opt}   step titles ${before.titled} → ${after.titled}`);
console.log(`  reworded optionals kept linked: ${relinked}   pick counts going up: ${morePicks.length} badges   updated with warnings: ${warned.length}`);
console.log(`\nplan  ${planFile}`);
console.log(WRITE ? `wrote ${LIBRARY}\nnext  node server/scripts/importBadgeLibrary.js` : 'nothing written — re-run with --write to apply');
