import { Router } from 'express';
import { requireAuth, requireRole } from '../auth.js';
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

router.get('/', requireAuth, (_req, res) => {
  res.json({ entities: getMergedEntityMetadata() });
});

router.put('/:entity/labels', requireAuth, requireRole('admin'), (req, res) => {
  const entity = String(req.params.entity);
  const base = loadBaseMetadata();
  if (!base[entity]) {
    res.status(404).json({ error: 'Unknown entity' });
    return;
  }

  const { label, pluralLabel, labelOverrides } = req.body || {};
  const current = getEntityOverrides(entity);
  const next = {
    ...current,
    ...(label !== undefined ? { label: String(label).trim() || undefined } : {}),
    ...(pluralLabel !== undefined ? { pluralLabel: String(pluralLabel).trim() || undefined } : {}),
    labelOverrides: {
      ...(current.labelOverrides || {}),
      ...(labelOverrides && typeof labelOverrides === 'object' ? labelOverrides : {}),
    },
  };
  saveEntityOverrides(entity, next);
  res.json({ entity: getMergedEntityMetadata()[entity] });
});

router.post('/:entity/custom-fields', requireAuth, requireRole('admin'), (req, res) => {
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

  const current = getEntityOverrides(entity);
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
  saveEntityOverrides(entity, { ...current, customFields });
  res.status(201).json({ field: newField, entity: getMergedEntityMetadata()[entity] });
});

router.delete('/:entity/custom-fields/:fieldName', requireAuth, requireRole('admin'), (req, res) => {
  const entity = String(req.params.entity);
  const fieldName = String(req.params.fieldName);
  const current = getEntityOverrides(entity);
  const customFields = (current.customFields || []).filter((f) => f.name !== fieldName);
  const labelOverrides = { ...(current.labelOverrides || {}) };
  delete labelOverrides[fieldName];
  saveEntityOverrides(entity, { ...current, customFields, labelOverrides });
  res.json({ ok: true, entity: getMergedEntityMetadata()[entity] });
});

export default router;
