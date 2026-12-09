import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { initDatabase, UPLOADS_DIR } from './db.js';
import authRoutes from './routes/auth.js';
import clientRoutes from './routes/clients.js';
import followupRoutes from './routes/followups.js';
import meetingRoutes from './routes/meetings.js';
import projectRoutes from './routes/projects.js';
import whatsappRoutes from './routes/whatsapp.js';
import paymentRoutes from './routes/payments.js';
import documentRoutes from './routes/documents.js';
import dashboardRoutes from './routes/dashboard.js';
import notificationRoutes from './routes/notifications.js';
import importExportRoutes from './routes/importExport.js';
import settingsRoutes from './routes/settings.js';

initDatabase();

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use('/data/files', express.static(UPLOADS_DIR));

app.use('/api/auth', authRoutes);
app.use('/api/clients', clientRoutes);
app.use('/api/followups', followupRoutes);
app.use('/api/meetings', meetingRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/whatsapp', whatsappRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/data', importExportRoutes);
app.use('/api/settings', settingsRoutes);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

const distDir = path.resolve(process.cwd(), 'dist');
const indexHtml = path.join(distDir, 'index.html');
if (fs.existsSync(indexHtml)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/data/files/')) return next();
    res.sendFile(indexHtml, (err) => {
      if (err && !res.headersSent) res.status(404).end();
    });
  });
}

app.listen(PORT, () => {
  console.log(`ClientKhata server running on http://localhost:${PORT}`);
});
