import db from '../db/db.js';
import { localDateISO } from '../utils/dateHelpers.js';

/**
 * Assignment rotation, applied lazily on read rather than by a scheduled job.
 *
 * A cron at midnight would silently skip a rotation whenever the box happened to
 * be rebooting or asleep, and there is no way to notice that after the fact.
 * Instead every read catches up: `rotation_anchor` records the period `user_id`
 * is correct for, and if whole periods have elapsed since, the owner advances by
 * that many places. Being offline for a week and then loading the page lands on
 * exactly the same kid as if the server had never stopped.
 */

/** Sunday-start week: the YYYY-MM-DD of the Sunday that begins d's week. */
function weekStartISO(d = new Date()) {
  const s = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  s.setDate(s.getDate() - s.getDay()); // getDay(): 0 = Sunday
  return localDateISO(s);
}

/** The period `user_id` is currently valid for. Weekly flips at Sunday 00:00. */
export function periodKey(rotation, d = new Date()) {
  return rotation === 'weekly' ? weekStartISO(d) : localDateISO(d);
}

/**
 * Whole periods between two period keys. Both are midnight-anchored local dates,
 * so parsing each as UTC midnight gives a clean calendar-day difference — no DST
 * hour to round away.
 */
function periodsBetween(rotation, fromKey, toKey) {
  const days = Math.round(
    (Date.parse(`${toKey}T00:00:00Z`) - Date.parse(`${fromKey}T00:00:00Z`)) / 86_400_000
  );
  return rotation === 'weekly' ? Math.round(days / 7) : days;
}

/**
 * Who takes part in assignments. Exported as SQL because the rotation and the
 * page MUST agree: if they drift, rotation hands an assignment to somebody the
 * board does not draw, and it vanishes.
 */
export const PARTICIPANT_SQL =
  `is_active = 1 AND COALESCE(assignments_enabled, CASE WHEN role = 'kid' THEN 1 ELSE 0 END) = 1`;

/** Participants in the order the parent arranged them on Family & Chores. */
function rotationOrder(familyId) {
  return db.prepare(`
    SELECT id FROM users
    WHERE family_id = ? AND ${PARTICIPANT_SQL}
    ORDER BY sort_order ASC, id ASC
  `).all(familyId).map((u) => u.id);
}

/**
 * Advance any assignment whose rotation period has rolled over. Safe to call on
 * every read — it writes only when at least one whole period has elapsed.
 * @param {number} familyId
 */
export function applyRotations(familyId) {
  const rotating = db.prepare(`
    SELECT id, user_id, rotation, rotation_anchor
    FROM assignments
    WHERE family_id = ? AND is_active = 1 AND rotation <> 'none' AND user_id IS NOT NULL
  `).all(familyId);
  if (rotating.length === 0) return;

  const order = rotationOrder(familyId);
  // One kid (or none) means there is nowhere to rotate to; leave the anchor
  // alone so the clock resumes rather than restarts when a sibling is added.
  if (order.length < 2) return;

  const update = db.prepare(
    'UPDATE assignments SET user_id = ?, rotation_anchor = ? WHERE id = ?'
  );

  db.transaction((rows) => {
    for (const a of rows) {
      const key = periodKey(a.rotation);

      // No anchor yet (rotation set before this migration): start the clock now.
      if (!a.rotation_anchor) {
        update.run(a.user_id, key, a.id);
        continue;
      }

      const steps = periodsBetween(a.rotation, a.rotation_anchor, key);
      if (steps <= 0) continue;

      const from = order.indexOf(a.user_id);
      // Owner is no longer in the rotation (deactivated, or chores turned off).
      // Re-anchor instead of guessing where they would have been.
      if (from === -1) {
        update.run(a.user_id, key, a.id);
        continue;
      }

      update.run(order[(from + steps) % order.length], key, a.id);
    }
  })(rotating);
}
