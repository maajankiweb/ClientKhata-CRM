import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { db, ensureInitialized } from './db.js';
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

// Default bind to 127.0.0.1 (localhost-only). Opt-in to LAN via HOST=0.0.0.0 or Settings -> Phone/LAN Access.
const lanRow = await db.get<{ value?: string }>("SELECT value FROM settings WHERE key = '_lan_access_enabled'").catch(() => undefined);
const lanEnabled = lanRow?.value === 'true';
const HOST = process.env.HOST || (lanEnabled ? '0.0.0.0' : '127.0.0.1');

const certFile = process.env.SSL_CERT_FILE || path.resolve(process.cwd(), 'certs', 'localhost.pem');
const keyFile = process.env.SSL_KEY_FILE || path.resolve(process.cwd(), 'certs', 'localhost-key.pem');
const useHttps = fs.existsSync(certFile) && fs.existsSync(keyFile);

const server = useHttps
  ? https.createServer(
      {
        cert: fs.readFileSync(certFile),
        key: fs.readFileSync(keyFile),
      },
      app
    )
  : http.createServer(app);

const proto = useHttps ? 'https' : 'http';

server.listen(PORT, HOST, () => {
  console.log(`ClientKhata server listening on ${proto}://${HOST}:${PORT}`);
  if (HOST === '0.0.0.0') {
    const nets = os.networkInterfaces();
    for (const ifaces of Object.values(nets)) {
      for (const info of ifaces || []) {
        if (info.family === 'IPv4' && !info.internal) {
          console.log(`  LAN URL: ${proto}://${info.address}:${PORT}`);
        }
      }
    }
  }
});
