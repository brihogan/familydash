import { Router } from 'express';
import { z } from 'zod';
import db from '../db/db.js';
import { authenticate } from '../middleware/auth.js';
import { requireOwnOrParent } from '../middleware/requireOwnOrParent.js';
import { requireRole } from '../middleware/requireRole.js';
import { insertActivity } from '../services/activityService.js';
import { assertSameFamily } from '../utils/assertions.js';
import {
  processGoalsAccounts,
  cancelPendingTransfer,
  executePendingTransfer,
  noteLowWater,
  unassignedCents,
  goalsForAccount,
} from '../services/goalsService.js';

const router = Router();

const money = (cents) => `$${(Math.abs(cents) / 100).toFixed(2)}`;

// ── Helpers ───────────────────────────────────────────────────────────────────

function goalsAccountFor(userId, accountId) {
  const account = accountId
    ? db.prepare(`SELECT * FROM accounts WHERE id = ? AND user_id = ? AND type = 'goals' AND is_active = 1`).get(accountId, userId)
    : db.prepare(`SELECT * FROM accounts WHERE user_id = ? AND type = 'goals' AND is_active = 1 ORDER BY sort_order ASC, id ASC`).get(userId);
  if (!account) {
    const err = new Error('No goals account.'); err.status = 404; throw err;
  }
  return account;
}

function goalOr404(goalId, accountId) {
  const goal = db.prepare('SELECT * FROM goals WHERE id = ? AND account_id = ?').get(goalId, accountId);
  if (!goal) { const err = new Error('Goal not found.'); err.status = 404; throw err; }
  if (goal.status !== 'active') { const err = new Error('That goal is finished.'); err.status = 400; throw err; }
  return goal;
}

/** The account a goal's money is released into — the kid's main account. */
function mainAccountFor(userId) {
  const main = db.prepare(`SELECT * FROM accounts WHERE user_id = ? AND type = 'main' AND is_active = 1 ORDER BY id ASC`).get(userId);
  if (!main) { const err = new Error('No checking account to move money into.'); err.status = 400; throw err; }
  return main;
}

/**
 * Moving money out of Goals lands it in another account, so it is a transfer and
 * respects the kid's allow_transfers setting. Parents are never gated.
 */
function assertMayMoveOut(req, userId) {
  if (req.user.role === 'parent') return;
  const kid = db.prepare('SELECT allow_transfers FROM users WHERE id = ?').get(userId);
  if (kid && kid.allow_transfers === 0) {
    const err = new Error('You cannot move money between accounts.'); err.status = 403; throw err;
  }
}

function decorateGoal(goal) {
  const reached = goal.saved_cents >= goal.target_cents;
  return {
    ...goal,
    reached,
    remaining_cents: Math.max(0, goal.target_cents - goal.saved_cents),
    percent: goal.target_cents > 0
      ? Math.min(100, Math.round((goal.saved_cents / goal.target_cents) * 100))
      : 0,
  };
}

// ── GET /api/users/:id/goals ──────────────────────────────────────────────────

