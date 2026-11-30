#!/usr/bin/env node
/**
 * Import a badge/award library snapshot (produced by `exportBadgeLibrary.js`)
 * into the current environment's DB. Idempotent: safe to re-run.
 *
 *   node server/scripts/importBadgeLibrary.js [--in=seed/badge-library.json] [--dry-run]
 *
 * --dry-run does the whole import inside a transaction, reports what it would
 * mean for kids' work in progress, and rolls back. Run it against the live DB
 * before a refresh: it names every badge-in-progress whose pick count would
 * rise, and every kid who would lose the link on two or more picks.
 *
 * Strategy:
 *   • badges → INSERT OR REPLACE by id (preserves the same ids across envs
 *     so award_config's references stay valid and existing task_sets'
 *     badge_id pointers keep working).
 *   • badge_level_requirements + badge_optional_requirements → DELETE all
 *     and re-insert. These are derivative content of the badge library —
 *     no user data lives here, and the importer is the source of truth.
 *
 * User-specific tables (users, task_sets, task_assignments,
 * task_step_completions, etc.) are NEVER touched. Existing kid
 * enrollments + completions are preserved.
 */

import { readFileSync, existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import Database from 'better-sqlite3';

const __dirname = dirname(fileURLToPath(import.meta.url));

const args = process.argv.slice(2);
const inArg = args.find((a) => a.startsWith('--in='))?.split('=')[1];
const IN    = inArg || join(__dirname, '../../seed/badge-library.json');
const DRY   = args.includes('--dry-run');

// DB path: prefer the env var that the server uses, otherwise repo-relative.
const DB_PATH = process.env.DATABASE_PATH
  || (existsSync('/data/family.db') ? '/data/family.db' : join(__dirname, '../../data/family.db'));

if (!existsSync(IN)) {
  console.error(`Snapshot not found at ${IN}`);
  process.exit(1);
}
if (!existsSync(DB_PATH)) {
  console.error(`Database not found at ${DB_PATH}`);
  process.exit(1);
}

const snapshot = JSON.parse(readFileSync(IN, 'utf8'));
console.log(`Loading snapshot from ${IN}`);
console.log(`  badges:     ${snapshot.badges?.length || 0}`);
console.log(`  levelReqs:  ${snapshot.levelReqs?.length || 0}`);
console.log(`  optReqs:    ${snapshot.optReqs?.length || 0}`);
console.log(`  exportedAt: ${snapshot.metadata?.exportedAt || '?'}`);

const db = new Database(DB_PATH);
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');

const upsertBadge = db.prepare(`
  INSERT INTO badges (
    id, name, slug, category, author, image_file, is_specific, note,
    source_url, level_opt_counts, is_active, created_at, description, emoji,
    is_award, award_type, award_config, scraped_at
  ) VALUES (
    @id, @name, @slug, @category, @author, @image_file, @is_specific, @note,
    @source_url, @level_opt_counts, @is_active, @created_at, @description, @emoji,
    @is_award, @award_type, @award_config, @scraped_at
  )
  ON CONFLICT(id) DO UPDATE SET
    name             = excluded.name,
    slug             = excluded.slug,
    category         = excluded.category,
    author           = excluded.author,
    image_file       = excluded.image_file,
    is_specific      = excluded.is_specific,
    note             = excluded.note,
    source_url       = excluded.source_url,
    level_opt_counts = excluded.level_opt_counts,
    is_active        = excluded.is_active,
    description      = excluded.description,
    emoji            = excluded.emoji,
    is_award         = excluded.is_award,
    award_type       = excluded.award_type,
    award_config     = excluded.award_config,
    scraped_at       = excluded.scraped_at
`);

const clearLevelReqs = db.prepare('DELETE FROM badge_level_requirements');
const clearOptReqs   = db.prepare('DELETE FROM badge_optional_requirements');
const insertLevelReq = db.prepare(
  'INSERT INTO badge_level_requirements (badge_id, level, sort_order, text, short_text) VALUES (?, ?, ?, ?, ?)'
);
const insertOptReq = db.prepare(
  'INSERT INTO badge_optional_requirements (badge_id, req_number, text, level, short_text) VALUES (?, ?, ?, ?, ?)'
);

// Snapshot the current optional-req IDs by (badge_id, normalized text)
// BEFORE we clear them. task_steps.badge_opt_req_id rows on the live DB
// point at these IDs — once we wipe + re-insert, the new IDs differ and
// every kid's "Your Picks" list would be orphaned. We rebuild the
// mapping post-insert and rewrite task_steps to the new IDs so existing
// enrollments stay coherent.
const normalizeText = (s) => (s || '').replace(/\s+/g, ' ').trim().toLowerCase();
const oldOptRows = db.prepare(
  'SELECT id, badge_id, text, level FROM badge_optional_requirements'
).all();

// task_steps.badge_opt_req_id is ON DELETE SET NULL, so the DELETE below
// blanks every kid's pick link the moment it runs. (The original remap here
// updated `WHERE badge_opt_req_id = <old id>` AFTER that delete, matched
// nothing, and reported "Remapped 0" on every import.) So take the links
// first, and put each one back by task_step id once the new rows exist.
const pickLinks = db.prepare(
  'SELECT id, badge_opt_req_id AS ref FROM task_steps WHERE badge_opt_req_id IS NOT NULL'
).all();
const oldOptById = new Map(oldOptRows.map((r) => [r.id, r]));
const relinkStep = db.prepare('UPDATE task_steps SET badge_opt_req_id = ? WHERE id = ?');

// The AI tutor's classification of each requirement (classifyBadgeSteps.js)
// lives only in the DB — the snapshot does not carry it — so a plain
// delete-and-reinsert blanks all of it. Save it by badge + text and put it
// back on every row that still says the same thing; only rows whose text is
// new or reworded then need classifying again.
const savedAi = {};
for (const table of ['badge_level_requirements', 'badge_optional_requirements']) {
  try {
    savedAi[table] = db.prepare(
      `SELECT badge_id, text, ai_mode, ai_opener, ai_classified_at FROM ${table} WHERE ai_mode IS NOT NULL`
    ).all();
  } catch { savedAi[table] = null; }          // an older DB without the tutor columns
}

// What each badge asks for today, before the snapshot overwrites it.
const picksBefore = new Map(
  db.prepare('SELECT id, level_opt_counts FROM badges').all().map((b) => [b.id, b.level_opt_counts])
);
class DryRunRollback extends Error {}

const run = db.transaction(() => {
  let upserts = 0;
  for (const b of snapshot.badges || []) {
    upsertBadge.run(b);
    upserts++;
  }

  clearLevelReqs.run();
  let lrCount = 0;
  for (const r of snapshot.levelReqs || []) {
    insertLevelReq.run(r.badge_id, r.level, r.sort_order, r.text, r.short_text ?? null);
    lrCount++;
  }

  clearOptReqs.run();
  let orCount = 0;
  // A refreshed snapshot marks a reworded optional with `was` — the text it
  // replaced. Remember which new row each old wording became, so a kid who
  // picked the old wording stays linked to the new one.
  const newIdByOldText = new Map();
  for (const o of snapshot.optReqs || []) {
    const res = insertOptReq.run(o.badge_id, o.req_number, o.text, o.level || null, o.short_text ?? null);
    if (o.was) newIdByOldText.set(`${o.badge_id}|${normalizeText(o.was)}`, Number(res.lastInsertRowid));
    orCount++;
  }

  // Build new-ID map and rewrite task_steps.badge_opt_req_id so existing
  // optional picks still resolve. Only updates rows whose old ID maps to
  // a new row (matched by badge_id + level + normalized text); rows that
  // no longer have a matching opt req keep their stale ID (rare — only
  // happens if a badge's optional was removed between exports).
  const newOptRows = db.prepare(
    'SELECT id, badge_id, text, level FROM badge_optional_requirements'
  ).all();
  const newByKey = new Map();
  // Same text on the same badge, whatever level it is scoped to. CU's newer
  // layout pools optionals that used to belong to one level, and that alone
  // must not orphan a pick. Ambiguous (same text at two levels) → no fallback.
  const newByText = new Map();
  for (const r of newOptRows) {
    const key = `${r.badge_id}|${r.level || ''}|${normalizeText(r.text)}`;
    newByKey.set(key, r.id);
    const loose = `${r.badge_id}|${normalizeText(r.text)}`;
    newByText.set(loose, newByText.has(loose) ? null : r.id);
  }
  // Put each pick back on the row it was on. In order of confidence:
  //   same badge, same level scope, same text
  //   same badge, same text, different level scope (pooled by a newer layout)
  //   same badge, text reworded — the snapshot row says what it `was`
  // A pick whose optional the new edition dropped has nowhere to go: the kid's
  // step stays exactly as it is, but unlinked.
  let relinked = 0, followedRewording = 0, dropped = 0;
  const droppedStepIds = [];
  for (const link of pickLinks) {
    const o = oldOptById.get(link.ref);
    if (!o) { dropped++; continue; }           // was already dangling before this import
    const exact = `${o.badge_id}|${o.level || ''}|${normalizeText(o.text)}`;
    const loose = `${o.badge_id}|${normalizeText(o.text)}`;
    const direct = newByKey.get(exact) ?? newByText.get(loose);
    const id = direct ?? newIdByOldText.get(loose);
    if (!id) { dropped++; droppedStepIds.push(link.id); continue; }
    relinkStep.run(id, link.id);
    if (direct) relinked++; else followedRewording++;
  }

  for (const [table, saved] of Object.entries(savedAi)) {
    if (!saved || !saved.length) continue;
    const byKey = new Map(saved.map((r) => [`${r.badge_id}|${normalizeText(r.text)}`, r]));
    const put = db.prepare(`UPDATE ${table} SET ai_mode = ?, ai_opener = ?, ai_classified_at = ? WHERE id = ?`);
    const rows = db.prepare(`SELECT id, badge_id, text FROM ${table}`).all();
    let kept = 0;
    for (const row of rows) {
      const a = byKey.get(`${row.badge_id}|${normalizeText(row.text)}`);
      if (a) { put.run(a.ai_mode, a.ai_opener, a.ai_classified_at, row.id); kept++; }
    }
    console.log(`Tutor classification (${table.replace('badge_', '').replace(/_/g, ' ')}): kept on ${kept} of ${rows.length} rows`
      + (kept < rows.length ? ` — ${rows.length - kept} need classifyBadgeSteps.js` : ''));
  }

  // ── what this means for work in progress ─────────────────────────────────
  // The app reads a badge's pick count live, so a count that rises reaches
  // kids who are already part-way through.
  const inProgress = db.prepare(`
    SELECT ts.id AS set_id, ts.name AS badge, ts.badge_id, ts.badge_level, u.name AS kid
    FROM task_sets ts
    JOIN task_assignments ta ON ta.task_set_id = ts.id
    JOIN users u ON u.id = ta.user_id
    WHERE ts.badge_id IS NOT NULL AND ts.is_active = 1
  `).all();
  const pick = (json, level) => { try { return JSON.parse(json || '{}')[level] ?? null; } catch { return null; } };
  const nowById = new Map((snapshot.badges || []).map((b) => [b.id, b.level_opt_counts]));
  const rises = inProgress.map((e) => ({ ...e, was: pick(picksBefore.get(e.badge_id), e.badge_level), now: pick(nowById.get(e.badge_id), e.badge_level) }))
    .filter((e) => e.was != null && e.now != null && e.now > e.was);
  const unlinkedBySet = new Map();
  for (const id of droppedStepIds) {
    const st = db.prepare('SELECT task_set_id FROM task_steps WHERE id = ?').get(id);
    if (st) unlinkedBySet.set(st.task_set_id, (unlinkedBySet.get(st.task_set_id) || 0) + 1);
  }
  const hurt = inProgress.filter((e) => (unlinkedBySet.get(e.set_id) || 0) >= 2);
  console.log(`Badges in progress: ${inProgress.length}`);
  if (rises.length) {
    console.log(`  ${rises.length} would be asked for MORE optionals (the badge's pick count rises at their level):`);
    for (const e of rises) console.log(`    ${e.kid} — ${e.badge} (${e.badge_level}): ${e.was} → ${e.now}`);
  } else console.log('  none sees its pick count rise');
  if (hurt.length) {
    console.log(`  ${hurt.length} would lose the link on two or more picks, and be asked to choose again:`);
    for (const e of hurt) console.log(`    ${e.kid} — ${e.badge}: ${unlinkedBySet.get(e.set_id)} picks`);
  } else console.log('  none loses the link on two or more picks');

  console.log(`Upserted ${upserts} badges`);
  console.log(`Inserted ${lrCount} level requirements`);
  console.log(`Inserted ${orCount} optional requirements`);
  console.log(`Kids' optional picks: ${pickLinks.length} linked before the import`);
  console.log(`  ${relinked} kept on the same requirement, ${followedRewording} followed a rewording`);
  if (dropped > 0) {
    console.log(`  ${dropped} are on optionals this edition no longer has — the step is kept, unlinked.`);
    console.log('  The app counts all unlinked picks on one badge as ONE pick, so a kid with two or more');
    console.log('  of these on the same badge will be asked to choose again.');
  }
  if (DRY) throw new DryRunRollback();
});

try {
  run();
} catch (e) {
  if (!(e instanceof DryRunRollback)) throw e;
  console.log('\nDRY RUN — rolled back. The database is exactly as it was.');
  db.close();
  process.exit(0);
}

// ─── Repair: task_steps with broken badge_opt_req_id ─────────────────────
// Heals two kinds of broken optional refs that show up as "no selection"
// in the picker modal:
//   1. STALE: badge_opt_req_id points at an ID that no longer exists
//      (damage from a previous import that wiped + reinserted optionals
//      without remapping).
//   2. NULL: badge_opt_req_id was never set — older code paths created
//      optional task_steps without populating the ref.
// Both are healed by matching step.name against the badge's current
// optional pool. Step.name was set to opt.text at addOptional time, so a
// normalized name + badge_id lookup recovers the right new ID.
const orphanedSteps = db.prepare(`
  SELECT s.id, s.name, s.badge_opt_req_id, ts.badge_id
  FROM task_steps s
  JOIN task_sets ts ON ts.id = s.task_set_id
  WHERE s.is_optional = 1
    AND s.is_active = 1
    AND ts.badge_id IS NOT NULL
    AND (
      s.badge_opt_req_id IS NULL
      OR NOT EXISTS (
        SELECT 1 FROM badge_optional_requirements o WHERE o.id = s.badge_opt_req_id
      )
    )
`).all();
if (orphanedSteps.length > 0) {
  const normalizeText = (s) => (s || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const allOpts = db.prepare(
    'SELECT id, badge_id, text FROM badge_optional_requirements'
  ).all();
  const optByKey = new Map();
  for (const o of allOpts) {
    optByKey.set(`${o.badge_id}|${normalizeText(o.text)}`, o.id);
  }
  const updateRef = db.prepare('UPDATE task_steps SET badge_opt_req_id = ? WHERE id = ?');
  let healed = 0, unhealed = 0;
  const healTxn = db.transaction(() => {
    for (const s of orphanedSteps) {
      const newId = optByKey.get(`${s.badge_id}|${normalizeText(s.name)}`);
      if (newId) {
        updateRef.run(newId, s.id);
        healed++;
      } else {
        unhealed++;
      }
    }
  });
  healTxn();
  console.log(`Repair: re-linked ${healed} orphaned task_steps to current optional IDs` +
              (unhealed > 0 ? ` (${unhealed} could not be matched by name — manual review)` : ''));
}

// Final sanity counts post-import
const counts = {
  badges: db.prepare('SELECT COUNT(*) AS n FROM badges').get().n,
  active: db.prepare('SELECT COUNT(*) AS n FROM badges WHERE is_active = 1').get().n,
  awards: db.prepare('SELECT COUNT(*) AS n FROM badges WHERE is_award = 1').get().n,
  reqs:   db.prepare('SELECT COUNT(*) AS n FROM badge_level_requirements').get().n,
  opts:   db.prepare('SELECT COUNT(*) AS n FROM badge_optional_requirements').get().n,
};
console.log('\nFinal DB counts:', counts);
console.log('Import complete.');
