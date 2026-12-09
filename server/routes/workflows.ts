import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';
import { evaluateTimeWorkflows } from '../workflows.js';

const router = Router();

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  const rules = await db.all(
    'SELECT * FROM workflow_rules WHERE organization_id = ? ORDER BY is_default DESC, id ASC',
    req.user!.organization_id
  );
  res.json({ rules });
});

router.post('/', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const b = req.body || {};
  if (!b.name || !String(b.name).trim() || !b.trigger_type || !b.action_type) {
    res.status(400).json({ error: 'Rule name, trigger_type, and action_type are required' });
    return;
  }

  try {
    const result = await db.run(
      'INSERT INTO workflow_rules (organization_id, name, trigger_type, trigger_config, action_type, action_config, is_enabled, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, 0)',
      req.user!.organization_id,
      String(b.name).trim(),
      b.trigger_type,
      typeof b.trigger_config === 'string' ? b.trigger_config : JSON.stringify(b.trigger_config || {}),
      b.action_type,
      typeof b.action_config === 'string' ? b.action_config : JSON.stringify(b.action_config || {}),
      b.is_enabled === false || b.is_enabled === 0 ? 0 : 1
    );
    const rule = await db.get('SELECT * FROM workflow_rules WHERE id = ?', result.lastInsertRowid);
    res.status(201).json({ rule });
  } catch {
    res.status(409).json({ error: 'A workflow rule with this name already exists' });
  }
});

router.patch('/:id', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const existing = await db.get<any>(
    'SELECT * FROM workflow_rules WHERE id = ? AND organization_id = ?',
    id,
    req.user!.organization_id
  );
  if (!existing) {
    res.status(404).json({ error: 'Workflow rule not found' });
    return;
  }

  const b = req.body || {};
  await db.run(
    `UPDATE workflow_rules SET
      name = ?, trigger_type = ?, trigger_config = ?, action_type = ?, action_config = ?, is_enabled = ?
     WHERE id = ? AND organization_id = ?`,
    b.name !== undefined ? String(b.name).trim() : existing.name,
    b.trigger_type ?? existing.trigger_type,
    b.trigger_config !== undefined
      ? typeof b.trigger_config === 'string'
        ? b.trigger_config
        : JSON.stringify(b.trigger_config)
      : existing.trigger_config,
    b.action_type ?? existing.action_type,
    b.action_config !== undefined
      ? typeof b.action_config === 'string'
        ? b.action_config
        : JSON.stringify(b.action_config)
      : existing.action_config,
    b.is_enabled !== undefined ? (b.is_enabled ? 1 : 0) : existing.is_enabled,
    id,
    req.user!.organization_id
  );

  res.json({ ok: true });
});

router.post('/evaluate', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  const triggered = await evaluateTimeWorkflows(req.user!.organization_id);
  res.json({ ok: true, triggered });
});

router.delete('/:id', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  await db.run('DELETE FROM workflow_rules WHERE id = ? AND organization_id = ?', String(req.params.id), req.user!.organization_id);
  res.json({ ok: true });
});

export default router;
