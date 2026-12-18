export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type TaskStatus = 'ACTIVE' | 'SNOOZED' | 'DONE';

export type LogStatus = 'SUCCESS' | 'FAILED' | 'MOCKED' | 'SKIPPED';

export type ChannelType =
  | 'WHATSAPP_META'
  | 'WHATSAPP_CALLMEBOT'
  | 'TELEGRAM_CALLMEBOT'
  | 'NTFY';

export type WhatsAppProviderMode = 'meta' | 'callmebot' | 'mock' | 'disabled';

export interface Task {
  id: number;
  title: string;
  notes: string;
  dueTime: string; // ISO timestamp
  repeatIntervalMinutes: number;
  priority: Priority;
  escalationEnabled: boolean;
  status: TaskStatus;
  currentEscalationStep: number; // 0 = not started, 1 = WhatsApp, 2 = Telegram Call, 3 = ntfy Alarm
  snoozedUntil: string | null;
  lastEscalatedAt: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface ParsedTaskInput {
  title: string;
  notes: string;
  dueTime: string;
  repeatIntervalMinutes: number;
  priority: Priority;
  escalationEnabled: boolean;
}

export interface EscalationLog {
  id: number;
  taskId: number | null;
  taskTitle: string;
  stepNumber: number;
  channel: string;
  status: LogStatus;
  payloadSummary: string;
  responseDetail: string;
  createdAt: string;
}

export interface RuntimeSettings {
  whatsappProvider: WhatsAppProviderMode;
  whatsappEnabled: boolean;
  telegramEnabled: boolean;
  ntfyEnabled: boolean;
  step1DelayMinutes: number; // Default 0
  step2DelayMinutes: number; // Default 10
  step3DelayMinutes: number; // Default 20
}

export type IntegrationHealth = 'CONNECTED' | 'MOCK_MODE' | 'DISABLED';

export interface IntegrationStatusCard {
  id: string;
  name: string;
  role: string;
  health: IntegrationHealth;
  envKeys: string[];
  detail: string;
  canToggle: boolean;
  enabled: boolean;
  testChannel?: string;
}

export interface AppSettingsResponse {
  settings: RuntimeSettings;
  integrations: IntegrationStatusCard[];
}
