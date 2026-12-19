import type {
  EscalationTimingSettings,
  ParsedTaskInput,
  Priority,
  Task,
} from '../types/nagmind';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Formats a Date into an ISO-8601 string with Asia/Kolkata (+05:30) offset.
 */
export function toKolkataIso(date: Date): string {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${ist.getUTCFullYear()}-${pad(ist.getUTCMonth() + 1)}-${pad(ist.getUTCDate())}` +
    `T${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())}:${pad(ist.getUTCSeconds())}+05:30`
  );
}

/**
 * Deterministic fallback natural-language parser used when GEMINI_API_KEY is unset
 * or offline. Extracts title, cadence, priority, and Asia/Kolkata due_time.
 */
export function parseTaskFallback(rawText: string, now: Date = new Date()): ParsedTaskInput {
  const text = rawText.trim();
  const lower = text.toLowerCase();

  let repeatInterval = 10;
  const minMatch = lower.match(/every\s+(\d+)\s*(?:min|minute|minutes|m)\b/);
  const hrMatch = lower.match(/every\s+(\d+)\s*(?:hr|hour|hours|h)\b/);
  if (minMatch) {
    repeatInterval = Math.max(1, Math.min(1440, parseInt(minMatch[1], 10)));
  } else if (hrMatch) {
    repeatInterval = Math.max(1, Math.min(1440, parseInt(hrMatch[1], 10) * 60));
  } else if (/\bevery\s+hour\b/.test(lower)) {
    repeatInterval = 60;
  }

  let priority: Priority = 'MEDIUM';
  if (/\b(critical|urgent|emergency|asap|immediately|alarm)\b/.test(lower)) {
    priority = 'CRITICAL';
  } else if (/\b(nag|high|important|deadline|submit|exam|bill|flight|medicine)\b/.test(lower)) {
    priority = 'HIGH';
  } else if (/\b(low|whenever|eventually|maybe)\b/.test(lower)) {
    priority = 'LOW';
  }

  const escalationEnabled = !/\b(no nag|gentle|once only|no escalation)\b/.test(lower);

  const dueDate = new Date(now.getTime());
  const inMinMatch = lower.match(/\bin\s+(\d+)\s*(?:min|minute|minutes|m)\b/);
  const inHrMatch = lower.match(/\bin\s+(\d+)\s*(?:hr|hour|hours|h)\b/);
  const timeMatch = lower.match(/\b(?:at|after|by|around)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/);

  if (inMinMatch) {
    dueDate.setTime(now.getTime() + parseInt(inMinMatch[1], 10) * 60_000);
  } else if (inHrMatch) {
    dueDate.setTime(now.getTime() + parseInt(inHrMatch[1], 10) * 3_600_000);
  } else if (timeMatch) {
    let hour = parseInt(timeMatch[1], 10);
    const minute = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
    const meridiem = timeMatch[3];
    if (meridiem === 'pm' && hour < 12) hour += 12;
    if (meridiem === 'am' && hour === 12) hour = 0;

    const istNow = new Date(now.getTime() + IST_OFFSET_MS);
    const targetIst = new Date(istNow.getTime());
    targetIst.setUTCHours(hour, minute, 0, 0);
    if (/\btomorrow\b/.test(lower)) {
      targetIst.setUTCDate(targetIst.getUTCDate() + 1);
    } else if (targetIst.getTime() <= istNow.getTime() && !/\btoday\b/.test(lower)) {
      targetIst.setUTCDate(targetIst.getUTCDate() + 1);
    }
    dueDate.setTime(targetIst.getTime() - IST_OFFSET_MS);
  } else {
    dueDate.setTime(now.getTime() + 15 * 60_000);
  }

  let title = text
    .replace(/^(nag me|remind me|alert me|ping me)\s*/i, '')
    .replace(/\bevery\s+\d+\s*(?:min|minute|minutes|m|hr|hour|hours|h)\b/gi, '')
    .replace(/\bevery\s+hour\b/gi, '')
    .replace(/\b(?:at|after|by|around)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\b/gi, '')
    .replace(/\bin\s+\d+\s*(?:min|minute|minutes|m|hr|hour|hours|h)\b/gi, '')
    .replace(/\buntil\s+i\s+(?:reply|say|mark)\s+\w+\b/gi, '')
    .replace(/\b(today|tomorrow)\b/gi, '')
    .replace(/^\s*(to|about|that)\s+/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!title) {
    title = text.slice(0, 80) || 'Untitled Reminder';
  } else {
    title = title.charAt(0).toUpperCase() + title.slice(1);
  }

  return {
    title,
    notes: text !== title ? `Parsed from: "${text}"` : '',
    due_time: toKolkataIso(dueDate),
    repeat_interval_minutes: repeatInterval,
    priority,
    escalation_enabled: escalationEnabled,
  };
}

export interface EscalationDecision {
  shouldEscalate: boolean;
  nextStep: 1 | 2 | 3;
  channelKind: 'WHATSAPP' | 'TELEGRAM' | 'NTFY';
  reason: string;
}

/**
 * Evaluates whether a task should trigger an escalation step at `now`.
 * Step 1: WhatsApp (T + step1_delay_min)
 * Step 2: Telegram VoIP Call (T + step2_delay_min)
 * Step 3: ntfy.sh Urgent Alarm (T + step3_delay_min, then repeats every repeat_interval_minutes)
 */
export function evaluateEscalationStep(
  task: Task,
  now: Date,
  settings: EscalationTimingSettings,
): EscalationDecision | null {
  if (task.status === 'DONE') return null;

  const dueMs = new Date(task.due_time).getTime();
  const nowMs = now.getTime();
  if (Number.isNaN(dueMs)) return null;

  if (task.status === 'SNOOZED') {
    if (!task.snoozed_until) return null;
    const snoozeMs = new Date(task.snoozed_until).getTime();
    if (nowMs < snoozeMs) return null;
  }

  const effectiveStartMs =
    task.status === 'SNOOZED' && task.snoozed_until
      ? new Date(task.snoozed_until).getTime()
      : dueMs;

  if (nowMs < effectiveStartMs) return null;

  const minutesOverdue = (nowMs - effectiveStartMs) / 60_000;

  let targetStep: 1 | 2 | 3 = 1;
  if (task.escalation_enabled) {
    if (minutesOverdue >= settings.step3_delay_min) {
      targetStep = 3;
    } else if (minutesOverdue >= settings.step2_delay_min) {
      targetStep = 2;
    } else if (minutesOverdue >= settings.step1_delay_min) {
      targetStep = 1;
    } else {
      return null;
    }
  } else {
    targetStep = 1;
  }

  if (task.last_escalated_at) {
    const lastMs = new Date(task.last_escalated_at).getTime();
    const minsSinceLast = (nowMs - lastMs) / 60_000;
    const isSteppingUp = targetStep > task.current_escalation_step;
    const repeatCadence = Math.max(1, task.repeat_interval_minutes || 10);
    if (!isSteppingUp && minsSinceLast < repeatCadence) {
      return null;
    }
    if (!task.escalation_enabled && task.current_escalation_step >= 1) {
      return null;
    }
  }

  const channelMap: Record<1 | 2 | 3, 'WHATSAPP' | 'TELEGRAM' | 'NTFY'> = {
    1: 'WHATSAPP',
    2: 'TELEGRAM',
    3: 'NTFY',
  };

  return {
    shouldEscalate: true,
    nextStep: targetStep,
    channelKind: channelMap[targetStep],
    reason:
      targetStep > task.current_escalation_step
        ? `Escalated to Step ${targetStep}`
        : `Persistent nag repeat at Step ${targetStep}`,
  };
}

export type ReplyCommand =
  | { action: 'DONE'; taskId?: number }
  | { action: 'SNOOZE'; minutes: number; taskId?: number }
  | { action: 'UNKNOWN' };

/**
 * Parses incoming WhatsApp reply commands: "done", "ok", "stop", "snooze 15", "snooze 1h".
 */
export function parseReplyCommand(raw: string): ReplyCommand {
  const clean = raw.trim().toLowerCase();
  if (!clean) return { action: 'UNKNOWN' };

  const doneMatch = clean.match(/^(?:done|complete|finished|ok|stop|ack)(?:\s+#?(\d+))?$/);
  if (doneMatch) {
    return {
      action: 'DONE',
      taskId: doneMatch[1] ? parseInt(doneMatch[1], 10) : undefined,
    };
  }
  if (/\b(done|stop)\b/.test(clean) && !/\bsnooze\b/.test(clean)) {
    return { action: 'DONE' };
  }

  const snoozeMatch = clean.match(
    /\b(?:snooze|later|wait)(?:\s+(\d+)\s*(m|min|mins|minutes|h|hr|hrs|hours)?)?(?:\s+#?(\d+))?\b/,
  );
  if (snoozeMatch) {
    const qty = snoozeMatch[1] ? parseInt(snoozeMatch[1], 10) : 10;
    const unit = snoozeMatch[2] || 'm';
    const minutes = unit.startsWith('h') ? qty * 60 : qty;
    return {
      action: 'SNOOZE',
      minutes: Math.max(1, Math.min(1440, minutes)),
      taskId: snoozeMatch[3] ? parseInt(snoozeMatch[3], 10) : undefined,
    };
  }

  return { action: 'UNKNOWN' };
}

export function formatCountdown(
  dueIso: string,
  status: Task['status'],
  snoozedUntil: string | null,
  now: Date = new Date(),
): string {
  if (status === 'DONE') return 'Completed';
  const targetIso = status === 'SNOOZED' && snoozedUntil ? snoozedUntil : dueIso;
  const targetMs = new Date(targetIso).getTime();
  if (Number.isNaN(targetMs)) return 'Scheduled';

  const diffMin = Math.round((targetMs - now.getTime()) / 60_000);
  const prefix = status === 'SNOOZED' ? 'Snoozed ' : '';

  if (diffMin === 0) return status === 'SNOOZED' ? 'Snooze ending' : 'Due now';
  if (diffMin > 0) {
    if (diffMin < 60) return `${prefix}in ${diffMin}m`;
    const h = Math.floor(diffMin / 60);
    const m = diffMin % 60;
    return m > 0 ? `${prefix}in ${h}h ${m}m` : `${prefix}in ${h}h`;
  }
  const overdue = Math.abs(diffMin);
  if (overdue < 60) return `Overdue ${overdue}m`;
  const h = Math.floor(overdue / 60);
  const m = overdue % 60;
  return m > 0 ? `Overdue ${h}h ${m}m` : `Overdue ${h}h`;
}

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Splits an ISO timestamp into HTML <input type="date"> (YYYY-MM-DD)
 * and <input type="time"> (HH:mm) values in Asia/Kolkata (+05:30).
 */
export function isoToDateAndTimeInputs(
  iso: string | null | undefined,
  fallbackDate: Date = new Date(Date.now() + 15 * 60_000),
): { date: string; time: string } {
  const parsedMs = iso ? Date.parse(iso) : Number.NaN;
  const targetMs = Number.isNaN(parsedMs) ? fallbackDate.getTime() : parsedMs;
  const ist = new Date(targetMs + IST_OFFSET_MS);
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${ist.getUTCFullYear()}-${pad(ist.getUTCMonth() + 1)}-${pad(ist.getUTCDate())}`,
    time: `${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())}`,
  };
}

