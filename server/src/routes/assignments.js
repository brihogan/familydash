import { Router } from 'express';
import { z } from 'zod';
import db from '../db/db.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/requireRole.js';
import { applyRotations, periodKey, PARTICIPANT_SQL } from '../services/assignmentRotation.js';

const router = Router();

const ROTATIONS = ['none', 'daily', 'weekly'];

const AssignmentSchema = z.object({
  name: z.string().trim().min(1).max(200),
  // Optional so a plain rename does not have to restate the cadence.
  rotation: z.enum(ROTATIONS).optional(),
});

// userId is nullable on purpose: null puts the assignment back in the pool.
const AssignSchema = z.object({
  userId: z.number().int().positive().nullable(),
});

const MemberSchema = z.object({ enabled: z.boolean() });

const ReorderSchema = z.object({
  items: z.array(z.object({
    id: z.number().int().positive(),
    sort_order: z.number().int().min(0),
  })),
});

/**
 * Every write goes through this first. Scoping by family_id in the WHERE clause
 * (rather than fetching then checking) means a guessed id from another family
 * simply matches no row.
 */
function ownedAssignment(id, familyId) {
  return db.prepare(`
    SELECT * FROM assignments WHERE id = ? AND family_id = ? AND is_active = 1
  `).get(id, familyId);
}

// ─── GET /api/family/assignments ────────────────────────────────────────────
router.get('/assignments', authenticate, requireRole('parent'), (req, res, next) => {
  try {
    // Roll any elapsed daily/weekly rotations forward before reporting owners.
    applyRotations(req.user.familyId);

    const assignments = db.prepare(`
      SELECT id, name, user_id, sort_order, rotation, rotation_anchor
      FROM assignments
      WHERE family_id = ? AND is_active = 1
      ORDER BY sort_order ASC, id ASC
    `).all(req.user.familyId);

    // Everyone active, each flagged for whether they take part. The page needs
    // the non-participants too, so they can be switched back on.
    const members = db.prepare(`
      SELECT id, name, role, avatar_color, avatar_emoji, sort_order,
             CASE WHEN ${PARTICIPANT_SQL} THEN 1 ELSE 0 END AS enabled
      FROM users
      WHERE family_id = ? AND is_active = 1
      ORDER BY sort_order ASC, role DESC, id ASC
    `).all(req.user.familyId);

    res.json({ assignments, members });
  } catch (err) {
    next(err);
  }
});

