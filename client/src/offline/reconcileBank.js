import db from './db.js';
import { accountsApi } from '../api/accounts.api.js';

/**
 * Re-pull bank state from the server and overwrite the local cache with it.
 *
 * This is the undo for an optimistic write the server refused. Both places that
 * write optimistically — useOfflineBank and UnifiedBankDialog, which each keep
 * their own copy of that logic — used to leave the rejected amount sitting in
 * Dexie and count on "the next refresh" to tidy it up. That refresh could be a
 * whole sync interval away, so the balance on screen contradicted the toast next
 * to it for as long as the reader cared to look.
 *
 * Re-pulling rather than inverting the deltas is deliberate: the server is the
 * authority, and a reversal that itself drifts is worse than no reversal.
 */
export async function reconcileBank(userId) {
  const uid = Number(userId);
  const { accounts } = await accountsApi.getAccounts(userId);

  await db.transaction('rw', db.bankAccounts, async () => {
    await db.bankAccounts.where('userId').equals(uid).delete();
    if (accounts.length > 0) {
      await db.bankAccounts.bulkPut(accounts.map((a) => ({ ...a, userId: uid })));
    }
  });

  for (const acct of accounts) {
    try {
      const data = await accountsApi.getTransactions(userId, acct.id, { limit: 100 });
      await db.transaction('rw', db.bankTransactions, async () => {
        await db.bankTransactions.where('accountId').equals(acct.id).delete();
        if (data.transactions.length > 0) {
          await db.bankTransactions.bulkPut(
            data.transactions.map((t) => ({ ...t, accountId: acct.id })),
          );
        }
      });
    } catch { /* leave that account's cached ledger alone */ }
  }

  // The dashboard keeps its own copy of the main balance, written optimistically
  // alongside the account — so it needs correcting too, or the bank page and the
  // dashboard disagree.
  const main = accounts.find((a) => a.type === 'main');
  if (main) {
    await db.dashboardMembers.where('id').equals(uid).modify((member) => {
      member.mainBalanceCents = main.balance_cents;
    });
  }

  return accounts;
}
