import { normalizePhone, parseChannelResponseSnippet } from '@/lib/nagEngine';
import type {
  ChannelDispatchResult,
  NotificationChannel,
  NotificationPayload,
} from './types';

export class WhatsAppMetaChannel implements NotificationChannel {
  readonly id = 'whatsapp_meta';

  isGatewayConfigured(): boolean {
    return Boolean(
      (process.env.WHATSAPP_TOKEN || '').trim() &&
        (process.env.WHATSAPP_PHONE_ID || '').trim(),
    );
  }

  async send({ task, step, profile }: NotificationPayload): Promise<ChannelDispatchResult> {
    const ownerLabel = profile.display_name ? `${profile.display_name}` : 'User';
    const message = `[NagMind Step ${step} | ${task.priority}] ${task.title}. Due: ${task.due_time}. Reply "done" or "snooze 15".`;
    const phone = (profile.whatsapp_number || '').trim();
    const normalizedDigits = normalizePhone(phone);

    if (!profile.whatsapp_enabled || profile.whatsapp_provider === 'disabled') {
      return {
        channel: 'WHATSAPP_META',
        status: 'SKIPPED',
        payload_summary: message,
        response_snippet: `WhatsApp channel disabled for ${ownerLabel}.`,
      };
    }

    if (profile.whatsapp_provider === 'mock') {
      return {
        channel: 'WHATSAPP_META',
        status: 'MOCKED',
        payload_summary: `Meta Cloud API -> ${phone || 'NOT_SET'}: ${message}`,
        response_snippet: 'Mock Mode selected in My Notification Profile.',
      };
    }

    if (!normalizedDigits) {
      return {
        channel: 'WHATSAPP_META',
        status: 'MOCKED',
        payload_summary: `Meta Cloud API -> (no WhatsApp number saved): ${message}`,
        response_snippet: `Mock Mode: ${ownerLabel} has not saved a personal WhatsApp number yet.`,
      };
    }

    if (!this.isGatewayConfigured()) {
      return {
        channel: 'WHATSAPP_META',
        status: 'MOCKED',
        payload_summary: `Meta Cloud API -> +${normalizedDigits}: ${message}`,
        response_snippet:
          'Mock Mode: Shared Meta WhatsApp Gateway (WHATSAPP_TOKEN / WHATSAPP_PHONE_ID) missing on server.',
      };
    }

    const token = process.env.WHATSAPP_TOKEN!.trim();
    const phoneId = process.env.WHATSAPP_PHONE_ID!.trim();

    try {
      const res = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: normalizedDigits,
            type: 'text',
            text: { body: message },
          }),
          signal: AbortSignal.timeout(12_000),
        },
      );
      const rawText = await res.text();
      const detail = parseChannelResponseSnippet(rawText);
      return {
        channel: 'WHATSAPP_META',
        status: res.ok ? 'SUCCESS' : 'FAILED',
        payload_summary: `Meta Cloud API -> +${normalizedDigits}: ${message}`,
        response_snippet: `HTTP ${res.status}: ${detail}`,
      };
    } catch (err) {
      return {
        channel: 'WHATSAPP_META',
        status: 'FAILED',
        payload_summary: `Meta Cloud API -> +${normalizedDigits}: ${message}`,
        response_snippet: err instanceof Error ? err.message : 'Network error',
      };
    }
  }
}
