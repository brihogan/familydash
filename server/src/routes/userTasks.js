import { Router } from 'express';
import db from '../db/db.js';
import { authenticate } from '../middleware/auth.js';
import { insertActivity } from '../services/activityService.js';
import { insertNotification } from '../services/notificationService.js';
import { getKingOfCrowns } from '../services/streakService.js';
import { assertSameFamily as assertUserInFamily } from '../utils/assertions.js';
import { localDateISO } from '../utils/dateHelpers.js';
import { syncLinkedAwardSteps as syncLinkedAwardStepsShared } from '../services/awardSync.js';
import { resolveEarnBadgeRef } from '../services/badgeRefLink.js';
import { recapStepThread } from '../services/aiRecap.js';
import { stepModeFinder } from '../services/stepKinds.js';

const router = Router();

// How long an earned badge/award lingers in the kid's lists before it
// auto-archives. It's on the Trophy Shelf permanently either way — this is
// just the victory lap, so a kid who earns something on Friday still sees it
// sitting there Saturday morning.
const COMPLETED_ARCHIVE_DAYS = 2;

// Local thin wrapper so call sites stay clean (db is module-scoped here).
const syncLinkedAwardSteps = (userId, taskSetId) => syncLinkedAwardStepsShared(db, userId, taskSetId);

function parseRow(row) {
  if (!row) return row;
  if (typeof row.tags === 'string') {
    try { row.tags = JSON.parse(row.tags); }
    catch { row.tags = []; }
  }
  return row;
}

