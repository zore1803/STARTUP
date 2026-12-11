import { randomBytes, createHmac } from 'node:crypto';
import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { User, Item, Order, Reservation, Settings, Counter, Stock, Offer, Staff, Photo, Addon, Category } from './models.js';
import { categoryRoutes } from './categories.js';
import { getStats, getCustomers } from './reports.js';
import { loadDemo, clearDemo } from './demo.js';
import { loadPairings, chooseOptions } from './addons.js';

class BadRequest extends Error {}
const text = (v) => (typeof v === 'string' ? v.trim() : '');
const isId = (v) => typeof v === 'string' && /^[a-f0-9]{24}$/i.test(v);
const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj?.[k] !== undefined).map((k) => [k, obj[k]]));

export function createApp({ jwtSecret }) {
  const app = express();
  app.use(express.json({ limit: '20kb' }));

  // Open screens are told the moment an order is placed or changes. The message carries
  // no order details; each screen then fetches what its login allows.
  const screens = new Set();
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.path.includes('/orders')) {
      res.on('finish', () => { if (res.statusCode < 300) screens.forEach((s) => s.write('data: orders\n\n')); });
    }
    next();
  });
  app.get('/api/events', (req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' });
    res.write('retry: 3000\n\n');
    screens.add(res);
    req.on('close', () => screens.delete(res));
  });

  // Admins can do everything; the kitchen login only reaches the kitchen routes.
  const allow = (...roles) => (req, res, next) => {
    let user;
    try {
      user = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), jwtSecret);
    } catch {
      return res.status(401).json({ error: 'Please log in again' });
    }
    if (!roles.includes(user.role || 'admin')) return res.status(403).json({ error: 'This login cannot do that' });
    next();
  };
  const owner = allow('admin');
  const kitchen = allow('admin', 'kitchen');
  const limit = (max) => rateLimit({ windowMs: 15 * 60 * 1000, limit: max, message: { error: 'Too many attempts. Try again later.' } });

  // Each table's QR code carries a key only the server can work out,
  // so changing the table number in the address does not work.
  const tableKey = (n) => createHmac('sha256', jwtSecret).update(`table:${n}`).digest('hex').slice(0, 16);
  const validTable = (table, key) => {
    const n = /^Table ([1-9]\d{0,2})$/.exec(table)?.[1];
    return !!n && key === tableKey(n);
  };

  // ---------- public ----------
  app.get('/api/table-check', (req, res) => res.json({ ok: validTable(`Table ${req.query.table}`, req.query.key) }));
  app.get('/api/table-keys', owner, (req, res) => res.json(Array.from({ length: 50 }, (_, i) => tableKey(i + 1))));
  app.get('/api/menu', async (req, res) => {
    const [items, extra] = await Promise.all([Item.find().sort('_id'), loadPairings()]);
    const pairings = extra.map((p) => ({ _id: p.id, name: p.name, price: p.price }));
    res.json(items.map((i) => ({ ...i.toJSON(), pairings })));
  });
  app.get('/api/track/:code', async (req, res) => {
    const code = req.params.code;
    const order = /^[a-f0-9]{32}$/.test(code) && (await Order.findOne({ track: code }));
    if (!order) return res.status(404).json({ error: 'Order not found' });
    const { number, status, table, lines, total } = order;
    res.json({ number, status, table, lines, total });
  });
  app.get('/api/settings', async (req, res) => res.json((await Settings.findOne()) || new Settings()));

  app.post('/api/orders', limit(60), async (req, res) => {
    const wanted = Array.isArray(req.body?.items) ? req.body.items : [];
    if (!wanted.length || wanted.length > 30) throw new BadRequest('Your cart is empty');
    if (!wanted.every((w) => isId(w?.pairing || w?.id) && Number.isInteger(w.qty) && w.qty > 0 && w.qty <= 20)) throw new BadRequest('Invalid cart');
    if (!text(req.body.customer)) throw new BadRequest('Please enter your name');
    // Stored as 10 digits so "+91 98765 43210" and "9876543210" are the same person.
    const phone = text(req.body.phone).replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
    if (phone.length !== 10) throw new BadRequest('Please enter a 10-digit phone number');

    const table = text(req.body.table) || 'Takeaway';
    if (table !== 'Takeaway' && !validTable(table, req.body.key)) throw new BadRequest('Please scan the QR code on your table again');

    // Prices always come from the database, never from the browser.
    const found = await Item.find({ _id: { $in: wanted.filter((w) => !w.pairing).map((w) => w.id) }, available: true });
    const pairings = await loadPairings();
    const fail = (message) => { throw new BadRequest(message); };
    const lines = wanted.map((w) => {
      if (w.pairing) {
        const extra = pairings.find((p) => p.id === w.pairing) || fail('Something in your cart is sold out');
        return { name: extra.name, price: extra.price, qty: w.qty, addons: [], note: '' };
      }
      const item = found.find((f) => f.id === w.id) || fail('Something in your cart is sold out');
      const chosen = chooseOptions(item, w.options, fail);
      return {
        name: item.name,
        price: item.price + chosen.reduce((sum, o) => sum + o.price, 0),
        qty: w.qty,
        addons: chosen.map((o) => o.name),
        note: text(w.note).slice(0, 100),
      };
    });
    const counter = await Counter.findByIdAndUpdate('order', { $inc: { value: 1 } }, { upsert: true, returnDocument: 'after' });
    const order = await Order.create({
      number: 1000 + counter.value,
      customer: text(req.body.customer),
      phone,
      table,
      lines,
      track: randomBytes(16).toString('hex'),
      total: lines.reduce((sum, l) => sum + l.price * l.qty, 0),
    });
    res.status(201).json({ number: order.number, total: order.total, track: order.track });
  });

  app.post('/api/reservations', limit(30), async (req, res) => {
    const data = pick(req.body, ['name', 'phone', 'date', 'time', 'guests']);
    await Reservation.create(data);
    res.status(201).json({ ok: true });
  });

  app.post('/api/login', limit(20), async (req, res) => {
    const user = await User.findOne({ email: text(req.body?.email).toLowerCase() });
    const ok = user && (await bcrypt.compare(String(req.body?.password || ''), user.passwordHash));
    if (!ok) return res.status(401).json({ error: 'Wrong email or password' });
    const role = user.role || 'admin';
    res.json({ token: jwt.sign({ sub: user.id, role }, jwtSecret, { expiresIn: '12h' }), role });
  });

  app.get('/api/photos/:id', async (req, res) => {
    const photo = isId(req.params.id) && (await Photo.findById(req.params.id));
    if (!photo) return res.status(404).json({ error: 'Not found' });
    // A new upload gets a new address, so browsers can cache this one for good.
    res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
    res.send(photo.data);
  });

  // ---------- owner only ----------
  app.put('/api/menu/:id/photo', owner, express.raw({ type: 'image/jpeg', limit: '1mb' }), async (req, res) => {
    const data = req.body;
    // Check the file's first bytes, not just the label the browser sent.
    const isJpeg = Buffer.isBuffer(data) && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
    if (!isJpeg) throw new BadRequest('Please choose a photo');
    const item = isId(req.params.id) && (await Item.findById(req.params.id));
    if (!item) return res.status(404).json({ error: 'Not found' });
    const photo = await Photo.create({ item: item._id, data });
    await Photo.deleteMany({ item: item._id, _id: { $ne: photo._id } });
    item.image = `/api/photos/${photo.id}`;
    await item.save();
    res.json(item);
  });
  app.get('/api/kitchen/orders', kitchen, async (req, res) =>
    res.json(await Order.find({ status: 'preparing' }).select('number table lines createdAt').sort('createdAt')));
  app.patch('/api/kitchen/orders/:id/ready', kitchen, async (req, res) => {
    const order = isId(req.params.id) && (await Order.findOneAndUpdate({ _id: req.params.id, status: 'preparing' }, { status: 'ready' }));
    if (!order) return res.status(404).json({ error: 'That order is no longer being prepared' });
    res.json({ ok: true });
  });

  app.get('/api/orders', owner, async (req, res) => {
    const { phone, customer } = req.query;
    // One person's history: by phone number, or by name for old orders that have no phone.
    let query = Order.find();
    if (typeof phone === 'string') query = Order.find({ phone });
    else if (typeof customer === 'string') query = Order.find({ customer, phone: null }).collation({ locale: 'en', strength: 2 });
    res.json(await query.sort('-createdAt').limit(200));
  });
  app.get('/api/reservations', owner, async (req, res) => res.json(await Reservation.find().sort('date time').limit(200)));

  const update = (Model, keys) => async (req, res) => {
    if (!isId(req.params.id)) throw new BadRequest('Invalid id');
    const doc = await Model.findByIdAndUpdate(req.params.id, pick(req.body, keys), { returnDocument: 'after', runValidators: true });
    if (!doc) return res.status(404).json({ error: 'Not found' });
    res.json(doc);
  };
  app.patch('/api/orders/:id', owner, update(Order, ['status']));
  app.patch('/api/reservations/:id', owner, update(Reservation, ['status']));
  categoryRoutes(app, owner, BadRequest);
  // A menu item can only go in a category that exists.
  const knownCategory = async (req, res, next) => {
    const { category } = req.body || {};
    if (category !== undefined && !(await Category.exists({ name: String(category) }))) throw new BadRequest('Choose a category from your list');
    next();
  };
  app.patch('/api/menu/:id', owner, knownCategory, update(Item, ['name', 'description', 'price', 'category', 'available', 'options', 'diet', 'allergens']));
  app.post('/api/menu', owner, knownCategory, async (req, res) =>
    res.status(201).json(await Item.create(pick(req.body, ['name', 'description', 'price', 'category']))));
  app.put('/api/settings', owner, async (req, res) =>
    res.json(await Settings.findOneAndUpdate({}, pick(req.body, ['cafeName', 'accent']), { upsert: true, returnDocument: 'after', runValidators: true })));

  app.post('/api/demo', owner, async (req, res) => { await loadDemo(); res.json({ ok: true }); });
  app.delete('/api/demo', owner, async (req, res) => { await clearDemo(); res.json({ ok: true }); });

  app.get('/api/stats', owner, async (req, res) => res.json(await getStats()));
  app.get('/api/customers', owner, async (req, res) => res.json(await getCustomers()));

  // Inventory, offers and staff all work the same way: list, add, edit, delete.
  for (const [url, Model, keys] of [
    ['/api/inventory', Stock, ['name', 'qty', 'unit', 'min']],
    ['/api/offers', Offer, ['title', 'detail', 'active']],
    ['/api/staff', Staff, ['name', 'role', 'shift', 'onDuty']],
    ['/api/addons', Addon, ['name', 'price', 'category', 'available']],
  ]) {
    app.get(url, owner, async (req, res) => res.json(await Model.find().sort('_id')));
    app.post(url, owner, async (req, res) => res.status(201).json(await Model.create(pick(req.body, keys))));
    app.patch(`${url}/:id`, owner, update(Model, keys));
    app.delete(`${url}/:id`, owner, async (req, res) => {
      if (!isId(req.params.id)) throw new BadRequest('Invalid id');
      await Model.findByIdAndDelete(req.params.id);
      res.json({ ok: true });
    });
  }

  app.use((err, req, res, next) => {
    if (err instanceof BadRequest) return res.status(400).json({ error: err.message });
    if (err.name === 'ValidationError' || err.name === 'CastError') return res.status(400).json({ error: 'Please check the details you entered' });
    console.error(err);
    res.status(err.status || 500).json({ error: 'Something went wrong' });
  });
  return app;
}
