import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';
import { validateRecordAgainstMetadata } from '../metadata.js';
import { buildSimplePdf } from '../pdf.js';

const router = Router();

async function nextInvoiceNumber(docType: 'Quotation' | 'Invoice', organizationId: number): Promise<string> {
  const prefix = docType === 'Quotation' ? 'QT' : 'INV';
  const rows = await db.all<{ number: string }>(
    'SELECT number FROM invoices WHERE organization_id = ? AND doc_type = ? ORDER BY id DESC',
    organizationId,
    docType
  );
  let maxNum = 0;
  for (const r of rows) {
    const match = r.number.match(/(\d+)$/);
    if (match) maxNum = Math.max(maxNum, parseInt(match[1], 10));
  }
  return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
}

function buildCoveringMessage(params: {
  companyName: string;
  clientName: string;
  docType: string;
  number: string;
  total: number;
  dueDate?: string | null;
  itemsSummary: string;
}): string {
  const duePart = params.dueDate ? ` Due date: ${params.dueDate}.` : '';
  return (
    `Hello ${params.clientName},\n\n` +
    `Please find attached ${params.docType} ${params.number} from ${params.companyName}.\n` +
    `Items: ${params.itemsSummary}\n` +
    `Total Amount: ₹${Number(params.total || 0).toLocaleString('en-IN')}.${duePart}\n\n` +
    `Please let us know if you have any questions or need any revisions.\n\n` +
    `Thank you,\n${params.companyName}`
  );
}

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  const { doc_type = '', status = '', client_id = '', search = '' } = req.query as Record<string, string>;
  const where: string[] = ['i.organization_id = ?'];
  const params: any[] = [req.user!.organization_id];

  if (doc_type) {
    where.push('i.doc_type = ?');
    params.push(doc_type);
  }
  if (status) {
    where.push('i.status = ?');
    params.push(status);
  }
  if (client_id) {
    where.push('i.client_id = ?');
    params.push(Number(client_id));
  }
  if (search) {
    const q = `%${search}%`;
    where.push('(i.number LIKE ? OR c.name LIKE ? OR c.business_name LIKE ?)');
    params.push(q, q, q);
  }

  const invoices = await db.all<any>(
    `SELECT i.*, c.name AS client_name, c.business_name, c.whatsapp, c.phone, c.email,
            p.name AS project_name, p.code AS project_code
     FROM invoices i
     JOIN clients c ON c.id = i.client_id
     LEFT JOIN projects p ON p.id = i.project_id
     WHERE ${where.join(' AND ')}
     ORDER BY i.id DESC`,
    ...params
  );

  for (const inv of invoices) {
    inv.items = await db.all('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id ASC', inv.id);
  }

  res.json({ invoices });
});

router.get('/:id', requireAuth, async (req: AuthRequest, res) => {
  const inv = await db.get<any>(
    `SELECT i.*, c.name AS client_name, c.business_name, c.whatsapp, c.phone, c.email, c.address, c.city,
            p.name AS project_name, p.code AS project_code
     FROM invoices i
     JOIN clients c ON c.id = i.client_id
     LEFT JOIN projects p ON p.id = i.project_id
     WHERE i.id = ? AND i.organization_id = ?`,
    String(req.params.id),
    req.user!.organization_id
  );

  if (!inv) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }
  inv.items = await db.all('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id ASC', inv.id);
  res.json({ invoice: inv });
});

