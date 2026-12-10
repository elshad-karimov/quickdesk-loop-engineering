// Reset the database to the sample tickets: npm run seed
import { rmSync } from 'node:fs';
import { openDb, seed } from './db.js';

const file = process.env.QUICKDESK_DB || 'data/quickdesk.db';
rmSync(file, { force: true });
const n = seed(openDb(file));
console.log(`Seeded ${n} sample tickets into ${file}`);
