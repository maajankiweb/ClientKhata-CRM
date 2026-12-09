import React from 'react';
import type { EntityFieldSchema } from '../types';

interface MetadataCustomFieldsProps {
  fields: EntityFieldSchema[];
  values: Record<string, any>;
  onChange: (fieldName: string, value: any) => void;
}

export function MetadataCustomFields({ fields, values, onChange }: MetadataCustomFieldsProps) {
  if (!fields || fields.length === 0) return null;

  return (
    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        Custom Fields
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {fields.map((field) => {
          const val = values[field.name] ?? (field.type === 'checkbox' ? false : '');
          if (field.type === 'checkbox') {
            return (
              <label
                key={field.name}
                className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={Boolean(val)}
                  onChange={(e) => onChange(field.name, e.target.checked)}
                />
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {field.label}
                  {field.required ? ' *' : ''}
                </span>
              </label>
            );
          }

          if (field.type === 'select') {
            return (
              <div key={field.name}>
                <label className="block font-medium mb-1 text-slate-600 dark:text-slate-300">
                  {field.label}
                  {field.required ? ' *' : ''}
                </label>
                <select
                  required={field.required}
                  value={val}
                  onChange={(e) => onChange(field.name, e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                >
                  <option value="">-- Select --</option>
                  {(field.options || []).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            );
          }

          if (field.type === 'textarea') {
            return (
              <div key={field.name} className="sm:col-span-2">
                <label className="block font-medium mb-1 text-slate-600 dark:text-slate-300">
                  {field.label}
                  {field.required ? ' *' : ''}
                </label>
                <textarea
                  rows={2}
                  required={field.required}
                  value={val}
                  onChange={(e) => onChange(field.name, e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
              </div>
            );
          }

          const inputType =
            field.type === 'number' || field.type === 'currency'
              ? 'number'
              : field.type === 'date'
                ? 'date'
                : field.type === 'email'
                  ? 'email'
                  : 'text';

          return (
            <div key={field.name}>
              <label className="block font-medium mb-1 text-slate-600 dark:text-slate-300">
                {field.label}
                {field.required ? ' *' : ''}
              </label>
              <input
                type={inputType}
                required={field.required}
                value={val}
                onChange={(e) => onChange(field.name, e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:border-indigo-500"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
