import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { evaluateTimeWorkflows } from '../workflows.js';

const router = Router();

router.get('/', requireAuth, async (_req, res) => {
  const rules = await db.all('SELECT * FROM workflow_rules ORDER BY is_default DESC, id ASC');
  res.json({ rules });
});

router.post('/', requireAuth, requireRole('admin'), async (req, res) => {
  const b = req.body || {};
  if (!b.name || !String(b.name).trim() || !b.trigger_type || !b.action_type) {
    res.status(400).json({ error: 'Rule name, trigger_type, and action_type are required' });
    return;
  }

  try {
    const result = await db.run(
      'INSERT INTO workflow_rules (name, trigger_type, trigger_config, action_type, action_config, is_enabled, is_default) VALUES (?, ?, ?, ?, ?, ?, 0)',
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

router.patch('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  const id = String(req.params.id);
  const existing = await db.get<any>('SELECT * FROM workflow_rules WHERE id = ?', id);
  if (!existing) {
    res.status(404).json({ error: 'Workflow rule not found' });
    return;
  }

  const b = req.body || {};
  await db.run(
    `UPDATE workflow_rules SET
      name = ?, trigger_type = ?, trigger_config = ?, action_type = ?, action_config = ?, is_enabled = ?
     WHERE id = ?`,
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
    id
  );

  res.json({ ok: true });
});

router.post('/evaluate', requireAuth, requireRole('member'), async (_req, res) => {
  const triggered = await evaluateTimeWorkflows();
  res.json({ ok: true, triggered });
});

router.delete('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  await db.run('DELETE FROM workflow_rules WHERE id = ?', String(req.params.id));
  res.json({ ok: true });
});

export default router;
