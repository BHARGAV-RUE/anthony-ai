import type { IntegrationStatusCard, UserProfile } from '@/types/nagmind';
import { isSupabaseConfigured } from '@/lib/db';
import {
  normalizeNtfyTopic,
  normalizePhoneForStorage,
  normalizeTelegramUser,
} from '@/lib/nagEngine';
import type { NotificationChannel } from './types';
import { WhatsAppMetaChannel } from './whatsapp-meta';
import { WhatsAppCallMeBotChannel } from './whatsapp-callmebot';
import { TelegramCallMeBotChannel } from './telegram-callmebot';
import { NtfyChannel } from './ntfy';

const whatsappMeta = new WhatsAppMetaChannel();
const whatsappCallMeBot = new WhatsAppCallMeBotChannel();
const telegramCallMeBot = new TelegramCallMeBotChannel();
const ntfy = new NtfyChannel();

const ALL_CHANNELS: Record<string, NotificationChannel> = {
  whatsapp_meta: whatsappMeta,
  whatsapp_callmebot: whatsappCallMeBot,
  telegram_callmebot: telegramCallMeBot,
  ntfy,
};

export function getChannelById(id: string): NotificationChannel | null {
  return ALL_CHANNELS[id.toLowerCase()] ?? null;
}

export function resolveChannelForStep(
  step: 1 | 2 | 3,
  profile: UserProfile,
): NotificationChannel {
  if (step === 1) {
    if (profile.whatsapp_provider === 'callmebot') return whatsappCallMeBot;
    return whatsappMeta;
  }
  if (step === 2) return telegramCallMeBot;
  return ntfy;
}

