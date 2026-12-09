import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, type AuthRequest } from '../auth.js';

const router = Router();

function unfoldIcs(raw: string): string[] {
  return raw.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
}

function unescapeIcsText(s: string): string {
  return s.replace(/\\n/g, ' ').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\').trim();
}

function escapeIcsText(s: string): string {
  return String(s || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function parseIcsDate(val: string): { date: string; time: string } | null {
  const clean = val.trim();
  const dtMatch = clean.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z?)?/);
  if (!dtMatch) return null;
  const date = `${dtMatch[1]}-${dtMatch[2]}-${dtMatch[3]}`;
  const time = dtMatch[4] && dtMatch[5] ? `${dtMatch[4]}:${dtMatch[5]}` : '';
  return { date, time };
}

function parseIcsEvents(icsRaw: string, start?: string, end?: string) {
  const lines = unfoldIcs(icsRaw);
  const items: any[] = [];
  let current: Record<string, string> | null = null;

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      current = {};
      continue;
    }
    if (line === 'END:VEVENT' && current) {
      const dt = parseIcsDate(current.DTSTART || '');
      if (dt && (!start || !end || (dt.date >= start && dt.date <= end))) {
        const uid = current.UID || `${dt.date}-${items.length}`;
        items.push({
          id: `google-${uid}`,
          rawId: items.length + 1,
          kind: 'google' as const,
          date: dt.date,
          time: dt.time,
          title: unescapeIcsText(current.SUMMARY || 'Google Calendar Event'),
          subtitle: unescapeIcsText(current.LOCATION || current.DESCRIPTION || 'Google Calendar'),
          status: 'Synced',
          client_id: null,
          raw: {
            location: unescapeIcsText(current.LOCATION || ''),
            description: unescapeIcsText(current.DESCRIPTION || ''),
          },
        });
      }
      current = null;
      continue;
    }
    if (!current) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;
    const propPart = line.slice(0, colonIdx);
    const propName = propPart.split(';')[0].toUpperCase();
    const valPart = line.slice(colonIdx + 1);
    if (!current[propName]) current[propName] = valPart;
  }

  return items;
}

