export interface User {
  id: number;
  email: string;
  name: string;
  role: 'admin' | 'polestar';
  status: 'approved' | 'pending' | 'rejected' | 'disabled';
  request_note?: string | null;
  created_at: string;
}

export interface Mentee {
  id: number;
  name: string;
  polestar_id: number;
  is_active: boolean;
}

export interface Ticket {
  id: number;
  title: string;
  description?: string | null;
  target_week_start: string;
  target_month: string;
  due_date: string;
  created_at: string;
  completed: boolean;
  status: 'open' | 'overdue' | 'done';
  completed_count?: number | null;
  total_polestars?: number | null;
}

export interface AttendanceItem {
  mentee_id: number;
  mentee_name: string;
  present: boolean;
}

export interface SessionLog {
  id: number;
  polestar_id: number;
  polestar_name?: string | null;
  ticket_id?: number | null;
  ticket_title?: string | null;
  session_datetime: string;
  notes?: string | null;
  is_delayed: boolean;
  approval_status: 'approved' | 'pending_review' | 'rejected';
  submitted_at: string;
  attendance: AttendanceItem[];
}

export interface QueryItem {
  id: number;
  polestar_id?: number | null;
  polestar_name?: string | null;
  subject: string;
  message: string;
  response?: string | null;
  status: 'open' | 'resolved';
  created_at: string;
  resolved_at?: string | null;
}

export interface PolestarMonthlyStat {
  polestar_id: number;
  polestar_name: string;
  polestar_email: string;
  sessions_count: number;
  on_time_count: number;
  delayed_count: number;
  pending_approval_count: number;
  avg_attendance_pct: number;
  tickets_completed: number;
  tickets_total: number;
}

export interface AlertItem {
  polestar_id: number;
  polestar_name: string;
  polestar_email: string;
  alert_type: 'missing_session' | 'delayed_session' | 'pending_approval';
  message: string;
}

export interface MonthlyBroadcast {
  id: number;
  month: string;
  summary_payload: {
    polestars: PolestarMonthlyStat[];
  };
  published_at: string;
}

export interface EmailTemplateInfo {
  key: 'progress_update' | 'session_reminder' | 'lagging_warning';
  label: string;
  description: string;
  accent_start: string;
  accent_end: string;
}

export interface EmailLogItem {
  id: number;
  polestar_id: number;
  template_key: string;
  subject: string;
  custom_note?: string | null;
  recipient_email: string;
  status: 'sent' | 'failed';
  error_message?: string | null;
  sent_at: string;
}
