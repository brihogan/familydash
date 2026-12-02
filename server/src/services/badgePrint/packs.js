/**
 * What one person is actually working on, in the shape the renderer prints.
 *
 * A badge enrollment copies its steps into task_steps at the moment it is
 * made, and keeps them: a later library refresh does not rewrite work in
 * progress. So a person's sheet is built from THEIR steps, never from the
 * library's current rows — otherwise the paper and the app would disagree.
 */
import { stepModeFinder } from '../stepKinds.js';

const pickCount = (json, level) => {
  try { return JSON.parse(json || '{}')[level] ?? 0; } catch { return 0; }
};

/** The library, in the row shape the renderer expects (same as the seed file). */
export function loadLibrary(db) {
  return {
    badges: db.prepare(`
      SELECT id, name, slug, category, author, image_file, is_specific, note, source_url,
             level_opt_counts, is_active, description, emoji, is_award, award_type, award_config
      FROM badges ORDER BY id`).all(),
    levelReqs: db.prepare('SELECT badge_id, level, sort_order, text, short_text, ai_mode FROM badge_level_requirements').all(),
    optReqs: db.prepare('SELECT badge_id, req_number, text, level, short_text, ai_mode FROM badge_optional_requirements').all(),
  };
}

/**
 * Every badge and award a person has on the go.
 *   unpicked  optionals the badge still expects them to choose — a sheet
 *             printed now would be missing those rows
 *   done      nothing left to do on it
 */
export function listPrintable(db, userId) {
  const rows = db.prepare(`
    SELECT ts.id AS task_set_id, ts.name, ts.badge_id, ts.badge_level,
           b.is_award, b.award_type, b.image_file, b.category, b.level_opt_counts,
           (SELECT COALESCE(SUM(repeat_count), 0) FROM task_steps WHERE task_set_id = ts.id AND is_active = 1) AS step_count,
           (SELECT COUNT(*) FROM task_step_completions WHERE task_set_id = ts.id AND user_id = ta.user_id)       AS completed_count,
           (SELECT (COUNT(DISTINCT badge_opt_req_id) + COUNT(*) - COUNT(badge_opt_req_id))
              FROM task_steps WHERE task_set_id = ts.id AND is_active = 1 AND is_optional = 1)                    AS picks_made
    FROM task_sets ts
    JOIN task_assignments ta ON ta.task_set_id = ts.id
    JOIN badges b ON b.id = ts.badge_id
    WHERE ta.user_id = ? AND ta.is_active = 1 AND ts.is_active = 1 AND ta.archived_at IS NULL
    ORDER BY b.is_award ASC, ts.name ASC
  `).all(userId);
  return rows.map((r) => {
    // Same sum the app does: what the badge asks for at this level, less the
    // distinct optionals already on the task set.
    const unpicked = r.is_award ? 0 : Math.max(0, pickCount(r.level_opt_counts, r.badge_level) - r.picks_made);
    return {
      taskSetId: r.task_set_id, badgeId: r.badge_id, name: r.name, level: r.badge_level,
      isAward: !!r.is_award, awardType: r.award_type || null, imageFile: r.image_file || null,
      category: r.category || '', stepCount: r.step_count, completedCount: r.completed_count,
      unpicked,
      done: r.step_count > 0 && r.completed_count >= r.step_count && unpicked === 0,
    };
  });
}

/**
 * → { packs, callouts, rows }
 *   packs     Map(badge id → { level, must, pool, unpicked }) for the renderer
 *   callouts  one line per badge that cannot print in full yet
 *   rows      every requirement row still to do, for the teaching generator
 */
