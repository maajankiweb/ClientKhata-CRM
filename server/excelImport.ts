import * as XLSX from 'xlsx';
import { db, normalizePhone } from './db.js';

export interface ImportSummary {
  imported: number;
  skipped: number;
  failed: number;
  totalRows: number;
  errors: string[];
}

export function parseRupees(val: unknown): number {
  if (typeof val === 'number') return Math.max(0, Math.round(val));
  if (val === null || val === undefined) return 0;
  const s = String(val).trim().toLowerCase();
  if (!s || s === 'no' || s === 'none' || s === 'nil' || s === '-' || s === 'n/a') return 0;
  const cleaned = s.replace(/[^\d.-]/g, '');
  if (!cleaned) return 0;
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
}

export async function importExcelBuffer(buffer: Buffer, organizationId?: number): Promise<ImportSummary> {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    return { imported: 0, skipped: 0, failed: 0, totalRows: 0, errors: ['Workbook contains no sheets'] };
  }

  let effectiveOrganizationId: number | null = organizationId ?? null;
  if (!effectiveOrganizationId) {
    const firstOrg = await db.get<{ id: number }>('SELECT id FROM organizations ORDER BY id ASC LIMIT 1');
    effectiveOrganizationId = firstOrg?.id ?? null;
  }

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName], { defval: '' });

  let imported = 0;
  let skipped = 0;
  let failed = 0;
  const errors: string[] = [];

  const findClientSql = `SELECT id FROM clients
     WHERE archived = 0
       AND (organization_id = ? OR (? IS NULL AND organization_id IS NULL))
       AND LOWER(TRIM(name)) = LOWER(TRIM(?))
       AND LOWER(COALESCE(TRIM(city), '')) = LOWER(COALESCE(TRIM(?), ''))
     LIMIT 1`;
  const findProjectSql = `SELECT id FROM projects
     WHERE client_id = ?
       AND LOWER(TRIM(name)) = LOWER(TRIM(?))
     LIMIT 1`;
  const insertClientSql = `INSERT INTO clients (organization_id, name, business_name, phone, whatsapp, city, source, service_required, status_id, notes)
     VALUES (?, ?, ?, ?, ?, ?, 'Other', 'Website', 7, 'Imported from Excel')`;
  const insertProjectSql = `INSERT INTO projects (organization_id, client_id, name, status, budget)
     VALUES (?, ?, ?, 'In Progress', ?)`;
  const insertPaymentSql = `INSERT INTO payments (organization_id, project_id, amount, paid_on, kind, note)
     VALUES (?, ?, ?, NULL, 'payment', 'Imported from Excel')`;

  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    try {
      const norm: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(row)) {
        norm[k.trim().toLowerCase()] = v;
      }

      const clientName = String(norm['client name'] ?? norm['name'] ?? '').trim();
      const projectName = String(norm['project'] ?? norm['project name'] ?? '').trim();

      if (!clientName && !projectName) {
        skipped++;
        continue;
      }

      const effectiveClientName = clientName || projectName;
      const cityRaw = String(norm['client address'] ?? norm['city'] ?? norm['address'] ?? '').trim();
      const city = cityRaw || null;
      const businessRaw = String(norm['company'] ?? norm['business_name'] ?? norm['business name'] ?? '').trim();
      const businessName = businessRaw || null;

      const phone = normalizePhone(norm['phone'] ?? norm['phone number']);
      const whatsapp = normalizePhone(norm['whatsapp'] ?? norm['whatsapp number']) ?? phone;

      const budget = parseRupees(norm['project budget'] ?? norm['budget'] ?? 0);
      const received = parseRupees(
        norm['amount received'] ?? norm['payment received'] ?? norm['payment received date'] ?? 0
      );
      void parseRupees(norm['payment due'] ?? 0);

      const outcome = await db.transaction(async (tx) => {
        const existingClient = await tx.get<{ id: number }>(
          findClientSql,
          effectiveOrganizationId,
          effectiveOrganizationId,
          effectiveClientName,
          city ?? ''
        );

        if (existingClient) {
          if (!projectName) return 'skipped' as const;
          const existingProject = await tx.get<{ id: number }>(findProjectSql, existingClient.id, projectName);
          if (existingProject) return 'skipped' as const;
          const pRes = await tx.run(insertProjectSql, effectiveOrganizationId, existingClient.id, projectName, budget);
          if (received > 0) {
            await tx.run(insertPaymentSql, effectiveOrganizationId, pRes.lastInsertRowid, received);
          }
          return 'imported' as const;
        }

        const cRes = await tx.run(
          insertClientSql,
          effectiveOrganizationId,
          effectiveClientName,
          businessName,
          phone,
          whatsapp,
          city
        );
        const clientId = cRes.lastInsertRowid;

        if (projectName) {
          const pRes = await tx.run(insertProjectSql, effectiveOrganizationId, clientId, projectName, budget);
          if (received > 0) {
            await tx.run(insertPaymentSql, effectiveOrganizationId, pRes.lastInsertRowid, received);
          }
        }
        return 'imported' as const;
      });

      if (outcome === 'skipped') skipped++;
      else imported++;
    } catch (err: any) {
      failed++;
      errors.push(`Row ${index + 2}: ${err?.message || 'Unknown error'}`);
    }
  }

  return { imported, skipped, failed, totalRows: rows.length, errors };
}
