import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from './app.js';
import { seed } from './seed.js';

let db, server, base;
before(async () => {
  db = await MongoMemoryServer.create();
  await mongoose.connect(db.getUri());
  await seed({ email: 'o@test.local', password: 'test-pass', kitchenEmail: 'k@test.local', kitchenPassword: 'cook-pass' });
  server = createApp({ jwtSecret: 'test-secret' }).listen(0);
  base = `http://localhost:${server.address().port}/api`;
});
after(async () => { server.close(); await mongoose.disconnect(); await db.stop(); });

const call = async (url, { method = 'GET', body, token } = {}) => {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
};

test('order uses database prices and reaches the owner', async () => {
  const [item] = (await call('/menu')).data;
  const placed = await call('/orders', { method: 'POST', body: { customer: 'Asha', phone: '+91 98765 43210', total: 1, items: [{ id: item._id, qty: 2, price: 1 }] } });
  assert.equal(placed.status, 201);
  assert.equal(placed.data.total, item.price * 2);

  const { token } = (await call('/login', { method: 'POST', body: { email: 'o@test.local', password: 'test-pass' } })).data;
  const orders = (await call('/orders', { token })).data;
  assert.equal(orders[0].customer, 'Asha');
  const moved = await call(`/orders/${orders[0]._id}`, { method: 'PATCH', token, body: { status: 'preparing' } });
  assert.equal(moved.data.status, 'preparing');

  await call(`/menu/${item._id}`, { method: 'PATCH', token, body: { available: false } });
  const soldOut = await call('/orders', { method: 'POST', body: { customer: 'Asha', phone: '+91 98765 43210', items: [{ id: item._id, qty: 1 }] } });
  assert.equal(soldOut.status, 400);
});

test('owner routes need a login', async () => {
  assert.equal((await call('/orders')).status, 401);
  assert.equal((await call('/reservations')).status, 401);
  assert.equal((await call('/settings', { method: 'PUT', body: { cafeName: 'x' } })).status, 401);
  assert.equal((await call('/login', { method: 'POST', body: { email: 'o@test.local', password: 'nope' } })).status, 401);
});

test('bad input is rejected', async () => {
  assert.equal((await call('/orders', { method: 'POST', body: { customer: 'A', items: [] } })).status, 400);
  assert.equal((await call('/reservations', { method: 'POST', body: { name: 'A' } })).status, 400);
  const good = { name: 'A', phone: '9876543210', date: '2026-12-20', time: '18:00', guests: 2 };
  assert.equal((await call('/reservations', { method: 'POST', body: good })).status, 201);
});

test('dashboard reports and management pages', async () => {
  const { token } = (await call('/login', { method: 'POST', body: { email: 'o@test.local', password: 'test-pass' } })).data;
  for (const url of ['/stats', '/customers', '/inventory', '/offers', '/staff']) {
    assert.equal((await call(url)).status, 401);
    assert.equal((await call(url, { token })).status, 200);
  }
  const stats = (await call('/stats', { token })).data;
  assert.equal(stats.week.length, 7);
  assert.ok(stats.week[6].revenue > 0);
  assert.ok(stats.bestSellers[0].sold > 0);
  assert.equal((await call('/customers', { token })).data[0].name, 'Asha');

  const made = await call('/inventory', { method: 'POST', token, body: { name: 'Sugar', qty: 1, unit: 'kg', min: 3 } });
  assert.equal(made.status, 201);
  const url = `/inventory/${made.data._id}`;
  assert.equal((await call(url, { method: 'PATCH', token, body: { qty: 9 } })).data.qty, 9);
  assert.equal((await call(url, { method: 'PATCH', token, body: { qty: -1 } })).status, 400);
  assert.equal((await call(url, { method: 'DELETE' })).status, 401);
  assert.equal((await call(url, { method: 'DELETE', token })).status, 200);
});

test('demo data can be cleared without touching real orders', async () => {
  const { token } = (await call('/login', { method: 'POST', body: { email: 'o@test.local', password: 'test-pass' } })).data;
  const count = async () => (await call('/orders', { token })).data.length;
  const real = await count();
  assert.equal((await call('/demo', { method: 'POST' })).status, 401);
  await call('/demo', { method: 'POST', token });
  assert.ok((await count()) > 100);
  await call('/demo', { method: 'DELETE', token });
  assert.equal(await count(), real);
});

