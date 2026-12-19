import { normalizePhone, parseChannelResponseSnippet } from '@/lib/nagEngine';
import type {
  ChannelDispatchResult,
  NotificationChannel,
  NotificationPayload,
} from './types';

export class WhatsAppCallMeBotChannel implements NotificationChannel {
  readonly id = 'whatsapp_callmebot';

  isGatewayConfigured(): boolean {
    return true;
  }

  async send({ task, step, profile }: NotificationPayload): Promise<ChannelDispatchResult> {
    const ownerLabel = profile.display_name || 'User';
    const message = `[NagMind Step ${step} | ${task.priority}] ${task.title}. Due: ${task.due_time}.`;
    const phone = (profile.whatsapp_number || '').trim();
    const normalizedDigits = normalizePhone(phone);
    const apiKey = (profile.callmebot_wa_api_key || '').trim();

    if (!profile.whatsapp_enabled || profile.whatsapp_provider === 'disabled') {
      return {
        channel: 'WHATSAPP_CALLMEBOT',
        status: 'SKIPPED',
        payload_summary: message,
        response_snippet: `WhatsApp channel disabled for ${ownerLabel}.`,
      };
    }

    if (!normalizedDigits || !apiKey) {
      return {
        channel: 'WHATSAPP_CALLMEBOT',
        status: 'MOCKED',
        payload_summary: `CallMeBot WA -> ${phone || 'NOT_SET'}: ${message}`,
        response_snippet: `Mock Mode: ${ownerLabel} has not configured personal WhatsApp number or CallMeBot API key.`,
      };
    }

    try {
      const url = new URL('https://api.callmebot.com/whatsapp.php');
      url.searchParams.set('phone', normalizedDigits);
      url.searchParams.set('text', message);
      url.searchParams.set('apikey', apiKey);
      const res = await fetch(url.toString(), { signal: AbortSignal.timeout(12_000) });
      const rawText = await res.text();
      const detail = parseChannelResponseSnippet(rawText);
      const bodyIndicatesError = /\b(apikey is invalid|error|not valid|failed)\b/i.test(detail);
      return {
        channel: 'WHATSAPP_CALLMEBOT',
        status: res.ok && !bodyIndicatesError ? 'SUCCESS' : 'FAILED',
        payload_summary: `CallMeBot WA -> +${normalizedDigits}: ${message}`,
        response_snippet: `HTTP ${res.status}: ${detail}`,
      };
    } catch (err) {
      return {
        channel: 'WHATSAPP_CALLMEBOT',
        status: 'FAILED',
        payload_summary: `CallMeBot WA -> +${normalizedDigits}: ${message}`,
        response_snippet: err instanceof Error ? err.message : 'Network error',
      };
    }
  }
}
