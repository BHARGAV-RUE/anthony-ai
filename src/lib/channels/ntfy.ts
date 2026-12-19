import { normalizeNtfyTopic, parseChannelResponseSnippet } from '@/lib/nagEngine';
import type {
  ChannelDispatchResult,
  NotificationChannel,
  NotificationPayload,
} from './types';

export class NtfyChannel implements NotificationChannel {
  readonly id = 'ntfy';

  isGatewayConfigured(): boolean {
    return true;
  }

  async send({ task, step, profile }: NotificationPayload): Promise<ChannelDispatchResult> {
    const ownerLabel = profile.display_name || 'User';
    const body = `URGENT ALARM (Step ${step}): ${task.title}. Escalation active — MacroDroid Alarm Triggered.`;
    const baseUrl = ((process.env.NTFY_BASE_URL || '').trim() || 'https://ntfy.sh').replace(
      /\/+$/,
      '',
    );
    const topic = normalizeNtfyTopic(profile.ntfy_topic);

    if (!profile.ntfy_enabled) {
      return {
        channel: 'NTFY',
        status: 'SKIPPED',
        payload_summary: body,
        response_snippet: `ntfy.sh channel disabled for ${ownerLabel}.`,
      };
    }

    if (!topic) {
      return {
        channel: 'NTFY',
        status: 'MOCKED',
        payload_summary: `POST ${baseUrl}/NOT_SET [Priority: urgent] -> ${body}`,
        response_snippet: `Mock Mode: ${ownerLabel} has not set a private ntfy topic yet.`,
      };
    }

    const endpoint = `${baseUrl}/${encodeURIComponent(topic)}`;

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Title: `URGENT: ${task.title.slice(0, 60)}`,
          Priority: 'urgent',
          Tags: 'rotating_light,alarm_clock,anthony-ai',
          'X-Anthony-Keyword': 'URGENT',
        },
        body,
        signal: AbortSignal.timeout(12_000),
      });
      const rawText = await res.text();
      const detail = parseChannelResponseSnippet(rawText);
      return {
        channel: 'NTFY',
        status: res.ok ? 'SUCCESS' : 'FAILED',
        payload_summary: `POST ${endpoint} [Priority: urgent] -> ${body}`,
        response_snippet: `HTTP ${res.status}: ${detail}`,
      };
    } catch (err) {
      return {
        channel: 'NTFY',
        status: 'FAILED',
        payload_summary: `POST ${endpoint} -> ${body}`,
        response_snippet: err instanceof Error ? err.message : 'Network error',
      };
    }
  }
}
