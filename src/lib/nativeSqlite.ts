/**
 * Phase 2 On-Device SQLite Bridge for Capacitor Native Packaging (Android / iOS).
 * Allows the packaged mobile app to execute local schema migrations and export/import
 * portable JSON snapshots directly on the phone without any cloud sync.
 */

export function isNativeCapacitor(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as any).Capacitor;
  return Boolean(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
}

export interface OnDeviceSnapshot {
  version: string;
  exportedAt: string;
  organizationName: string;
  tables: {
    clients: any[];
    projects: any[];
    payments: any[];
    followups?: any[];
    tasks?: any[];
  };
}

const ON_DEVICE_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  business_name TEXT,
  phone TEXT,
  whatsapp TEXT,
  email TEXT,
  city TEXT,
  source TEXT DEFAULT 'Other',
  service_required TEXT,
  status_id INTEGER DEFAULT 1,
  next_followup_date TEXT,
  deal_value REAL DEFAULT 0,
  notes TEXT
);
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  status TEXT DEFAULT 'In Progress',
  progress INTEGER DEFAULT 0,
  budget REAL DEFAULT 0,
  deadline TEXT
);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  amount REAL NOT NULL,
  paid_on TEXT,
  method TEXT DEFAULT 'UPI',
  kind TEXT DEFAULT 'payment',
  note TEXT
);
`;

export async function openOnDeviceSqlite() {
  if (!isNativeCapacitor()) {
    throw new Error('On-device SQLite is available inside the Capacitor Android/iOS runtime.');
  }
  const mod = await import('@capacitor-community/sqlite');
  const sqlite = new mod.SQLiteConnection((mod as any).CapacitorSQLite);
  const db = await sqlite.createConnection('clientkhata_device', false, 'no-encryption', 1, false);
  await db.open();
  await db.execute(ON_DEVICE_SCHEMA_SQL);
  return { sqlite, db };
}

export async function exportOnDevicePortableJson(organizationName = 'Mobile Workspace'): Promise<OnDeviceSnapshot> {
  const { sqlite, db } = await openOnDeviceSqlite();
  try {
    const clients = (await db.query('SELECT * FROM clients')).values || [];
    const projects = (await db.query('SELECT * FROM projects')).values || [];
    const payments = (await db.query('SELECT * FROM payments')).values || [];
    return {
      version: '2.2',
      exportedAt: new Date().toISOString(),
      organizationName,
      tables: { clients, projects, payments },
    };
  } finally {
    await sqlite.closeConnection('clientkhata_device', false);
  }
}

export async function importOnDevicePortableJson(snapshot: OnDeviceSnapshot): Promise<{ importedClients: number }> {
  const { sqlite, db } = await openOnDeviceSqlite();
  let importedClients = 0;
  try {
    for (const c of snapshot.tables?.clients || []) {
      if (!c?.name) continue;
      await db.run(
        `INSERT INTO clients (name, business_name, phone, whatsapp, email, city, source, service_required, status_id, next_followup_date, deal_value, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          c.name,
          c.business_name || null,
          c.phone || null,
          c.whatsapp || null,
          c.email || null,
          c.city || null,
          c.source || 'Other',
          c.service_required || null,
          Number(c.status_id || 1),
          c.next_followup_date || null,
          Number(c.deal_value || 0),
          c.notes || null,
        ]
      );
      importedClients++;
    }
    return { importedClients };
  } finally {
    await sqlite.closeConnection('clientkhata_device', false);
  }
}