test('menu photo upload', async () => {
  const { token } = (await call('/login', { method: 'POST', body: { email: 'o@test.local', password: 'test-pass' } })).data;
  const [item] = (await call('/menu')).data;
  const put = (bytes, auth = token) => fetch(`${base}/menu/${item._id}/photo`, {
    method: 'PUT', headers: { 'Content-Type': 'image/jpeg', ...(auth && { Authorization: `Bearer ${auth}` }) }, body: Buffer.from(bytes),
  });
  const jpeg = [0xff, 0xd8, 0xff, 0xe0, 1, 2, 3];
  assert.equal((await put(jpeg, null)).status, 401);
  assert.equal((await put([1, 2, 3, 4])).status, 400);

  const first = await (await put(jpeg)).json();
  const served = await fetch(base.replace('/api', '') + first.image);
  assert.equal(served.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual([...new Uint8Array(await served.arrayBuffer())], jpeg);

  const second = await (await put(jpeg)).json();
  assert.notEqual(second.image, first.image);
  assert.equal((await fetch(base.replace('/api', '') + first.image)).status, 404);
});

test('owner creates, renames and deletes menu categories', async () => {
  const { token } = (await call('/login', { method: 'POST', body: { email: 'o@test.local', password: 'test-pass' } })).data;
  const add = (name) => call('/categories', { method: 'POST', token, body: { name } });
  const pizza = await add('  Pizza ');
  assert.equal(pizza.status, 201);
  assert.equal(pizza.data.name, 'Pizza');
  for (const bad of ['pizza', 'All', '', 'x'.repeat(31)]) assert.equal((await add(bad)).status, 400, bad);

  const item = (category) => call('/menu', { method: 'POST', token, body: { name: 'Margherita', price: 250, category } });
  assert.equal((await item('Nope')).status, 400);
  const made = await item('Pizza');
  assert.equal(made.status, 201);

  const url = `/categories/${pizza.data._id}`;
  assert.equal((await call(url, { method: 'DELETE', token })).status, 400, 'still has items');
  assert.equal((await call(url, { method: 'PATCH', token, body: { name: 'Wood-fired Pizza' } })).status, 200);
  const moved = (await call('/menu')).data.find((i) => i._id === made.data._id);
  assert.equal(moved.category, 'Wood-fired Pizza');

  await call(`/menu/${made.data._id}`, { method: 'PATCH', token, body: { category: 'Bakery' } });
  assert.equal((await call(url, { method: 'DELETE', token })).status, 200);
  assert.equal((await call('/categories')).status, 401);
});

const optionId = (item, name) => item.options.flatMap((g) => g.options).find((o) => o.name === name)._id;

test('add-ons, order tracking and the kitchen role', async () => {
  const login = async (email, password) => (await call('/login', { method: 'POST', body: { email, password } })).data;
  const admin = await login('o@test.local', 'test-pass');
  const cook = await login('k@test.local', 'cook-pass');
  assert.equal(cook.role, 'kitchen');

  const item = (await call('/menu')).data.find((i) => i.category === 'Coffee' && i.available);
  const placed = await call('/orders', { method: 'POST', body: { customer: 'Dev', phone: '9876500000', items: [{ id: item._id, qty: 2, options: [optionId(item, 'Regular'), optionId(item, 'Extra shot')], note: 'less sugar' }] } });
  assert.equal(placed.data.total, (item.price + 50) * 2);

  const tracked = (await call(`/track/${placed.data.track}`)).data;
  assert.equal(tracked.status, 'new');
  assert.deepEqual(tracked.lines[0].addons, ['Regular', 'Extra shot']);
  assert.equal(tracked.phone, undefined);
  assert.equal((await call('/track/nope')).status, 404);

  const order = (await call('/orders', { token: admin.token })).data.find((o) => o.number === placed.data.number);
  const queue = async () => (await call('/kitchen/orders', { token: cook.token })).data;
  assert.ok(!(await queue()).some((o) => o._id === order._id), 'not shown before it is started');
  await call(`/orders/${order._id}`, { method: 'PATCH', token: admin.token, body: { status: 'preparing' } });
  const ticket = (await queue()).find((o) => o._id === order._id);
  assert.equal(ticket.lines[0].note, 'less sugar');
  assert.equal(ticket.phone, undefined);

  for (const url of ['/orders', '/customers', '/stats']) assert.equal((await call(url, { token: cook.token })).status, 403);
  assert.equal((await call('/kitchen/orders')).status, 401);
  assert.equal((await call(`/kitchen/orders/${order._id}/ready`, { method: 'PATCH', token: cook.token })).status, 200);
  assert.equal((await call(`/track/${placed.data.track}`)).data.status, 'ready');
});

test('owner builds customisation groups and the server prices them', async () => {
  const { token } = (await call('/login', { method: 'POST', body: { email: 'o@test.local', password: 'test-pass' } })).data;
  const find = async () => (await call('/menu')).data.find((i) => i.category === 'Bakery' && i.available);
  const { _id } = await find();
  const options = [
    { name: 'Size', type: 'single', required: true, min: 1, max: 1, options: [{ name: 'Small', price: 0 }, { name: 'Big', price: 40 }] },
    { name: 'Toppings', type: 'multiple', required: false, min: 0, max: 2, options: [{ name: 'Honey', price: 25 }, { name: 'Nuts', price: 30 }, { name: 'Cream', price: 20 }, { name: 'Gone', price: 5, available: false }] },
  ];
  assert.equal((await call(`/menu/${_id}`, { method: 'PATCH', token, body: { options, diet: 'Vegan', allergens: ['Nuts'] } })).status, 200);
  const item = await find();
  const id = (name) => optionId(item, name);
  const order = (chosen) => call('/orders', { method: 'POST', body: { customer: 'Dev', phone: '9876500000', items: [{ id: _id, qty: 1, options: chosen, price: 1 }] } });

  assert.equal((await order([id('Big'), id('Honey'), id('Nuts')])).data.total, item.price + 95);
  assert.equal((await order([])).status, 400, 'size is required');
  assert.equal((await order([id('Big'), id('Small')])).status, 400, 'only one size');
  assert.equal((await order([id('Big'), id('Honey'), id('Nuts'), id('Cream')])).status, 400, 'two toppings at most');
  assert.equal((await order([id('Big'), id('Gone')])).status, 400, 'sold out option');
  assert.equal((await order([id('Big'), 'f'.repeat(24)])).status, 400, 'unknown option');

  const pair = item.pairings.find((p) => p.name === 'Garlic Bread');
  const meal = await call('/orders', { method: 'POST', body: { customer: 'Dev', phone: '9876500000', items: [{ pairing: pair._id, qty: 2 }] } });
  assert.equal(meal.data.total, 198);
  assert.equal((await call(`/menu/${_id}`, { method: 'PATCH', body: { options: [] } })).status, 401);
});

test('a table order needs the key from that table’s QR code', async () => {
  const { token } = (await call('/login', { method: 'POST', body: { email: 'o@test.local', password: 'test-pass' } })).data;
  const keys = (await call('/table-keys', { token })).data;
  assert.equal((await call('/table-keys')).status, 401);
  const item = (await call('/menu')).data.find((i) => i.available && i.category === 'Coffee');
  const order = (extra) => call('/orders', { method: 'POST', body: { customer: 'Dev', phone: '9876500000', items: [{ id: item._id, qty: 1 }], ...extra } });
  assert.equal((await order({ table: 'Table 2', key: keys[1] })).status, 201);
  assert.equal((await order({ table: 'Table 3', key: keys[1] })).status, 400);
  assert.equal((await order({ table: 'Table 2' })).status, 400);
  assert.equal((await order({})).status, 201);
  assert.equal((await call(`/table-check?table=2&key=${keys[1]}`)).data.ok, true);
  assert.equal((await call(`/table-check?table=3&key=${keys[1]}`)).data.ok, false);
});
