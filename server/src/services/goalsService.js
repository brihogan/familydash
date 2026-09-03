import db from '../db/db.js';
import { localDateISO } from '../utils/dateHelpers.js';
import { insertActivity } from './activityService.js';

/**
 * Goals accounts: interest and the cooling-off period.
 *
 * Both settle LAZILY ON READ rather than from a scheduled job, which is the
 * pattern this codebase already uses for recurring rules and assignment
 * rotation. A cron at midnight silently skips whatever it slept through; this
 * catches up every closed period the next time anybody opens the page, so a
 * box that was off all weekend still pays the right interest.
 */

const money = (cents) => `$${(Math.abs(cents) / 100).toFixed(2)}`;

// ── Period keys ───────────────────────────────────────────────────────────────
// A week is named by the Sunday that starts it ('2026-08-30'), a month by
// 'YYYY-MM'. Both are canonical, so walking forward from an anchor always lands
// on keys that compare equal to a freshly computed one.

export function periodKey(period, d = new Date()) {
  if (period === 'month') {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  const sunday = new Date(d);
  sunday.setHours(0, 0, 0, 0);
  sunday.setDate(sunday.getDate() - sunday.getDay());
  return localDateISO(sunday);
}

export function nextPeriodKey(key, period) {
  if (period === 'month') {
    const [y, m] = key.split('-').map(Number);
    return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  }
  const [y, m, d] = key.split('-').map(Number);
  const next = new Date(y, m - 1, d);
  next.setDate(next.getDate() + 7);
  return localDateISO(next);
}

// ── Low-water mark ────────────────────────────────────────────────────────────

/**
 * Interest is paid on the LOWEST balance the account held during the period, so
 * every balance change has to be offered to the running minimum. Call this
 * after any mutation touching a goals account — it is a MIN, so calling it
 * after a credit is a harmless no-op.
 */
export function noteLowWater(accountId) {
  db.prepare(`
    UPDATE accounts
       SET low_water_cents = MIN(COALESCE(low_water_cents, balance_cents), balance_cents)
     WHERE id = ? AND type = 'goals'
  `).run(accountId);
}

// ── Interest ──────────────────────────────────────────────────────────────────

const creditInterest = db.transaction((account, cents, ownerId, familyId) => {
  db.prepare('UPDATE accounts SET balance_cents = balance_cents + ? WHERE id = ?')
    .run(cents, account.id);

  const tx = db.prepare(`
    INSERT INTO transactions (account_id, amount_cents, type, description, created_by_user_id)
    VALUES (?, ?, 'interest', ?, ?)
  `).run(account.id, cents, `Interest on ${account.name}`, ownerId);

  insertActivity({
    familyId,
    subjectUserId: ownerId,
    actorUserId: ownerId,
    eventType: 'interest',
    description: `Earned ${money(cents)} interest on ${account.name}`,
    referenceId: tx.lastInsertRowid,
    referenceType: 'transaction',
    amountCents: cents,
  });
});

/**
 * Settle every period that has closed since the account's anchor.
 *
 * The first closed period pays on the recorded low-water mark. Any period after
 * that closed while nobody touched the account, so its low water IS the balance
 * at the time — which means catch-up interest compounds, exactly as it would
 * have if the app had been opened every week.
 */
export function postInterest(accountId) {
  const account = db.prepare(`
    SELECT a.*, u.id AS owner_id, u.family_id
      FROM accounts a JOIN users u ON u.id = a.user_id
     WHERE a.id = ? AND a.type = 'goals'
  `).get(accountId);
  if (!account) return;

  const now = periodKey(account.interest_period);

  // First sight of this account: start the clock, don't back-pay.
  if (!account.interest_anchor) {
    db.prepare('UPDATE accounts SET interest_anchor = ?, low_water_cents = balance_cents WHERE id = ?')
      .run(now, account.id);
    return;
  }
  if (account.interest_anchor === now) return;

  let anchor = account.interest_anchor;
  let base = account.low_water_cents ?? account.balance_cents;

  // Guard against a corrupt anchor (a hand-edited row, a clock moved backwards)
  // spinning here forever. 520 is ten years of weeks.
  let guard = 0;
  while (anchor !== now && guard++ < 520) {
    const cents = Math.floor((base * account.interest_bp) / 10000);
    if (cents > 0) {
      creditInterest(account, cents, account.owner_id, account.family_id);
      base += cents;
    }
    anchor = nextPeriodKey(anchor, account.interest_period);
  }

  const balance = db.prepare('SELECT balance_cents FROM accounts WHERE id = ?').get(account.id).balance_cents;
  db.prepare('UPDATE accounts SET interest_anchor = ?, low_water_cents = ? WHERE id = ?')
    .run(now, balance, account.id);
}

// ── Pending transfers (the cooling-off period) ────────────────────────────────

/**
 * Land a transfer whose wait is over. The money left the source at REQUEST
 * time — balance debited, transfer_out already in the ledger — so all that is
 * left here is to credit the destination and retire the escrow row.
 */
export const executePendingTransfer = db.transaction((pt) => {
  const from = db.prepare('SELECT a.*, u.name AS owner_name FROM accounts a JOIN users u ON u.id = a.user_id WHERE a.id = ?').get(pt.from_account_id);
  const to = db.prepare('SELECT a.*, u.id AS owner_id, u.family_id, u.name AS owner_name FROM accounts a JOIN users u ON u.id = a.user_id WHERE a.id = ?').get(pt.to_account_id);
  if (!from || !to) {
    db.prepare('DELETE FROM pending_transfers WHERE id = ?').run(pt.id);
    return;
  }

  db.prepare('UPDATE accounts SET balance_cents = balance_cents + ? WHERE id = ?')
    .run(pt.amount_cents, pt.to_account_id);

  const tx = db.prepare(`
    INSERT INTO transactions (account_id, amount_cents, type, description, linked_account_id, created_by_user_id)
    VALUES (?, ?, 'transfer_in', ?, ?, ?)
  `).run(pt.to_account_id, pt.amount_cents, pt.description || `From ${from.name}`, pt.from_account_id, pt.created_by_user_id);

  insertActivity({
    familyId: to.family_id,
    subjectUserId: to.owner_id,
    actorUserId: pt.created_by_user_id,
    eventType: 'transfer_in',
    description: `${money(pt.amount_cents)} finished waiting and landed in ${to.name}`,
    referenceId: tx.lastInsertRowid,
    referenceType: 'transaction',
    amountCents: pt.amount_cents,
  });

  db.prepare('DELETE FROM pending_transfers WHERE id = ?').run(pt.id);
  noteLowWater(pt.to_account_id);
});

/**
 * Put money that is still waiting back where it came from — including back into
 * its goal, if it left one. Changing your mind is the whole point of the wait,
 * so this is deliberately free: no second cooling-off period, no penalty.
 */
export const cancelPendingTransfer = db.transaction((pt, actorUserId) => {
  const from = db.prepare('SELECT a.*, u.id AS owner_id, u.family_id FROM accounts a JOIN users u ON u.id = a.user_id WHERE a.id = ?').get(pt.from_account_id);

  db.prepare('UPDATE accounts SET balance_cents = balance_cents + ? WHERE id = ?')
    .run(pt.amount_cents, pt.from_account_id);

  let goalName = null;
  if (pt.from_goal_id) {
    const goal = db.prepare('SELECT * FROM goals WHERE id = ?').get(pt.from_goal_id);
    if (goal) {
      // A goal the kid gave up on was closed when the money started its wait.
      // Changing your mind has to undo that too, or "you can change your mind
      // the whole time" is only half true — the money would come back but the
      // goal it was for would be gone.
      if (goal.status === 'released') {
        db.prepare(`UPDATE goals SET status = 'active', released_at = NULL WHERE id = ?`).run(goal.id);
      }
      db.prepare('UPDATE goals SET saved_cents = saved_cents + ? WHERE id = ?')
        .run(pt.amount_cents, goal.id);
      goalName = goal.name;
    }
  }

  const where = goalName ? `back into ${goalName}` : `back into ${from.name}`;
  const tx = db.prepare(`
    INSERT INTO transactions (account_id, amount_cents, type, description, linked_account_id, created_by_user_id)
    VALUES (?, ?, 'transfer_in', ?, ?, ?)
  `).run(pt.from_account_id, pt.amount_cents, `Changed my mind — ${where}`, pt.to_account_id, actorUserId);

  insertActivity({
    familyId: from.family_id,
    subjectUserId: from.owner_id,
    actorUserId,
    eventType: 'transfer_in',
    description: `Changed their mind and kept ${money(pt.amount_cents)} ${where}`,
    referenceId: tx.lastInsertRowid,
    referenceType: 'transaction',
    amountCents: pt.amount_cents,
  });

  db.prepare('DELETE FROM pending_transfers WHERE id = ?').run(pt.id);
  noteLowWater(pt.from_account_id);
});

// ── Lazy catch-up, called on read ─────────────────────────────────────────────

const dueTransfersStmt = db.prepare(`
  SELECT pt.* FROM pending_transfers pt
    JOIN accounts a ON a.id = pt.from_account_id
    JOIN users u    ON u.id = a.user_id
   WHERE u.family_id = ? AND pt.execute_at <= datetime('now')
   ORDER BY pt.execute_at ASC
`);

const goalsAccountsStmt = db.prepare(`
  SELECT a.id FROM accounts a
    JOIN users u ON u.id = a.user_id
   WHERE u.family_id = ? AND a.type = 'goals' AND a.is_active = 1
`);

/**
 * Bring a family's goals accounts up to date: land anything whose wait is over,
 * then pay any interest that has come due. Safe and cheap to call on every read.
 */
export function processGoalsAccounts(familyId) {
  for (const pt of dueTransfersStmt.all(familyId)) {
    try {
      executePendingTransfer(pt);
    } catch (err) {
      console.error(`Failed to land pending transfer ${pt.id}:`, err.message);
    }
  }
  for (const { id } of goalsAccountsStmt.all(familyId)) {
    try {
      postInterest(id);
    } catch (err) {
      console.error(`Failed to post interest for account ${id}:`, err.message);
    }
  }
}

// ── Shared reads ──────────────────────────────────────────────────────────────

/**
 * Money in a goals account that no goal has claimed. Interest lands here, and
 * so does anything transferred in without picking a goal.
 */
export function unassignedCents(accountId) {
  const account = db.prepare('SELECT balance_cents FROM accounts WHERE id = ?').get(accountId);
  if (!account) return 0;
  const assigned = db.prepare(
    `SELECT COALESCE(SUM(saved_cents), 0) AS n FROM goals WHERE account_id = ? AND status = 'active'`
  ).get(accountId).n;
  return account.balance_cents - assigned;
}

export function goalsForAccount(accountId) {
  return db.prepare(`
    SELECT * FROM goals
     WHERE account_id = ? AND status = 'active'
     ORDER BY sort_order ASC, id ASC
  `).all(accountId);
}
