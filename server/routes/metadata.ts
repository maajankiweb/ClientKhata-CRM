import { Router } from 'express';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';
import {
  getEntityOverrides,
  getMergedEntityMetadata,
  loadBaseMetadata,
  saveEntityOverrides,
  type EntityFieldSchema,
  type FieldType,
} from '../metadata.js';

const router = Router();
const VALID_TYPES: FieldType[] = ['text', 'textarea', 'number', 'currency', 'date', 'select', 'checkbox', 'email', 'phone'];

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  res.json({ entities: await getMergedEntityMetadata(req.user!.organization_id) });
});

router.put('/:entity/labels', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const entity = String(req.params.entity);
  const base = loadBaseMetadata();
  if (!base[entity]) {
    res.status(404).json({ error: 'Unknown entity' });
    return;
  }

  const organizationId = req.user!.organization_id;
  const { label, pluralLabel, labelOverrides } = req.body || {};
  const current = await getEntityOverrides(organizationId, entity);
  const next = {
    ...current,
    ...(label !== undefined ? { label: String(label).trim() || undefined } : {}),
    ...(pluralLabel !== undefined ? { pluralLabel: String(pluralLabel).trim() || undefined } : {}),
    labelOverrides: {
      ...(current.labelOverrides || {}),
      ...(labelOverrides && typeof labelOverrides === 'object' ? labelOverrides : {}),
    },
  };
  await saveEntityOverrides(organizationId, entity, next);
  const all = await getMergedEntityMetadata(organizationId);
  res.json({ entity: all[entity] });
});

router.post('/:entity/custom-fields', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const entity = String(req.params.entity);
  const base = loadBaseMetadata();
  if (!base[entity]) {
    res.status(404).json({ error: 'Unknown entity' });
    return;
  }

  const b = req.body || {};
  const rawLabel = String(b.label || '').trim();
  if (!rawLabel) {
    res.status(400).json({ error: 'Field label is required' });
    return;
  }

  const slug =
    String(b.name || rawLabel)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || `field_${Date.now()}`;
  const fieldName = slug.startsWith('cf_') ? slug : `cf_${slug}`;

  const type: FieldType = VALID_TYPES.includes(b.type) ? b.type : 'text';
  const options =
    type === 'select'
      ? Array.isArray(b.options)
        ? b.options.map((x: any) => String(x).trim()).filter(Boolean)
        : String(b.options || '')
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
      : undefined;

  if (type === 'select' && (!options || options.length === 0)) {
    res.status(400).json({ error: 'Dropdown fields require at least one option' });
    return;
  }

  const organizationId = req.user!.organization_id;
  const current = await getEntityOverrides(organizationId, entity);
  const customFields = [...(current.customFields || [])];
  if (customFields.some((f) => f.name === fieldName)) {
    res.status(409).json({ error: `A custom field named "${fieldName}" already exists` });
    return;
  }

  const newField: EntityFieldSchema = {
    name: fieldName,
    label: rawLabel,
    type,
    required: Boolean(b.required),
    options,
    isSystem: false,
    isCustom: true,
    showInList: b.showInList !== false,
    showInDetail: true,
    filterable: b.filterable !== false,
    sortable: false,
    exportable: true,
  };

  customFields.push(newField);
  await saveEntityOverrides(organizationId, entity, { ...current, customFields });
  const all = await getMergedEntityMetadata(organizationId);
  res.status(201).json({ field: newField, entity: all[entity] });
});

router.delete('/:entity/custom-fields/:fieldName', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const entity = String(req.params.entity);
  const fieldName = String(req.params.fieldName);
  const organizationId = req.user!.organization_id;
  const current = await getEntityOverrides(organizationId, entity);
  const customFields = (current.customFields || []).filter((f) => f.name !== fieldName);
  const labelOverrides = { ...(current.labelOverrides || {}) };
  delete labelOverrides[fieldName];
  await saveEntityOverrides(organizationId, entity, { ...current, customFields, labelOverrides });
  const all = await getMergedEntityMetadata(organizationId);
  res.json({ ok: true, entity: all[entity] });
});

export default router;
