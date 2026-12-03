/**
 * Badges to order from Curiosity Untamed.
 *
 * Once a kid earns a badge or award, its pin is ordered from Curiosity
 * Untamed. Each earned badge keeps when it was ordered (task_assignments.
 * badge_ordered_at); the list here is the ones earned and not ordered yet,
 * by kid. Marking one ordered takes it off the list (and can be undone).
 *
 * Earned means what the Trophy Shelf means: every step done (optionals the
 * level asks for included), none waiting for approval, not pending sign-off.
 */
import { Router } from 'express';
import { z } from 'zod';
import db from '../db/db.js';
import { authenticate } from '../middleware/auth.js';
import { shopUrlFor } from '../services/shopLinks.js';

const router = Router();
const fail = (status, message) => Object.assign(new Error(message), { status });
const parentOnly = (req) => { if (req.user.role !== 'parent') throw fail(403, 'Only a parent can manage badge orders.'); };

/** Every earned badge and award in a family, with whether it has been ordered. */
export function earnedBadges(db, familyId) {
  return db.prepare(`
    SELECT * FROM (
      SELECT ta.user_id, u.name AS user_name, u.avatar_emoji, u.avatar_color,
        ts.id AS task_set_id, ts.name, ts.emoji, ts.badge_id, ts.badge_level,
        b.image_file, COALESCE(b.is_award, 0) AS is_award, b.source_url, b.shop_url, b.name AS badge_name, ta.badge_ordered_at,
        (SELECT COALESCE(SUM(repeat_count), 0) FROM task_steps WHERE task_set_id = ts.id AND is_active = 1)
          + MAX(0, COALESCE(CAST(json_extract(b.level_opt_counts, '$.' || ts.badge_level) AS INTEGER), 0)
                - (SELECT (COUNT(DISTINCT badge_opt_req_id) + COUNT(*) - COUNT(badge_opt_req_id))
                   FROM task_steps WHERE task_set_id = ts.id AND is_active = 1 AND is_optional = 1)) AS step_count,
        (SELECT COUNT(*) FROM task_step_completions c WHERE c.task_set_id = ts.id AND c.user_id = ta.user_id) AS completed_count,
        (SELECT COUNT(*) FROM task_step_completions c WHERE c.task_set_id = ts.id AND c.user_id = ta.user_id AND c.approval_status = 'pending') AS pending_count,
        (SELECT MAX(completed_at) FROM task_step_completions c WHERE c.task_set_id = ts.id AND c.user_id = ta.user_id) AS earned_at
      FROM task_assignments ta
      JOIN task_sets ts ON ts.id = ta.task_set_id
      JOIN badges b ON b.id = ts.badge_id
      JOIN users u ON u.id = ta.user_id
      WHERE u.family_id = ? AND u.is_active = 1 AND ta.is_active = 1 AND ts.is_active = 1
        AND COALESCE(ta.completion_status, 'approved') != 'pending'
    )
    WHERE step_count > 0 AND completed_count >= step_count AND pending_count = 0
    ORDER BY user_name, earned_at DESC
  `).all(familyId);
}

// The badges still to order, by kid.
router.get('/', authenticate, (req, res, next) => {
  try {
    parentOnly(req);
    const rows = earnedBadges(db, req.user.familyId);
    const kids = new Map();
    for (const r of rows.filter((x) => !x.badge_ordered_at)) {
      if (!kids.has(r.user_id)) kids.set(r.user_id, { id: r.user_id, name: r.user_name, avatar_emoji: r.avatar_emoji, avatar_color: r.avatar_color, badges: [] });
      kids.get(r.user_id).badges.push({
        taskSetId: r.task_set_id, name: r.name, emoji: r.emoji, badgeId: r.badge_id, level: r.badge_level,
        imageFile: r.image_file, isAward: !!r.is_award, sourceUrl: r.source_url, earnedAt: r.earned_at,
        shopUrl: shopUrlFor({ shop_url: r.shop_url, name: r.badge_name }), shopExact: !!r.shop_url,
      });
    }
    res.json({ kids: [...kids.values()], ordered: rows.filter((x) => x.badge_ordered_at).length });
  } catch (e) { next(e); }
});

// Mark badges ordered (or not ordered again): [{ userId, taskSetId }].
router.post('/mark', authenticate, (req, res, next) => {
  try {
    parentOnly(req);
    const body = z.object({
      items: z.array(z.object({ userId: z.number().int(), taskSetId: z.number().int() })).min(1).max(500),
      ordered: z.boolean(),
    }).parse(req.body);
    const mine = db.prepare(`SELECT 1 FROM task_assignments ta JOIN users u ON u.id = ta.user_id
      WHERE ta.user_id = ? AND ta.task_set_id = ? AND u.family_id = ?`);
    const set = db.prepare(`UPDATE task_assignments SET badge_ordered_at = ? WHERE user_id = ? AND task_set_id = ?`);
    let n = 0;
    db.transaction(() => {
      for (const it of body.items) {
        if (!mine.get(it.userId, it.taskSetId, req.user.familyId)) continue;
        n += set.run(body.ordered ? new Date().toISOString() : null, it.userId, it.taskSetId).changes;
      }
    })();
    res.json({ changed: n });
  } catch (e) { next(e); }
});

export default router;
