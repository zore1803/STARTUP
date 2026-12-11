// Sample orders and bookings for showing the dashboard to shop owners.
// Everything created here is tagged demo:true, so clearing it never touches real data.
import { Item, Order, Reservation, Counter } from './models.js';

const names = ['Priya Sharma', 'Rohan Mehta', 'Ananya Kulkarni', 'Vikram Joshi', 'Sneha Patil', 'Arjun Nair', 'Isha Deshpande', 'Karan Malhotra', 'Neha Iyer', 'Siddharth Rao', 'Pooja Shah', 'Rahul Verma', 'Meghna Das', 'Aman Gupta', 'Tanvi Bhosale', 'Farhan Khan'];
const busyHours = [8, 9, 9, 10, 10, 11, 12, 13, 13, 14, 15, 16, 17, 17, 18, 18, 19, 20];
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export async function clearDemo() {
  await Promise.all([Order.deleteMany({ demo: true }), Reservation.deleteMany({ demo: true })]);
}

export async function loadDemo() {
  await clearDemo();
  const menu = await Item.find({ available: true });
  if (!menu.length) return;
  const now = new Date();

  const times = [];
  [22, 26, 31, 24, 29, 41, 38].forEach((count, i) => {
    for (let n = 0; n < count; n++) {
      const at = new Date(now);
      at.setDate(now.getDate() - (6 - i));
      at.setHours(pick(busyHours), Math.floor(Math.random() * 60), 0, 0);
      // Today's orders cannot be in the future.
      if (at > now) at.setTime(now.getTime() - Math.random() * Math.max(1, now.getHours() - 8) * 3600000);
      times.push(at);
    }
  });
  times.sort((a, b) => a - b);

  const counter = await Counter.findByIdAndUpdate('order', { $inc: { value: times.length } }, { upsert: true, returnDocument: 'after' });
  const first = 1000 + counter.value - times.length + 1;
  // The latest few orders stay open so the live board has something on it.
  const open = ['ready', 'ready', 'preparing', 'preparing', 'new', 'new', 'new'];

  const orders = times.map((at, i) => {
    const who = Math.floor(Math.random() * names.length);
    const chosen = [...menu].sort(() => Math.random() - 0.5).slice(0, Math.random() < 0.55 ? 1 : 2);
    const lines = chosen.map((m) => ({ name: m.name, price: m.price, qty: Math.random() < 0.8 ? 1 : 2 }));
    return {
      number: first + i,
      customer: names[who],
      phone: `90000000${String(who + 1).padStart(2, '0')}`, // made-up numbers
      table: Math.random() < 0.3 ? 'Takeaway' : `Table ${1 + Math.floor(Math.random() * 6)}`,
      lines,
      total: lines.reduce((sum, l) => sum + l.price * l.qty, 0),
      status: open[i - (times.length - open.length)] || 'served',
      demo: true,
      createdAt: at,
      updatedAt: at,
    };
  });
  await Order.insertMany(orders, { timestamps: false });

  const day = (offset) => {
    const d = new Date(now);
    d.setDate(now.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  await Reservation.insertMany([
    ['Priya Sharma', 0, '17:30', 4, 'confirmed'], ['Rohan Mehta', 0, '19:00', 2, 'pending'], ['Neha Iyer', 1, '10:30', 3, 'confirmed'], ['Farhan Khan', 1, '20:00', 6, 'pending'], ['Isha Deshpande', 2, '13:00', 2, 'confirmed'],
  ].map(([name, offset, time, guests, status]) => ({ name, phone: '00000 00000', date: day(offset), time, guests, status, demo: true })));
}
