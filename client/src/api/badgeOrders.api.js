import client from './client.js';

// Badges earned and still to order from Curiosity Untamed (server/src/routes/badgeOrders.js).
export const badgeOrdersApi = {
  list: () => client.get('/badge-orders').then((r) => r.data),
  mark: (items, ordered = true) => client.post('/badge-orders/mark', { items, ordered }).then((r) => r.data),
};
