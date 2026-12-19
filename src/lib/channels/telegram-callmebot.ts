import {
  buildTelegramCallUrl,
  normalizeTelegramUser,
  parseChannelResponseSnippet,
} from '@/lib/nagEngine';
import type {
  ChannelDispatchResult,
  NotificationChannel,
  NotificationPayload,
} from './types';

export class TelegramCallMeBotChannel implements NotificationChannel {
  readonly id = 'telegram_callmebot';

  isGatewayConfigured(): boolean {
    return true;
  }

  async send({ task, step, profile }: NotificationPayload): Promise<ChannelDispatchResult> {
    const ownerLabel = profile.display_name || 'User';
    const ttsText = `Urgent NagMind reminder for ${ownerLabel}. Step ${step}. ${task.title}. Please mark done or snooze.`;
    const normalizedUser = normalizeTelegramUser(profile.telegram_user);

    if (!profile.telegram_enabled) {
      return {
        channel: 'TELEGRAM_CALLMEBOT',
        status: 'SKIPPED',
        payload_summary: ttsText,
        response_snippet: `Telegram VoIP Call disabled for ${ownerLabel}.`,
      };
    }

    if (!normalizedUser) {
      return {
        channel: 'TELEGRAM_CALLMEBOT',
        status: 'MOCKED',
        payload_summary: `https://api.callmebot.com/start.php?user=@NOT_SET&text=${encodeURIComponent(ttsText)}`,
        response_snippet: `Mock Mode: ${ownerLabel} has not set a Telegram @username yet.`,
      };
    }

    const url = buildTelegramCallUrl(normalizedUser, ttsText);

    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
      const rawText = await res.text();
      const detail = parseChannelResponseSnippet(rawText);
      const bodyIndicatesError =
        /\b(not authorized|cannot find|user not found|error|invalid|blocked|failed)\b/i.test(
          detail,
        );
      return {
        channel: 'TELEGRAM_CALLMEBOT',
        status: res.ok && !bodyIndicatesError ? 'SUCCESS' : 'FAILED',
        payload_summary: `Telegram VoIP Call -> ${normalizedUser}: "${ttsText}"`,
        response_snippet: `HTTP ${res.status}: ${detail}`,
      };
    } catch (err) {
      return {
        channel: 'TELEGRAM_CALLMEBOT',
        status: 'FAILED',
        payload_summary: `Telegram VoIP Call -> ${normalizedUser}: "${ttsText}"`,
        response_snippet: err instanceof Error ? err.message : 'Network error',
      };
    }
  }
}