async function fetchGoogleCalendarEvents(organizationId: number, start?: string, end?: string) {
  const rows = await db.all<{ key: string; value: string }>(
    "SELECT key, value FROM organization_settings WHERE organization_id = ? AND key IN ('google_calendar_ics_url', 'google_calendar_ics_cache')",
    organizationId
  );
  const map: Record<string, string> = {};
  for (const r of rows) map[r.key] = r.value || '';

  const out: any[] = [];
  if (map.google_calendar_ics_url && map.google_calendar_ics_url.startsWith('https://')) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4500);
      const resp = await fetch(map.google_calendar_ics_url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (resp.ok) {
        const text = await resp.text();
        if (text.includes('BEGIN:VCALENDAR')) {
          out.push(...parseIcsEvents(text, start, end));
        }
      }
    } catch {
      // Offline or unreachable Google Calendar feed: degrade silently without breaking CRM calendar
    }
  } else if (map.google_calendar_ics_cache) {
    out.push(...parseIcsEvents(map.google_calendar_ics_cache, start, end));
  }
  return out;
}

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  const organizationId = req.user!.organization_id;
  const { start = '', end = '' } = req.query as Record<string, string>;

  const fuWhere = ['c.organization_id = ?', 'c.archived = 0'];
  const fuParams: any[] = [organizationId];
  if (start && end) {
    fuWhere.push('f.due_date BETWEEN ? AND ?');
    fuParams.push(start, end);
  }
  const mtWhere = ['m.organization_id = ?'];
  const mtParams: any[] = [organizationId];
  if (start && end) {
    mtWhere.push('m.meeting_date BETWEEN ? AND ?');
    mtParams.push(start, end);
  }
  const prWhere = ['p.organization_id = ?', "p.deadline IS NOT NULL AND p.deadline <> ''"];
  const prParams: any[] = [organizationId];
  if (start && end) {
    prWhere.push('p.deadline BETWEEN ? AND ?');
    prParams.push(start, end);
  }
  const tkWhere = ['t.organization_id = ?', "t.due_date IS NOT NULL AND t.due_date <> ''"];
  const tkParams: any[] = [organizationId];
  if (start && end) {
    tkWhere.push('t.due_date BETWEEN ? AND ?');
    tkParams.push(start, end);
  }

  const [followups, meetings, projects, tasks, googleEvents] = await Promise.all([
    db.all<any>(
      `SELECT f.id, f.client_id, f.due_date, f.due_time, f.priority, f.status, f.next_action, f.note,
              c.name AS client_name, c.business_name, c.whatsapp, c.phone
       FROM followups f JOIN clients c ON c.id = f.client_id
       WHERE ${fuWhere.join(' AND ')} ORDER BY f.due_date ASC`,
      ...fuParams
    ),
    db.all<any>(
      `SELECT m.*, c.name AS client_name
       FROM meetings m LEFT JOIN clients c ON c.id = m.client_id
       WHERE ${mtWhere.join(' AND ')} ORDER BY m.meeting_date ASC`,
      ...mtParams
    ),
    db.all<any>(
      `SELECT p.id, p.code, p.name, p.client_id, p.status, p.progress, p.deadline, p.budget,
              c.name AS client_name, c.business_name
       FROM projects p JOIN clients c ON c.id = p.client_id
       WHERE ${prWhere.join(' AND ')} ORDER BY p.deadline ASC`,
      ...prParams
    ),
    db.all<any>(
      `SELECT t.*, c.name AS client_name, p.name AS project_name, u.name AS assigned_name
       FROM tasks t
       LEFT JOIN clients c ON c.id = t.client_id
       LEFT JOIN projects p ON p.id = t.project_id
       LEFT JOIN users u ON u.id = t.assigned_to
       WHERE ${tkWhere.join(' AND ')} ORDER BY t.due_date ASC`,
      ...tkParams
    ),
    fetchGoogleCalendarEvents(organizationId, start, end),
  ]);

  const events = [
    ...followups.map((f) => ({
      id: `followup-${f.id}`,
      rawId: f.id,
      kind: 'followup' as const,
      date: f.due_date,
      time: f.due_time || '',
      title: `Follow-up: ${f.client_name}`,
      subtitle: f.next_action || 'Scheduled follow-up',
      status: f.status,
      priority: f.priority,
      client_id: f.client_id,
      raw: f,
    })),
    ...meetings.map((m) => ({
      id: `meeting-${m.id}`,
      rawId: m.id,
      kind: 'meeting' as const,
      date: m.meeting_date,
      time: '',
      title: `Meeting: ${m.person_name}`,
      subtitle: m.purpose || m.location || m.business_name || 'Client meeting',
      status: m.interest_level || 'Logged',
      client_id: m.client_id,
      raw: m,
    })),
    ...projects.map((p) => ({
      id: `project-${p.id}`,
      rawId: p.id,
      kind: 'project' as const,
      date: p.deadline,
      time: '',
      title: `Deadline: ${p.name}`,
      subtitle: `${p.client_name} • ${p.status} (${p.progress}%)`,
      status: p.status,
      client_id: p.client_id,
      raw: p,
    })),
    ...tasks.map((t) => ({
      id: `task-${t.id}`,
      rawId: t.id,
      kind: 'task' as const,
      date: t.due_date,
      time: '',
      title: `Task: ${t.title}`,
      subtitle: `${t.client_name || t.project_name || 'General'} • ${t.status}`,
      status: t.status,
      priority: t.priority,
      client_id: t.client_id,
      raw: t,
    })),
    ...googleEvents,
  ];

  res.json({ events });
});

router.get('/google-config', requireAuth, async (req: AuthRequest, res) => {
  const organizationId = req.user!.organization_id;
  const rows = await db.all<{ key: string; value: string }>(
    "SELECT key, value FROM organization_settings WHERE organization_id = ? AND key IN ('google_calendar_ics_url', 'google_calendar_ics_cache')",
    organizationId
  );
  const map: Record<string, string> = {};
  for (const r of rows) map[r.key] = r.value || '';
  const cachedCount = map.google_calendar_ics_cache ? parseIcsEvents(map.google_calendar_ics_cache).length : 0;
  res.json({
    icsUrl: map.google_calendar_ics_url || '',
    hasImportedIcs: Boolean(map.google_calendar_ics_cache),
    importedCount: cachedCount,
  });
});

