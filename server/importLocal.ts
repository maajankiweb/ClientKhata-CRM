import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { initDatabase } from './db.js';
import { importExcelBuffer } from './excelImport.js';

const inputArg = process.argv[2];
const defaultPath = path.resolve(process.cwd(), 'data', 'import', 'Agency_Work_Report.xlsx');
const filePath = inputArg ? path.resolve(process.cwd(), inputArg) : defaultPath;

await initDatabase();

if (!fs.existsSync(filePath)) {
  console.log(`No Excel file found at: ${filePath}`);
  console.log('Place your .xlsx file in data/import/Agency_Work_Report.xlsx or pass a path:');
  console.log('  npm run import:local -- path/to/your-file.xlsx');
  process.exit(0);
}

const buffer = fs.readFileSync(filePath);
const summary = await importExcelBuffer(buffer);

console.log('--- Excel Import Summary ---');
console.log(`File     : ${filePath}`);
console.log(`Total    : ${summary.totalRows}`);
console.log(`Imported : ${summary.imported}`);
console.log(`Skipped  : ${summary.skipped} (duplicates or blank rows)`);
console.log(`Failed   : ${summary.failed}`);
if (summary.errors.length > 0) {
  console.error('Errors:', summary.errors);
  process.exit(1);
}