/**
 * Combines HTML date (YYYY-MM-DD) and time (HH:mm) inputs into an ISO-8601
 * string with Asia/Kolkata (+05:30) offset suitable for tasks.due_time.
 */
export function dateAndTimeToKolkataIso(date: string, time: string): string {
  const dateMatch = date.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const timeMatch = time.trim().match(/^(\d{2}):(\d{2})/);
  if (!dateMatch || !timeMatch) {
    return toKolkataIso(new Date(Date.now() + 15 * 60_000));
  }
  const [, year, month, day] = dateMatch;
  const [, hour, minute] = timeMatch;
  return `${year}-${month}-${day}T${hour}:${minute}:00+05:30`;
}

/**
 * Formats a reminder timestamp like a phone alarm in Asia/Kolkata, e.g.:
 * "Today · 6:00 PM", "Tomorrow · 9:30 AM", "Mon, Dec 21 · 7:15 AM".
 */
export function formatAlarmLabel(
  dueIso: string,
  status?: Task['status'],
  snoozedUntil?: string | null,
  now: Date = new Date(),
): string {
  if (status === 'DONE') return 'Completed';
  const targetIso = status === 'SNOOZED' && snoozedUntil ? snoozedUntil : dueIso;
  const targetMs = Date.parse(targetIso);
  if (Number.isNaN(targetMs)) return 'Scheduled';

  const istTarget = new Date(targetMs + IST_OFFSET_MS);
  const istNow = new Date(now.getTime() + IST_OFFSET_MS);

  const dayKey = (d: Date) =>
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const diffDays = Math.round((dayKey(istTarget) - dayKey(istNow)) / 86_400_000);

  let dayLabel: string;
  if (diffDays === 0) {
    dayLabel = 'Today';
  } else if (diffDays === 1) {
    dayLabel = 'Tomorrow';
  } else if (diffDays === -1) {
    dayLabel = 'Yesterday';
  } else {
    const wd = WEEKDAY_NAMES[istTarget.getUTCDay()];
    const mo = MONTH_NAMES[istTarget.getUTCMonth()];
    dayLabel = `${wd}, ${mo} ${istTarget.getUTCDate()}`;
  }

  const h24 = istTarget.getUTCHours();
  const m = String(istTarget.getUTCMinutes()).padStart(2, '0');
  const meridiem = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const timeLabel = `${h12}:${m} ${meridiem}`;

  if (status === 'SNOOZED') {
    return `Snoozed · ${dayLabel}, ${timeLabel}`;
  }
  return `${dayLabel} · ${timeLabel}`;
}