router.post('/', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  const raw = req.body || {};
  const docType: 'Quotation' | 'Invoice' = raw.doc_type === 'Quotation' ? 'Quotation' : 'Invoice';
  const issueDate = raw.issue_date || new Date().toISOString().slice(0, 10);
  const b = { doc_type: docType, status: 'Draft', issue_date: issueDate, ...raw };

  const organizationId = req.user!.organization_id;
  const metaErr = await validateRecordAgainstMetadata('invoices', b, false, organizationId);
  if (metaErr) {
    res.status(400).json({ error: metaErr });
    return;
  }

  const items = Array.isArray(b.items) ? b.items : [];
  if (items.length === 0) {
    res.status(400).json({ error: 'At least one service line item is required' });
    return;
  }

  const client = await db.get<any>('SELECT id, name FROM clients WHERE id = ? AND organization_id = ?', Number(b.client_id), organizationId);
  if (!client) {
    res.status(404).json({ error: 'Selected client does not exist' });
    return;
  }

  if (b.project_id) {
    const project = await db.get<any>('SELECT id FROM projects WHERE id = ? AND organization_id = ?', Number(b.project_id), organizationId);
    if (!project) {
      res.status(404).json({ error: 'Selected project does not exist' });
      return;
    }
  }

  const companySetting = await db.get<any>("SELECT value FROM organization_settings WHERE organization_id = ? AND key = 'company_name'", organizationId);
  const companyName = companySetting?.value || req.user!.organization_name || 'My Organization';

  let subtotal = 0;
  let taxTotal = 0;
  const normalizedItems = items.map((it: any) => {
    const qty = Math.max(0.01, Number(it.quantity || 1));
    const unitPrice = Math.max(0, Math.round(Number(it.unit_price || 0)));
    const taxPct = Math.min(100, Math.max(0, Number(it.tax_pct || 0)));
    const base = Math.round(qty * unitPrice);
    const tax = Math.round((base * taxPct) / 100);
    subtotal += base;
    taxTotal += tax;
    return {
      service_id: it.service_id ? Number(it.service_id) : null,
      name: String(it.name || 'Service').trim(),
      description: it.description || null,
      quantity: qty,
      unit_price: unitPrice,
      tax_pct: taxPct,
      line_total: base + tax,
    };
  });

  const discount = Math.max(0, Math.round(Number(b.discount || 0)));
  const total = Math.max(0, subtotal + taxTotal - discount);
  const number = await nextInvoiceNumber(docType, organizationId);
  const itemsSummary = normalizedItems.map((i: any) => `${i.name} (x${i.quantity})`).join(', ');
  const messageText =
    b.message_text ||
    buildCoveringMessage({
      companyName,
      clientName: client.name,
      docType,
      number,
      total,
      dueDate: b.due_date || null,
      itemsSummary,
    });

  const customDataJson = typeof b.custom_data === 'string' ? b.custom_data : JSON.stringify(b.custom_data || {});

  const invoiceId = await db.transaction(async (tx) => {
    const invRes = await tx.run(
      `INSERT INTO invoices (
        organization_id, number, doc_type, client_id, project_id, status, issue_date, due_date,
        subtotal, discount, tax_total, total, notes, message_text, custom_data, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      organizationId,
      number,
      docType,
      Number(b.client_id),
      b.project_id ? Number(b.project_id) : null,
      b.status || 'Draft',
      issueDate,
      b.due_date || null,
      subtotal,
      discount,
      taxTotal,
      total,
      b.notes || null,
      messageText,
      customDataJson,
      req.user?.id || null
    );
    const invId = invRes.lastInsertRowid;

    for (const it of normalizedItems) {
      await tx.run(
        `INSERT INTO invoice_items (invoice_id, service_id, name, description, quantity, unit_price, tax_pct, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        invId,
        it.service_id,
        it.name,
        it.description,
        it.quantity,
        it.unit_price,
        it.tax_pct,
        it.line_total
      );
    }

    if ((b.status || 'Draft') === 'Paid' && b.project_id && total > 0) {
      const payRes = await tx.run(
        'INSERT INTO payments (organization_id, project_id, amount, paid_on, method, kind, note) VALUES (?, ?, ?, ?, ?, ?, ?)',
        organizationId,
        Number(b.project_id),
        total,
        b.paid_on || issueDate,
        b.payment_method || 'UPI',
        'payment',
        `Payment for ${number}`
      );
      await tx.run('UPDATE invoices SET payment_id = ? WHERE id = ?', payRes.lastInsertRowid, invId);
    }

    await tx.run(
      'INSERT INTO activities (organization_id, client_id, project_id, type, text, created_by) VALUES (?, ?, ?, ?, ?, ?)',
      organizationId,
      Number(b.client_id),
      b.project_id ? Number(b.project_id) : null,
      'Proposal Sent',
      `${docType} ${number} created (₹${total.toLocaleString('en-IN')})`,
      req.user?.id || null
    );

    return invId;
  });

  const created = await db.get<any>('SELECT * FROM invoices WHERE id = ?', invoiceId);
  created.items = await db.all('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id ASC', invoiceId);
  res.status(201).json({ invoice: created });
});

