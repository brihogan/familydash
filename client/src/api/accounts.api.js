import client from './client.js';

export const accountsApi = {
  getAccounts: (userId) => client.get(`/users/${userId}/accounts`).then((r) => r.data),
  createAccount: (userId, data) => client.post(`/users/${userId}/accounts`, data).then((r) => r.data),
  updateAccount: (userId, accountId, data) =>
    client.patch(`/users/${userId}/accounts/${accountId}`, data).then((r) => r.data),

  getTransactions: (userId, accountId, params) =>
    client.get(`/users/${userId}/accounts/${accountId}/transactions`, { params }).then((r) => r.data),
  getBalanceHistory: (userId, accountId, days = 30) =>
    client.get(`/users/${userId}/accounts/${accountId}/balance-history`, { params: { days } }).then((r) => r.data),
  createTransaction: (userId, accountId, data) =>
    client.post(`/users/${userId}/accounts/${accountId}/transactions`, data).then((r) => r.data),

  getRecurringRules: (userId) => client.get(`/users/${userId}/recurring`).then((r) => r.data),
  createRecurringRule: (userId, data) => client.post(`/users/${userId}/recurring`, data).then((r) => r.data),
  updateRecurringRule: (userId, ruleId, data) =>
    client.put(`/users/${userId}/recurring/${ruleId}`, data).then((r) => r.data),
  deleteRecurringRule: (userId, ruleId) =>
    client.delete(`/users/${userId}/recurring/${ruleId}`).then((r) => r.data),

  getPendingDeposits: (userId) =>
    client.get(`/users/${userId}/pending-deposits`).then((r) => r.data),
  claimPendingDeposit: (userId, pdId, amount_cents, allocations, goal_allocations) =>
    client.post(`/users/${userId}/pending-deposits/${pdId}/claim`, { amount_cents, allocations, goal_allocations }).then((r) => r.data),
  deletePendingDeposit: (userId, pdId) =>
    client.delete(`/users/${userId}/pending-deposits/${pdId}`).then((r) => r.data),

  // ── Goals ──────────────────────────────────────────────────────────────────
  getGoals: (userId) => client.get(`/users/${userId}/goals`).then((r) => r.data),
  createGoal: (userId, data) => client.post(`/users/${userId}/goals`, data).then((r) => r.data),
  updateGoal: (userId, goalId, data) =>
    client.patch(`/users/${userId}/goals/${goalId}`, data).then((r) => r.data),
  deleteGoal: (userId, goalId) =>
    client.delete(`/users/${userId}/goals/${goalId}`).then((r) => r.data),
  fundGoal: (userId, goalId, data) =>
    client.post(`/users/${userId}/goals/${goalId}/fund`, data).then((r) => r.data),
  releaseGoal: (userId, goalId) =>
    client.post(`/users/${userId}/goals/${goalId}/release`, {}).then((r) => r.data),
  withdrawFromGoal: (userId, goalId, data) =>
    client.post(`/users/${userId}/goals/${goalId}/withdraw`, data).then((r) => r.data),
  cancelPendingTransfer: (userId, ptId) =>
    client.post(`/users/${userId}/pending-transfers/${ptId}/cancel`, {}).then((r) => r.data),
  releasePendingTransferNow: (userId, ptId) =>
    client.post(`/users/${userId}/pending-transfers/${ptId}/release-now`, {}).then((r) => r.data),
};
