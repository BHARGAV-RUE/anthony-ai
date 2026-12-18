import type { ParsedTaskInput, Priority, RuntimeSettings, Task } from '../types/nagmind';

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
 * (Mock Mode) or offline. Extracts title, cadence, priority, and Asia/Kolkata dueTime.
 */
export function parseTaskFallback(rawText: string, now: Date = new Date()): ParsedTaskInput {
  const text = rawText.trim();
  const lower = text.toLowerCase();

  // Repeat interval: "every 10 minutes", "every 5 min", "every hour"
  let repeatIntervalMinutes = 10;
  const minMatch = lower.match(/every\s+(\d+)\s*(?:min|minute|minutes|m)\b/);
  const hrMatch = lower.match(/every\s+(\d+)\s*(?:hr|hour|hours|h)\b/);
  if (minMatch) {
    repeatIntervalMinutes = Math.max(1, Math.min(1440, parseInt(minMatch[1], 10)));
  } else if (hrMatch) {
    repeatIntervalMinutes = Math.max(1, Math.min(1440, parseInt(hrMatch[1], 10) * 60));
  } else if (/\bevery\s+hour\b/.test(lower)) {
    repeatIntervalMinutes = 60;
  }

  // Priority extraction
  let priority: Priority = 'MEDIUM';
  if (/\b(critical|urgent|emergency|asap|immediately|alarm)\b/.test(lower)) {
    priority = 'CRITICAL';
  } else if (/\b(nag|high|important|deadline|submit|exam|bill|flight|medicine)\b/.test(lower)) {
    priority = 'HIGH';
  } else if (/\b(low|whenever|eventually|maybe)\b/.test(lower)) {
    priority = 'LOW';
  }

  // Escalation flag
  const escalationEnabled = !/\b(no nag|gentle|once only|no escalation)\b/.test(lower);

  // Due time parsing in Asia/Kolkata (+05:30)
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
      // If time already passed today in IST, schedule for tomorrow
      targetIst.setUTCDate(targetIst.getUTCDate() + 1);
    }
    dueDate.setTime(targetIst.getTime() - IST_OFFSET_MS);
  } else {
    // Default: 15 minutes from now
    dueDate.setTime(now.getTime() + 15 * 60_000);
  }

  // Clean up title by stripping leading trigger clauses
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
    dueTime: toKolkataIso(dueDate),
    repeatIntervalMinutes,
    priority,
    escalationEnabled,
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
 * Step 1: WhatsApp (T + step1DelayMinutes)
 * Step 2: Telegram VoIP Call (T + step2DelayMinutes)
 * Step 3: ntfy.sh Urgent Alarm (T + step3DelayMinutes, then repeats at repeatIntervalMinutes)
 */
export function evaluateEscalationStep(
  task: Task,
  now: Date,
  settings: RuntimeSettings,
): EscalationDecision | null {
  if (task.status === 'DONE') return null;

  const dueMs = new Date(task.dueTime).getTime();
  const nowMs = now.getTime();
  if (Number.isNaN(dueMs)) return null;

  // Check snooze expiry
  if (task.status === 'SNOOZED') {
    if (!task.snoozedUntil) return null;
    const snoozeMs = new Date(task.snoozedUntil).getTime();
    if (nowMs < snoozeMs) return null;
  }

  // Not yet due
  const effectiveStartMs =
    task.status === 'SNOOZED' && task.snoozedUntil
      ? new Date(task.snoozedUntil).getTime()
      : dueMs;

  if (nowMs < effectiveStartMs) return null;

  const minutesOverdue = (nowMs - effectiveStartMs) / 60_000;

  // Determine target step from elapsed time
  let targetStep: 1 | 2 | 3 = 1;
  if (task.escalationEnabled) {
    if (minutesOverdue >= settings.step3DelayMinutes) {
      targetStep = 3;
    } else if (minutesOverdue >= settings.step2DelayMinutes) {
      targetStep = 2;
    } else if (minutesOverdue >= settings.step1DelayMinutes) {
      targetStep = 1;
    } else {
      return null;
    }
  } else {
    targetStep = 1;
  }

  // Avoid firing twice inside repeatIntervalMinutes unless escalating to a higher step
  if (task.lastEscalatedAt) {
    const lastMs = new Date(task.lastEscalatedAt).getTime();
    const minsSinceLast = (nowMs - lastMs) / 60_000;
    const isSteppingUp = targetStep > task.currentEscalationStep;
    const repeatCadence = Math.max(1, task.repeatIntervalMinutes || 10);
    if (!isSteppingUp && minsSinceLast < repeatCadence) {
      return null;
    }
    if (!task.escalationEnabled && task.currentEscalationStep >= 1) {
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
      targetStep > task.currentEscalationStep
        ? `Escalated to Step ${targetStep}`
        : `Persistent nag repeat at Step ${targetStep}`,
  };
}

export type ReplyCommand =
  | { action: 'DONE'; taskId?: number }
  | { action: 'SNOOZE'; minutes: number; taskId?: number }
  | { action: 'UNKNOWN' };

/**
 * Parses incoming WhatsApp reply commands like "done", "done 12", "snooze 15", "snooze 1h".
 */
export function parseReplyCommand(raw: string): ReplyCommand {
  const clean = raw.trim().toLowerCase();
  if (!clean) return { action: 'UNKNOWN' };

  const doneMatch = clean.match(/^(?:done|complete|finished|ok|ack)(?:\s+#?(\d+))?$/);
  if (doneMatch) {
    return {
      action: 'DONE',
      taskId: doneMatch[1] ? parseInt(doneMatch[1], 10) : undefined,
    };
  }

  const snoozeMatch = clean.match(
    /^(?:snooze|later|wait)(?:\s+(\d+)\s*(m|min|mins|minutes|h|hr|hrs|hours)?)?(?:\s+#?(\d+))?$/,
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

/**
 * Formats relative countdown or overdue time for task cards.
 */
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
