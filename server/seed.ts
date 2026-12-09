import 'dotenv/config';
import { initDatabase, runSeedSql } from './db.js';

await initDatabase();
await runSeedSql();
console.log('Database initialized with default settings and WhatsApp templates (no demo/client records).');
