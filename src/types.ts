export type Role = 'super_admin' | 'admin' | 'manager' | 'member' | 'viewer';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  active?: number;
  created_at?: string;
}

export interface StatusItem {
  id: number;
  name: string;
  sort_order: number;
  is_closed: number;
}

export interface Client {
  id: number;
  code: string;
  name: string;
  business_name: string | null;
  contact_person: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  source: string;
  category: string | null;
  service_required: string | null;
  status_id: number;
  status_name?: string;
  assigned_to: number | null;
  assigned_name?: string | null;
  last_contact_date: string | null;
  next_followup_date: string | null;
  notes: string | null;
  archived: number;
  total_budget?: number;
  total_received?: number;
  total_due?: number;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: number;
  code: string;
  client_id: number;
  client_name?: string;
  business_name?: string | null;
  client_code?: string;
  whatsapp?: string | null;
  phone?: string | null;
  name: string;
  description: string | null;
  status: string;
  progress: number;
  start_date: string | null;
  deadline: string | null;
  completed_date: string | null;
  budget: number;
  received?: number;
  due?: number;
  payment_status?: string;
  payment_due_date: string | null;
  assigned_to: number | null;
  deliverables: string | null;
  internal_notes: string | null;
  client_feedback: string | null;
  created_at: string;
  updated_at: string;
}

export interface Followup {
  id: number;
  client_id: number;
  client_name?: string;
  business_name?: string | null;
  client_code?: string;
  whatsapp?: string | null;
  phone?: string | null;
  due_date: string;
  due_time: string | null;
  priority: string;
  status: string;
  bucket?: string;
  next_action: string | null;
  note: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface Meeting {
  id: number;
  client_id: number | null;
  client_code?: string;
  client_name?: string;
  person_name: string;
  business_name: string | null;
  phone: string | null;
  whatsapp: string | null;
  location: string | null;
  meeting_date: string;
  purpose: string | null;
  discussion_summary: string | null;
  requirements: string | null;
  interest_level: string | null;
  potential_budget: number | null;
  next_action: string | null;
  next_followup_date: string | null;
  notes: string | null;
  created_at: string;
}

export interface Payment {
  id: number;
  project_id: number;
  project_name?: string;
  project_code?: string;
  client_id?: number;
  client_name?: string;
  client_code?: string;
  amount: number;
  paid_on: string | null;
  method: string | null;
  kind: string;
  note: string | null;
  created_at: string;
}

export interface WhatsAppTemplate {
  id: number;
  name: string;
  category: string;
  body: string;
  is_active: number;
}

export interface WhatsAppLog {
  id: number;
  client_id: number;
  template_id: number | null;
  recipient_name?: string;
  client_code?: string;
  whatsapp?: string;
  template_name?: string;
  body: string;
  channel: string;
  status: string;
  created_at: string;
}

export interface DocumentItem {
  id: number;
  client_id: number | null;
  project_id: number | null;
  client_name?: string;
  client_code?: string;
  project_name?: string;
  kind: string;
  filename: string;
  stored_path: string;
  mime_type: string | null;
  size_bytes: number | null;
  uploaded_at: string;
}
