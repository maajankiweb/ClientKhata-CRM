import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, type AuthRequest } from '../auth.js';

const router = Router();

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  const agencyId = req.user!.agency_id;
  const { start = '', end = '' } = req.query as Record<string, string>;

  const fuWhere = ['c.agency_id = ?', 'c.archived = 0'];
  const fuParams: any[] = [agencyId];
  if (start && end) {
    fuWhere.push('f.due_date BETWEEN ? AND ?');
    fuParams.push(start, end);
  }
  const mtWhere = ['m.agency_id = ?'];
  const mtParams: any[] = [agencyId];
  if (start && end) {
    mtWhere.push('m.meeting_date BETWEEN ? AND ?');
    mtParams.push(start, end);
  }
  const prWhere = ['p.agency_id = ?', "p.deadline IS NOT NULL AND p.deadline <> ''"];
  const prParams: any[] = [agencyId];
  if (start && end) {
    prWhere.push('p.deadline BETWEEN ? AND ?');
    prParams.push(start, end);
  }
  const tkWhere = ['t.agency_id = ?', "t.due_date IS NOT NULL AND t.due_date <> ''"];
  const tkParams: any[] = [agencyId];
  if (start && end) {
    tkWhere.push('t.due_date BETWEEN ? AND ?');
    tkParams.push(start, end);
  }

  const [followups, meetings, projects, tasks] = await Promise.all([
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
  ];

  res.json({ events });
});

export default router;
