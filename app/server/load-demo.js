// Fills the database of the app that is currently running:  node load-demo.js
import path from 'node:path';
import mongoose from 'mongoose';
import { loadDemo } from './demo.js';

try { process.loadEnvFile(path.join(import.meta.dirname, '.env')); } catch { /* defaults below */ }
await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27018/dailybrew');
await loadDemo();
console.log('Demo data loaded');
await mongoose.disconnect();
