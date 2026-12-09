import { Router } from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import { db } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';
import { importExcelBuffer } from '../excelImport.js';
import { getMergedEntityMetadata } from '../metadata.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const router = Router();

router.post('/import', requireAuth, requireRole('member'), upload.single('file'), async (req: AuthRequest, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'Spreadsheet file (.xlsx, .xls, .csv) is required' });
    return;
  }

  const summary = await importExcelBuffer(req.file.buffer, req.user!.organization_id);
  res.json(summary);
});

router.get('/export/:type', requireAuth, async (req: AuthRequest, res) => {
  const { type } = req.params;
  const organizationId = req.user!.organization_id;
  const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
  let rows: any[] = [];
  const metadata = await getMergedEntityMetadata(organizationId);

  if (type === 'clients') {
    const raw = await db.all<any>(
      `SELECT c.*, s.name AS status_name
       FROM clients c JOIN statuses s ON s.id = c.status_id
       WHERE c.archived = 0 AND c.organization_id = ? ORDER BY c.id DESC`,
      organizationId
    );
    const customFields = (metadata.clients?.fields || []).filter((f) => f.isCustom && f.exportable !== false);
    rows = raw.map((r) => {
      const { custom_data, ...rest } = r;
      let parsed: Record<string, any> = {};
      try {
        parsed = JSON.parse(custom_data || '{}');
      } catch {
        parsed = {};
      }
      for (const cf of customFields) {
        rest[cf.label] = parsed[cf.name] ?? '';
      }
      return rest;
    });
  } else if (type === 'projects') {
    const raw = await db.all<any>(
      `SELECT p.*, c.name AS client_name, pf.received, pf.due, pf.payment_status
       FROM projects p JOIN clients c ON c.id = p.client_id
       LEFT JOIN v_project_finance pf ON pf.project_id = p.id
       WHERE p.organization_id = ?
       ORDER BY p.id DESC`,
      organizationId
    );
    const customFields = (metadata.projects?.fields || []).filter((f) => f.isCustom && f.exportable !== false);
    rows = raw.map((r) => {
      const { custom_data, ...rest } = r;
      let parsed: Record<string, any> = {};
      try {
        parsed = JSON.parse(custom_data || '{}');
      } catch {
        parsed = {};
      }
      for (const cf of customFields) {
        rest[cf.label] = parsed[cf.name] ?? '';
      }
      return rest;
    });
  } else if (type === 'payments') {
    rows = await db.all(
      `SELECT pay.*, p.name AS project_name, c.name AS client_name
       FROM payments pay JOIN projects p ON p.id = pay.project_id JOIN clients c ON c.id = p.client_id
       WHERE pay.organization_id = ?
       ORDER BY pay.id DESC`,
      organizationId
    );
  } else {
    res.status(400).json({ error: 'Invalid export type' });
    return;
  }

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, type);

  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${type}-export.csv"`);
    res.send(XLSX.utils.sheet_to_csv(ws));
  } else {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${type}-export.xlsx"`);
    res.send(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
  }
});

export default router;