router.get('/:id/goals', authenticate, requireOwnOrParent, (req, res, next) => {
  try {
    const userId = parseInt(req.params.id, 10);
    assertSameFamily(userId, req.user.familyId);
    processGoalsAccounts(req.user.familyId);

    const account = db.prepare(
      `SELECT * FROM accounts WHERE user_id = ? AND type = 'goals' AND is_active = 1 ORDER BY sort_order ASC, id ASC`
    ).get(userId);
    if (!account) return res.json({ account: null, goals: [], pending_transfers: [], unassigned_cents: 0 });

    const pending = db.prepare(`
      SELECT pt.*, ta.name AS to_account_name, g.name AS from_goal_name
        FROM pending_transfers pt
        LEFT JOIN accounts ta ON ta.id = pt.to_account_id
        LEFT JOIN goals g     ON g.id  = pt.from_goal_id
       WHERE pt.from_account_id = ?
       ORDER BY pt.execute_at ASC
    `).all(account.id);

    res.json({
      account,
      goals: goalsForAccount(account.id).map(decorateGoal),
      pending_transfers: pending,
      unassigned_cents: unassignedCents(account.id),
    });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/users/:id/goals ─────────────────────────────────────────────────

const CreateGoalSchema = z.object({
  name: z.string().min(1).max(100),
  target_cents: z.number().int().positive(),
  target_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  weekly_cents: z.number().int().positive().nullable().optional(),
  account_id: z.number().int().optional(),
});

router.post('/:id/goals', authenticate, requireOwnOrParent, (req, res, next) => {
  try {
    const userId = parseInt(req.params.id, 10);
    assertSameFamily(userId, req.user.familyId);
    const body = CreateGoalSchema.parse(req.body);
    const account = goalsAccountFor(userId, body.account_id);

    const maxOrder = db.prepare(
      'SELECT COALESCE(MAX(sort_order), 0) AS m FROM goals WHERE account_id = ?'
    ).get(account.id).m;

    const result = db.prepare(`
      INSERT INTO goals (account_id, name, target_cents, target_date, weekly_cents, sort_order)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      account.id, body.name, body.target_cents, body.target_date || null,
      body.weekly_cents ?? null, maxOrder + 1,
    );

    insertActivity({
      familyId: req.user.familyId,
      subjectUserId: userId,
      actorUserId: req.user.userId,
      eventType: 'goal_created',
      description: `Started saving for ${body.name} (${money(body.target_cents)})`,
      referenceId: result.lastInsertRowid,
      referenceType: 'goal',
      amountCents: body.target_cents,
    });

    const goal = db.prepare('SELECT * FROM goals WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(decorateGoal(goal));
  } catch (err) {
    next(err);
  }
});

// ── PATCH /api/users/:id/goals/:gid ───────────────────────────────────────────

const PatchGoalSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  target_cents: z.number().int().positive().optional(),
  target_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  weekly_cents: z.number().int().positive().nullable().optional(),
  sort_order: z.number().int().optional(),
}).strict();

router.patch('/:id/goals/:gid', authenticate, requireOwnOrParent, (req, res, next) => {
  try {
    const userId = parseInt(req.params.id, 10);
    assertSameFamily(userId, req.user.familyId);
    const account = goalsAccountFor(userId, undefined);
    const goal = goalOr404(parseInt(req.params.gid, 10), account.id);
    const body = PatchGoalSchema.parse(req.body);

    const updates = []; const values = [];
    for (const field of ['name', 'target_cents', 'target_date', 'weekly_cents', 'sort_order']) {
      if (body[field] !== undefined) { updates.push(`${field} = ?`); values.push(body[field]); }
    }
    if (!updates.length) return res.status(400).json({ error: 'Nothing to update.' });

    values.push(goal.id);
    db.prepare(`UPDATE goals SET ${updates.join(', ')} WHERE id = ?`).run(...values);
    res.json(decorateGoal(db.prepare('SELECT * FROM goals WHERE id = ?').get(goal.id)));
  } catch (err) {
    next(err);
  }
});

// ── POST /api/users/:id/goals/:gid/fund ───────────────────────────────────────
//
// Put money into a goal. Three sources: the goals account's own unassigned pool
// (default — nothing moves between accounts, the goal just claims it), another
// ACCOUNT via from_account_id (a real transfer in, then claimed), or another
// GOAL via from_goal_id.
//
// Goal to goal is deliberately instant and writes no ledger entry: the money
// never leaves the goals account, so the balance does not change and only two
// saved_cents values swap. The cooling-off period is there to slow impulse
// SPENDING, and changing your mind about what you are saving for is still
// saving — the wait still applies on the way out to Checking, which is the only
// route to actually spending it.

const FundSchema = z.object({
  amount_cents: z.number().int().positive(),
  from_account_id: z.number().int().optional(),
  from_goal_id: z.number().int().optional(),
});

router.post('/:id/goals/:gid/fund', authenticate, requireOwnOrParent, (req, res, next) => {
  try {
    const userId = parseInt(req.params.id, 10);
    assertSameFamily(userId, req.user.familyId);
    const account = goalsAccountFor(userId, undefined);
    const goal = goalOr404(parseInt(req.params.gid, 10), account.id);
    const body = FundSchema.parse(req.body);

    const fromExternal = body.from_account_id && body.from_account_id !== account.id;

    let fromGoal = null;
    if (body.from_goal_id) {
      if (body.from_goal_id === goal.id) {
        return res.status(400).json({ error: 'That is the same goal.' });
      }
      fromGoal = goalOr404(body.from_goal_id, account.id);
      if (fromGoal.saved_cents < body.amount_cents) {
        return res.status(400).json({ error: `Only ${money(fromGoal.saved_cents)} is in ${fromGoal.name}.` });
      }
    } else if (fromExternal) {
      const source = db.prepare(`
        SELECT a.* FROM accounts a JOIN users u ON u.id = a.user_id
         WHERE a.id = ? AND u.family_id = ? AND a.is_active = 1
      `).get(body.from_account_id, req.user.familyId);
      if (!source) return res.status(404).json({ error: 'Source account not found.' });
      if (source.balance_cents < body.amount_cents) {
        return res.status(400).json({ error: `Only ${money(source.balance_cents)} in ${source.name}.` });
      }
    } else {
      const pool = unassignedCents(account.id);
      if (pool < body.amount_cents) {
        return res.status(400).json({ error: `Only ${money(pool)} is free to put in a goal.` });
      }
    }

    const fundTx = db.transaction(() => {
      if (fromGoal) {
        db.prepare('UPDATE goals SET saved_cents = saved_cents - ? WHERE id = ?')
          .run(body.amount_cents, fromGoal.id);
        // Dropping back below its target un-reaches it, so a later re-reach gets
        // stamped afresh rather than keeping the old date.
        db.prepare(`
          UPDATE goals SET reached_at = NULL
           WHERE id = ? AND saved_cents < target_cents
        `).run(fromGoal.id);
      }

      if (fromExternal) {
        db.prepare('UPDATE accounts SET balance_cents = balance_cents - ? WHERE id = ?')
          .run(body.amount_cents, body.from_account_id);
        db.prepare('UPDATE accounts SET balance_cents = balance_cents + ? WHERE id = ?')
          .run(body.amount_cents, account.id);
        db.prepare(`
          INSERT INTO transactions (account_id, amount_cents, type, description, linked_account_id, created_by_user_id)
          VALUES (?, ?, 'transfer_out', ?, ?, ?)
        `).run(body.from_account_id, -body.amount_cents, `Into ${goal.name}`, account.id, req.user.userId);
        db.prepare(`
          INSERT INTO transactions (account_id, amount_cents, type, description, linked_account_id, created_by_user_id)
          VALUES (?, ?, 'transfer_in', ?, ?, ?)
        `).run(account.id, body.amount_cents, `Into ${goal.name}`, body.from_account_id, req.user.userId);
        noteLowWater(body.from_account_id);
      }

      db.prepare('UPDATE goals SET saved_cents = saved_cents + ? WHERE id = ?')
        .run(body.amount_cents, goal.id);

      const after = db.prepare('SELECT * FROM goals WHERE id = ?').get(goal.id);
      if (after.saved_cents >= after.target_cents && !after.reached_at) {
        db.prepare(`UPDATE goals SET reached_at = datetime('now') WHERE id = ?`).run(goal.id);
      }

      insertActivity({
        familyId: req.user.familyId,
        subjectUserId: userId,
        actorUserId: req.user.userId,
        eventType: fromGoal ? 'goal_moved' : 'goal_funded',
        description: fromGoal
          ? `Moved ${money(body.amount_cents)} from ${fromGoal.name} to ${goal.name}`
          : after.saved_cents >= after.target_cents
            ? `Reached their ${goal.name} goal!`
            : `Put ${money(body.amount_cents)} towards ${goal.name}`,
        referenceId: goal.id,
        referenceType: 'goal',
        amountCents: body.amount_cents,
      });
      noteLowWater(account.id);
    });

    fundTx();
    res.json(decorateGoal(db.prepare('SELECT * FROM goals WHERE id = ?').get(goal.id)));
  } catch (err) {
    next(err);
  }
});

// ── POST /api/users/:id/goals/:gid/release ────────────────────────────────────
//
// The goal is reached, so the money is the kid's now — no cooling-off period.
// That absence IS the reward; making them wait here would punish the one
// behaviour the account exists to encourage.

router.post('/:id/goals/:gid/release', authenticate, requireOwnOrParent, (req, res, next) => {
  try {
    const userId = parseInt(req.params.id, 10);
    assertSameFamily(userId, req.user.familyId);
    assertMayMoveOut(req, userId);
    const account = goalsAccountFor(userId, undefined);
    const goal = goalOr404(parseInt(req.params.gid, 10), account.id);

    if (goal.saved_cents < goal.target_cents) {
      return res.status(400).json({ error: 'That goal is not finished yet.' });
    }
    const main = mainAccountFor(userId);
    const amount = goal.saved_cents;

    const releaseTx = db.transaction(() => {
      db.prepare('UPDATE accounts SET balance_cents = balance_cents - ? WHERE id = ?').run(amount, account.id);
      db.prepare('UPDATE accounts SET balance_cents = balance_cents + ? WHERE id = ?').run(amount, main.id);

      db.prepare(`
        INSERT INTO transactions (account_id, amount_cents, type, description, linked_account_id, created_by_user_id)
        VALUES (?, ?, 'transfer_out', ?, ?, ?)
      `).run(account.id, -amount, `${goal.name} — goal reached`, main.id, req.user.userId);
      const inTx = db.prepare(`
        INSERT INTO transactions (account_id, amount_cents, type, description, linked_account_id, created_by_user_id)
        VALUES (?, ?, 'transfer_in', ?, ?, ?)
      `).run(main.id, amount, `${goal.name} — goal reached`, account.id, req.user.userId);

      db.prepare(`UPDATE goals SET status = 'released', saved_cents = 0, released_at = datetime('now') WHERE id = ?`)
        .run(goal.id);

      insertActivity({
        familyId: req.user.familyId,
        subjectUserId: userId,
        actorUserId: req.user.userId,
        eventType: 'goal_reached',
        description: `Finished saving for ${goal.name} and moved ${money(amount)} to ${main.name}`,
        referenceId: inTx.lastInsertRowid,
        referenceType: 'transaction',
        amountCents: amount,
      });
      noteLowWater(account.id);
    });

    releaseTx();
    res.json({ released_cents: amount, to_account_id: main.id });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/users/:id/goals/:gid/withdraw ───────────────────────────────────
//
// Taking money out of a goal EARLY. The money leaves the goals account right
// away — balance debited, transfer_out written — and sits in pending_transfers
// until the cooling-off period is up, so it cannot be spent twice while the kid
// thinks it over. A zero cooldown lands it immediately.

const WithdrawSchema = z.object({
  amount_cents: z.number().int().positive().optional(),
});

router.post('/:id/goals/:gid/withdraw', authenticate, requireOwnOrParent, (req, res, next) => {
  try {
    const userId = parseInt(req.params.id, 10);
    assertSameFamily(userId, req.user.familyId);
    assertMayMoveOut(req, userId);
    const account = goalsAccountFor(userId, undefined);
    const goal = goalOr404(parseInt(req.params.gid, 10), account.id);
    const body = WithdrawSchema.parse(req.body);

    const amount = body.amount_cents ?? goal.saved_cents;
    if (amount <= 0) return res.status(400).json({ error: 'Nothing in that goal to take out.' });
    if (amount > goal.saved_cents) {
      return res.status(400).json({ error: `Only ${money(goal.saved_cents)} is in ${goal.name}.` });
    }
    const main = mainAccountFor(userId);
    const wait = account.cooldown_seconds || 0;

    const startTx = db.transaction(() => {
      db.prepare('UPDATE accounts SET balance_cents = balance_cents - ? WHERE id = ?').run(amount, account.id);
      db.prepare('UPDATE goals SET saved_cents = saved_cents - ? WHERE id = ?').run(amount, goal.id);

      db.prepare(`
        INSERT INTO transactions (account_id, amount_cents, type, description, linked_account_id, created_by_user_id)
        VALUES (?, ?, 'transfer_out', ?, ?, ?)
      `).run(account.id, -amount, `Out of ${goal.name}`, main.id, req.user.userId);

      const pt = db.prepare(`
        INSERT INTO pending_transfers
          (from_account_id, to_account_id, from_goal_id, amount_cents, description, execute_at, created_by_user_id)
        VALUES (?, ?, ?, ?, ?, datetime('now', ?), ?)
      `).run(account.id, main.id, goal.id, amount, `Out of ${goal.name}`, `+${wait} seconds`, req.user.userId);

      insertActivity({
        familyId: req.user.familyId,
        subjectUserId: userId,
        actorUserId: req.user.userId,
        eventType: 'goal_withdraw',
        description: wait > 0
          ? `Took ${money(amount)} out of ${goal.name} — waiting before it lands`
          : `Took ${money(amount)} out of ${goal.name}`,
        referenceId: pt.lastInsertRowid,
        referenceType: 'pending_transfer',
        amountCents: -amount,
      });
      noteLowWater(account.id);
      return pt.lastInsertRowid;
    });

    const ptId = startTx();
    const pending = db.prepare('SELECT * FROM pending_transfers WHERE id = ?').get(ptId);
    if (wait <= 0) {
      executePendingTransfer(pending);
      return res.json({ pending: false, amount_cents: amount });
    }
    res.json({ pending: true, pending_transfer: pending, amount_cents: amount });
  } catch (err) {
    next(err);
  }
});

// ── DELETE /api/users/:id/goals/:gid ──────────────────────────────────────────
//
// Giving up on a goal. An empty one just disappears; one holding money goes out
// through the same cooling-off path as an early withdrawal.

router.delete('/:id/goals/:gid', authenticate, requireOwnOrParent, (req, res, next) => {
  try {
    const userId = parseInt(req.params.id, 10);
    assertSameFamily(userId, req.user.familyId);
    const account = goalsAccountFor(userId, undefined);
    const goal = goalOr404(parseInt(req.params.gid, 10), account.id);

    if (goal.saved_cents === 0) {
      db.prepare('DELETE FROM goals WHERE id = ?').run(goal.id);
      return res.json({ deleted: true });
    }

    assertMayMoveOut(req, userId);
    const main = mainAccountFor(userId);
    const amount = goal.saved_cents;
    const wait = account.cooldown_seconds || 0;

    const closeTx = db.transaction(() => {
      db.prepare('UPDATE accounts SET balance_cents = balance_cents - ? WHERE id = ?').run(amount, account.id);
      db.prepare(`
        INSERT INTO transactions (account_id, amount_cents, type, description, linked_account_id, created_by_user_id)
        VALUES (?, ?, 'transfer_out', ?, ?, ?)
      `).run(account.id, -amount, `Gave up on ${goal.name}`, main.id, req.user.userId);

      const pt = db.prepare(`
        INSERT INTO pending_transfers
          (from_account_id, to_account_id, from_goal_id, amount_cents, description, execute_at, created_by_user_id)
        VALUES (?, ?, ?, ?, ?, datetime('now', ?), ?)
      `).run(account.id, main.id, goal.id, amount, `Gave up on ${goal.name}`, `+${wait} seconds`, req.user.userId);

      db.prepare(`UPDATE goals SET status = 'released', saved_cents = 0, released_at = datetime('now') WHERE id = ?`)
        .run(goal.id);

      insertActivity({
        familyId: req.user.familyId,
        subjectUserId: userId,
        actorUserId: req.user.userId,
        eventType: 'goal_abandoned',
        description: `Gave up on ${goal.name} — ${money(amount)} heading back to ${main.name}`,
        referenceId: pt.lastInsertRowid,
        referenceType: 'pending_transfer',
        amountCents: -amount,
      });
      noteLowWater(account.id);
      return pt.lastInsertRowid;
    });

    const ptId = closeTx();
    if (wait <= 0) {
      executePendingTransfer(db.prepare('SELECT * FROM pending_transfers WHERE id = ?').get(ptId));
      return res.json({ deleted: true, pending: false, amount_cents: amount });
    }
    res.json({ deleted: true, pending: true, amount_cents: amount });
  } catch (err) {
    next(err);
  }
});

// ── Pending transfers ─────────────────────────────────────────────────────────

router.get('/:id/pending-transfers', authenticate, requireOwnOrParent, (req, res, next) => {
  try {
    const userId = parseInt(req.params.id, 10);
    assertSameFamily(userId, req.user.familyId);
    processGoalsAccounts(req.user.familyId);

    const rows = db.prepare(`
      SELECT pt.*, fa.name AS from_account_name, ta.name AS to_account_name, g.name AS from_goal_name
        FROM pending_transfers pt
        JOIN accounts fa      ON fa.id = pt.from_account_id
        LEFT JOIN accounts ta ON ta.id = pt.to_account_id
        LEFT JOIN goals g     ON g.id  = pt.from_goal_id
       WHERE fa.user_id = ?
       ORDER BY pt.execute_at ASC
    `).all(userId);
    res.json({ pending_transfers: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/pending-transfers/:ptid/cancel', authenticate, requireOwnOrParent, (req, res, next) => {
  try {
    const userId = parseInt(req.params.id, 10);
    assertSameFamily(userId, req.user.familyId);

    const pt = db.prepare(`
      SELECT pt.* FROM pending_transfers pt
        JOIN accounts a ON a.id = pt.from_account_id
       WHERE pt.id = ? AND a.user_id = ?
    `).get(parseInt(req.params.ptid, 10), userId);
    if (!pt) return res.status(404).json({ error: 'Nothing waiting with that id.' });

    cancelPendingTransfer(pt, req.user.userId);
    res.json({ cancelled: true, amount_cents: pt.amount_cents });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/users/:id/pending-transfers/:ptid/release-now ───────────────────
//
// Skip the rest of the wait. Parent only, and deliberately a SEPARATE act from
// starting the transfer rather than a flag on it: the cooling-off period applies
// to a parent exactly as it does to a kid, and cutting it short is a decision
// made in front of the countdown, with the remaining time on screen.

router.post('/:id/pending-transfers/:ptid/release-now', authenticate, requireRole('parent'), (req, res, next) => {
  try {
    const userId = parseInt(req.params.id, 10);
    assertSameFamily(userId, req.user.familyId);

    const pt = db.prepare(`
      SELECT pt.* FROM pending_transfers pt
        JOIN accounts a ON a.id = pt.from_account_id
       WHERE pt.id = ? AND a.user_id = ?
    `).get(parseInt(req.params.ptid, 10), userId);
    if (!pt) return res.status(404).json({ error: 'Nothing waiting with that id.' });

    executePendingTransfer(pt);
    insertActivity({
      familyId: req.user.familyId,
      subjectUserId: userId,
      actorUserId: req.user.userId,
      eventType: 'cooldown_bypassed',
      description: `A grown-up let ${money(pt.amount_cents)} through without the rest of the wait`,
      referenceId: pt.id,
      referenceType: 'pending_transfer',
      amountCents: pt.amount_cents,
    });
    res.json({ released: true, amount_cents: pt.amount_cents });
  } catch (err) {
    next(err);
  }
});

export default router;