/**
 * Strips spaces, "+", "-", parentheses, and leading "00" international prefix
 * so "+91 98765-43210" and "00919876543210" both normalize to "919876543210".
 */
export function normalizePhone(raw: string | null | undefined): string {
  const digits = (raw || '').replace(/\D/g, '');
  return digits.replace(/^00+/, '');
}

/**
 * Normalizes a WhatsApp number for saving in user_profiles: strips spaces,
 * hyphens, and parentheses while preserving a single leading "+" if provided.
 */
export function normalizePhoneForStorage(raw: string | null | undefined): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const hasPlus = trimmed.startsWith('+');
  const digits = normalizePhone(trimmed);
  if (!digits) return '';
  return hasPlus ? `+${digits}` : digits;
}

/**
 * Matches two phone numbers safely even if one omits "+", spaces, hyphens, or leading country code.
 */
export function phonesMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const na = normalizePhone(a);
  const nb = normalizePhone(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.length >= 10 && nb.length >= 10) {
    return na.slice(-10) === nb.slice(-10);
  }
  return false;
}

/**
 * Strips extra leading "@" characters and returns "@username" (or "" if blank),
 * so both "bhargav_k9" and "@bhargav_k9" normalize identically.
 */
export function normalizeTelegramUser(raw: string | null | undefined): string {
  const bare = (raw || '').trim().replace(/^@+/, '').trim();
  if (!bare) return '';
  return `@${bare}`;
}