// ─── PUT /api/family/assignments/members/:userId ────────────────────────────
// Opt a family member in or out of assignments.
router.put('/assignments/members/:userId', authenticate, requireRole('parent'), (req, res, next) => {
  try {
    const userId = Number(req.params.userId);
    const familyId = req.user.familyId;

    const member = db.prepare(
      'SELECT id FROM users WHERE id = ? AND family_id = ? AND is_active = 1'
    ).get(userId, familyId);
    if (!member) return res.status(404).json({ error: 'Family member not found.' });

    const { enabled } = MemberSchema.parse(req.body);

    db.transaction(() => {
      db.prepare('UPDATE users SET assignments_enabled = ? WHERE id = ?')
        .run(enabled ? 1 : 0, userId);
      // Switching someone off would otherwise strand their assignments on a
      // column the board no longer draws, so hand them back to the pool.
      if (!enabled) {
        db.prepare(
          'UPDATE assignments SET user_id = NULL, rotation_anchor = NULL WHERE user_id = ? AND family_id = ?'
        ).run(userId, familyId);
      }
    })();

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/family/assignments ───────────────────────────────────────────
router.post('/assignments', authenticate, requireRole('parent'), (req, res, next) => {
  try {
    const { name } = AssignmentSchema.parse(req.body);
    const familyId = req.user.familyId;

    // New assignments land at the end of the pool.
    const { next_order: nextOrder } = db.prepare(`
      SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order
      FROM assignments WHERE family_id = ?
    `).get(familyId);

    const info = db.prepare(`
      INSERT INTO assignments (family_id, name, sort_order) VALUES (?, ?, ?)
    `).run(familyId, name, nextOrder);

    res.status(201).json({
      assignment: db.prepare(
        'SELECT id, name, user_id, sort_order, rotation, rotation_anchor FROM assignments WHERE id = ?'
      ).get(info.lastInsertRowid),
    });
  } catch (err) {
    next(err);
  }
});

// ─── PUT /api/family/assignments/reorder ────────────────────────────────────
// Must be declared before /assignments/:id or "reorder" parses as an id.
router.put('/assignments/reorder', authenticate, requireRole('parent'), (req, res, next) => {
  try {
    const { items } = ReorderSchema.parse(req.body);
    const familyId = req.user.familyId;

    const stmt = db.prepare(`
      UPDATE assignments SET sort_order = ? WHERE id = ? AND family_id = ?
    `);
    db.transaction((rows) => {
      for (const r of rows) stmt.run(r.sort_order, r.id, familyId);
    })(items);

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ─── PUT /api/family/assignments/:id ────────────────────────────────────────
router.put('/assignments/:id', authenticate, requireRole('parent'), (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = ownedAssignment(id, req.user.familyId);
    if (!existing) return res.status(404).json({ error: 'Assignment not found.' });

    const { name, rotation } = AssignmentSchema.parse(req.body);

    if (rotation === undefined || rotation === existing.rotation) {
      db.prepare('UPDATE assignments SET name = ? WHERE id = ?').run(name, id);
    } else {
      // Cadence changed — start the new period now rather than inheriting a
      // stale anchor, which would otherwise fire a rotation immediately.
      db.prepare(
        'UPDATE assignments SET name = ?, rotation = ?, rotation_anchor = ? WHERE id = ?'
      ).run(name, rotation, rotation === 'none' ? null : periodKey(rotation), id);
    }

    res.json({
      assignment: db.prepare(
        'SELECT id, name, user_id, sort_order, rotation, rotation_anchor FROM assignments WHERE id = ?'
      ).get(id),
    });
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/family/assignments/:id/assign ────────────────────────────────
// Moves an assignment onto a kid, or back to the pool with userId: null.
router.post('/assignments/:id/assign', authenticate, requireRole('parent'), (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const familyId = req.user.familyId;
    const row = ownedAssignment(id, familyId);
    if (!row) return res.status(404).json({ error: 'Assignment not found.' });

    const { userId } = AssignSchema.parse(req.body);

    // A kid id from another family must not be assignable.
    if (userId !== null) {
      const member = db.prepare(`
        SELECT id FROM users WHERE id = ? AND family_id = ? AND is_active = 1
      `).get(userId, familyId);
      if (!member) return res.status(404).json({ error: 'Family member not found.' });
    }

    // A hand-move re-anchors to the CURRENT period, not a fresh full one. Drop a
    // weekly assignment on someone Wednesday and it still moves on Sunday --
    // "changes Sunday midnight" is the rule, so the handover keeps the calendar
    // rather than starting a private 7-day clock per kid.
    const anchor = userId === null || row.rotation === 'none' ? null : periodKey(row.rotation);
    db.prepare('UPDATE assignments SET user_id = ?, rotation_anchor = ? WHERE id = ?')
      .run(userId, anchor, id);

    res.json({
      assignment: db.prepare(
        'SELECT id, name, user_id, sort_order, rotation, rotation_anchor FROM assignments WHERE id = ?'
      ).get(id),
    });
  } catch (err) {
    next(err);
  }
});

// ─── DELETE /api/family/assignments/:id ─────────────────────────────────────
router.delete('/assignments/:id', authenticate, requireRole('parent'), (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!ownedAssignment(id, req.user.familyId)) {
      return res.status(404).json({ error: 'Assignment not found.' });
    }

    // Soft delete, matching common chores — keeps the row for any later audit.
    db.prepare('UPDATE assignments SET is_active = 0 WHERE id = ?').run(id);

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