// GET /api/users/:userId/task-assignments
router.get('/:userId/task-assignments', authenticate, (req, res, next) => {
  try {
    const userId = parseInt(req.params.userId, 10);
    assertUserInFamily(userId, req.user.familyId);

    // ── Auto-reset completed Projects from a previous day ──────────────────
    const today = localDateISO();
    const toReset = db.prepare(`
      SELECT ta.task_set_id, ts.name AS task_name, u.family_id
      FROM task_assignments ta
      JOIN task_sets ts ON ts.id = ta.task_set_id
      JOIN users u      ON u.id  = ta.user_id
      WHERE ta.user_id   = ?
        AND ta.is_active = 1
        AND ts.type      = 'Project'
        AND ts.is_active = 1
        AND (SELECT COALESCE(SUM(repeat_count), 0) FROM task_steps WHERE task_set_id = ta.task_set_id AND is_active = 1) > 0
        AND (SELECT COUNT(*) FROM task_step_completions WHERE task_set_id = ta.task_set_id AND user_id = ta.user_id)
            >= (SELECT COALESCE(SUM(repeat_count), 0) FROM task_steps WHERE task_set_id = ta.task_set_id AND is_active = 1)
        AND date((SELECT MAX(completed_at) FROM task_step_completions WHERE task_set_id = ta.task_set_id AND user_id = ta.user_id), 'localtime') < ?
    `).all(userId, today);

    if (toReset.length > 0) {
      db.transaction(() => {
        for (const { task_set_id, task_name, family_id } of toReset) {
          db.prepare('DELETE FROM task_step_completions WHERE task_set_id = ? AND user_id = ?').run(task_set_id, userId);
          db.prepare('UPDATE task_assignments SET is_active = 0 WHERE task_set_id = ? AND user_id = ?').run(task_set_id, userId);
          insertActivity({
            familyId:      family_id,
            subjectUserId: userId,
            actorUserId:   userId,
            eventType:     'taskset_reset',
            description:   `${task_name} was reset`,
            referenceId:   task_set_id,
            referenceType: 'task_set',
            amountCents:   null,
          });
        }
      })();
    }
    // ──────────────────────────────────────────────────────────────────────

    // archived=true returns only archived assignments; archived=all returns both;
    // any other value (default) returns only active (non-archived) assignments.
    const archivedParam = (req.query.archived || '').toLowerCase();
    let archivedFilter = 'AND ta.archived_at IS NULL';
    if      (archivedParam === 'true') archivedFilter = 'AND ta.archived_at IS NOT NULL';
    else if (archivedParam === 'all')  archivedFilter = '';

    const rows = db.prepare(`
      SELECT ts.*, ta.completion_status, ta.archived_at, ta.is_pinned, ta.badge_ordered_at,
        b.image_file AS badge_image_file,
        b.category   AS badge_category,
        b.is_award   AS badge_is_award,
        b.award_type AS award_type,
        (SELECT COALESCE(SUM(repeat_count), 0) FROM task_steps WHERE task_set_id = ts.id AND is_active = 1)   AS step_count,
        (SELECT COUNT(*) FROM task_step_completions WHERE task_set_id = ts.id AND user_id = ?)                AS completed_count,
        (SELECT COUNT(*) FROM task_step_completions WHERE task_set_id = ts.id AND user_id = ? AND approval_status = 'pending') AS pending_step_count,
        (SELECT MAX(completed_at) FROM task_step_completions WHERE task_set_id = ts.id AND user_id = ?)       AS earned_at,
        /* Unpicked optional slots — for badges with level_opt_counts the
           kid must pick N optionals at their level. Until they do, those
           slots count against progress so the bar doesn't sit at 100% just
           from the required steps. Uses the same "Set with NULL = 1 auto
           placeholder" semantics as the detail page so the math matches,
           except that each unlinked pick counts on its own (picks made from an
           earlier edition of a badge lose their link when the library is
           refreshed, but they are still picks):
              picks = distinct linked optionals + unlinked optional steps */
        CASE WHEN ts.badge_id IS NOT NULL
          THEN MAX(0, COALESCE(CAST(json_extract(b.level_opt_counts, '$.' || ts.badge_level) AS INTEGER), 0)
                    - (SELECT (COUNT(DISTINCT badge_opt_req_id) + COUNT(*) - COUNT(badge_opt_req_id))
                       FROM task_steps WHERE task_set_id = ts.id AND is_active = 1 AND is_optional = 1))
          ELSE 0
        END AS unpicked_optionals
      FROM task_sets ts
      JOIN task_assignments ta ON ta.task_set_id = ts.id
      LEFT JOIN badges b ON b.id = ts.badge_id
      WHERE ta.user_id = ? AND ta.is_active = 1 AND ts.is_active = 1
        ${archivedFilter}
      ORDER BY ts.name ASC
    `).all(userId, userId, userId, userId);

    // Apply unpicked-optional inflation to step_count so cards / progress
    // rings everywhere reflect the picks the kid still owes the badge.
    for (const r of rows) {
      r.step_count = (r.step_count || 0) + (r.unpicked_optionals || 0);
    }

    // Override step_count/completed_count for award task sets with weighted
    // progress (linked-badge sub-steps + level-average estimates for unpicked
    // slots). Same math as the detail page so the folder card progress rings
    // line up with what the kid sees when they click in. N+1 query per award
    // is fine — kids rarely have more than a dozen awards enrolled.
    const LEVEL_AVG_STEPS = { preschool: 3, level1: 5, level2: 7, level3: 9, level4: 12, level5: 15 };
    // Per-award step fetch: includes whatever linked_task_set_id the user
    // explicitly picked, but most auto-picked slots have NULL — the detail
    // endpoint resolves those at read time. We mirror the same resolution
    // here so folder progress matches what the kid sees inside the award.
    const awardStepsStmt = db.prepare(`
      SELECT s.id, s.linked_badge_id, s.linked_badge_category, s.linked_task_set_id, s.repeat_count,
        (SELECT COUNT(*) FROM task_step_completions WHERE task_step_id = s.id AND user_id = ?) AS completed_count
      FROM task_steps s WHERE s.task_set_id = ? AND s.is_active = 1
    `);
    // Resolve a linked-badge step → which task_set is the kid currently
    // tracking it through (enrollment for the specific badge_id)?
    const linkedByIdStmt = db.prepare(`
      SELECT linked_ts.id AS linked_task_set_id,
        (SELECT COALESCE(SUM(repeat_count), 0) FROM task_steps WHERE task_set_id = linked_ts.id AND is_active = 1) AS linked_step_count,
        (SELECT COUNT(*) FROM task_step_completions WHERE task_set_id = linked_ts.id AND user_id = ?) AS linked_completed_count
      FROM task_sets linked_ts
      JOIN task_assignments lta ON lta.task_set_id = linked_ts.id
      WHERE linked_ts.badge_id = ? AND linked_ts.is_active = 1
        AND lta.user_id = ? AND lta.is_active = 1
      LIMIT 1
    `);
    // Resolve a category-linked step → highest-progress enrolled badge in
    // that area at the award's level (mirrors the auto-pick in
    // /:userId/task-assignments/:taskSetId).
    const linkedByCategoryStmt = db.prepare(`
      SELECT linked_ts.id AS linked_task_set_id,
        (SELECT COALESCE(SUM(repeat_count), 0) FROM task_steps WHERE task_set_id = linked_ts.id AND is_active = 1) AS linked_step_count,
        (SELECT COUNT(*) FROM task_step_completions WHERE task_set_id = linked_ts.id AND user_id = ?) AS linked_completed_count
      FROM task_sets linked_ts
      JOIN task_assignments lta ON lta.task_set_id = linked_ts.id
      JOIN badges b ON b.id = linked_ts.badge_id
      WHERE b.category = ? AND b.is_award = 0 AND b.is_active = 1
        AND linked_ts.is_active = 1 AND linked_ts.badge_level = ?
        AND lta.user_id = ? AND lta.is_active = 1
      ORDER BY (
        CASE WHEN (SELECT COALESCE(SUM(repeat_count), 0) FROM task_steps WHERE task_set_id = linked_ts.id AND is_active = 1) = 0
          THEN 0
          ELSE (SELECT COUNT(*) FROM task_step_completions WHERE task_set_id = linked_ts.id AND user_id = ?) * 100
               / (SELECT COALESCE(SUM(repeat_count), 0) FROM task_steps WHERE task_set_id = linked_ts.id AND is_active = 1)
        END
      ) DESC
    `);
    // Resolve by an explicitly-stored linked_task_set_id (the v73 manual pick).
    const storedLinkStmt = db.prepare(`
      SELECT linked_ts.id AS linked_task_set_id,
        (SELECT COALESCE(SUM(repeat_count), 0) FROM task_steps WHERE task_set_id = linked_ts.id AND is_active = 1) AS linked_step_count,
        (SELECT COUNT(*) FROM task_step_completions WHERE task_set_id = linked_ts.id AND user_id = ?) AS linked_completed_count
      FROM task_sets linked_ts WHERE linked_ts.id = ? AND linked_ts.is_active = 1
    `);
    // count_at_level awards (WOW) have no task_steps — progress is the
    // number of 100%-complete badges the kid has at the award's level vs.
    // the `min` target from award_config. Mirrors the per-detail endpoint.
    const countAtLevelStmt = db.prepare(`
      SELECT b.award_config FROM badges b WHERE b.id = ?
    `);
    const completeBadgeCountStmt = db.prepare(`
      SELECT COUNT(*) AS n FROM task_sets ts
      JOIN task_assignments ta ON ta.task_set_id = ts.id AND ta.user_id = ? AND ta.is_active = 1
      JOIN badges b ON b.id = ts.badge_id
      WHERE ts.is_active = 1 AND b.is_award = 0 AND ts.badge_level = ?
        AND (SELECT COALESCE(SUM(repeat_count), 0) FROM task_steps WHERE task_set_id = ts.id AND is_active = 1) > 0
        AND (SELECT COUNT(*) FROM task_step_completions WHERE task_set_id = ts.id AND user_id = ta.user_id) >=
            (SELECT COALESCE(SUM(repeat_count), 0) FROM task_steps WHERE task_set_id = ts.id AND is_active = 1)
    `);

    for (const row of rows) {
      if (!row.badge_is_award) continue;
      const stepsForAward = awardStepsStmt.all(userId, row.id);
      if (stepsForAward.length === 0) {
        // count_at_level / manual / composite. Only count_at_level has live
        // progress; others stay 0/0.
        const cfgRow = countAtLevelStmt.get(row.badge_id);
        const awardType = row.award_type || null;
        if (awardType === 'count_at_level' && row.badge_level && cfgRow) {
          let cfg = {};
          try { cfg = JSON.parse(cfgRow.award_config || '{}'); } catch (_) {}
          const min = cfg.min || 100;
          const count = completeBadgeCountStmt.get(userId, row.badge_level)?.n || 0;
          row.step_count      = min;
          row.completed_count = Math.min(count, min);
        }
        continue;
      }
      const avg = LEVEL_AVG_STEPS[row.badge_level] || 5;
      const assignedTaskSetIds = new Set();
      let total = 0, done = 0;
      for (const s of stepsForAward) {
        const linked = !!s.linked_badge_id || !!s.linked_badge_category;
        if (!linked) {
          // Plain activity step.
          total += Math.max(1, s.repeat_count || 1);
          done  += Math.min(s.completed_count || 0, Math.max(1, s.repeat_count || 1));
          continue;
        }
        // Resolve which task_set this step is linked to (manual pick → specific
        // badge enrollment → category auto-pick → unresolved).
        let pick = null;
        if (s.linked_task_set_id) {
          pick = storedLinkStmt.get(userId, s.linked_task_set_id);
        } else if (s.linked_badge_id) {
          pick = linkedByIdStmt.get(userId, s.linked_badge_id, userId);
        } else if (s.linked_badge_category && s.linked_badge_category !== '*' && row.badge_level) {
          const candidates = linkedByCategoryStmt.all(userId, s.linked_badge_category, row.badge_level, userId, userId);
          pick = candidates.find((c) => !assignedTaskSetIds.has(c.linked_task_set_id)) || null;
        }
        if (pick && pick.linked_step_count > 0) {
          assignedTaskSetIds.add(pick.linked_task_set_id);
          total += pick.linked_step_count;
          done  += pick.linked_completed_count || 0;
        } else {
          // Unresolved / cross-area unpicked / no enrollment yet → estimate.
          total += avg;
        }
      }
      row.step_count      = total;
      row.completed_count = Math.min(done, total);
    }

    // ── Auto-archive earned badges & awards ───────────────────────────────
    // Runs here, after step_count/completed_count are final (unpicked-optional
    // inflation + weighted award progress), so "done" means exactly what the
    // kid sees on the card. COMPLETED_ARCHIVE_DAYS after the last step lands,
    // the enrollment archives itself: out of the badges/awards lists, still on
    // the Trophy Shelf, still reachable under the Archived filter. Anything
    // waiting on a parent's approval is left alone.
    const autoArchivedIds = new Set();
    if (archivedParam !== 'true') {
      const cutoffMs = Date.now() - COMPLETED_ARCHIVE_DAYS * 86400000;
      const dueRows = rows.filter((r) => {
        if (r.archived_at || !r.badge_id) return false;
        if (!(r.step_count > 0 && r.completed_count >= r.step_count)) return false;
        if (r.completion_status === 'pending' || r.pending_step_count > 0) return false;
        if (!r.earned_at) return false;
        const earnedMs = Date.parse(r.earned_at.replace(' ', 'T') + 'Z');
        return Number.isFinite(earnedMs) && earnedMs <= cutoffMs;
      });
      if (dueRows.length > 0) {
        const archiveStmt = db.prepare(
          `UPDATE task_assignments SET archived_at = datetime('now')
           WHERE task_set_id = ? AND user_id = ? AND is_active = 1 AND archived_at IS NULL`
        );
        db.transaction(() => {
          for (const r of dueRows) archiveStmt.run(r.id, userId);
        })();
        const archivedAt = db.prepare(`SELECT datetime('now') AS t`).get().t;
        for (const r of dueRows) {
          r.archived_at = archivedAt;
          autoArchivedIds.add(r.id);
        }
      }
    }
    // The default view is "not archived", so drop what we just archived.
    // archived=all keeps them, with archived_at now set.
    const visibleRows = archivedParam === 'all'
      ? rows
      : rows.filter((r) => !autoArchivedIds.has(r.id));

    // ── Linked-award badges per badge ───────────────────────────────────
    // For every BADGE task set the kid is enrolled in, find the AWARD task
    // sets (also kid-enrolled) whose steps point at it. Matches three
    // kinds of linkage:
    //   1. Specific badge: step.linked_badge_id = badge.id
    //   2. Manual pick:    step.linked_task_set_id = badge's task_set.id
    //   3. Category slot:  step.linked_badge_category = badge.category
    //      (covers e.g. Discovery Award's "Earn any World badge"
    //       row matching every enrolled World badge). Excludes the "*"
    //       cross-area sentinel since that would attach an award to
    //       every single enrolled badge — too noisy.
    // Surfaces in the UI as small overlay badges so a kid/parent can see
    // at a glance which badges contribute to multiple awards at once.
    const linkedAwardRows = db.prepare(`
      SELECT
        ts_badge.id              AS badge_task_set_id,
        ts_award.id              AS award_task_set_id,
        ts_award.name            AS award_name,
        b_award.image_file       AS award_image_file,
        ts_award.emoji           AS award_emoji
      FROM task_sets ts_award
      JOIN task_assignments ta_award
        ON ta_award.task_set_id = ts_award.id
       AND ta_award.user_id = ? AND ta_award.is_active = 1
      JOIN badges b_award
        ON b_award.id = ts_award.badge_id AND b_award.is_award = 1
      JOIN task_steps step
        ON step.task_set_id = ts_award.id AND step.is_active = 1
      JOIN task_sets ts_badge
        ON ts_badge.is_active = 1
       AND ts_badge.badge_id IS NOT NULL
      JOIN badges b_badge
        ON b_badge.id = ts_badge.badge_id AND b_badge.is_award = 0
      JOIN task_assignments ta_badge
        ON ta_badge.task_set_id = ts_badge.id
       AND ta_badge.user_id = ? AND ta_badge.is_active = 1
      WHERE ts_award.is_active = 1
        AND (
          step.linked_task_set_id = ts_badge.id
          OR (step.linked_badge_id IS NOT NULL AND step.linked_badge_id = ts_badge.badge_id)
          OR (step.linked_badge_category IS NOT NULL
              AND step.linked_badge_category != '*'
              AND step.linked_badge_category = b_badge.category)
        )
      GROUP BY ts_badge.id, ts_award.id
    `).all(userId, userId);
    const linkedAwardsByBadge = new Map();
    for (const r of linkedAwardRows) {
      if (!linkedAwardsByBadge.has(r.badge_task_set_id)) {
        linkedAwardsByBadge.set(r.badge_task_set_id, []);
      }
      linkedAwardsByBadge.get(r.badge_task_set_id).push({
        id:         r.award_task_set_id,
        name:       r.award_name,
        image_file: r.award_image_file,
        emoji:      r.award_emoji,
      });
    }
    for (const row of rows) {
      if (row.badge_id && !row.badge_is_award) {
        row.linked_awards = linkedAwardsByBadge.get(row.id) || [];
      }
    }

    // ── Compute daily streak ──────────────────────────────────────────────
    const activityDates = db.prepare(`
      SELECT DISTINCT activity_date FROM (
        SELECT date(completed_at, 'localtime') AS activity_date
        FROM chore_logs WHERE user_id = ? AND completed_at IS NOT NULL
        UNION
        SELECT date(completed_at, 'localtime') AS activity_date
        FROM task_step_completions WHERE user_id = ?
      )
      ORDER BY activity_date DESC
    `).all(userId, userId).map((r) => r.activity_date);

    let currentStreak = 0;
    let longestStreak = 0;

    if (activityDates.length > 0) {
      const today = localDateISO();
      const yesterday = localDateISO(new Date(Date.now() - 86400000));

      // Current streak: count from today or yesterday backwards
      const startFrom = activityDates[0] === today ? today
        : activityDates[0] === yesterday ? yesterday : null;

      if (startFrom) {
        const dateSet = new Set(activityDates);
        let d = new Date(startFrom + 'T00:00:00');
        while (dateSet.has(localDateISO(d))) {
          currentStreak++;
          d.setDate(d.getDate() - 1);
        }
      }

      // Longest streak: scan all dates
      let streak = 1;
      longestStreak = 1;
      for (let i = 1; i < activityDates.length; i++) {
        const prev = new Date(activityDates[i - 1] + 'T00:00:00');
        const curr = new Date(activityDates[i] + 'T00:00:00');
        const diffDays = (prev - curr) / 86400000;
        if (diffDays === 1) {
          streak++;
          if (streak > longestStreak) longestStreak = streak;
        } else {
          streak = 1;
        }
      }
    }

    // ── Compute savings streak (days without a withdrawal) ─────────────
    let savingsCurrent = 0;
    let savingsLongest = 0;

    const firstAccountDate = db.prepare(
      `SELECT MIN(date(created_at, 'localtime')) AS d FROM accounts WHERE user_id = ?`
    ).get(userId)?.d;

    if (firstAccountDate) {
      const withdrawDates = db.prepare(`
        SELECT DISTINCT date(t.created_at, 'localtime') AS wd
        FROM transactions t
        JOIN accounts a ON a.id = t.account_id
        WHERE a.user_id = ? AND t.type = 'withdraw'
        ORDER BY wd ASC
      `).all(userId).map((r) => r.wd);

      const today = localDateISO();
      const todayMs = new Date(today + 'T00:00:00').getTime();
      const startMs = new Date(firstAccountDate + 'T00:00:00').getTime();
      const DAY = 86400000;

      if (withdrawDates.length === 0) {
        savingsCurrent = Math.floor((todayMs - startMs) / DAY) + 1;
        savingsLongest = savingsCurrent;
      } else {
        const wdMs = withdrawDates.map((d) => new Date(d + 'T00:00:00').getTime());

        // Current: days since last withdrawal
        savingsCurrent = Math.floor((todayMs - wdMs[wdMs.length - 1]) / DAY);

        // Longest: check all gaps
        savingsLongest = Math.floor((wdMs[0] - startMs) / DAY); // leading gap
        for (let i = 1; i < wdMs.length; i++) {
          const gap = Math.floor((wdMs[i] - wdMs[i - 1]) / DAY) - 1;
          if (gap > savingsLongest) savingsLongest = gap;
        }
        if (savingsCurrent > savingsLongest) savingsLongest = savingsCurrent;
      }
    }

    // ── Compute crown streak (consecutive days with all chores done) ───
    // Query chore_logs directly by log_date so late completions don't break streaks
    const crownDates = db.prepare(`
      SELECT log_date AS crown_date
      FROM chore_logs
      WHERE user_id = ?
      GROUP BY log_date
      HAVING COUNT(*) > 0
         AND COUNT(*) = SUM(CASE WHEN completed_at IS NOT NULL THEN 1 ELSE 0 END)
      ORDER BY log_date DESC
    `).all(userId).map((r) => r.crown_date);

    let crownCurrent = 0;
    let crownLongest = 0;

    if (crownDates.length > 0) {
      const today = localDateISO();
      const yesterday = localDateISO(new Date(Date.now() - 86400000));
      const startFrom = crownDates[0] === today ? today
        : crownDates[0] === yesterday ? yesterday : null;

      if (startFrom) {
        const dateSet = new Set(crownDates);
        let d = new Date(startFrom + 'T00:00:00');
        while (dateSet.has(localDateISO(d))) {
          crownCurrent++;
          d.setDate(d.getDate() - 1);
        }
      }

      let streak = 1;
      crownLongest = 1;
      for (let i = 1; i < crownDates.length; i++) {
        const prev = new Date(crownDates[i - 1] + 'T00:00:00');
        const curr = new Date(crownDates[i] + 'T00:00:00');
        const diffDays = (prev - curr) / 86400000;
        if (diffDays === 1) {
          streak++;
          if (streak > crownLongest) crownLongest = streak;
        } else {
          streak = 1;
        }
      }
    }

    // ── King of Crowns moving trophy ──────────────────────────────────
    const kingOfCrownsHolders = getKingOfCrowns(req.user.familyId);
    const hasKingOfCrowns = kingOfCrownsHolders.has(userId);

    res.json({
      taskSets: visibleRows.map(parseRow),
      streaks: { current: currentStreak, longest: longestStreak },
      savingsStreak: firstAccountDate ? { current: savingsCurrent, longest: savingsLongest } : null,
      crownStreak: { current: crownCurrent, longest: crownLongest },
      hasKingOfCrowns,
    });
  } catch (err) { next(err); }
});

