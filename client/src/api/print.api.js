import client from './client.js';

export const printApi = {
  overview:     () => client.get('/print/overview').then((r) => r.data),
  estimate:     (userId, options) => client.post('/print/estimate', { userId, options }).then((r) => r.data),
  create:       (body) => client.post('/print/reports', body).then((r) => r.data),
  list:         () => client.get('/print/reports').then((r) => r.data.reports),
  get:          (id) => client.get(`/print/reports/${id}`).then((r) => r.data),
  // The finished page. A big catalogue is half a megabyte, so give it room.
  html:         (id) => client.get(`/print/reports/${id}/html`, { responseType: 'text', timeout: 60000 }).then((r) => r.data),
  remove:       (id) => client.delete(`/print/reports/${id}`).then((r) => r.data),
  // a parent's comments on a report's learning pages, and rewriting those pages with them
  comments:      (id) => client.get(`/print/reports/${id}/comments`).then((r) => r.data.comments),
  addComment:    (id, body) => client.post(`/print/reports/${id}/comments`, body).then((r) => r.data),
  removeComment: (id, cid) => client.delete(`/print/reports/${id}/comments/${cid}`).then((r) => r.data),
  rewrite:       (id, all = false) => client.post(`/print/reports/${id}/rewrite`, { all }).then((r) => r.data),
};
