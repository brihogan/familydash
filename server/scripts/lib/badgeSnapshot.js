/**
 * Read a snapshot folder and line every page up against the library.
 * Shared by diffBadgeSnapshot.js (which reports) and applyBadgeSnapshot.js
 * (which acts), so the two can never disagree about what a page says.
 */
import { readFileSync, readdirSync, existsSync } from 'fs';
import { join } from 'path';
import { parseBadgeHtml } from '../scrapeCuBadges.js';
import { toImportShape, fromLibraryRows, diffBadge } from './badgeDiff.js';
import { nameKey } from './badgeApply.js';

export const pageSlug = (b) => (b.source_url || '').replace(/.*\/badges\//, '').replace(/\/+$/, '') || b.slug;

/** Library rows grouped per badge, and badges keyed by the page they came from. */
export function indexLibrary(lib) {
  const levelRows = new Map(), optRows = new Map();
  for (const r of lib.levelReqs) { if (!levelRows.has(r.badge_id)) levelRows.set(r.badge_id, []); levelRows.get(r.badge_id).push(r); }
  for (const r of lib.optReqs)   { if (!optRows.has(r.badge_id))   optRows.set(r.badge_id, []);   optRows.get(r.badge_id).push(r); }
  const held = new Map();
  for (const b of lib.badges) {
    if (b.is_award) continue;
    const rows = { levelRows: levelRows.get(b.id) || [], optRows: optRows.get(b.id) || [] };
    held.set(pageSlug(b), { badge: b, rows, shape: fromLibraryRows(b, rows.levelRows, rows.optRows) });
  }
  return { held, levelRows, optRows };
}

/**
 * → { results, pages, files, manifest }
 *   results  one entry per badge held and per page saved (see diffBadgeSnapshot.js for statuses)
 *            — a saved page named like a badge we hold comes back as `duplicate`, not `new`
 *   pages    slug → { parsed, shape } for every page that could be read
 */
export function scanSnapshot(dir, held, only = new Set()) {
  const manifest = existsSync(join(dir, '_manifest.json'))
    ? JSON.parse(readFileSync(join(dir, '_manifest.json'), 'utf8')) : null;
  const failedFetch = new Map((manifest?.failed || []).map((f) => [f.slug, f.error]));
  const files = readdirSync(dir).filter((f) => f.endsWith('.html')).map((f) => f.replace(/\.html$/, '')).sort();

  const results = [], pages = new Map(), seen = new Set();
  for (const slug of files) {
    if (only.size && !only.has(slug)) continue;
    seen.add(slug);
    const html = readFileSync(join(dir, `${slug}.html`), 'utf8');
    const mine = held.get(slug);
    const name = mine?.badge.name;
    const cannot = (reason) => results.push({ slug, name, id: mine?.badge.id, status: mine ? 'unreadable' : 'skipped', reason });
    if (/<title>\s*Unauthorized Access/i.test(html)) { cannot('saved page is the members-only wall — the cookie had expired'); continue; }
    let parsed;
    try { parsed = parseBadgeHtml(slug, html); } catch (e) { cannot(`parse failed: ${e.message}`); continue; }
    const shape = toImportShape(parsed);
    if (!(shape.reqs.length + shape.opts.length + (shape.unassigned?.length || 0))) {
      cannot('the page is there but has no numbered requirements'); continue;
    }
    pages.set(slug, { parsed, shape });
    if (!mine) {
      results.push({
        slug, name: parsed.name || slug, status: 'new', layout: shape.layout, category: parsed.category || null,
        required: shape.reqs.length, optional: shape.opts.length, unassigned: shape.unassigned?.length || 0,
        pickCounts: shape.picks, warnings: shape.warnings, needsReview: shape.layout === 'unstructured',
      });
      continue;
    }
    results.push({ slug, name, id: mine.badge.id, active: !!mine.badge.is_active, layout: shape.layout, ...diffBadge(mine.shape, shape) });
  }
  for (const [slug, mine] of held) {
    if (seen.has(slug) || (only.size && !only.has(slug))) continue;
    results.push({ slug, name: mine.badge.name, id: mine.badge.id, active: !!mine.badge.is_active,
      status: 'gone', reason: failedFetch.get(slug) || 'no page in the snapshot' });
  }
  // A page we do not hold, carrying the name of a badge we do, is that badge at
  // a second address (CU serves several under two slugs) — not a new badge.
  const heldByName = new Map();
  for (const [slug, h] of held) {
    const k = nameKey(h.badge.name);
    heldByName.set(k, heldByName.has(k) ? null : slug);     // null: two of ours share the name, so no claim
  }
  for (const r of results) {
    if (r.status !== 'new') continue;
    const of = heldByName.get(nameKey(r.name));
    if (of) Object.assign(r, { status: 'duplicate', of, ofName: held.get(of).badge.name, ofReadable: pages.has(of) });
  }
  return { results, pages, files, manifest };
}
