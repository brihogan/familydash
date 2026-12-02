/**
 * The kind of a badge step (know, make, go, do, social, media, meta), for the
 * Learn / Action / Visit / Share / Earn pills in the app and on paper.
 */

/**
 * → modeOf(badgeId, text, shortText) for one request: the library's kind for
 *   that step's words, or null. A step's own classification (task_steps.ai_mode)
 *   is the caller's fallback.
 */
export function stepModeFinder(db) {
  // What kind of step it is (know, make, go…), from the library row it came
  // from: the step keeps the words it was enrolled with, and the library
  // classifies its own rows. A library refresh can reword a step since, so the
  // match is forgiving: the same words ignoring spacing and punctuation; then
  // the same short title; then one text starting with the other; then the row
  // sharing the most words, if it shares at least half of them.
  const libRows = db.prepare(`
    SELECT badge_id, text, short_text, ai_mode FROM badge_level_requirements WHERE badge_id = ? AND ai_mode IS NOT NULL
    UNION ALL
    SELECT badge_id, text, short_text, ai_mode FROM badge_optional_requirements WHERE badge_id = ? AND ai_mode IS NOT NULL
  `);
  const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const words = (t) => new Set(norm(t).split(' ').filter((w) => w.length > 2));
  const byBadge = new Map();
  const libFor = (badgeId) => {
    if (!byBadge.has(badgeId)) {
      byBadge.set(badgeId, libRows.all(badgeId, badgeId)
        .map((r) => ({ ...r, n: norm(r.text), s: norm(r.short_text), w: words(r.text) })));
    }
    return byBadge.get(badgeId);
  };
  const modeOf = (badgeId, text, short) => {
    const lib = libFor(badgeId);
    const n = norm(text), s = norm(short);
    const hit = lib.find((r) => r.n === n)
      || (s && lib.find((r) => r.s === s))
      || lib.find((r) => r.n.length > 20 && n.length > 20 && (n.startsWith(r.n) || r.n.startsWith(n)));
    if (hit) return hit.ai_mode;
    const w = words(text);
    let best = null, score = 0;
    for (const r of lib) {
      let shared = 0;
      for (const x of w) if (r.w.has(x)) shared++;
      const sc = shared / Math.max(1, Math.min(w.size, r.w.size));
      if (sc > score) { score = sc; best = r; }
    }
    return score >= 0.5 ? best.ai_mode : null;
  };
  return modeOf;
}
