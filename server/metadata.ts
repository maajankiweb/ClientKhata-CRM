import fs from 'node:fs';
import path from 'node:path';
import { db } from './db.js';

export type FieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'currency'
  | 'date'
  | 'select'
  | 'checkbox'
  | 'email'
  | 'phone';

export interface EntityFieldSchema {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  readOnly?: boolean;
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: string;
  options?: string[];
  optionsSource?: 'statuses' | 'clients' | 'projects' | 'users';
  isSystem?: boolean;
  isCustom?: boolean;
  showInList?: boolean;
  showInDetail?: boolean;
  filterable?: boolean;
  sortable?: boolean;
  exportable?: boolean;
}

export interface EntitySchema {
  entity: string;
  label: string;
  pluralLabel: string;
  fields: EntityFieldSchema[];
  layout: {
    listColumns: string[];
    detailSections: { title: string; fields: string[] }[];
  };
}

export interface MetadataOverrides {
  label?: string;
  pluralLabel?: string;
  labelOverrides?: Record<string, string>;
  customFields?: EntityFieldSchema[];
}

const METADATA_PATH = path.resolve(process.cwd(), 'metadata', 'entities.json');

export function loadBaseMetadata(): Record<string, EntitySchema> {
  const raw = fs.readFileSync(METADATA_PATH, 'utf8');
  const parsed = JSON.parse(raw);
  return parsed.entities || {};
}

export async function getMergedEntityMetadata(organizationId?: number): Promise<Record<string, EntitySchema>> {
  const base = loadBaseMetadata();
  const rows = organizationId
    ? await db.all<{ entity: string; overrides: string }>(
        'SELECT entity, overrides FROM organization_metadata_overrides WHERE organization_id = ?',
        organizationId
      )
    : await db.all<{ entity: string; overrides: string }>('SELECT entity, overrides FROM entity_metadata_overrides');

  const overrideMap = new Map<string, MetadataOverrides>();
  for (const r of rows) {
    try {
      overrideMap.set(r.entity, JSON.parse(r.overrides || '{}'));
    } catch {
      overrideMap.set(r.entity, {});
    }
  }

  const merged: Record<string, EntitySchema> = {};
  for (const [key, schema] of Object.entries(base)) {
    const ov = overrideMap.get(key) || {};
    const labelMap = ov.labelOverrides || {};
    const customFields = Array.isArray(ov.customFields) ? ov.customFields : [];

    const fields = schema.fields.map((f) => ({
      ...f,
      label: labelMap[f.name] || f.label,
    }));

    const existingNames = new Set(fields.map((f) => f.name));
    const addedCustom = customFields
      .filter((cf) => cf.name && !existingNames.has(cf.name))
      .map((cf) => ({
        ...cf,
        label: labelMap[cf.name] || cf.label,
        isSystem: false,
        isCustom: true,
      }));

    const allFields = [...fields, ...addedCustom];
    const listColumns = [...schema.layout.listColumns];
    for (const cf of addedCustom) {
      if (cf.showInList && !listColumns.includes(cf.name)) listColumns.push(cf.name);
    }

    const detailSections = schema.layout.detailSections.map((s) => ({ ...s, fields: [...s.fields] }));
    if (addedCustom.length > 0) {
      detailSections.push({
        title: 'Custom Fields',
        fields: addedCustom.map((c) => c.name),
      });
    }

    merged[key] = {
      entity: schema.entity,
      label: ov.label || schema.label,
      pluralLabel: ov.pluralLabel || schema.pluralLabel,
      fields: allFields,
      layout: {
        listColumns,
        detailSections,
      },
    };
  }
  return merged;
}

export async function getEntityOverrides(organizationId: number, entity: string): Promise<MetadataOverrides> {
  const row = await db.get<{ overrides?: string }>(
    'SELECT overrides FROM organization_metadata_overrides WHERE organization_id = ? AND entity = ?',
    organizationId,
    entity
  );
  if (!row?.overrides) return {};
  try {
    return JSON.parse(row.overrides);
  } catch {
    return {};
  }
}

export async function saveEntityOverrides(organizationId: number, entity: string, overrides: MetadataOverrides) {
  await db.run(
    `INSERT INTO organization_metadata_overrides (organization_id, entity, overrides, updated_at)
     VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(organization_id, entity) DO UPDATE SET overrides = excluded.overrides, updated_at = datetime('now')`,
    organizationId,
    entity,
    JSON.stringify(overrides)
  );
}

export async function validateRecordAgainstMetadata(
  entity: string,
  payload: Record<string, any>,
  isPartial = false,
  organizationId?: number
): Promise<string | null> {
  const all = await getMergedEntityMetadata(organizationId);
  const schema = all[entity];
  if (!schema) return null;

  for (const field of schema.fields) {
    if (field.readOnly) continue;
    const rawVal = field.isCustom ? payload.custom_data?.[field.name] ?? payload[field.name] : payload[field.name];
    if (field.required && !isPartial) {
      if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') {
        return `${field.label} is required`;
      }
    }
    if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') continue;

    if (field.type === 'number' || field.type === 'currency') {
      const n = Number(rawVal);
      if (Number.isNaN(n)) return `${field.label} must be a valid number`;
      if (field.min !== undefined && n < field.min) return `${field.label} must be at least ${field.min}`;
      if (field.max !== undefined && n > field.max) return `${field.label} must be at most ${field.max}`;
    }
    if (field.maxLength !== undefined && String(rawVal).length > field.maxLength) {
      return `${field.label} must be at most ${field.maxLength} characters`;
    }
  }
  return null;
}