export function buildIntegrationCards(profile: UserProfile): IntegrationStatusCard[] {
  const hasGemini = Boolean((process.env.GEMINI_API_KEY || '').trim());
  const hasSupabase = isSupabaseConfigured();
  const hasMetaGateway = whatsappMeta.isGatewayConfigured();

  const normalizedPhone = normalizePhoneForStorage(profile.whatsapp_number);
  const normalizedTelegram = normalizeTelegramUser(profile.telegram_user);
  const normalizedTopic = normalizeNtfyTopic(profile.ntfy_topic);

  const hasPhone = Boolean(normalizedPhone);
  const hasCallMeBotKey = Boolean((profile.callmebot_wa_api_key || '').trim());
  const hasTelegram = Boolean(normalizedTelegram);
  const hasNtfyTopic = Boolean(normalizedTopic);

  const waPersonalHealth =
    !profile.whatsapp_enabled || profile.whatsapp_provider === 'disabled'
      ? 'DISABLED'
      : profile.whatsapp_provider === 'mock'
        ? 'MOCK_MODE'
        : !hasPhone || (profile.whatsapp_provider === 'callmebot' && !hasCallMeBotKey)
          ? 'NOT_SET'
          : profile.whatsapp_provider === 'meta' && !hasMetaGateway
            ? 'MOCK_MODE'
            : 'CONNECTED';

  const telegramHealth = !profile.telegram_enabled
    ? 'DISABLED'
    : hasTelegram
      ? 'CONNECTED'
      : 'NOT_SET';

  const ntfyHealth = !profile.ntfy_enabled
    ? 'DISABLED'
    : hasNtfyTopic
      ? 'CONNECTED'
      : 'NOT_SET';

  return [
    // Personal Channel Cards
    {
      id: 'personal_whatsapp',
      scope: 'personal',
      name: 'Personal WhatsApp (Step 1)',
      role:
        profile.whatsapp_provider === 'callmebot'
          ? 'CallMeBot personal WhatsApp delivery'
          : 'Meta Cloud API delivery + two-way replies',
      health: waPersonalHealth,
      envKeys:
        profile.whatsapp_provider === 'callmebot'
          ? ['whatsapp_number', 'callmebot_wa_api_key']
          : ['whatsapp_number'],
      detail:
        waPersonalHealth === 'CONNECTED'
          ? `Active for ${normalizedPhone} via ${profile.whatsapp_provider === 'callmebot' ? 'CallMeBot' : 'Meta Gateway'}.`
          : waPersonalHealth === 'DISABLED'
            ? 'Disabled in your personal profile.'
            : waPersonalHealth === 'NOT_SET'
              ? profile.whatsapp_provider === 'callmebot'
                ? 'Save your WhatsApp number and CallMeBot API key above.'
                : 'Save your personal WhatsApp number (+91...) above.'
              : profile.whatsapp_provider === 'mock'
                ? 'Profile provider set to Mock Mode.'
                : `Number saved (${normalizedPhone}), waiting on shared Meta Gateway keys.`,
      canToggle: true,
      enabled: profile.whatsapp_enabled && profile.whatsapp_provider !== 'disabled',
      testChannel:
        profile.whatsapp_provider === 'callmebot' ? 'whatsapp_callmebot' : 'whatsapp_meta',
      testLabel: 'Test WhatsApp',
    },
    {
      id: 'personal_telegram',
      scope: 'personal',
      name: 'Personal Telegram VoIP (Step 2)',
      role: 'Ringing CallMeBot TTS voice call',
      health: telegramHealth,
      envKeys: ['telegram_user'],
      detail:
        telegramHealth === 'CONNECTED'
          ? `Calls ${normalizedTelegram} at T+${profile.step2_delay_min}m via CallMeBot HTTPS.`
          : telegramHealth === 'DISABLED'
            ? 'Disabled in your personal profile.'
            : 'Enter your Telegram username (authorize @CallMeBot_txtbot first).',
      canToggle: true,
      enabled: profile.telegram_enabled,
      testChannel: 'telegram_callmebot',
      testLabel: 'Test Telegram Call',
    },
    {
      id: 'personal_ntfy',
      scope: 'personal',
      name: 'Personal ntfy.sh Alarm (Step 3)',
      role: 'Urgent push for Android MacroDroid full-screen alarm',
      health: ntfyHealth,
      envKeys: ['ntfy_topic'],
      detail:
        ntfyHealth === 'CONNECTED'
          ? `Publishes Priority: urgent to "${normalizedTopic}" at T+${profile.step3_delay_min}m.`
          : ntfyHealth === 'DISABLED'
            ? 'Disabled in your personal profile.'
            : 'Enter a private ntfy topic name above.',
      canToggle: true,
      enabled: profile.ntfy_enabled,
      testChannel: 'ntfy',
      testLabel: 'Test ntfy',
    },

    // Shared Server Gateway Cards
    {
      id: 'gemini',
      scope: 'server',
      name: 'Google Gemini AI',
      role: 'Shared natural-language task parser',
      health: hasGemini ? 'CONNECTED' : 'MOCK_MODE',
      envKeys: ['GEMINI_API_KEY'],
      detail: hasGemini
        ? 'Configured on server via GEMINI_API_KEY.'
        : 'Key missing — using deterministic Mock Mode parser.',
      canToggle: false,
      enabled: true,
    },
    {
      id: 'supabase',
      scope: 'server',
      name: 'Supabase Auth & DB',
      role: 'Multi-user logins, RLS isolation & persistence',
      health: hasSupabase ? 'CONNECTED' : 'MOCK_MODE',
      envKeys: [
        'SUPABASE_URL',
        'SUPABASE_SERVICE_ROLE_KEY',
        'NEXT_PUBLIC_SUPABASE_URL',
        'NEXT_PUBLIC_SUPABASE_ANON_KEY',
      ],
      detail: hasSupabase
        ? 'Connected to Supabase PostgreSQL + Auth.'
        : 'Env vars missing — running in multi-user Demo Fallback Mode.',
      canToggle: false,
      enabled: true,
    },
    {
      id: 'whatsapp_gateway',
      scope: 'server',
      name: 'Meta WhatsApp Gateway',
      role: 'Shared business sender & two-way reply webhook',
      health: hasMetaGateway ? 'CONNECTED' : 'MOCK_MODE',
      envKeys: ['WHATSAPP_TOKEN', 'WHATSAPP_PHONE_ID', 'WHATSAPP_VERIFY_TOKEN'],
      detail: hasMetaGateway
        ? 'Shared Meta Graph API v20.0 gateway active for all users.'
        : 'Shared gateway keys missing — Meta messages run in Mock Mode.',
      canToggle: false,
      enabled: hasMetaGateway,
    },
  ];
}
