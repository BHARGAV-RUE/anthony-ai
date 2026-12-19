import type { LogStatus, Task, UserProfile } from '@/types/nagmind';

export interface NotificationPayload {
  task: Task;
  step: number;
  profile: UserProfile;
}

export interface ChannelDispatchResult {
  channel: string;
  status: LogStatus;
  payload_summary: string;
  response_snippet: string;
}

export interface NotificationChannel {
  id: string;
  isGatewayConfigured(): boolean;
  send(payload: NotificationPayload): Promise<ChannelDispatchResult>;
}
