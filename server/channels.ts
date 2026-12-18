import type {
  IntegrationStatusCard,
  LogStatus,
  RuntimeSettings,
  Task,
} from '../src/types/nagmind.ts';

export interface ChannelDispatchResult {
  channel: string;
  status: LogStatus;
  payloadSummary: string;
  responseDetail: string;
}

function buildMessage(task: Task, step: number): string {
  return `[NagMind Step ${step} | ${task.priority}] ${task.title}. Due: ${task.dueTime}. Reply "done" or "snooze 15".`;
}

export async function dispatchWhatsApp(
  task: Task,
  step: number,
  settings: RuntimeSettings,
): Promise<ChannelDispatchResult> {
  const message = buildMessage(task, step);

  if (!settings.whatsappEnabled || settings.whatsappProvider === 'disabled') {
    return {
      channel: 'WHATSAPP',
      status: 'SKIPPED',
      payloadSummary: message,
      responseDetail: 'WhatsApp channel is disabled in runtime settings.',
    };
  }

  const phone = (process.env.MY_PHONE_NUMBER || '').trim();

  if (settings.whatsappProvider === 'meta') {
    const token = (process.env.WHATSAPP_TOKEN || '').trim();
    const phoneId = (process.env.WHATSAPP_PHONE_ID || '').trim();
    if (!token || !phoneId || !phone) {
      return {
        channel: 'WHATSAPP_META',
        status: 'MOCKED',
        payloadSummary: `Meta Cloud API -> ${phone || '+91XXXXXXXXXX'}: ${message}`,
        responseDetail: 'Mock Mode: WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, or MY_PHONE_NUMBER is blank.',
      };
    }

    try {
      const res = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: phone.replace(/[^0-9]/g, ''),
          type: 'text',
          text: { body: message },
        }),
      });
      const bodyText = await res.text();
      return {
        channel: 'WHATSAPP_META',
        status: res.ok ? 'SUCCESS' : 'FAILED',
        payloadSummary: `Meta Cloud API -> ${phone}: ${message}`,
        responseDetail: `HTTP ${res.status}: ${bodyText.slice(0, 220)}`,
      };
    } catch (err) {
      return {
        channel: 'WHATSAPP_META',
        status: 'FAILED',
        payloadSummary: `Meta Cloud API -> ${phone}: ${message}`,
        responseDetail: err instanceof Error ? err.message : 'Network error',
      };
    }
  }

  if (settings.whatsappProvider === 'callmebot') {
    const apiKey = (process.env.CALLMEBOT_WA_API_KEY || '').trim();
    if (!apiKey || !phone) {
      return {
        channel: 'WHATSAPP_CALLMEBOT',
        status: 'MOCKED',
        payloadSummary: `CallMeBot WA -> ${phone || '+91XXXXXXXXXX'}: ${message}`,
        responseDetail: 'Mock Mode: CALLMEBOT_WA_API_KEY or MY_PHONE_NUMBER is blank.',
      };
    }

    try {
      const url = new URL('https://api.callmebot.com/whatsapp.php');
      url.searchParams.set('phone', phone);
      url.searchParams.set('text', message);
      url.searchParams.set('apikey', apiKey);
      const res = await fetch(url.toString());
      const bodyText = await res.text();
      return {
        channel: 'WHATSAPP_CALLMEBOT',
        status: res.ok ? 'SUCCESS' : 'FAILED',
        payloadSummary: `CallMeBot WA -> ${phone}: ${message}`,
        responseDetail: `HTTP ${res.status}: ${bodyText.slice(0, 220)}`,
      };
    } catch (err) {
      return {
        channel: 'WHATSAPP_CALLMEBOT',
        status: 'FAILED',
        payloadSummary: `CallMeBot WA -> ${phone}: ${message}`,
        responseDetail: err instanceof Error ? err.message : 'Network error',
      };
    }
  }

  return {
    channel: 'WHATSAPP_MOCK',
    status: 'MOCKED',
    payloadSummary: `WhatsApp Mock -> ${phone || '+91-USER'}: ${message}`,
    responseDetail: 'Mock Mode active (WHATSAPP_PROVIDER=mock).',
  };
}

