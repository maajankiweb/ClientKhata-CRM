import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from './AuthContext';
import type { EntityFieldSchema, EntitySchema } from '../types';

interface MetadataContextValue {
  entities: Record<string, EntitySchema>;
  loading: boolean;
  refreshMetadata: () => Promise<void>;
  getEntity: (name: string) => EntitySchema | undefined;
  getFieldLabel: (entityName: string, fieldName: string, fallback: string) => string;
  getCustomFields: (entityName: string) => EntityFieldSchema[];
}

const MetadataContext = createContext<MetadataContextValue>({
  entities: {},
  loading: false,
  refreshMetadata: async () => {},
  getEntity: () => undefined,
  getFieldLabel: (_e, _f, fallback) => fallback,
  getCustomFields: () => [],
});

export function MetadataProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [entities, setEntities] = useState<Record<string, EntitySchema>>({});
  const [loading, setLoading] = useState(false);

  const refreshMetadata = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await api<{ entities: Record<string, EntitySchema> }>('/api/metadata');
      setEntities(res.entities || {});
    } catch {
      // ignore if unauthenticated
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshMetadata();
  }, [user]);

  const getEntity = (name: string) => entities[name];

  const getFieldLabel = (entityName: string, fieldName: string, fallback: string) => {
    const field = entities[entityName]?.fields.find((f) => f.name === fieldName);
    return field?.label || fallback;
  };

  const getCustomFields = (entityName: string) =>
    (entities[entityName]?.fields || []).filter((f) => f.isCustom);

  return (
    <MetadataContext.Provider
      value={{ entities, loading, refreshMetadata, getEntity, getFieldLabel, getCustomFields }}
    >
      {children}
    </MetadataContext.Provider>
  );
}

export function useMetadata() {
  return useContext(MetadataContext);
}

export function parseCustomData(raw: string | Record<string, any> | undefined | null): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}