/**
 * Builds the exact CallMeBot Telegram VoIP call URL:
 * https://api.callmebot.com/start.php?user=@<username>&text=<encoded_reminder_text>
 */
export function buildTelegramCallUrl(rawUser: string | null | undefined, text: string): string {
  const bare = (rawUser || '').trim().replace(/^@+/, '').trim();
  if (!bare) return '';
  return `https://api.callmebot.com/start.php?user=@${encodeURIComponent(bare)}&text=${encodeURIComponent(text)}`;
}

/**
 * Normalizes an ntfy topic name by trimming whitespace and stripping leading/trailing slashes.
 */
export function normalizeNtfyTopic(raw: string | null | undefined): string {
  return (raw || '').trim().replace(/^\/+|\/+$/g, '').trim();
}

/**
 * Extracts a clean, concise human-readable message from provider HTTP responses
 * (Meta Graph JSON, ntfy JSON, or CallMeBot HTML/plain text).
 */
export function parseChannelResponseSnippet(rawText: string, maxLen = 240): string {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return 'Empty response from provider.';

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const json = JSON.parse(trimmed) as {
        error?: string | { message?: string; code?: number };
        message?: string;
        id?: string;
        messages?: Array<{ id?: string }>;
      };
      if (json.error) {
        if (typeof json.error === 'string') return json.error.slice(0, maxLen);
        if (json.error.message) {
          const codeSuffix = json.error.code ? ` (code ${json.error.code})` : '';
          return `${json.error.message}${codeSuffix}`.slice(0, maxLen);
        }
      }
      if (Array.isArray(json.messages) && json.messages[0]?.id) {
        return `Message accepted by Meta (id: ${json.messages[0].id})`.slice(0, maxLen);
      }
      if (json.id && json.message) {
        return `Published (id: ${json.id}) — ${json.message}`.slice(0, maxLen);
      }
      if (json.id) {
        return `Accepted (id: ${json.id})`.slice(0, maxLen);
      }
    } catch {
      // Fall through to plain text stripping
    }
  }

  return trimmed
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

