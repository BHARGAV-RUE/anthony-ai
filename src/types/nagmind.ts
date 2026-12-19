export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type TaskStatus = 'ACTIVE' | 'SNOOZED' | 'DONE';

export type LogStatus = 'SUCCESS' | 'FAILED' | 'MOCKED' | 'SKIPPED';

export type WhatsAppProviderMode = 'meta' | 'callmebot' | 'mock' | 'disabled';

export interface AuthUser {
  id: string;
  email: string;
  display_name: string;
}

export interface Task {
  id: number;
  user_id: string | null;
  title: string;
  notes: string;
  due_time: string; // ISO-8601 timestamp (Asia/Kolkata default)
  repeat_interval_minutes: number;
  priority: Priority;
  escalation_enabled: boolean;
  status: TaskStatus;
  current_escalation_step: number; // 0 = pending, 1 = WhatsApp, 2 = Telegram VoIP, 3 = ntfy Alarm
  snoozed_until: string | null;
  last_escalated_at: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface ParsedTaskInput {
  title: string;
  notes: string;
  due_time: string;
  repeat_interval_minutes: number;
  priority: Priority;
  escalation_enabled: boolean;
}

export interface EscalationLog {
  id: number;
  user_id: string | null;
  task_id: number | null;
  task_title: string;
  step_number: number;
  channel: string;
  status: LogStatus;
  payload_summary: string;
  response_snippet: string;
  created_at: string;
}

export interface EscalationTimingSettings {
  step1_delay_min: number;
  step2_delay_min: number;
  step3_delay_min: number;
}

export interface UserProfile extends EscalationTimingSettings {
  user_id: string;
  display_name: string;
  whatsapp_number: string;
  whatsapp_provider: WhatsAppProviderMode;
  callmebot_wa_api_key: string | null;
  telegram_user: string | null;
  ntfy_topic: string | null;
  whatsapp_enabled: boolean;
  telegram_enabled: boolean;
  ntfy_enabled: boolean;
  updated_at?: string;
}

export type IntegrationHealth = 'CONNECTED' | 'NOT_SET' | 'MOCK_MODE' | 'DISABLED';

export interface IntegrationStatusCard {
  id: string;
  scope: 'personal' | 'server';
  name: string;
  role: string;
  health: IntegrationHealth;
  envKeys: string[];
  detail: string;
  canToggle: boolean;
  enabled: boolean;
  testChannel?: string;
  testLabel?: string;
}

export interface SettingsApiResponse {
  profile: UserProfile;
  integrations: IntegrationStatusCard[];
}