// GET /api/users/:userId/task-assignments/:taskSetId
router.get('/:userId/task-assignments/:taskSetId', authenticate, (req, res, next) => {
  try {
    const userId    = parseInt(req.params.userId,    10);
    const taskSetId = parseInt(req.params.taskSetId, 10);
    assertUserInFamily(userId, req.user.familyId);

    const assignment = db.prepare(
      'SELECT id, assigned_at, assigned_by, completion_status, archived_at, is_pinned FROM task_assignments WHERE task_set_id = ? AND user_id = ? AND is_active = 1'
    ).get(taskSetId, userId);
    if (!assignment) return res.status(404).json({ error: 'Task set not assigned to this user.' });

    const taskSet = db.prepare('SELECT * FROM task_sets WHERE id = ? AND is_active = 1').get(taskSetId);
    if (!taskSet) return res.status(404).json({ error: 'Task set not found.' });

    // For badge task sets, fetch level_opt_counts so the kid view can show shortfall.
    // For award task sets (is_award=1), also surface award_type + award_config so the
    // detail page can dispatch to the right per-type UI (Discovery dashboard, etc).
    if (taskSet.badge_id) {
      const badge = db.prepare(
        'SELECT level_opt_counts, image_file, name, description, category, is_award, award_type, award_config FROM badges WHERE id = ?'
      ).get(taskSet.badge_id);
      if (badge) {
        try { taskSet.level_opt_counts = JSON.parse(badge.level_opt_counts || '{}'); } catch { taskSet.level_opt_counts = {}; }
        taskSet.badge_image_file = badge.image_file || null;
        taskSet.badge_name        = badge.name        || null;
        taskSet.badge_description = badge.description || null;
        taskSet.badge_category    = badge.category    || null;
        taskSet.is_award          = badge.is_award === 1;
        taskSet.award_type        = badge.award_type  || null;
        try { taskSet.award_config = JSON.parse(badge.award_config || '{}'); } catch { taskSet.award_config = {}; }
        try { taskSet.award_state  = JSON.parse(taskSet.award_state || '{}'); } catch { taskSet.award_state  = {}; }
      }
    }

    const todayDate = localDateISO();
    const steps = db.prepare(`
      SELECT ts.*,
        (SELECT COUNT(*) FROM task_step_completions WHERE task_step_id = ts.id AND user_id = ?) AS completed_count,
        (SELECT COUNT(*) FROM task_step_completions WHERE task_step_id = ts.id AND user_id = ? AND date(completed_at, 'localtime') = ?) AS completed_today,
        lb.name       AS linked_badge_name,
        lb.image_file AS linked_badge_image
      FROM task_steps ts
      LEFT JOIN badges lb ON lb.id = ts.linked_badge_id
      WHERE ts.task_set_id = ? AND ts.is_active = 1
      ORDER BY ts.sort_order ASC, ts.id ASC
    `).all(userId, userId, todayDate, taskSetId);

    // For each step that links to a specific badge, attach the user's
    // assignment status (task_set_id + progress) so the renderer can show
    // a progress ring + jump-to-badge link, or fall back to a "Start badge"
    // modal trigger when not enrolled.
    const linkedAssignmentStmt = db.prepare(`
      SELECT linked_ts.id AS linked_task_set_id,
        lbb.emoji AS linked_badge_emoji,
        (SELECT COALESCE(SUM(repeat_count), 0) FROM task_steps WHERE task_set_id = linked_ts.id AND is_active = 1) AS linked_step_count,
        (SELECT COUNT(*) FROM task_step_completions WHERE task_set_id = linked_ts.id AND user_id = ?) AS linked_completed_count
      FROM task_sets linked_ts
      JOIN task_assignments lta ON lta.task_set_id = linked_ts.id
      LEFT JOIN badges lbb ON lbb.id = linked_ts.badge_id
      WHERE linked_ts.badge_id = ? AND linked_ts.is_active = 1
        AND lta.user_id = ? AND lta.is_active = 1
      LIMIT 1
    `);
    // For each step that links to an Area of Discovery (Discovery Award rows
    // and STEAM-style multi-slot rows), pull the kid's enrolled badges in
    // that area at the award's level — ordered by % complete, highest first.
    // When multiple steps link to the same category (e.g. STEAM has 4 rows
    // pointing at Discover Science & Tech), each row gets a DIFFERENT
    // enrolled badge by tracking which task_set_ids have already been
    // assigned to earlier rows.
    const linkedAreaListStmt = db.prepare(`
      SELECT linked_ts.id AS linked_task_set_id,
        b.name       AS linked_badge_name,
        b.image_file AS linked_badge_image,
        b.emoji      AS linked_badge_emoji,
        (SELECT COALESCE(SUM(repeat_count), 0) FROM task_steps WHERE task_set_id = linked_ts.id AND is_active = 1) AS linked_step_count,
        (SELECT COUNT(*) FROM task_step_completions WHERE task_set_id = linked_ts.id AND user_id = ?) AS linked_completed_count
      FROM task_sets linked_ts
      JOIN task_assignments lta ON lta.task_set_id = linked_ts.id
      JOIN badges b ON b.id = linked_ts.badge_id
      WHERE b.category = ? AND b.is_award = 0 AND b.is_active = 1
        AND linked_ts.is_active = 1 AND linked_ts.badge_level = ?
        AND lta.user_id = ? AND lta.is_active = 1
      ORDER BY (
        CASE WHEN (SELECT COALESCE(SUM(repeat_count), 0) FROM task_steps WHERE task_set_id = linked_ts.id AND is_active = 1) = 0
          THEN 0
          ELSE (SELECT COUNT(*) FROM task_step_completions WHERE task_set_id = linked_ts.id AND user_id = ?) * 100
               / (SELECT COALESCE(SUM(repeat_count), 0) FROM task_steps WHERE task_set_id = linked_ts.id AND is_active = 1)
        END
      ) DESC
    `);
    // Lookup for steps whose stored linked_task_set_id points at an
    // arbitrary enrolled badge (per-kid manual pick stored in v73 column).
    const storedLinkStmt = db.prepare(`
      SELECT linked_ts.id AS linked_task_set_id,
        b.name       AS linked_badge_name,
        b.image_file AS linked_badge_image,
        b.emoji      AS linked_badge_emoji,
        (SELECT COALESCE(SUM(repeat_count), 0) FROM task_steps WHERE task_set_id = linked_ts.id AND is_active = 1) AS linked_step_count,
        (SELECT COUNT(*) FROM task_step_completions WHERE task_set_id = linked_ts.id AND user_id = ?) AS linked_completed_count
      FROM task_sets linked_ts
      JOIN badges b ON b.id = linked_ts.badge_id
      WHERE linked_ts.id = ? AND linked_ts.is_active = 1 AND b.is_active = 1
    `);
    const awardLevel = taskSet?.badge_level || null;
    const assignedTaskSetIds = new Set();
    for (const step of steps) {
      // Badge requirements / optionals are free text, not award config, so they
      // carry no linkage. When a step has none of its own, try to derive one
      // from "Earn the {Name} badge" prose — resolving the name to a real badge
      // lets the rest of this loop + the renderer treat it exactly like an
      // award's badge step (progress ring when enrolled, "Start the X badge"
      // preview when not). Excludes the parent badge so it can't link to itself.
      if (!step.linked_badge_id && !step.linked_badge_category && !step.linked_task_set_id) {
        const ref = resolveEarnBadgeRef(db, step.name, taskSet.badge_id || null);
        if (ref) {
          step.linked_badge_id    = ref.id;
          step.linked_badge_name  = ref.name;
          step.linked_badge_image = ref.image_file;
          step.linked_badge_emoji = ref.emoji;
        }
      }

      // Stored manual pick wins over auto-pick. This covers both
      // category-linked steps (STEAM/Discovery) where the kid explicitly
      // picked a badge AND cross-area steps (STEAM's Man Made Wonders
      // and outdoor science) whose category is null.
      const storedLink = step.linked_task_set_id || null;
      if (storedLink) {
        const info = storedLinkStmt.get(userId, storedLink);
        if (info) {
          assignedTaskSetIds.add(info.linked_task_set_id);
          step.linked_task_set_id     = info.linked_task_set_id;
          step.linked_badge_name      = info.linked_badge_name;
          step.linked_badge_image     = info.linked_badge_image;
          step.linked_badge_emoji     = info.linked_badge_emoji;
          step.linked_step_count      = info.linked_step_count;
          step.linked_completed_count = info.linked_completed_count;
        } else {
          // The linked task_set was deactivated; clear the stored id so
          // the kid can re-pick. (Defensive — column has ON DELETE SET NULL
          // but soft-deletes via is_active=0 wouldn't fire that.)
          step.linked_task_set_id = null;
        }
        continue;
      }

      if (step.linked_badge_id) {
        const info = linkedAssignmentStmt.get(userId, step.linked_badge_id, userId);
        if (info) {
          step.linked_task_set_id     = info.linked_task_set_id;
          step.linked_badge_emoji     = info.linked_badge_emoji;
          step.linked_step_count      = info.linked_step_count;
          step.linked_completed_count = info.linked_completed_count;
        }
      } else if (step.linked_badge_category && awardLevel) {
        const candidates = linkedAreaListStmt.all(userId, step.linked_badge_category, awardLevel, userId, userId);
        const pick = candidates.find((c) => !assignedTaskSetIds.has(c.linked_task_set_id));
        if (pick) {
          assignedTaskSetIds.add(pick.linked_task_set_id);
          step.linked_task_set_id     = pick.linked_task_set_id;
          step.linked_badge_name      = pick.linked_badge_name;
          step.linked_badge_image     = pick.linked_badge_image;
          step.linked_badge_emoji     = pick.linked_badge_emoji;
          step.linked_step_count      = pick.linked_step_count;
          step.linked_completed_count = pick.linked_completed_count;
        }
      }
    }

    // Fetch completions with input_response and approval_status for display
    const completions = db.prepare(`
      SELECT task_step_id, instance, input_response, approval_status
      FROM task_step_completions
      WHERE task_set_id = ? AND user_id = ?
      ORDER BY task_step_id, instance
    `).all(taskSetId, userId);

    // Per-step working notes (general notes scratchpad + draft answer).
    const notes = db.prepare(`
      SELECT task_step_id, general_notes, response_draft
      FROM user_step_notes
      WHERE task_set_id = ? AND user_id = ?
    `).all(taskSetId, userId);

    // Co-assignees: for a badge/award set, find OTHER family members enrolled in
    // the SAME badge (any level) who have NOT yet completed each step — so the UI
    // can show "who else is working on this, maybe team up". Task sets are
    // per-kid, so steps are matched across enrollments by a stable identity:
    // badge_opt_req_id for optionals, sort_order for required/award steps. Levels
    // are cumulative (a level's required steps are a same-sort_order prefix of
    // higher levels), so we deliberately do NOT filter by level — kids at
    // different levels still match on the shared prefix steps.
    const optionalCoAssignees = {}; // { [badge_opt_req_id]: [users] } — for the picker
    if (taskSet.badge_id != null) {
      const coRows = db.prepare(`
        SELECT s.sort_order, s.badge_opt_req_id,
               u.id AS user_id, u.name AS user_name, u.avatar_color, u.avatar_emoji
        FROM task_assignments ta
        JOIN task_sets   ots ON ots.id = ta.task_set_id
        JOIN task_steps  s   ON s.task_set_id = ots.id AND s.is_active = 1
        JOIN users       u   ON u.id = ta.user_id
        WHERE ots.badge_id = ?
          AND ta.user_id != ?
          AND ta.is_active = 1 AND ta.archived_at IS NULL AND ots.is_active = 1
          AND u.family_id = ? AND u.is_active = 1
          AND NOT EXISTS (
            SELECT 1 FROM task_step_completions tsc
            WHERE tsc.task_step_id = s.id AND tsc.user_id = ta.user_id
          )
      `).all(taskSet.badge_id, userId, req.user.familyId);

      const keyOf = (optReqId, sortOrder) => (optReqId != null ? `o${optReqId}` : `r${sortOrder}`);
      const byKey = new Map();
      for (const r of coRows) {
        const key = keyOf(r.badge_opt_req_id, r.sort_order);
        let list = byKey.get(key);
        if (!list) { list = new Map(); byKey.set(key, list); }
        if (!list.has(r.user_id)) {
          list.set(r.user_id, { id: r.user_id, name: r.user_name, avatar_color: r.avatar_color, avatar_emoji: r.avatar_emoji });
        }
      }
      for (const step of steps) {
        const list = byKey.get(keyOf(step.badge_opt_req_id, step.sort_order));
        step.co_assignees = list ? [...list.values()] : [];
      }
      // Expose optional-requirement co-assignees keyed by badge_opt_req_id so the
      // "Pick optional tasks" modal can show avatars on each optional too.
      for (const [key, list] of byKey) {
        if (key[0] === 'o') optionalCoAssignees[key.slice(1)] = [...list.values()];
      }
    }

    // This user's manual step order (absolute positions across the set). Empty
    // when they've never reordered — the client then falls back to sort_order.
    // Keyed to the target userId, so a parent viewing a kid's badge gets the
    // kid's order.
    const stepOrder = db.prepare(
      `SELECT task_step_id FROM user_task_step_order
        WHERE user_id = ? AND task_set_id = ? ORDER BY position ASC`
    ).all(userId, taskSetId).map((r) => r.task_step_id);

    // Owner's avatar info — so a parent viewing a kid's page can show whose
    // badge/award/set it is (the kid's profile pic on the medallion).
    const owner = db.prepare('SELECT id, name, avatar_color, avatar_emoji FROM users WHERE id = ?').get(userId);

    // Each badge step's kind (know, make, go…) for its Learn / Action / Visit / Share pill.
    if (taskSet.badge_id) {
      const modeOf = stepModeFinder(db);
      for (const step of steps) {
        const hasShort = !!(step.description && String(step.description).trim());
        step.kind = modeOf(taskSet.badge_id, hasShort ? step.description : step.name, hasShort ? step.name : null) || step.ai_mode || null;
      }
    }
    res.json({ taskSet: parseRow(taskSet), steps, assignedAt: assignment.assigned_at, assignedBy: assignment.assigned_by, completions, notes, optionalCoAssignees, stepOrder, completionStatus: assignment.completion_status, archivedAt: assignment.archived_at, isPinned: !!assignment.is_pinned, owner: owner || null });
  } catch (err) { next(err); }
});

