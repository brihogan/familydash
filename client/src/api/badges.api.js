import client from './client.js';

export const badgesApi = {
  getBadges:         (params) =>
    client.get('/badges', { params }).then((r) => r.data),

  getSharedCounts:   (params) =>
    client.get('/badges/shared-counts', { params }).then((r) => r.data),

  getBadge:          (id, level) =>
    client.get(`/badges/${id}`, { params: level ? { level } : {} }).then((r) => r.data),

  // Pass the kid's level so per-level optional badges (Math) are filtered
  // to that exact level + any NULL-level shared pool entries.
  // `keep`: optional ids already picked, listed even when they repeat a step
  // (the server leaves those out otherwise), so they can be unticked or swapped.
  getBadgeOptionals: (badgeId, level, keep = []) =>
    client.get(`/badges/${badgeId}/optionals`, {
      params: { ...(level ? { level } : {}), ...(keep.length ? { keep: keep.join(',') } : {}) },
    }).then((r) => r.data),

  enroll:            (userId, badgeId, selectedOptionalIds) =>
    client.post(`/users/${userId}/badges/enroll`, { badgeId, selectedOptionalIds }).then((r) => r.data),

  swapOptional:      (userId, taskSetId, removeStepId, addOptionalReqId) =>
    client.patch(`/users/${userId}/task-assignments/${taskSetId}/optional-swap`, {
      removeStepId,
      addOptionalReqId,
    }).then((r) => r.data),

  addOptional:       (userId, taskSetId, addOptionalReqId) =>
    client.post(`/users/${userId}/task-assignments/${taskSetId}/add-optional`, {
      addOptionalReqId,
    }).then((r) => r.data),

  // `which` is the library optional's id, or { stepId } for a pick from an
  // earlier edition of the badge (the library no longer has its optional).
  removeOptional:    (userId, taskSetId, which) =>
    client.post(`/users/${userId}/task-assignments/${taskSetId}/remove-optional`,
      typeof which === 'object' ? { removeStepId: which.stepId } : { removeOptionalReqId: which },
    ).then((r) => r.data),

  bookmark:          (userId, badgeId) =>
    client.post(`/users/${userId}/badges/${badgeId}/bookmark`).then((r) => r.data),
  unbookmark:        (userId, badgeId) =>
    client.delete(`/users/${userId}/badges/${badgeId}/bookmark`).then((r) => r.data),
};
