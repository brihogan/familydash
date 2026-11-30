/**
 * Compare one badge as we hold it against one badge as freshly parsed.
 *
 * Both sides are reduced to the shape importBadges.js writes — required rows
 * per level, an optional pool, and a pick count per level — so the diff is of
 * what a refresh would actually change, not of two parser outputs.
 *
 * Text is compared with punctuation, case and spacing stripped. A curly quote
 * becoming a straight one is not an edit; a changed word is.
 */
import { stripLevelRef } from './stripLevelRef.js';

export const LEVELS = ['preschool', 'level1', 'level2', 'level3', 'level4', 'level5'];

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');

// "Teach someone how to do a skill from this badge…" sits on most badges and
// CU reworded it site-wide. It is tracked as one known change, so it does not
// show up as an edit on six hundred badges.
const TEACH = /^teachsomeonehowtodoaskillfromthisbadge/;
export const keyOf = (text) => { const n = norm(text); return TEACH.test(n) ? 'TEACH' : n; };

/** Parser output → what importBadges.js would store. Mirrors its loop exactly. */
export function toImportShape(parsed) {
  const reqs = [];
  const picks = {};
  for (const level of LEVELS) {
    const lv = parsed.levels?.[level];
    if (!lv) continue;
    picks[level] = Math.max(0, (lv.totalRequired ?? 0) - (lv.starredCount ?? 0));
    for (const r of lv.requirements ?? []) {
      if (!r.starred) continue;
      const text = stripLevelRef(r.text ?? '');
      if (text.length > 5) reqs.push({ level, text });
    }
  }
  const opts = (parsed.optionalRequirements ?? [])
    .filter((o) => o.text?.trim())
    .map((o) => ({ number: o.number ?? null, text: o.text.trim(), level: o.level || null }));
  return {
    reqs, opts, picks,
    layout: parsed.layout || 'sections',
    warnings: parsed.warnings || [],
    unassigned: parsed.unassigned || null,
  };
}

/** Rows from seed/badge-library.json (or the DB) → the same shape. */
export function fromLibraryRows(badge, levelRows, optRows) {
  let picks = {};
  try { picks = JSON.parse(badge.level_opt_counts || '{}') || {}; } catch { /* leave empty */ }
  return {
    reqs: [...levelRows].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((r) => ({ level: r.level, text: r.text })),
    opts: optRows.map((o) => ({ text: o.text, level: o.level || null })),
    picks, layout: null, warnings: [], unassigned: null,
  };
}

// Where each distinct text sits: "req:level2", "opt", "opt:level3". A "do all
// requirements" badge repeats a row at every level, so a text can have several.
function placements(shape) {
  const map = new Map();
  const add = (text, where) => {
    const k = keyOf(text);
    if (!k) return;
    if (!map.has(k)) map.set(k, { text, where: new Set() });
    map.get(k).where.add(where);
  };
  for (const r of shape.reqs) add(r.text, `req:${r.level}`);
  for (const o of shape.opts) add(o.text, o.level ? `opt:${o.level}` : 'opt');
  for (const u of shape.unassigned || []) add(u.text, '?');
  for (const v of map.values()) v.where = [...v.where].sort().join(',');
  return map;
}

// Dice coefficient over character bigrams of the normalised text: 1 identical,
// 0 nothing shared. Good at "same requirement, a clause reworded".
export function similarity(a, b) {
  const x = norm(a), y = norm(b);
  if (x === y) return 1;
  if (x.length < 2 || y.length < 2) return 0;
  const grams = new Map();
  for (let i = 0; i < x.length - 1; i++) { const g = x.slice(i, i + 2); grams.set(g, (grams.get(g) || 0) + 1); }
  let hit = 0;
  for (let i = 0; i < y.length - 1; i++) {
    const g = y.slice(i, i + 2), n = grams.get(g) || 0;
    if (n > 0) { grams.set(g, n - 1); hit++; }
  }
  return (2 * hit) / (x.length - 1 + y.length - 1);
}

const EDIT_THRESHOLD = 0.6;

export function diffBadge(current, incoming) {
  const cur = placements(current), next = placements(incoming);
  const unstructured = incoming.layout === 'unstructured';
  const out = {
    added: [], removed: [], edited: [], moved: [], picks: [],
    teachReworded: false, unstructured, warnings: incoming.warnings || [],
  };

  const onlyOld = [], onlyNew = [];
  for (const [k, c] of cur) {
    const n = next.get(k);
    if (!n) { onlyOld.push(c); continue; }
    if (k === 'TEACH' && norm(c.text) !== norm(n.text)) out.teachReworded = true;
    // An unstructured page cannot say where a row belongs, so it cannot have moved it.
    if (!unstructured && c.where !== n.where) out.moved.push({ text: n.text, from: c.where, to: n.where });
  }
  for (const [k, n] of next) if (!cur.has(k)) onlyNew.push(n);

  // Pair what vanished with what appeared, closest first. A pair above the
  // threshold is the same requirement reworded; the rest are real adds/removes.
  const pairs = [];
  for (const o of onlyOld) for (const n of onlyNew) {
    let s = similarity(o.text, n.text);
    // One text being the start of the other is the same requirement with its
    // tail cut or extended — typically a links block the old parse swallowed.
    const a = norm(o.text), b = norm(n.text);
    const [short, long] = a.length <= b.length ? [a, b] : [b, a];
    if (short.length >= 20 && long.startsWith(short)) s = Math.max(s, 0.95);
    if (s >= EDIT_THRESHOLD) pairs.push({ o, n, s });
  }
  pairs.sort((a, b) => b.s - a.s);
  const usedOld = new Set(), usedNew = new Set();
  for (const { o, n, s } of pairs) {
    if (usedOld.has(o) || usedNew.has(n)) continue;
    usedOld.add(o); usedNew.add(n);
    out.edited.push({ from: o.text, to: n.text, similarity: +s.toFixed(2),
      where: n.where, wasAt: !unstructured && o.where !== n.where ? o.where : null });
  }
  for (const o of onlyOld) if (!usedOld.has(o)) out.removed.push({ text: o.text, where: o.where });
  for (const n of onlyNew) if (!usedNew.has(n)) out.added.push({ text: n.text, where: n.where });

  if (!unstructured) {
    for (const lv of LEVELS) {
      const a = current.picks?.[lv] ?? null, b = incoming.picks?.[lv] ?? null;
      if (a !== b) out.picks.push({ level: lv, from: a, to: b });
    }
  }

  const relocated = out.moved.length > 0 || out.edited.some((e) => e.wasAt);
  out.status =
      relocated || out.picks.length          ? 'restructured'
    : out.added.length || out.removed.length ? 'changed'
    : out.edited.length                      ? 'edited'
    : out.teachReworded                      ? 'boilerplate'
    : 'unchanged';
  // A page with no Instructions block can still tell us its text changed, but
  // not how the levels should be split — a person has to decide that.
  out.needsReview = unstructured && out.status !== 'unchanged' && out.status !== 'boilerplate';
  return out;
}