// GET /api/users/:userId/task-assignments/:taskSetId/matrix
// Parent-only "who's done what" grid for a badge/award. Returns every family
// member enrolled in the SAME badge as columns, the UNION of their steps as
// rows (matched across per-kid enrollments by the stable identity used
// everywhere else: badge_opt_req_id for optionals, sort_order for required),
// and a per-(user,step) cell carrying completion state + enough step detail to
// open the fullscreen focus view for that kid.
router.get('/:userId/task-assignments/:taskSetId/matrix', authenticate, (req, res, next) => {
  try {
    if (req.user.role !== 'parent') return res.status(403).json({ error: 'Parents only.' });
    const userId    = parseInt(req.params.userId,    10);
    const taskSetId = parseInt(req.params.taskSetId, 10);
    assertUserInFamily(userId, req.user.familyId);

    const taskSet = db.prepare('SELECT id, name, emoji, badge_id, badge_level FROM task_sets WHERE id = ? AND is_active = 1').get(taskSetId);
    if (!taskSet) return res.status(404).json({ error: 'Task set not found.' });

    // ── Regular (non-badge) shared task set ──────────────────────────────────
    // One task_set assigned to several family members: assignees are columns,
    // the set's own steps are rows, completions are per (user, step). All users
    // share the same step ids here, so completion counts must be scoped by user.
    if (taskSet.badge_id == null) {
      const rUsers = db.prepare(`
        SELECT u.id, u.name, u.avatar_color, u.avatar_emoji
        FROM task_assignments ta
        JOIN users u ON u.id = ta.user_id
        WHERE ta.task_set_id = ? AND ta.is_active = 1 AND ta.archived_at IS NULL
          AND u.family_id = ? AND u.is_active = 1
        GROUP BY u.id
        ORDER BY u.sort_order ASC, u.role DESC, u.name COLLATE NOCASE ASC
      `).all(taskSetId, req.user.familyId);

      const stepDefs = db.prepare(`
        SELECT s.id, s.sort_order, s.is_optional, s.name, s.description, s.image,
               s.require_input, s.input_prompt, s.repeat_count
        FROM task_steps s
        WHERE s.task_set_id = ? AND s.is_active = 1
        ORDER BY s.sort_order ASC, s.id ASC
      `).all(taskSetId);

      const compMap = new Map(); // `${stepId}:${userId}` -> count
      const inputMap = new Map(); // `${stepId}:${userId}` -> latest completion input_response
      const noteMap = new Map();  // `${stepId}:${userId}` -> { responseDraft, generalNotes }
      if (rUsers.length > 0) {
        const userIds = rUsers.map((u) => u.id);
        const compRows = db.prepare(`
          SELECT task_step_id, user_id, COUNT(*) AS cnt
          FROM task_step_completions
          WHERE task_set_id = ? AND user_id IN (${userIds.map(() => '?').join(',')})
          GROUP BY task_step_id, user_id
        `).all(taskSetId, ...userIds);
        for (const r of compRows) compMap.set(`${r.task_step_id}:${r.user_id}`, r.cnt);

        if (stepDefs.length > 0) {
          const stepIds = stepDefs.map((s) => s.id);
          const noteRows = db.prepare(`
            SELECT task_step_id, user_id, response_draft, general_notes FROM user_step_notes
            WHERE task_step_id IN (${stepIds.map(() => '?').join(',')}) AND user_id IN (${userIds.map(() => '?').join(',')})
          `).all(...stepIds, ...userIds);
          for (const r of noteRows) noteMap.set(`${r.task_step_id}:${r.user_id}`, { responseDraft: r.response_draft || null, generalNotes: r.general_notes || null });
          // Latest non-empty completion answer per (step, user) — ASC so the
          // highest instance overwrites and wins.
          const inputRows = db.prepare(`
            SELECT task_step_id, user_id, input_response FROM task_step_completions
            WHERE task_set_id = ? AND user_id IN (${userIds.map(() => '?').join(',')}) AND COALESCE(input_response,'') <> ''
            ORDER BY instance ASC
          `).all(taskSetId, ...userIds);
          for (const r of inputRows) inputMap.set(`${r.task_step_id}:${r.user_id}`, r.input_response);
        }
      }

      const rCells = {};
      for (const u of rUsers) rCells[u.id] = {};
      for (const u of rUsers) {
        for (const s of stepDefs) {
          const ck = `${s.id}:${u.id}`;
          const cnt = compMap.get(ck) || 0;
          const note = {
            inputResponse: inputMap.get(ck) || null,
            responseDraft: noteMap.get(ck)?.responseDraft || null,
            generalNotes: noteMap.get(ck)?.generalNotes || null,
          };
          rCells[u.id][`s${s.id}`] = {
            stepId: s.id,
            taskSetId,
            done: cnt >= (s.repeat_count || 1),
            completed_count: cnt,
            repeat_count: s.repeat_count || 1,
            hasComment: !!(note.inputResponse || (note.responseDraft && note.responseDraft.trim()) || (note.generalNotes && note.generalNotes.trim())),
            note,
            step: {
              id: s.id, name: s.name, description: s.description || null,
              image: s.image || null, is_optional: s.is_optional === 1,
              require_input: s.require_input === 1, input_prompt: s.input_prompt || null,
              badge_opt_req_id: null, sort_order: s.sort_order,
            },
          };
        }
      }
      // Subtask progress per cell. Regular group key = f<fam>:s<task_set_id>:<sort_order>.
      attachSubtaskProgress(rCells, (key, cell) => `f${req.user.familyId}:s${taskSetId}:${cell.step.sort_order}`, rUsers.map((u) => u.id));

      const rSteps = stepDefs
        .map((s) => ({ key: `s${s.id}`, label: s.name, is_optional: s.is_optional === 1, sort_order: s.sort_order }))
        .sort((a, b) => (a.is_optional !== b.is_optional ? (a.is_optional ? 1 : -1) : a.sort_order - b.sort_order));

      const rPinned = !!db.prepare('SELECT 1 FROM shared_task_set_pins WHERE family_id = ? AND kind = ? AND ref_id = ?').get(req.user.familyId, 'set', taskSetId);
      return res.json({
        badge: null,
        taskSet: { id: taskSet.id, name: taskSet.name, emoji: taskSet.emoji, badge_level: null },
        users: rUsers.map((u) => ({ id: u.id, name: u.name, avatar_color: u.avatar_color, avatar_emoji: u.avatar_emoji, taskSetId, badge_level: null })),
        steps: rSteps,
        cells: rCells,
        pin: { kind: 'set', refId: taskSetId, pinned: rPinned },
      });
    }

    const badge = db.prepare(
      'SELECT id, name, emoji, image_file, is_award FROM badges WHERE id = ?'
    ).get(taskSet.badge_id);

    // Every family member with an active enrollment in this badge → columns.
    const users = db.prepare(`
      SELECT u.id, u.name, u.avatar_color, u.avatar_emoji,
             ots.id AS task_set_id, ots.badge_level
      FROM task_assignments ta
      JOIN task_sets ots ON ots.id = ta.task_set_id
      JOIN users     u   ON u.id = ta.user_id
      WHERE ots.badge_id = ?
        AND ta.is_active = 1 AND ta.archived_at IS NULL AND ots.is_active = 1
        AND u.family_id = ? AND u.is_active = 1
      GROUP BY u.id
      ORDER BY u.sort_order ASC, u.role DESC, u.name COLLATE NOCASE ASC
    `).all(taskSet.badge_id, req.user.familyId);

    // Pull every column-user's steps in one query, then bucket per user.
    const stepRows = users.length === 0 ? [] : db.prepare(`
      SELECT s.id, s.task_set_id, s.sort_order, s.badge_opt_req_id, s.is_optional,
             s.name, s.description, s.image, s.require_input,
             s.input_prompt, s.repeat_count,
             (SELECT COUNT(*) FROM task_step_completions tsc
                WHERE tsc.task_step_id = s.id) AS completed_count,
             (SELECT tsc2.input_response FROM task_step_completions tsc2
                WHERE tsc2.task_step_id = s.id AND COALESCE(tsc2.input_response,'') <> ''
                ORDER BY tsc2.instance DESC LIMIT 1) AS input_response,
             (SELECT n.response_draft FROM user_step_notes n WHERE n.task_step_id = s.id LIMIT 1) AS response_draft,
             (SELECT n.general_notes  FROM user_step_notes n WHERE n.task_step_id = s.id LIMIT 1) AS general_notes
      FROM task_steps s
      WHERE s.task_set_id IN (${users.map(() => '?').join(',')}) AND s.is_active = 1
      ORDER BY s.sort_order ASC, s.id ASC
    `).all(...users.map((u) => u.task_set_id));

    const keyOf = (optReqId, sortOrder) => (optReqId != null ? `o${optReqId}` : `r${sortOrder}`);

    // Union of step rows, ordered required-first (by sort_order) then optionals.
    // First-seen step name wins as the row label (it's the short display title;
    // the full wording lives in description).
    const rowByKey = new Map();
    const cells = {}; // { [userId]: { [key]: cell } }
    for (const u of users) cells[u.id] = {};
    const tsToUser = new Map(users.map((u) => [u.task_set_id, u.id]));
    for (const s of stepRows) {
      const uid = tsToUser.get(s.task_set_id);
      if (uid == null) continue;
      const key = keyOf(s.badge_opt_req_id, s.sort_order);
      if (!rowByKey.has(key)) {
        rowByKey.set(key, {
          key,
          label: s.name,
          is_optional: s.is_optional === 1,
          sort_order: s.sort_order,
        });
      }
      const note = {
        inputResponse: s.input_response || null,
        responseDraft: s.response_draft || null,
        generalNotes: s.general_notes || null,
      };
      cells[uid][key] = {
        stepId: s.id,
        taskSetId: s.task_set_id,
        done: (s.completed_count || 0) >= (s.repeat_count || 1),
        completed_count: s.completed_count || 0,
        repeat_count: s.repeat_count || 1,
        hasComment: !!(note.inputResponse || (note.responseDraft && note.responseDraft.trim()) || (note.generalNotes && note.generalNotes.trim())),
        note,
        step: {
          id: s.id,
          name: s.name,
          description: s.description || null,
          image: s.image || null,
          is_optional: s.is_optional === 1,
          require_input: s.require_input === 1,
          input_prompt: s.input_prompt || null,
          badge_opt_req_id: s.badge_opt_req_id,
          sort_order: s.sort_order,
        },
      };
    }

    // Subtask progress per cell. Badge group key = f<fam>:b<badge_id>:<rowKey>
    // (rowKey is already o<optReqId>/r<sortOrder>, matching stepGroupKey()).
    attachSubtaskProgress(cells, (key) => `f${req.user.familyId}:b${taskSet.badge_id}:${key}`, users.map((u) => u.id));

    const steps = [...rowByKey.values()].sort((a, b) => {
      if (a.is_optional !== b.is_optional) return a.is_optional ? 1 : -1;
      return a.sort_order - b.sort_order;
    });

    const bPinned = !!db.prepare('SELECT 1 FROM shared_task_set_pins WHERE family_id = ? AND kind = ? AND ref_id = ?').get(req.user.familyId, 'badge', taskSet.badge_id);
    res.json({
      badge: badge ? {
        id: badge.id,
        name: badge.name,
        emoji: badge.emoji,
        image_file: badge.image_file || null,
        is_award: badge.is_award === 1,
      } : null,
      taskSet: { id: taskSet.id, name: taskSet.name, emoji: taskSet.emoji, badge_level: taskSet.badge_level },
      users: users.map((u) => ({
        id: u.id, name: u.name, avatar_color: u.avatar_color, avatar_emoji: u.avatar_emoji,
        taskSetId: u.task_set_id, badge_level: u.badge_level,
      })),
      steps,
      cells,
      pin: { kind: 'badge', refId: taskSet.badge_id, pinned: bPinned },
    });
  } catch (err) { next(err); }
});

