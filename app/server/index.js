import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { seed } from './seed.js';

const here = import.meta.dirname;
const envFile = path.join(here, '.env');
// First run: create secrets that are unique to this machine.
if (!fs.existsSync(envFile)) {
  fs.writeFileSync(envFile, [
    `JWT_SECRET=${crypto.randomBytes(32).toString('hex')}`,
    'OWNER_EMAIL=owner@dailybrew.local',
    `OWNER_PASSWORD=${crypto.randomBytes(6).toString('base64url')}`,
    '# To use MongoDB Atlas, add: MONGODB_URI=your-connection-string',
    '',
  ].join('\n'));
}
// Add the kitchen login if this file does not have one yet.
if (!/^KITCHEN_PASSWORD=/m.test(fs.readFileSync(envFile, 'utf8'))) {
  fs.appendFileSync(envFile, `\nKITCHEN_EMAIL=kitchen@dailybrew.local\nKITCHEN_PASSWORD=${crypto.randomBytes(6).toString('base64url')}\n`);
}
process.loadEnvFile(envFile);

let uri = process.env.MONGODB_URI;
if (!uri) {
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  // Outside OneDrive, so file syncing cannot corrupt the database.
  const dbPath = path.join(process.env.LOCALAPPDATA || process.env.HOME, 'daily-brew-db');
  fs.mkdirSync(dbPath, { recursive: true });
  const db = await MongoMemoryServer.create({ instance: { dbPath, storageEngine: 'wiredTiger', port: 27018 } });
  uri = db.getUri('dailybrew');
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { await db.stop({ doCleanup: false }); process.exit(0); });
}
await mongoose.connect(uri);
await seed({
  email: process.env.OWNER_EMAIL,
  password: process.env.OWNER_PASSWORD,
  kitchenEmail: process.env.KITCHEN_EMAIL,
  kitchenPassword: process.env.KITCHEN_PASSWORD,
});

const app = createApp({ jwtSecret: process.env.JWT_SECRET });
const dist = path.join(here, '../client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}
const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`API ready on http://localhost:${port}  (admin and kitchen logins are in server/.env)`));