router.patch('/:id', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const organizationId = req.user!.organization_id;
  const existing = await db.get<any>('SELECT * FROM invoices WHERE id = ? AND organization_id = ?', id, organizationId);
  if (!existing) {
    res.status(404).json({ error: 'Invoice not found' });
    return;
  }

  const b = req.body || {};
  const nextStatus = b.status ?? existing.status;
  const projectId = b.project_id !== undefined ? (b.project_id ? Number(b.project_id) : null) : existing.project_id;

  await db.transaction(async (tx) => {
    let paymentId = existing.payment_id;
    if (nextStatus === 'Paid' && !paymentId && existing.total > 0) {
      let targetProjectId = projectId;
      if (!targetProjectId) {
        const clientProj = await tx.get<{ id?: number }>(
          'SELECT id FROM projects WHERE client_id = ? AND organization_id = ? ORDER BY id DESC LIMIT 1',
          existing.client_id,
          organizationId
        );
        targetProjectId = clientProj?.id || null;
      }
      if (targetProjectId) {
        const payRes = await tx.run(
          'INSERT INTO payments (organization_id, project_id, amount, paid_on, method, kind, note) VALUES (?, ?, ?, ?, ?, ?, ?)',
          organizationId,
          targetProjectId,
          existing.total,
          b.paid_on || new Date().toISOString().slice(0, 10),
          b.payment_method || 'UPI',
          'payment',
          `Linked from ${existing.number}`
        );
        paymentId = payRes.lastInsertRowid;
      }
    }

    await tx.run(
      `UPDATE invoices SET status = ?, due_date = ?, notes = ?, message_text = ?, project_id = ?, payment_id = ?
       WHERE id = ? AND organization_id = ?`,
      nextStatus,
      b.due_date !== undefined ? b.due_date || null : existing.due_date,
      b.notes !== undefined ? b.notes || null : existing.notes,
      b.message_text !== undefined ? b.message_text : existing.message_text,
      projectId,
      paymentId,
      id,
      organizationId
    );

    if (nextStatus !== existing.status) {
      await tx.run(
        'INSERT INTO activities (organization_id, client_id, project_id, type, text, created_by) VALUES (?, ?, ?, ?, ?, ?)',
        organizationId,
        existing.client_id,
        projectId,
        'Status Changed',
        `${existing.doc_type} ${existing.number} marked ${nextStatus}`,
        req.user?.id || null
      );
    }
  });

  const updated = await db.get('SELECT * FROM invoices WHERE id = ? AND organization_id = ?', id, organizationId);
  res.json({ invoice: updated });
});

router.get('/:id/pdf', requireAuth, async (req: AuthRequest, res) => {
  const organizationId = req.user!.organization_id;
  const inv = await db.get<any>(
    `SELECT i.*, c.name AS client_name, c.business_name, c.phone, c.email, c.address, c.city
     FROM invoices i JOIN clients c ON c.id = i.client_id WHERE i.id = ? AND i.organization_id = ?`,
    String(req.params.id),
    organizationId
  );

  if (!inv) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }
  const items = await db.all<any>('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id ASC', inv.id);
  const companySetting = await db.get<any>("SELECT value FROM organization_settings WHERE organization_id = ? AND key = 'company_name'", organizationId);
  const companyName = companySetting?.value || req.user!.organization_name || 'My Organization';

  const lines = [
    { text: companyName, size: 18, bold: true, dy: 0 },
    { text: `${inv.doc_type.toUpperCase()} : ${inv.number}`, size: 13, bold: true, dy: 22 },
    { text: `Status: ${inv.status}   |   Issue Date: ${inv.issue_date}${inv.due_date ? `   |   Due: ${inv.due_date}` : ''}`, size: 10, dy: 16 },
    { text: '------------------------------------------------------------------------------------', size: 10, dy: 14 },
    { text: `Bill To: ${inv.client_name}${inv.business_name ? ` (${inv.business_name})` : ''}`, size: 11, bold: true, dy: 16 },
    { text: `Contact: ${inv.phone || '-'}  |  ${inv.email || '-'}  |  ${inv.city || inv.address || '-'}`, size: 9, dy: 14 },
    { text: '------------------------------------------------------------------------------------', size: 10, dy: 14 },
    { text: 'Item / Service                               Qty      Rate      Tax%       Line Total', size: 10, bold: true, dy: 16 },
    ...items.map((it) => {
      const name = String(it.name || '').slice(0, 34).padEnd(36, ' ');
      const qty = String(it.quantity).padStart(4, ' ');
      const rate = `Rs.${it.unit_price}`.padStart(9, ' ');
      const tax = `${it.tax_pct}%`.padStart(7, ' ');
      const total = `Rs.${it.line_total}`.padStart(12, ' ');
      return { text: `${name} ${qty} ${rate} ${tax} ${total}`, size: 9, dy: 15 };
    }),
    { text: '------------------------------------------------------------------------------------', size: 10, dy: 16 },
    { text: `Subtotal: Rs.${inv.subtotal}`, size: 10, dy: 16 },
    { text: `Tax Total: Rs.${inv.tax_total}`, size: 10, dy: 14 },
    { text: `Discount: Rs.${inv.discount}`, size: 10, dy: 14 },
    { text: `GRAND TOTAL: Rs.${inv.total}`, size: 13, bold: true, dy: 20 },
    ...(inv.notes ? [{ text: `Notes: ${String(inv.notes).slice(0, 120)}`, size: 9, dy: 22 }] : []),
  ];

  const pdfBuffer = buildSimplePdf(lines);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${inv.number}.pdf"`);
  res.send(pdfBuffer);
});

router.delete('/:id', requireAuth, requireRole('manager'), async (req: AuthRequest, res) => {
  await db.run('DELETE FROM invoices WHERE id = ? AND organization_id = ?', String(req.params.id), req.user!.organization_id);
  res.json({ ok: true });
});

export default router;