// POST /api/users/:userId/task-assignments/:taskSetId/steps/:stepId/toggle
router.post('/:userId/task-assignments/:taskSetId/steps/:stepId/toggle', authenticate, (req, res, next) => {
  try {
    const userId    = parseInt(req.params.userId,    10);
    const taskSetId = parseInt(req.params.taskSetId, 10);
    const stepId    = parseInt(req.params.stepId,    10);
    const toggleToday = localDateISO();
    assertUserInFamily(userId, req.user.familyId);

    // Only the user themselves or a parent can toggle
    if (req.user.userId !== userId && req.user.role !== 'parent') {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    const assignment = db.prepare(
      'SELECT id FROM task_assignments WHERE task_set_id = ? AND user_id = ? AND is_active = 1'
    ).get(taskSetId, userId);
    if (!assignment) return res.status(404).json({ error: 'Task set not assigned to this user.' });

    const step = db.prepare(
      'SELECT id, name, repeat_count, limit_one_per_day, require_input, input_prompt, linked_badge_id, linked_badge_category FROM task_steps WHERE id = ? AND task_set_id = ? AND is_active = 1'
    ).get(stepId, taskSetId);
    if (!step) return res.status(404).json({ error: 'Step not found.' });

    // Linked-badge / linked-category steps are auto-managed by syncLinkedAwardSteps
    // (which runs after any badge-step toggle). Reject manual toggles for both
    // so award progress stays consistent with the underlying badge progress.
    if (step.linked_badge_id || step.linked_badge_category) {
      return res.status(400).json({
        error: 'This step auto-completes when the linked badge is finished.',
      });
    }

    const taskSet = db.prepare('SELECT id, name, ticket_reward, notify_mode, badge_id FROM task_sets WHERE id = ? AND is_active = 1').get(taskSetId);
    if (!taskSet) return res.status(404).json({ error: 'Task set not found.' });

    const user = db.prepare('SELECT family_id, name, require_task_approval, require_set_approval, badge_notify_mode FROM users WHERE id = ?').get(userId);
    // Curiosity badges/awards (task_set has a badge_id) use the kid's per-user
    // badge_notify_mode; everything else uses the task_set's own notify_mode.
    const notifyMode = taskSet.badge_id != null ? (user.badge_notify_mode || 'off') : taskSet.notify_mode;
    const family = db.prepare('SELECT use_tickets FROM families WHERE id = ?').get(user.family_id);
    const useTickets = family?.use_tickets !== 0;

    const repeatCount = step.repeat_count || 1;
    const completedCount = db.prepare(
      'SELECT COUNT(*) AS cnt FROM task_step_completions WHERE task_step_id = ? AND user_id = ?'
    ).get(stepId, userId).cnt;

    const isUndo = req.body?.undo === true;
    const inputResponse = typeof req.body?.input_response === 'string' ? req.body.input_response.trim() : null;
    // A parent toggling a step for a kid acts on the kid's behalf: it never
    // needs parent approval, never lands in the parent inbox, and the
    // required-input answer is optional (the parent may just be checking it off).
    const actorIsParent = req.user.role === 'parent';

    // Helper: count total instances across all steps
    const getTotalInstances = () => db.prepare(
      'SELECT COALESCE(SUM(repeat_count), 0) AS cnt FROM task_steps WHERE task_set_id = ? AND is_active = 1'
    ).get(taskSetId).cnt;
    const getDoneInstances = () => db.prepare(
      'SELECT COUNT(*) AS cnt FROM task_step_completions WHERE task_set_id = ? AND user_id = ?'
    ).get(taskSetId, userId).cnt;

    if (isUndo) {
      // Undo the most recent completion for this step
      const last = db.prepare(
        'SELECT id, approval_status FROM task_step_completions WHERE task_step_id = ? AND user_id = ? ORDER BY instance DESC LIMIT 1'
      ).get(stepId, userId);
      if (!last) return res.json({ completed_count: 0 });

      // If pending approval, just cancel without ticket reversal
      if (last.approval_status === 'pending') {
        db.prepare('DELETE FROM task_step_completions WHERE id = ?').run(last.id);
        const newCount = completedCount - 1;
        return res.json({ completed_count: newCount, completed_today: 0 });
      }

      // Check if the set was fully completed before this undo
      const totalInst = getTotalInstances();
      const doneInst = getDoneInstances();
      const wasCompleted = totalInst > 0 && doneInst >= totalInst;

      db.prepare('DELETE FROM task_step_completions WHERE id = ?').run(last.id);

      // Reverse ticket reward if the set was complete before this undo
      const ticketReward = taskSet.ticket_reward ?? 0;
      if (wasCompleted && useTickets && ticketReward > 0) {
        db.prepare('UPDATE users SET ticket_balance = ticket_balance - ? WHERE id = ?')
          .run(ticketReward, userId);
        db.prepare(`INSERT INTO ticket_ledger (user_id, amount, type, description, reference_id, reference_type)
          VALUES (?, ?, 'manual', ?, ?, 'task_set')`)
          .run(userId, -ticketReward, `Reversed task set reward: ${taskSet.name} (-${ticketReward} tickets)`, taskSetId);
      }

      insertActivity({
        familyId: user.family_id,
        subjectUserId: userId,
        actorUserId: req.user.userId,
        eventType: 'task_step_undone',
        description: `Undid step: ${step.name} (${taskSet.name})`,
        referenceId: taskSetId,
        referenceType: 'task_set',
        amountCents: stepId,
      });
      if (wasCompleted) {
        insertActivity({
          familyId: user.family_id,
          subjectUserId: userId,
          actorUserId: req.user.userId,
          eventType: 'taskset_uncompleted',
          description: `${taskSet.name} marked as incomplete`,
          referenceId: taskSetId,
          referenceType: 'task_set',
          amountCents: useTickets && ticketReward > 0 ? -ticketReward : null,
        });
      }
      const newCount = completedCount - 1;
      const todayCount = db.prepare(
        "SELECT COUNT(*) AS cnt FROM task_step_completions WHERE task_step_id = ? AND user_id = ? AND date(completed_at, 'localtime') = ?"
      ).get(stepId, userId, toggleToday).cnt;
      syncLinkedAwardSteps(userId, taskSetId);
      res.json({ completed_count: newCount, completed_today: todayCount });
    } else {
      // Complete next instance
      if (completedCount >= repeatCount) {
        return res.status(400).json({ error: 'Already fully completed.' });
      }

      // Require input validation — optional when a parent checks it off.
      if (step.require_input && !inputResponse && !actorIsParent) {
        return res.status(400).json({ error: 'Input response is required for this step.' });
      }

      // Check limit_one_per_day
      if (step.limit_one_per_day) {
        const alreadyDone = db.prepare(
          "SELECT id FROM task_step_completions WHERE task_step_id = ? AND user_id = ? AND date(completed_at, 'localtime') = ?"
        ).get(stepId, userId, toggleToday);
        if (alreadyDone) return res.status(400).json({ error: 'Already completed today. Come back tomorrow!' });
      }

      const nextInstance = completedCount + 1;

      // Ticking a step off ends any tutor conversation about it, whether or not
      // it has gone quiet — so write it up now instead of waiting out the quiet
      // period. Background, and swallows its own failures: a recap must never
      // be able to fail a completion.
      recapStepThread(userId, stepId);

      // The committed answer now lives in task_step_completions, so clear the
      // draft answer for this step (general_notes scratchpad is kept).
      db.prepare(
        "UPDATE user_step_notes SET response_draft = '', updated_at = datetime('now') WHERE user_id = ? AND task_step_id = ?"
      ).run(userId, stepId);

      if (user.require_set_approval === 'step' && req.user.role !== 'parent') {
        db.prepare(
          'INSERT INTO task_step_completions (task_step_id, task_set_id, user_id, instance, approval_status, input_response) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(stepId, taskSetId, userId, nextInstance, 'pending', inputResponse);
        return res.json({ completed_count: nextInstance, completed_today: 1, approval_status: 'pending' });
      }

      db.prepare(
        'INSERT INTO task_step_completions (task_step_id, task_set_id, user_id, instance, input_response) VALUES (?, ?, ?, ?, ?)'
      ).run(stepId, taskSetId, userId, nextInstance, inputResponse);

      const displayName = step.name.replace('{#}', String(nextInstance));
      insertActivity({
        familyId: user.family_id,
        subjectUserId: userId,
        actorUserId: req.user.userId,
        eventType: 'task_step_completed',
        description: `Completed step: ${displayName} (${taskSet.name})`,
        referenceId: taskSetId,
        referenceType: 'task_set',
        amountCents: stepId,
      });

      // Check if all steps×instances are now complete
      const totalInst = getTotalInstances();
      const doneInst = getDoneInstances();

      // Parent-inbox notification on each step completion (opt-in per set).
      // Skipped when the set just finished — we'd rather the completion
      // notification cover it than spam two rows in the inbox.
      const setJustFinished = totalInst > 0 && doneInst >= totalInst;
      if (notifyMode === 'each_step' && !setJustFinished && !actorIsParent) {
        const remaining = Math.max(0, totalInst - doneInst);
        insertNotification({
          familyId: user.family_id,
          subjectUserId: userId,
          kind: 'task_step',
          title: `${user.name} completed "${displayName}"`,
          body: `${taskSet.name} — ${remaining} step${remaining === 1 ? '' : 's'} left`,
          referenceType: 'task_set',
          referenceId: taskSetId,
          detail: inputResponse || null,
        });
      }
      if (totalInst > 0 && doneInst >= totalInst) {
        // Set-level approval: mark assignment as pending instead of awarding
        if (user.require_set_approval === 'set' && req.user.role !== 'parent') {
          db.prepare("UPDATE task_assignments SET completion_status = 'pending' WHERE task_set_id = ? AND user_id = ? AND is_active = 1")
            .run(taskSetId, userId);
          const todayCount = db.prepare(
            "SELECT COUNT(*) AS cnt FROM task_step_completions WHERE task_step_id = ? AND user_id = ? AND date(completed_at, 'localtime') = ?"
          ).get(stepId, userId, toggleToday).cnt;
          return res.json({ completed_count: nextInstance, completed_today: todayCount, set_pending_approval: true });
        }

        const ticketReward = taskSet.ticket_reward ?? 0;
        if (useTickets && ticketReward > 0) {
          db.prepare('UPDATE users SET ticket_balance = ticket_balance + ? WHERE id = ?')
            .run(ticketReward, userId);
          db.prepare(`INSERT INTO ticket_ledger (user_id, amount, type, description, reference_id, reference_type)
            VALUES (?, ?, 'manual', ?, ?, 'task_set')`)
            .run(userId, ticketReward, `Completed task set: ${taskSet.name} (+${ticketReward} tickets)`, taskSetId);
        }
        insertActivity({
          familyId: user.family_id,
          subjectUserId: userId,
          actorUserId: req.user.userId,
          eventType: 'taskset_completed',
          description: `Completed all steps in: ${taskSet.name} 🎯`,
          referenceId: taskSetId,
          referenceType: 'task_set',
          amountCents: useTickets && ticketReward > 0 ? ticketReward : null,
        });

        // Parent-inbox notification when the set closes (opt-in per set).
        // Fires for both 'each_step' and 'on_completion' modes so that
        // families who want per-step updates also hear about the finish.
        if ((notifyMode === 'each_step' || notifyMode === 'on_completion') && !actorIsParent) {
          insertNotification({
            familyId: user.family_id,
            subjectUserId: userId,
            kind: 'task_set',
            title: `${user.name} completed: ${taskSet.name}`,
            body: useTickets && ticketReward > 0 ? `+${ticketReward} 🎟 awarded` : 'All steps done',
            referenceType: 'task_set',
            referenceId: taskSetId,
            detail: inputResponse || null,
          });
        }
      }

      const todayCount = db.prepare(
        "SELECT COUNT(*) AS cnt FROM task_step_completions WHERE task_step_id = ? AND user_id = ? AND date(completed_at, 'localtime') = ?"
      ).get(stepId, userId, toggleToday).cnt;
      syncLinkedAwardSteps(userId, taskSetId);
      res.json({ completed_count: nextInstance, completed_today: todayCount });
    }
  } catch (err) { next(err); }
});

// PUT /api/users/:userId/task-assignments/:taskSetId/steps/:stepId/notes
// Save a step's working notes — the "general notes" scratchpad and/or the draft
// answer — upserted per (user, step). Called on blur from the focus view; both
// fields are sent together so the row overwrites cleanly.
router.put('/:userId/task-assignments/:taskSetId/steps/:stepId/notes', authenticate, (req, res, next) => {
  try {
    const userId    = parseInt(req.params.userId,    10);
    const taskSetId = parseInt(req.params.taskSetId, 10);
    const stepId    = parseInt(req.params.stepId,    10);
    assertUserInFamily(userId, req.user.familyId);
    if (req.user.userId !== userId && req.user.role !== 'parent') {
      return res.status(403).json({ error: 'Forbidden.' });
    }
    const assignment = db.prepare(
      'SELECT id FROM task_assignments WHERE task_set_id = ? AND user_id = ? AND is_active = 1'
    ).get(taskSetId, userId);
    if (!assignment) return res.status(404).json({ error: 'Task set not assigned to this user.' });
    const step = db.prepare('SELECT id FROM task_steps WHERE id = ? AND task_set_id = ? AND is_active = 1').get(stepId, taskSetId);
    if (!step) return res.status(404).json({ error: 'Step not found.' });

    const generalNotes  = typeof req.body?.general_notes  === 'string' ? req.body.general_notes.slice(0, 5000)  : '';
    const responseDraft = typeof req.body?.response_draft === 'string' ? req.body.response_draft.slice(0, 2000) : '';

    db.prepare(`
      INSERT INTO user_step_notes (user_id, task_set_id, task_step_id, general_notes, response_draft, updated_at)
      VALUES (?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(user_id, task_step_id) DO UPDATE SET
        general_notes  = excluded.general_notes,
        response_draft = excluded.response_draft,
        updated_at     = datetime('now')
    `).run(userId, taskSetId, stepId, generalNotes, responseDraft);

    res.json({ ok: true, general_notes: generalNotes, response_draft: responseDraft });
  } catch (err) { next(err); }
});

// PUT /api/users/:userId/task-assignments/:taskSetId/step-order
// Persist this user's manual step order for a badge/award. Body: { order: [stepId,…] }
// — the full ordering across the set's active steps. Replaces any prior order.
// Auth: the user themselves or any parent in their family (so a parent can
// arrange a kid's steps too). Order follows the user across devices.
router.put('/:userId/task-assignments/:taskSetId/step-order', authenticate, (req, res, next) => {
  try {
    const userId    = parseInt(req.params.userId,    10);
    const taskSetId = parseInt(req.params.taskSetId, 10);
    assertUserInFamily(userId, req.user.familyId);
    if (req.user.userId !== userId && req.user.role !== 'parent') {
      return res.status(403).json({ error: 'Forbidden.' });
    }
    const assignment = db.prepare(
      'SELECT id FROM task_assignments WHERE task_set_id = ? AND user_id = ? AND is_active = 1'
    ).get(taskSetId, userId);
    if (!assignment) return res.status(404).json({ error: 'Task set not assigned to this user.' });

    const rawOrder = Array.isArray(req.body?.order) ? req.body.order : null;
    if (!rawOrder) return res.status(400).json({ error: 'order must be an array of step ids.' });

    // Keep only ids that are real, active steps of THIS set (dedup, preserve order).
    const validIds = new Set(
      db.prepare('SELECT id FROM task_steps WHERE task_set_id = ? AND is_active = 1').all(taskSetId).map((r) => r.id)
    );
    const seen = new Set();
    const order = [];
    for (const v of rawOrder) {
      const id = parseInt(v, 10);
      if (validIds.has(id) && !seen.has(id)) { seen.add(id); order.push(id); }
    }

    const write = db.transaction((ids) => {
      db.prepare('DELETE FROM user_task_step_order WHERE user_id = ? AND task_set_id = ?').run(userId, taskSetId);
      const ins = db.prepare(
        'INSERT INTO user_task_step_order (user_id, task_set_id, task_step_id, position) VALUES (?, ?, ?, ?)'
      );
      ids.forEach((id, i) => ins.run(userId, taskSetId, id, i));
    });
    write(order);

    res.json({ ok: true, stepOrder: order });
  } catch (err) { next(err); }
});

// PATCH /api/users/:userId/awards/:taskSetId/state
// Persist an award-detail page's per-kid selections (e.g. Discovery Award's
// "which enrolled badge counts for each Area"). Body shape is opaque JSON
// merged into task_sets.award_state; schema is per-award-type.
router.patch('/:userId/awards/:taskSetId/state', authenticate, (req, res, next) => {
  try {
    const userId    = parseInt(req.params.userId,    10);
    const taskSetId = parseInt(req.params.taskSetId, 10);
    assertUserInFamily(userId, req.user.familyId);

    // Only the assigned kid (or a parent in the same family) can update it.
    if (req.user.id !== userId && req.user.role !== 'parent') {
      return res.status(403).json({ error: 'Not allowed.' });
    }

    const assignment = db.prepare(
      'SELECT id FROM task_assignments WHERE task_set_id = ? AND user_id = ? AND is_active = 1'
    ).get(taskSetId, userId);
    if (!assignment) return res.status(404).json({ error: 'Award not assigned to this user.' });

    const taskSet = db.prepare('SELECT id, award_state FROM task_sets WHERE id = ? AND is_active = 1').get(taskSetId);
    if (!taskSet) return res.status(404).json({ error: 'Task set not found.' });

    let prev = {};
    try { prev = JSON.parse(taskSet.award_state || '{}'); } catch { prev = {}; }
    const merged = { ...prev, ...(req.body || {}) };

    db.prepare('UPDATE task_sets SET award_state = ? WHERE id = ?').run(JSON.stringify(merged), taskSetId);
    res.json({ award_state: merged });
  } catch (err) { next(err); }
});

// GET /api/users/:userId/awards/:taskSetId/badge-progress
// For count_at_level awards (WOW, Major, Gem). Returns the list of every
// 100%-complete badge the kid has at the award's level, with `min` = the
// target count from award_config. The detail page renders progress = X/min
// + the badge grid. Includes badges completed BEFORE the award was enrolled
// — i.e. retroactive credit. CU's WOW wording: "100+ badges at any single
// level"; each WOW enrollment is tied to one level, so we filter to that.
router.get('/:userId/awards/:taskSetId/badge-progress', authenticate, (req, res, next) => {
  try {
    const userId    = parseInt(req.params.userId,    10);
    const taskSetId = parseInt(req.params.taskSetId, 10);
    assertUserInFamily(userId, req.user.familyId);

    const award = db.prepare(`
      SELECT ts.id AS task_set_id, ts.badge_level, b.award_type, b.award_config
      FROM task_sets ts
      JOIN badges b ON b.id = ts.badge_id
      JOIN task_assignments ta ON ta.task_set_id = ts.id AND ta.user_id = ? AND ta.is_active = 1
      WHERE ts.id = ? AND ts.is_active = 1 AND b.is_award = 1
    `).get(userId, taskSetId);
    if (!award) return res.status(404).json({ error: 'Award not assigned to this user.' });

    let cfg = {};
    try { cfg = JSON.parse(award.award_config || '{}'); } catch { cfg = {}; }
    const min = cfg.min || 100;

    // Every badge enrollment for this kid at the award's level whose step
    // total is fully covered by completions. We compute totals per task_set
    // and filter to fully-complete ones in JS (cleaner than a triple-nested
    // GROUP BY ... HAVING in SQLite).
    const sets = db.prepare(`
      SELECT ts.id AS task_set_id, ts.name, ts.badge_id,
             b.image_file, b.emoji,
             (SELECT COALESCE(SUM(repeat_count), 0) FROM task_steps WHERE task_set_id = ts.id AND is_active = 1) AS step_count,
             (SELECT COUNT(*) FROM task_step_completions WHERE task_set_id = ts.id AND user_id = ?) AS completed_count,
             (SELECT MAX(completed_at) FROM task_step_completions WHERE task_set_id = ts.id AND user_id = ?) AS last_completion_at
      FROM task_sets ts
      JOIN badges b ON b.id = ts.badge_id
      JOIN task_assignments ta ON ta.task_set_id = ts.id AND ta.user_id = ? AND ta.is_active = 1
      WHERE ts.is_active = 1
        AND b.is_award = 0
        AND ts.badge_level = ?
      ORDER BY last_completion_at DESC NULLS LAST
    `).all(userId, userId, userId, award.badge_level);

    const completed = sets
      .filter((s) => s.step_count > 0 && s.completed_count >= s.step_count)
      .map((s) => ({
        task_set_id:        s.task_set_id,
        badge_id:           s.badge_id,
        name:               s.name,
        image_file:         s.image_file,
        emoji:              s.emoji,
        completed_at:       s.last_completion_at,
      }));

    res.json({
      min,
      count:        completed.length,
      level:        award.badge_level,
      isComplete:   completed.length >= min,
      completed,
    });
  } catch (err) { next(err); }
});

// POST /api/users/:userId/task-assignments/:taskSetId/archive
// Hide a task assignment from the kid's active list. The row stays so the
// kid (or a parent) can unarchive it later via the Archived filter.
router.post('/:userId/task-assignments/:taskSetId/archive', authenticate, (req, res, next) => {
  try {
    const userId    = parseInt(req.params.userId,    10);
    const taskSetId = parseInt(req.params.taskSetId, 10);
    assertUserInFamily(userId, req.user.familyId);
    if (req.user.userId !== userId && req.user.role !== 'parent') {
      return res.status(403).json({ error: 'Forbidden.' });
    }
    const result = db.prepare(
      'UPDATE task_assignments SET archived_at = datetime(\'now\') WHERE task_set_id = ? AND user_id = ? AND is_active = 1 AND archived_at IS NULL'
    ).run(taskSetId, userId);
    if (result.changes === 0) return res.status(404).json({ error: 'Active assignment not found.' });
    res.json({ archived: true });
  } catch (err) { next(err); }
});

// POST /api/users/:userId/task-assignments/:taskSetId/unarchive
router.post('/:userId/task-assignments/:taskSetId/unarchive', authenticate, (req, res, next) => {
  try {
    const userId    = parseInt(req.params.userId,    10);
    const taskSetId = parseInt(req.params.taskSetId, 10);
    assertUserInFamily(userId, req.user.familyId);
    if (req.user.userId !== userId && req.user.role !== 'parent') {
      return res.status(403).json({ error: 'Forbidden.' });
    }
    const result = db.prepare(
      'UPDATE task_assignments SET archived_at = NULL WHERE task_set_id = ? AND user_id = ? AND is_active = 1'
    ).run(taskSetId, userId);
    if (result.changes === 0) return res.status(404).json({ error: 'Assignment not found.' });
    res.json({ archived: false });
  } catch (err) { next(err); }
});

// DELETE /api/users/:userId/task-assignments/:taskSetId
// Unassign a badge/award the kid hasn't started. The client only offers this
// when zero steps are completed (nothing to lose); we still guard server-side
// and refuse if any completion exists (archive instead). Soft-unassign
// (is_active = 0) keeps the row for possible re-assignment, matching the
// PUT-assignments + archive philosophy. A self-enrolled kid may remove their
// own; a parent (same family) may remove any.
router.delete('/:userId/task-assignments/:taskSetId', authenticate, (req, res, next) => {
  try {
    const userId    = parseInt(req.params.userId,    10);
    const taskSetId = parseInt(req.params.taskSetId, 10);
    assertUserInFamily(userId, req.user.familyId);

    const assignment = db.prepare(
      'SELECT id, assigned_by FROM task_assignments WHERE task_set_id = ? AND user_id = ? AND is_active = 1'
    ).get(taskSetId, userId);
    if (!assignment) return res.status(404).json({ error: 'Assignment not found.' });

    // A parent in the family may always remove; a non-parent only their OWN
    // self-enrolled assignment (not one a parent gave them).
    const isParent = req.user.role === 'parent';
    const isSelf   = req.user.userId === userId;
    if (!isParent && !(isSelf && assignment.assigned_by === userId)) {
      return res.status(403).json({ error: 'Not allowed to remove this assignment.' });
    }

    const done = db.prepare(
      'SELECT COUNT(*) AS n FROM task_step_completions WHERE task_set_id = ? AND user_id = ?'
    ).get(taskSetId, userId).n;
    if (done > 0) return res.status(409).json({ error: 'This has progress — archive it instead.' });

    db.prepare(
      'UPDATE task_assignments SET is_active = 0 WHERE task_set_id = ? AND user_id = ? AND is_active = 1'
    ).run(taskSetId, userId);
    res.json({ deleted: true });
  } catch (err) { next(err); }
});

// PATCH /api/users/:userId/task-assignments/:taskSetId/pin
// Body: { pinned: boolean }
//   Toggle the pin flag on an assignment. Pinned task sets float to the
//   top of the kid's lists — loose pinned items rise on /tasks/:userId,
//   pinned badges/awards rise inside their group page. Independent of
//   archive (pinning + archiving are both allowed; archive wins on the
//   main list, pin is preserved for when it's unarchived).
router.patch('/:userId/task-assignments/:taskSetId/pin', authenticate, (req, res, next) => {
  try {
    const userId    = parseInt(req.params.userId,    10);
    const taskSetId = parseInt(req.params.taskSetId, 10);
    assertUserInFamily(userId, req.user.familyId);
    if (req.user.userId !== userId && req.user.role !== 'parent') {
      return res.status(403).json({ error: 'Forbidden.' });
    }
    const pinned = req.body?.pinned ? 1 : 0;
    const result = db.prepare(
      'UPDATE task_assignments SET is_pinned = ? WHERE task_set_id = ? AND user_id = ? AND is_active = 1'
    ).run(pinned, taskSetId, userId);
    if (result.changes === 0) return res.status(404).json({ error: 'Assignment not found.' });
    res.json({ pinned: !!pinned });
  } catch (err) { next(err); }
});

// PATCH /api/users/:userId/task-assignments/:taskSetId/steps/:stepId/link
// Body: { linkedTaskSetId: number | null }
//   Set (or clear with null) the user-chosen badge link for an award step.
//   Only valid on steps with `linked_badge_category` (Discovery, STEAM area
//   steps) or with category null (STEAM cross-area Man Made Wonders /
//   outdoor science). The endpoint validates the linked task_set is one of
//   the user's own enrollments before saving — no cross-user linking.
router.patch('/:userId/task-assignments/:taskSetId/steps/:stepId/link', authenticate, (req, res, next) => {
  try {
    const userId    = parseInt(req.params.userId,    10);
    const taskSetId = parseInt(req.params.taskSetId, 10);
    const stepId    = parseInt(req.params.stepId,    10);
    const linkedTaskSetId = req.body?.linkedTaskSetId == null ? null : parseInt(req.body.linkedTaskSetId, 10);

    assertUserInFamily(userId, req.user.familyId);
    if (req.user.userId !== userId && req.user.role !== 'parent') {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    const step = db.prepare(
      'SELECT id, linked_badge_id, linked_badge_category FROM task_steps WHERE id = ? AND task_set_id = ? AND is_active = 1'
    ).get(stepId, taskSetId);
    if (!step) return res.status(404).json({ error: 'Step not found.' });
    if (step.linked_badge_id) {
      // Specific-badge steps already have their link baked in via award config.
      return res.status(400).json({ error: 'This step is locked to a specific badge.' });
    }

    if (linkedTaskSetId != null) {
      // Verify the target task_set is one of THIS user's active enrollments
      // before storing — no cross-user linking, no awards linking to awards.
      const target = db.prepare(`
        SELECT ts.id, b.is_award
        FROM task_sets ts
        JOIN task_assignments ta ON ta.task_set_id = ts.id AND ta.user_id = ? AND ta.is_active = 1
        JOIN badges b ON b.id = ts.badge_id
        WHERE ts.id = ? AND ts.is_active = 1
      `).get(userId, linkedTaskSetId);
      if (!target)            return res.status(400).json({ error: 'Linked task set is not one of your enrollments.' });
      if (target.is_award)    return res.status(400).json({ error: 'Cannot link an award to another award.' });
    }

    db.prepare('UPDATE task_steps SET linked_task_set_id = ? WHERE id = ?').run(linkedTaskSetId, stepId);
    res.json({ ok: true, linked_task_set_id: linkedTaskSetId });
  } catch (err) { next(err); }
});

// ── Per-step subtasks ─────────────────────────────────────────────────────────
// Subtask definitions are SHARED across everyone who has the step (so adding one
// adds it for all), matched by a family-scoped group key; only the checked-off
// state is per-user. Parents add/delete; parents or the user can check off.
function stepGroupKey(stepId, familyId) {
  const s = db.prepare(`
    SELECT s.badge_opt_req_id, s.sort_order, ts.badge_id, ts.id AS task_set_id
    FROM task_steps s JOIN task_sets ts ON ts.id = s.task_set_id
    WHERE s.id = ? AND s.is_active = 1
  `).get(stepId);
  if (!s) return null;
  if (s.badge_id != null) {
    return s.badge_opt_req_id != null
      ? `f${familyId}:b${s.badge_id}:o${s.badge_opt_req_id}`
      : `f${familyId}:b${s.badge_id}:r${s.sort_order}`;
  }
  return `f${familyId}:s${s.task_set_id}:${s.sort_order}`;
}

// Attach { subtaskTotal, subtaskDone } to every cell in a matrix `cells` map.
// groupKeyOf(key, cell) → the shared subtask group key for that cell's step.
function attachSubtaskProgress(cellsByUser, groupKeyOf, userIds) {
  const groupKeys = new Set();
  for (const uid of Object.keys(cellsByUser)) {
    for (const key of Object.keys(cellsByUser[uid])) groupKeys.add(groupKeyOf(key, cellsByUser[uid][key]));
  }
  const gkArr = [...groupKeys];
  const idsByGroup = new Map();
  if (gkArr.length) {
    const rows = db.prepare(`SELECT id, group_key FROM step_subtasks WHERE group_key IN (${gkArr.map(() => '?').join(',')})`).all(...gkArr);
    for (const r of rows) { if (!idsByGroup.has(r.group_key)) idsByGroup.set(r.group_key, []); idsByGroup.get(r.group_key).push(r.id); }
  }
  const allIds = [...idsByGroup.values()].flat();
  const doneSet = new Set(); // `${subtaskId}:${userId}`
  if (allIds.length && userIds.length) {
    const comps = db.prepare(
      `SELECT subtask_id, user_id FROM step_subtask_completions WHERE subtask_id IN (${allIds.map(() => '?').join(',')}) AND user_id IN (${userIds.map(() => '?').join(',')})`
    ).all(...allIds, ...userIds);
    for (const c of comps) doneSet.add(`${c.subtask_id}:${c.user_id}`);
  }
  for (const uid of Object.keys(cellsByUser)) {
    for (const key of Object.keys(cellsByUser[uid])) {
      const cell = cellsByUser[uid][key];
      const ids = idsByGroup.get(groupKeyOf(key, cell)) || [];
      cell.subtaskTotal = ids.length;
      cell.subtaskDone = ids.filter((id) => doneSet.has(`${id}:${uid}`)).length;
    }
  }
}

function subtaskWithCompletions(groupKey, viewerUserId) {
  const subtasks = db.prepare(
    'SELECT id, name, sort_order FROM step_subtasks WHERE group_key = ? ORDER BY sort_order ASC, id ASC'
  ).all(groupKey);
  if (subtasks.length === 0) return [];
  const ids = subtasks.map((s) => s.id);
  const comps = db.prepare(
    `SELECT subtask_id, user_id FROM step_subtask_completions WHERE subtask_id IN (${ids.map(() => '?').join(',')})`
  ).all(...ids);
  const byId = new Map();
  for (const c of comps) { if (!byId.has(c.subtask_id)) byId.set(c.subtask_id, []); byId.get(c.subtask_id).push(c.user_id); }
  return subtasks.map((s) => ({
    id: s.id, name: s.name, sort_order: s.sort_order,
    completedBy: byId.get(s.id) || [],
    done: (byId.get(s.id) || []).includes(viewerUserId),
  }));
}

// GET subtasks for a step (definitions shared, plus per-user completion).
router.get('/:userId/steps/:stepId/subtasks', authenticate, (req, res, next) => {
  try {
    const userId = parseInt(req.params.userId, 10);
    const stepId = parseInt(req.params.stepId, 10);
    assertUserInFamily(userId, req.user.familyId);
    const groupKey = stepGroupKey(stepId, req.user.familyId);
    if (!groupKey) return res.status(404).json({ error: 'Step not found.' });
    res.json({ subtasks: subtaskWithCompletions(groupKey, userId) });
  } catch (err) { next(err); }
});

// POST add a subtask to the step's shared group (parent only).
router.post('/:userId/steps/:stepId/subtasks', authenticate, (req, res, next) => {
  try {
    if (req.user.role !== 'parent') return res.status(403).json({ error: 'Parents only.' });
    const userId = parseInt(req.params.userId, 10);
    const stepId = parseInt(req.params.stepId, 10);
    assertUserInFamily(userId, req.user.familyId);
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) return res.status(400).json({ error: 'A name is required.' });
    const groupKey = stepGroupKey(stepId, req.user.familyId);
    if (!groupKey) return res.status(404).json({ error: 'Step not found.' });
    const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM step_subtasks WHERE group_key = ?').get(groupKey).m;
    const r = db.prepare('INSERT INTO step_subtasks (group_key, name, sort_order) VALUES (?, ?, ?)').run(groupKey, name, maxOrder + 1);
    res.status(201).json({ subtask: { id: Number(r.lastInsertRowid), name, sort_order: maxOrder + 1, completedBy: [], done: false } });
  } catch (err) { next(err); }
});

// DELETE a subtask (parent only; cascades completions).
router.delete('/:userId/subtasks/:subtaskId', authenticate, (req, res, next) => {
  try {
    if (req.user.role !== 'parent') return res.status(403).json({ error: 'Parents only.' });
    const subtaskId = parseInt(req.params.subtaskId, 10);
    const st = db.prepare('SELECT group_key FROM step_subtasks WHERE id = ?').get(subtaskId);
    if (!st || !st.group_key.startsWith(`f${req.user.familyId}:`)) return res.status(404).json({ error: 'Subtask not found.' });
    db.prepare('DELETE FROM step_subtask_completions WHERE subtask_id = ?').run(subtaskId);
    db.prepare('DELETE FROM step_subtasks WHERE id = ?').run(subtaskId);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// POST toggle a subtask's checked-off state for :userId (parent or the user).
router.post('/:userId/subtasks/:subtaskId/toggle', authenticate, (req, res, next) => {
  try {
    const userId = parseInt(req.params.userId, 10);
    const subtaskId = parseInt(req.params.subtaskId, 10);
    assertUserInFamily(userId, req.user.familyId);
    if (req.user.userId !== userId && req.user.role !== 'parent') return res.status(403).json({ error: 'Forbidden.' });
    const st = db.prepare('SELECT group_key FROM step_subtasks WHERE id = ?').get(subtaskId);
    if (!st || !st.group_key.startsWith(`f${req.user.familyId}:`)) return res.status(404).json({ error: 'Subtask not found.' });
    const existing = db.prepare('SELECT 1 FROM step_subtask_completions WHERE subtask_id = ? AND user_id = ?').get(subtaskId, userId);
    if (existing) {
      db.prepare('DELETE FROM step_subtask_completions WHERE subtask_id = ? AND user_id = ?').run(subtaskId, userId);
      return res.json({ done: false });
    }
    db.prepare('INSERT INTO step_subtask_completions (subtask_id, user_id) VALUES (?, ?)').run(subtaskId, userId);
    res.json({ done: true });
  } catch (err) { next(err); }
});

export default router;