export function buildPacks(db, userId, taskSetIds = null) {
  const wanted = taskSetIds ? new Set(taskSetIds.map(Number)) : null;
  const items = listPrintable(db, userId).filter((i) => (wanted ? wanted.has(i.taskSetId) : !i.done));
  // Asked for by id: they print in the order asked (the family drags them into it).
  if (taskSetIds) {
    const at = new Map(taskSetIds.map((id, i) => [Number(id), i]));
    items.sort((a, b) => at.get(a.taskSetId) - at.get(b.taskSetId));
  }
  const stepsOf = db.prepare(`
    SELECT s.id, s.name, s.description, s.is_optional, s.ai_mode,
           (SELECT COUNT(*) FROM task_step_completions c WHERE c.task_step_id = s.id AND c.user_id = ?) AS done_count,
           (SELECT MAX(completed_at) FROM task_step_completions c WHERE c.task_step_id = s.id AND c.user_id = ?) AS done_at,
           s.repeat_count
    FROM task_steps s
    WHERE s.task_set_id = ? AND s.is_active = 1
    ORDER BY s.sort_order ASC, s.id ASC
  `);
  // What they typed for "How did you complete this step?" — one line per time
  // they did it, oldest first, so a repeated step shows each answer.
  const answersOf = db.prepare(`
    SELECT input_response FROM task_step_completions
    WHERE task_step_id = ? AND user_id = ? AND TRIM(COALESCE(input_response, '')) <> ''
    ORDER BY instance ASC, id ASC
  `);
  // What kind of step it is (know, make, go…): see services/stepKinds.js.
  const modeOf = stepModeFinder(db);
  // The badge that earned a done "earn a badge" step, so the sheet can show it:
  // the one picked for that step, or the badge it names, or (an Area step) the
  // person's own badge in that Area at the award's level, most complete first,
  // each used once — the same choice the app's award page makes.
  const earnedById = db.prepare(`SELECT name, image_file, emoji FROM badges WHERE id = ?`);
  const earnedByTaskSet = db.prepare(`SELECT b.name, b.image_file, b.emoji FROM task_sets t JOIN badges b ON b.id = t.badge_id WHERE t.id = ?`);
  const inArea = db.prepare(`
    SELECT t.id AS ts, b.name, b.image_file, b.emoji,
      (SELECT COUNT(*) FROM task_step_completions c WHERE c.task_set_id = t.id AND c.user_id = @u) * 1.0
        / MAX(1, (SELECT COALESCE(SUM(repeat_count), 0) FROM task_steps WHERE task_set_id = t.id AND is_active = 1)) AS pct
    FROM task_sets t JOIN task_assignments a ON a.task_set_id = t.id JOIN badges b ON b.id = t.badge_id
    WHERE b.category = @area AND b.is_award = 0 AND t.is_active = 1 AND a.user_id = @u AND a.is_active = 1
      AND (@lvl IS NULL OR t.badge_level = @lvl)
    ORDER BY pct DESC, t.id`);
  const awardStepsOf = db.prepare(`
    SELECT s.name, s.linked_badge_id, s.linked_badge_category, s.linked_task_set_id, s.repeat_count,
           (SELECT COUNT(*) FROM task_step_completions c WHERE c.task_step_id = s.id AND c.user_id = ?) AS done_count
    FROM task_steps s WHERE s.task_set_id = ? AND s.is_active = 1 ORDER BY s.sort_order ASC, s.id ASC
  `);
  const packs = new Map(), callouts = [], rows = [];
  for (const it of items) {
    if (it.isAward) {
      // An award's own steps, and which are done, so its sheet ticks them off.
      const taken = new Set();
      const steps = awardStepsOf.all(userId, it.taskSetId).map((s) => {
        const done = s.done_count >= Math.max(1, s.repeat_count || 1);
        let earned = null;
        if (done && s.linked_task_set_id) earned = earnedByTaskSet.get(s.linked_task_set_id) || null;
        else if (done && s.linked_badge_id) earned = earnedById.get(s.linked_badge_id) || null;
        else if (done && s.linked_badge_category) {
          const pick = inArea.all({ u: userId, area: s.linked_badge_category, lvl: it.level || null }).find((c) => !taken.has(c.ts));
          if (pick) { taken.add(pick.ts); earned = pick; }
        }
        return { name: s.name, badgeId: s.linked_badge_id, area: s.linked_badge_category, done, earned };
      });
      packs.set(it.badgeId, { level: it.level, must: [], pool: [], unpicked: 0, taskSetId: it.taskSetId, awardSteps: steps });
      continue;
    }
    const must = [], pool = [];
    for (const s of stepsOf.all(userId, userId, it.taskSetId)) {
      // Enrollment stores a step as name = short title, description = full text
      // when a short title exists; otherwise name is the full text.
      const hasShort = !!(s.description && s.description.trim());
      const row = {
        text: hasShort ? s.description : s.name,
        short_text: hasShort ? s.name : null,
        done: s.done_count >= Math.max(1, s.repeat_count || 1),
        note: s.done_count ? answersOf.all(s.id, userId).map((a) => a.input_response.trim()).join('\n') : '',
        badgeId: it.badgeId, level: it.level, optional: !!s.is_optional,
        stepId: s.id, doneAt: s.done_count ? s.done_at : null,
      };
      // the library's kind for these words; else what the step was classified as
      row.ai_mode = modeOf(it.badgeId, row.text, row.short_text) || s.ai_mode || null;
      (s.is_optional ? pool : must).push(row);
      // A step already done is not printed again, so it needs no learning page.
      if (!row.done) rows.push(row);
    }
    packs.set(it.badgeId, { level: it.level, must, pool, unpicked: it.unpicked, taskSetId: it.taskSetId });
    if (it.unpicked > 0) {
      callouts.push(`${it.name} — ${it.unpicked} optional${it.unpicked === 1 ? '' : 's'} still to choose, so ${it.unpicked === 1 ? 'that row is' : 'those rows are'} missing from its sheet.`);
    }
  }
  return { packs, callouts, rows, items };
}