router.put('/google-config', requireAuth, async (req: AuthRequest, res) => {
  const organizationId = req.user!.organization_id;
  const icsUrl = String(req.body?.icsUrl || '').trim();
  const icsText = req.body?.icsText !== undefined ? String(req.body.icsText) : undefined;

  if (icsUrl && !icsUrl.startsWith('https://')) {
    res.status(400).json({ error: 'Please provide a valid https:// Google Calendar iCal (.ics) URL.' });
    return;
  }

  await db.run(
    "INSERT INTO organization_settings (organization_id, key, value) VALUES (?, 'google_calendar_ics_url', ?) ON CONFLICT(organization_id, key) DO UPDATE SET value = excluded.value",
    organizationId,
    icsUrl
  );

  let importedCount = 0;
  if (icsText !== undefined) {
    if (icsText.trim() && !icsText.includes('BEGIN:VCALENDAR')) {
      res.status(400).json({ error: 'Uploaded file does not appear to be a valid .ics calendar file.' });
      return;
    }
    await db.run(
      "INSERT INTO organization_settings (organization_id, key, value) VALUES (?, 'google_calendar_ics_cache', ?) ON CONFLICT(organization_id, key) DO UPDATE SET value = excluded.value",
      organizationId,
      icsText.trim()
    );
    importedCount = icsText.trim() ? parseIcsEvents(icsText).length : 0;
  }

  res.json({ ok: true, icsUrl, importedCount });
});

router.get('/ics', requireAuth, async (req: AuthRequest, res) => {
  const organizationId = req.user!.organization_id;
  const [followups, meetings, projects, tasks] = await Promise.all([
    db.all<any>(
      `SELECT f.id, f.due_date, f.due_time, f.next_action, f.note, c.name AS client_name
       FROM followups f JOIN clients c ON c.id = f.client_id
       WHERE c.organization_id = ? AND c.archived = 0`,
      organizationId
    ),
    db.all<any>('SELECT id, meeting_date, person_name, purpose, location FROM meetings WHERE organization_id = ?', organizationId),
    db.all<any>(
      "SELECT id, name, deadline, status FROM projects WHERE organization_id = ? AND deadline IS NOT NULL AND deadline <> ''",
      organizationId
    ),
    db.all<any>(
      "SELECT id, title, due_date, description FROM tasks WHERE organization_id = ? AND due_date IS NOT NULL AND due_date <> ''",
      organizationId
    ),
  ]);

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ClientKhata CRM//Schedule Export//EN',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:ClientKhata CRM Schedule',
  ];

  const pushAllDay = (uid: string, dateStr: string, summary: string, desc: string, location = '') => {
    const clean = dateStr.replace(/-/g, '').slice(0, 8);
    if (!/^\d{8}$/.test(clean)) return;
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${uid}@clientkhata.local`);
    lines.push(`DTSTART;VALUE=DATE:${clean}`);
    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    if (desc) lines.push(`DESCRIPTION:${escapeIcsText(desc)}`);
    if (location) lines.push(`LOCATION:${escapeIcsText(location)}`);
    lines.push('END:VEVENT');
  };

  for (const f of followups) pushAllDay(`fu-${f.id}`, f.due_date, `Follow-up: ${f.client_name}`, f.next_action || f.note || '');
  for (const m of meetings) pushAllDay(`mt-${m.id}`, m.meeting_date, `Meeting: ${m.person_name}`, m.purpose || '', m.location || '');
  for (const p of projects) pushAllDay(`pr-${p.id}`, p.deadline, `Deadline: ${p.name}`, `Status: ${p.status}`);
  for (const t of tasks) pushAllDay(`tk-${t.id}`, t.due_date, `Task: ${t.title}`, t.description || '');

  lines.push('END:VCALENDAR');
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="clientkhata-calendar.ics"');
  res.send(lines.join('\r\n'));
});

export default router;
