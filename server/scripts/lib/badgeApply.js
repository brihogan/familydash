/**
 * Turn a freshly parsed badge into library rows, carrying across what the page
 * cannot supply.
 *
 * A refresh replaces a badge's requirement rows wholesale, but three things we
 * hold are not on the page and must survive it:
 *   short_text   the one-line step title — kept for any row whose text is
 *                unchanged, and for a reworded row (the title still fits)
 *   pick links   a kid's chosen optionals point at optional rows; importBadge-
 *                Library re-links them by text, so a reworded optional carries
 *                `was` (its old text) for that importer to follow
 *   identity     ids, slugs, descriptions, images and emoji stay as they are
 */
import { diffBadge, fromLibraryRows, keyOf } from './badgeDiff.js';

export const KNOWN_AREAS = [
  'Discover Agriculture', 'Discover Art', 'Discover Character', 'Discover Health & Safety',
  'Discover the Home', 'Discover Knowledge', 'Discover the Outdoors',
  'Discover Science & Technology', 'Discover the World',
];

export const decodeEntities = (s) => String(s ?? '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&nbsp;/g, ' ').normalize('NFKC').replace(/\s+/g, ' ').trim();

// "Field Trips Badge (Specific)" → "Field Trips (Specific)", the way our names read.
export const cleanBadgeName = (raw) => decodeEntities(raw).replace(/\s+Badge\b/i, '').trim();
export const nameKey = (name) => cleanBadgeName(name).toLowerCase().replace(/[^a-z0-9]+/g, '');

/**
 * New requirement rows for one badge we already hold.
 * `current` = { levelRows, optRows } as in the library; `shape` = toImportShape().
 */
export function rebuildRows(badge, current, shape) {
  const d = diffBadge(fromLibraryRows(badge, current.levelRows, current.optRows), shape);

  const shortByKey = new Map();
  for (const r of [...current.levelRows, ...current.optRows]) {
    const k = keyOf(r.text);
    if (r.short_text && !shortByKey.has(k)) shortByKey.set(k, r.short_text);
  }
  const editedFrom = new Map(d.edited.map((e) => [keyOf(e.to), e]));
  const shortFor = (text) => {
    const k = keyOf(text);
    if (shortByKey.has(k)) return shortByKey.get(k);
    const e = editedFrom.get(k);
    return (e && shortByKey.get(keyOf(e.from))) || null;
  };

  const levelRows = shape.reqs.map((r, i) => ({
    badge_id: badge.id, level: r.level, sort_order: i, text: r.text, short_text: shortFor(r.text),
  }));
  const optRows = shape.opts.map((o, i) => {
    const row = {
      badge_id: badge.id, req_number: o.number ?? i + 1, text: o.text, level: o.level || null,
      short_text: shortFor(o.text),
    };
    // A reworded optional: tell the importer what it used to say, so a kid who
    // picked it stays linked to it.
    const e = editedFrom.get(keyOf(o.text));
    if (e && /opt/.test(e.wasAt || e.where)) row.was = e.from;
    return row;
  });
  return { levelRows, optRows, level_opt_counts: JSON.stringify(shape.picks), diff: d };
}

/** A badge row for something on the site that we have never held. */
export function newBadgeRow({ id, slug, parsed, shape, snapshotDate, active }) {
  const category = decodeEntities(parsed.category || '');
  return {
    id,
    name: cleanBadgeName(parsed.name || slug),
    slug,
    category: KNOWN_AREAS.includes(category) ? category : '',
    author: decodeEntities(parsed.author || ''),
    image_file: null,
    is_specific: parsed.isSpecific || /specific/i.test(slug) ? 1 : 0,
    note: parsed.note ? decodeEntities(parsed.note) : null,
    source_url: `https://curiosityuntamed.com/badges/${slug}/`,
    level_opt_counts: JSON.stringify(shape.picks),
    is_active: active ? 1 : 0,
    created_at: `${snapshotDate} 00:00:00`,
    description: '',
    emoji: null,
    is_award: 0,
    award_type: null,
    award_config: null,
    scraped_at: snapshotDate,
  };
}

/**
 * Decide what to do with one page. Pure: returns the action, changes nothing.
 *   update      replace the badge's rows with the page's
 *   keep        nothing to do
 *   skip        leave the badge exactly as it is, and say why
 *   deactivate  the page is gone (HTTP 404) — hide the badge, keep its rows
 */
export function decide(result) {
  const s = result.status;
  if (s === 'gone') {
    return /\b404\b/.test(result.reason || '')
      ? { action: 'deactivate', reason: 'the page returns 404' }
      : { action: 'skip', reason: `not fetched (${result.reason}) — take the snapshot again` };
  }
  if (s === 'unreadable') return { action: 'skip', reason: result.reason };
  if (result.unstructured) {
    return result.needsReview
      ? { action: 'skip', reason: 'no Instructions block and the text changed — the level split needs choosing by hand' }
      : { action: 'keep', reason: 'no Instructions block, text unchanged' };
  }
  if (s === 'unchanged') return { action: 'keep', reason: 'unchanged' };
  return { action: 'update', reason: s };
}