export async function dispatchTelegramCall(
  task: Task,
  step: number,
  settings: RuntimeSettings,
): Promise<ChannelDispatchResult> {
  const ttsText = `Urgent NagMind reminder. Step ${step}. ${task.title}. Please mark done or snooze.`;
  if (!settings.telegramEnabled) {
    return {
      channel: 'TELEGRAM_CALLMEBOT',
      status: 'SKIPPED',
      payloadSummary: ttsText,
      responseDetail: 'Telegram VoIP Call channel is disabled in runtime settings.',
    };
  }

  const tgUser = (process.env.TELEGRAM_USER || '').trim();
  if (!tgUser) {
    return {
      channel: 'TELEGRAM_CALLMEBOT',
      status: 'MOCKED',
      payloadSummary: `http://api.callmebot.com/start.php?user=@telegram_user&text=${encodeURIComponent(ttsText)}`,
      responseDetail: 'Mock Mode: TELEGRAM_USER env var is blank.',
    };
  }

  try {
    const url = new URL('http://api.callmebot.com/start.php');
    url.searchParams.set('user', tgUser);
    url.searchParams.set('text', ttsText);
    url.searchParams.set('lang', 'en-US-Standard-C');
    url.searchParams.set('rpt', '2');
    const res = await fetch(url.toString());
    const bodyText = await res.text();
    return {
      channel: 'TELEGRAM_CALLMEBOT',
      status: res.ok ? 'SUCCESS' : 'FAILED',
      payloadSummary: `Telegram VoIP Call -> ${tgUser}: "${ttsText}"`,
      responseDetail: `HTTP ${res.status}: ${bodyText.slice(0, 220)}`,
    };
  } catch (err) {
    return {
      channel: 'TELEGRAM_CALLMEBOT',
      status: 'FAILED',
      payloadSummary: `Telegram VoIP Call -> ${tgUser}: "${ttsText}"`,
      responseDetail: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function dispatchNtfyAlarm(
  task: Task,
  step: number,
  settings: RuntimeSettings,
): Promise<ChannelDispatchResult> {
  const body = `URGENT ALARM (Step ${step}): ${task.title}. Escalation active — MacroDroid Alarm Triggered.`;
  if (!settings.ntfyEnabled) {
    return {
      channel: 'NTFY',
      status: 'SKIPPED',
      payloadSummary: body,
      responseDetail: 'ntfy.sh channel is disabled in runtime settings.',
    };
  }

  const topic = (process.env.NTFY_TOPIC || '').trim();
  const baseUrl = (process.env.NTFY_BASE_URL || 'https://ntfy.sh').replace(/\/$/, '');

  if (!topic) {
    return {
      channel: 'NTFY',
      status: 'MOCKED',
      payloadSummary: `POST ${baseUrl}/<NTFY_TOPIC> [Priority: urgent, Tags: rotating_light,alarm_clock] -> ${body}`,
      responseDetail: 'Mock Mode: NTFY_TOPIC env var is blank.',
    };
  }

  try {
    const res = await fetch(`${baseUrl}/${encodeURIComponent(topic)}`, {
      method: 'POST',
      headers: {
        Title: `NagMind URGENT: ${task.title.slice(0, 60)}`,
        Priority: 'urgent',
        Tags: 'rotating_light,alarm_clock,nagmind',
        'X-NagMind-Trigger': 'MACRODROID_ALARM',
      },
      body,
    });
    const text = await res.text();
    return {
      channel: 'NTFY',
      status: res.ok ? 'SUCCESS' : 'FAILED',
      payloadSummary: `POST ${baseUrl}/${topic} [Priority: urgent] -> ${body}`,
      responseDetail: `HTTP ${res.status}: ${text.slice(0, 220)}`,
    };
  } catch (err) {
    return {
      channel: 'NTFY',
      status: 'FAILED',
      payloadSummary: `POST ${baseUrl}/${topic} -> ${body}`,
      responseDetail: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export function buildIntegrationStatusCards(settings: RuntimeSettings): IntegrationStatusCard[] {
  const hasGemini = Boolean((process.env.GEMINI_API_KEY || '').trim());
  const hasSupabase = Boolean((process.env.SUPABASE_DB_URL || '').trim());
  const hasWaMeta = Boolean(
    (process.env.WHATSAPP_TOKEN || '').trim() &&
      (process.env.WHATSAPP_PHONE_ID || '').trim() &&
      (process.env.MY_PHONE_NUMBER || '').trim(),
  );
  const hasWaCallMeBot = Boolean(
    (process.env.CALLMEBOT_WA_API_KEY || '').trim() &&
      (process.env.MY_PHONE_NUMBER || '').trim(),
  );
  const hasTg = Boolean((process.env.TELEGRAM_USER || '').trim());
  const hasNtfy = Boolean((process.env.NTFY_TOPIC || '').trim());

  const waMetaHealth = !settings.whatsappEnabled
    ? 'DISABLED'
    : settings.whatsappProvider === 'meta' && hasWaMeta
      ? 'CONNECTED'
      : settings.whatsappProvider === 'disabled'
        ? 'DISABLED'
        : 'MOCK_MODE';

  const waCallMeBotHealth = !settings.whatsappEnabled
    ? 'DISABLED'
    : settings.whatsappProvider === 'callmebot' && hasWaCallMeBot
      ? 'CONNECTED'
      : settings.whatsappProvider === 'disabled'
        ? 'DISABLED'
        : 'MOCK_MODE';

  return [
    {
      id: 'gemini',
      name: 'Google Gemini AI',
      role: 'Natural-language task parser',
      health: hasGemini ? 'CONNECTED' : 'MOCK_MODE',
      envKeys: ['GEMINI_API_KEY'],
      detail: hasGemini
        ? 'Configured on server via GEMINI_API_KEY (gemini-4-hydrogen).'
        : 'Key blank — using deterministic Mock Mode parser.',
      canToggle: false,
      enabled: true,
    },
    {
      id: 'supabase',
      name: 'Supabase PostgreSQL',
      role: 'Session Pooler (port 5432) persistence',
      health: hasSupabase ? 'CONNECTED' : 'MOCK_MODE',
      envKeys: ['SUPABASE_DB_URL'],
      detail: hasSupabase
        ? 'SUPABASE_DB_URL configured (Spring Boot Session Pooler ready).'
        : 'SUPABASE_DB_URL blank — using local JSON/H2 fallback store.',
      canToggle: false,
      enabled: true,
    },
    {
      id: 'whatsapp_meta',
      name: 'WhatsApp Cloud API (Meta)',
      role: 'Step 1 alert + two-way reply webhook',
      health: waMetaHealth,
      envKeys: ['WHATSAPP_TOKEN', 'WHATSAPP_PHONE_ID', 'WHATSAPP_VERIFY_TOKEN', 'MY_PHONE_NUMBER'],
      detail:
        waMetaHealth === 'CONNECTED'
          ? 'Meta Graph API v20.0 live and selected.'
          : waMetaHealth === 'DISABLED'
            ? 'WhatsApp channel disabled in runtime toggles.'
            : 'Mock Mode — missing Meta credentials or provider set to ' + settings.whatsappProvider + '.',
      canToggle: true,
      enabled: settings.whatsappEnabled && settings.whatsappProvider === 'meta',
      testChannel: 'WHATSAPP_META',
    },
    {
      id: 'whatsapp_callmebot',
      name: 'WhatsApp (CallMeBot)',
      role: 'Step 1 zero-setup personal WhatsApp alert',
      health: waCallMeBotHealth,
      envKeys: ['CALLMEBOT_WA_API_KEY', 'MY_PHONE_NUMBER'],
      detail:
        waCallMeBotHealth === 'CONNECTED'
          ? 'CallMeBot WhatsApp API live and selected.'
          : waCallMeBotHealth === 'DISABLED'
            ? 'WhatsApp channel disabled in runtime toggles.'
            : 'Mock Mode — set CALLMEBOT_WA_API_KEY and select CallMeBot provider.',
      canToggle: true,
      enabled: settings.whatsappEnabled && settings.whatsappProvider === 'callmebot',
      testChannel: 'WHATSAPP_CALLMEBOT',
    },
    {
      id: 'telegram',
      name: 'Telegram VoIP (CallMeBot)',
      role: 'Step 2 ringing voice TTS call',
      health: !settings.telegramEnabled ? 'DISABLED' : hasTg ? 'CONNECTED' : 'MOCK_MODE',
      envKeys: ['TELEGRAM_USER'],
      detail: !settings.telegramEnabled
        ? 'Disabled by runtime toggle.'
        : hasTg
          ? 'Live VoIP call trigger configured for ' + process.env.TELEGRAM_USER + '.'
          : 'Mock Mode — TELEGRAM_USER blank.',
      canToggle: true,
      enabled: settings.telegramEnabled,
      testChannel: 'TELEGRAM_CALLMEBOT',
    },
    {
      id: 'ntfy',
      name: 'ntfy.sh + MacroDroid',
      role: 'Step 3 urgent Android full-screen alarm',
      health: !settings.ntfyEnabled ? 'DISABLED' : hasNtfy ? 'CONNECTED' : 'MOCK_MODE',
      envKeys: ['NTFY_TOPIC', 'NTFY_BASE_URL'],
      detail: !settings.ntfyEnabled
        ? 'Disabled by runtime toggle.'
        : hasNtfy
          ? `Publishing urgent push to topic "${process.env.NTFY_TOPIC}".`
          : 'Mock Mode — NTFY_TOPIC blank.',
      canToggle: true,
      enabled: settings.ntfyEnabled,
      testChannel: 'NTFY',
    },
  ];
}
