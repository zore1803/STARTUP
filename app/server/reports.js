import { Order } from './models.js';

const sum = (list) => list.reduce((total, o) => total + o.total, 0);

export async function getStats() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 6);
  const orders = await Order.find({ createdAt: { $gte: start } }).lean();

  const week = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(start);
    day.setDate(start.getDate() + i);
    const list = orders.filter((o) => o.createdAt.toDateString() === day.toDateString());
    return { day: day.toLocaleDateString('en-IN', { weekday: 'short' }), revenue: sum(list), orders: list.length };
  });

  const today = orders.filter((o) => o.createdAt.toDateString() === new Date().toDateString());
  const hours = [8, 10, 12, 14, 16, 18, 20].map((h) => ({
    hour: h,
    orders: today.filter((o) => {
      const at = o.createdAt.getHours();
      // First and last slots also catch early and late orders.
      return (h === 8 || at >= h) && (h === 20 || at < h + 2);
    }).length,
  }));

  const sold = {};
  for (const o of orders) for (const l of o.lines) sold[l.name] = (sold[l.name] || 0) + l.qty;
  const bestSellers = Object.entries(sold).map(([name, n]) => ({ name, sold: n })).sort((a, b) => b.sold - a.sold).slice(0, 4);

  return { week, hours, bestSellers };
}

// Customers are matched by phone number. Old orders without one fall back to the name.
export function getCustomers() {
  return Order.aggregate([
    { $sort: { createdAt: 1 } },
    { $group: { _id: { $ifNull: ['$phone', { $toLower: '$customer' }] }, phone: { $last: '$phone' }, name: { $last: '$customer' }, orders: { $sum: 1 }, spent: { $sum: '$total' }, last: { $max: '$createdAt' } } },
    { $sort: { spent: -1 } },
    { $limit: 200 },
  ]);
}
