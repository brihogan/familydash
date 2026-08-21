import client from './client.js';

export const assignmentsApi = {
  getAll: () => client.get('/family/assignments').then((r) => r.data),
  create: (data) => client.post('/family/assignments', data).then((r) => r.data),
  update: (id, data) => client.put(`/family/assignments/${id}`, data).then((r) => r.data),
  remove: (id) => client.delete(`/family/assignments/${id}`).then((r) => r.data),
  reorder: (items) => client.put('/family/assignments/reorder', { items }).then((r) => r.data),
  // Opt a family member in or out of assignments entirely.
  setMember: (userId, enabled) =>
    client.put(`/family/assignments/members/${userId}`, { enabled }).then((r) => r.data),
  // userId null returns the assignment to the unassigned pool.
  assign: (id, userId) =>
    client.post(`/family/assignments/${id}/assign`, { userId }).then((r) => r.data),
};
