import { Router } from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import { db } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { importExcelBuffer } from '../excelImport.js';
import { getMergedEntityMetadata } from '../metadata.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const router = Router();

router.post('/import', requireAuth, requireRole('member'), upload.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'Spreadsheet file (.xlsx, .xls, .csv) is required' });
    return;
  }

  const summary = importExcelBuffer(req.file.buffer);
  res.json(summary);
});

router.get('/export/:type', requireAuth, (req, res) => {
  const { type } = req.params;
  const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
  let rows: any[] = [];

  if (type === 'clients') {
    const raw = db
      .prepare(
        `SELECT c.*, s.name AS status_name
         FROM clients c JOIN statuses s ON s.id = c.status_id
         WHERE c.archived = 0 ORDER BY c.id DESC`
      )
      .all() as any[];
    const customFields = (getMergedEntityMetadata().clients?.fields || []).filter((f) => f.isCustom && f.exportable !== false);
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
    const raw = db
      .prepare(
        `SELECT p.*, c.name AS client_name, pf.received, pf.due, pf.payment_status
         FROM projects p JOIN clients c ON c.id = p.client_id
         LEFT JOIN v_project_finance pf ON pf.project_id = p.id
         ORDER BY p.id DESC`
      )
      .all() as any[];
    const customFields = (getMergedEntityMetadata().projects?.fields || []).filter((f) => f.isCustom && f.exportable !== false);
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
    rows = db
      .prepare(
        `SELECT pay.*, p.name AS project_name, c.name AS client_name
         FROM payments pay JOIN projects p ON p.id = pay.project_id JOIN clients c ON c.id = p.client_id
         ORDER BY pay.id DESC`
      )
      .all();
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
