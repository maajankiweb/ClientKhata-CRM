import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { ensureInitialized } from './db.js';
import { createApp } from './app.js';

await ensureInitialized();

const app = createApp();
const PORT = Number(process.env.PORT || 3001);

const distDir = path.resolve(process.cwd(), 'dist');
const indexHtml = path.join(distDir, 'index.html');
if (fs.existsSync(indexHtml)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/data/files/') || req.path === '/lead-form') {
      return next();
    }
    res.sendFile(indexHtml, (err) => {
      if (err && !res.headersSent) res.status(404).end();
    });
  });
}

app.listen(PORT, () => {
  console.log(`ClientKhata server running on http://localhost:${PORT}`);
});
