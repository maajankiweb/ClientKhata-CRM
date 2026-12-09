export type Role = 'admin' | 'manager' | 'member' | 'viewer';

export interface User {
  id: number;
  organization_id?: number;
  organization_name?: string;
  name: string;
  email: string;
  phone?: string | null;
  role: Role;
  active?: number;
  created_at?: string;
}

export interface NotificationItem {
  id: number;
  organization_id: number;
  notification_key?: string | null;
  type: string;
  title: string;
  message: string;
  entity_type?: string | null;
  entity_id?: number | null;
  link?: string | null;
  is_read: number;
  read_at?: string | null;
  created_at: string;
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
  deal_value?: number;
  expected_close_date?: string | null;
  probability?: number;
  lost_reason?: string | null;
  custom_data?: string | Record<string, any>;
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
  custom_data?: string | Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface Deal {
  id: number;
  code: string;
  client_id: number;
  client_name?: string;
  business_name?: string | null;
  client_code?: string;
  whatsapp?: string | null;
  phone?: string | null;
  title: string;
  service: string | null;
  status_id: number;
  status_name?: string;
  is_closed?: number;
  deal_value: number;
  expected_close_date: string | null;
  probability: number;
  lost_reason: string | null;
  next_followup_date: string | null;
  assigned_to: number | null;
  assigned_name?: string | null;
  notes: string | null;
  custom_data?: string | Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface TaskItem {
  id: number;
  code: string;
  title: string;
  description: string | null;
  due_date: string | null;
  priority: 'High' | 'Medium' | 'Low';
  status: 'Todo' | 'In Progress' | 'Blocked' | 'Done';
  client_id: number | null;
  client_name?: string | null;
  client_code?: string | null;
  project_id: number | null;
  project_name?: string | null;
  project_code?: string | null;
  assigned_to: number | null;
  assigned_name?: string | null;
  completed_at: string | null;
  is_overdue?: number;
  custom_data?: string | Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface CalendarEvent {
  id: string;
  rawId: number;
  kind: 'followup' | 'meeting' | 'project' | 'task' | 'google';
  date: string;
  time: string;
  title: string;
  subtitle: string;
  status: string;
  priority?: string;
  client_id?: number | null;
  raw: any;
}

export type MetadataFieldType =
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
  type: MetadataFieldType;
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

export interface ServiceItem {
  id: number;
  code: string;
  name: string;
  description: string | null;
  default_price: number;
  tax_pct: number;
  category: string;
  is_active: number;
  created_at: string;
}

export interface InvoiceLineItem {
  id?: number;
  service_id?: number | null;
  name: string;
  description?: string | null;
  quantity: number;
  unit_price: number;
  tax_pct: number;
  line_total?: number;
}

export interface InvoiceRecord {
  id: number;
  number: string;
  doc_type: 'Quotation' | 'Invoice';
  client_id: number;
  client_name?: string;
  business_name?: string | null;
  whatsapp?: string | null;
  phone?: string | null;
  email?: string | null;
  project_id: number | null;
  project_name?: string | null;
  status: 'Draft' | 'Sent' | 'Accepted' | 'Paid' | 'Overdue';
  issue_date: string;
  due_date: string | null;
  subtotal: number;
  discount: number;
  tax_total: number;
  total: number;
  notes: string | null;
  message_text: string | null;
  payment_id: number | null;
  items: InvoiceLineItem[];
  created_at: string;
}

export interface SavedReport {
  id: number;
  name: string;
  entity: string;
  filters_json: string;
  chart_type: 'bar' | 'line' | 'pie';
  group_by: string;
  creator_name?: string;
  created_at: string;
}

export interface TicketRecord {
  id: number;
  code: string;
  client_id: number;
  client_name?: string;
  client_code?: string;
  business_name?: string | null;
  subject: string;
  description: string | null;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  status: 'Open' | 'In Progress' | 'Waiting on Client' | 'Resolved' | 'Closed';
  assigned_to: number | null;
  assigned_name?: string | null;
  resolved_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface EmailTemplate {
  id: number;
  name: string;
  category: string;
  subject: string;
  body: string;
  is_active: number;
  created_at: string;
}

export interface EmailLogRecord {
  id: number;
  client_id: number;
  client_name?: string;
  client_code?: string;
  template_id: number | null;
  template_name?: string | null;
  to_email: string;
  subject: string;
  body: string;
  status: 'sent' | 'failed';
  error_message?: string | null;
  sender_name?: string | null;
  created_at: string;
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
