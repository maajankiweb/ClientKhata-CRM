import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { db, ensureInitialized, isRemoteTurso, isTurso, UPLOADS_DIR } from './db.js';
import { requireAuth, type AuthRequest } from './auth.js';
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
import metadataRoutes from './routes/metadata.js';
import dealRoutes from './routes/deals.js';
import taskRoutes from './routes/tasks.js';
import calendarRoutes from './routes/calendar.js';
import serviceRoutes from './routes/services.js';
import invoiceRoutes from './routes/invoices.js';
import reportRoutes from './routes/reports.js';
import workflowRoutes from './routes/workflows.js';
import publicLeadRoutes, { getStandaloneLeadFormHtml } from './routes/publicLead.js';
import ticketRoutes from './routes/tickets.js';
import emailRoutes from './routes/email.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers (allow iframe embedding only on /lead-form)
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (req.path !== '/lead-form') {
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    }
    next();
  });

  // Restrict CORS to the app's own origin (plus Capacitor / local dev ports), except public lead form POST
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path === '/api/public/lead') {
      return cors()(req, res, next);
    }
    const configured = (process.env.ALLOWED_ORIGIN || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const reqHost = req.headers.host;
    return cors({
      credentials: true,
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (configured.includes(origin)) return callback(null, true);
        if (
          origin === 'capacitor://localhost' ||
          origin === 'ionic://localhost' ||
          origin === 'http://localhost' ||
          origin === 'https://localhost' ||
          origin === 'http://localhost:5173' ||
          origin === 'https://localhost:5173'
        ) {
          return callback(null, true);
        }
        try {
          const parsed = new URL(origin);
          if (reqHost && parsed.host === reqHost) return callback(null, true);
        } catch {
          // invalid origin
        }
        return callback(new Error('Origin not allowed by CORS'));
      },
    })(req, res, next);
  });

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      mode: isRemoteTurso ? 'turso' : isTurso ? 'turso-file' : 'local-sqlite',
      remoteDatabase: isRemoteTurso,
      timestamp: new Date().toISOString(),
    });
  });

  // Ensure DB + migrations are initialized before handling database-backed requests
  app.use(async (req: Request, _res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/') || req.path === '/lead-form' || req.path.startsWith('/data/files/')) {
      try {
        await ensureInitialized();
      } catch (err) {
        return next(err);
      }
    }
    next();
  });

  // Serve uploaded files only to authenticated workspace members of the owning organization
  app.get('/data/files/:filename', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
    const filename = path.basename(String(req.params.filename || ''));
    const storedPath = `data/files/${filename}`;
    const doc = await db.get<{ organization_id: number }>(
      'SELECT organization_id FROM documents WHERE stored_path = ?',
      storedPath
    );
    if (!doc || doc.organization_id !== req.user!.organization_id) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    const localPath = path.join(UPLOADS_DIR, filename);
    if (fs.existsSync(localPath)) {
      res.sendFile(localPath);
      return;
    }
    try {
      const blob = await db.get<{ mime_type?: string; data: Uint8Array | Buffer }>(
        'SELECT mime_type, data FROM document_blobs WHERE stored_path = ?',
        storedPath
      );
      if (!blob) {
        res.status(404).json({ error: 'File not found' });
        return;
      }
      res.setHeader('Content-Type', blob.mime_type || 'application/octet-stream');
      res.send(Buffer.from(blob.data));
    } catch (err) {
      next(err);
    }
  });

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
  app.use('/api/metadata', metadataRoutes);
  app.use('/api/deals', dealRoutes);
  app.use('/api/tasks', taskRoutes);
  app.use('/api/calendar', calendarRoutes);
  app.use('/api/services', serviceRoutes);
  app.use('/api/invoices', invoiceRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/workflows', workflowRoutes);
  app.use('/api/public', publicLeadRoutes);
  app.use('/api/tickets', ticketRoutes);
  app.use('/api/email', emailRoutes);

  app.get('/lead-form', async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(await getStandaloneLeadFormHtml(req.query.org ?? req.query.agency));
    } catch (err) {
      next(err);
    }
  });

  // Centralized error handler for async routes and serverless config errors
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const message = err?.message || 'Internal server error';
    const status = message.includes('TURSO_DATABASE_URL') ? 503 : 500;
    if (!res.headersSent) {
      res.status(status).json({ error: message });
    }
  });

  return app;
}
