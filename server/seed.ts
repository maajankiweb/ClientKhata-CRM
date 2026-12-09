import 'dotenv/config';
import { initDatabase, runSeedSql } from './db.js';

initDatabase();
runSeedSql();
console.log('Database initialized with default settings and WhatsApp templates (no demo/client records).');
