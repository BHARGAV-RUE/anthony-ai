import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTelegramCallUrl,
  dateAndTimeToKolkataIso,
  evaluateEscalationStep,
  formatAlarmLabel,
  formatCountdown,
  isoToDateAndTimeInputs,
  normalizeNtfyTopic,
  normalizePhone,
  normalizePhoneForStorage,
  normalizeTelegramUser,
  parseChannelResponseSnippet,
  parseReplyCommand,
  parseTaskFallback,
  phonesMatch,
} from './nagEngine';
import type { Task, UserProfile } from '../types/nagmind';

const defaultProfile: UserProfile = {
  user_id: 'user-1',
  display_name: 'Bhargav',
  whatsapp_number: '+91 9876543210',
  whatsapp_provider: 'meta',
  callmebot_wa_api_key: null,
  telegram_user: '@bhargav',
  ntfy_topic: 'anthony-bhargav',
  whatsapp_enabled: true,
  telegram_enabled: true,
  ntfy_enabled: true,
  step1_delay_min: 0,
  step2_delay_min: 10,
  step3_delay_min: 20,
};

test('parseTaskFallback extracts repeat interval, priority, escalation, and title', () => {
  const now = new Date('2026-12-18T06:00:00.000Z');
  const parsed = parseTaskFallback(
    'Nag me every 10 minutes after 6 PM to submit my assignment until I reply done',
    now,
  );
  assert.equal(parsed.repeat_interval_minutes, 10);
  assert.equal(parsed.priority, 'HIGH');
  assert.equal(parsed.escalation_enabled, true);
  assert.match(parsed.title.toLowerCase(), /submit my assignment/);
  assert.ok(parsed.due_time.endsWith('+05:30'));
});

test('evaluateEscalationStep progresses from Step 1 -> Step 2 -> Step 3 over delays', () => {
  const baseTask: Task = {
    id: 1,
    user_id: 'user-1',
    title: 'Submit assignment',
    notes: '',
    due_time: '2026-12-18T12:30:00.000Z',
    repeat_interval_minutes: 10,
    priority: 'HIGH',
    escalation_enabled: true,
    status: 'ACTIVE',
    current_escalation_step: 0,
    snoozed_until: null,
    last_escalated_at: null,
    created_at: '2026-12-18T10:00:00.000Z',
    completed_at: null,
  };

  assert.equal(
    evaluateEscalationStep(baseTask, new Date('2026-12-18T12:29:00.000Z'), defaultProfile),
    null,
  );

  const step1 = evaluateEscalationStep(
    baseTask,
    new Date('2026-12-18T12:30:00.000Z'),
    defaultProfile,
  );
  assert.equal(step1?.nextStep, 1);
  assert.equal(step1?.channelKind, 'WHATSAPP');

  const taskAfterStep1: Task = {
    ...baseTask,
    current_escalation_step: 1,
    last_escalated_at: '2026-12-18T12:30:00.000Z',
  };
  const step2 = evaluateEscalationStep(
    taskAfterStep1,
    new Date('2026-12-18T12:40:00.000Z'),
    defaultProfile,
  );
  assert.equal(step2?.nextStep, 2);
  assert.equal(step2?.channelKind, 'TELEGRAM');

  const taskAfterStep2: Task = {
    ...baseTask,
    current_escalation_step: 2,
    last_escalated_at: '2026-12-18T12:40:00.000Z',
  };
  const step3 = evaluateEscalationStep(
    taskAfterStep2,
    new Date('2026-12-18T12:50:00.000Z'),
    defaultProfile,
  );
  assert.equal(step3?.nextStep, 3);
  assert.equal(step3?.channelKind, 'NTFY');

  assert.equal(
    evaluateEscalationStep(
      { ...baseTask, status: 'DONE' },
      new Date('2026-12-18T13:00:00.000Z'),
      defaultProfile,
    ),
    null,
  );
});

test('parseReplyCommand handles done, ok, stop, and snooze commands', () => {
  assert.deepEqual(parseReplyCommand('done'), { action: 'DONE', taskId: undefined });
  assert.deepEqual(parseReplyCommand('stop'), { action: 'DONE', taskId: undefined });
  assert.deepEqual(parseReplyCommand('ok'), { action: 'DONE', taskId: undefined });
  assert.deepEqual(parseReplyCommand('snooze 15'), {
    action: 'SNOOZE',
    minutes: 15,
    taskId: undefined,
  });
  assert.deepEqual(parseReplyCommand('snooze 1h 7'), {
    action: 'SNOOZE',
    minutes: 60,
    taskId: 7,
  });
  assert.deepEqual(parseReplyCommand('hello there'), { action: 'UNKNOWN' });
});

test('formatCountdown formats upcoming, overdue, and snoozed states', () => {
  const now = new Date('2026-12-18T12:00:00.000Z');
  assert.equal(
    formatCountdown('2026-12-18T12:15:00.000Z', 'ACTIVE', null, now),
    'in 15m',
  );
  assert.equal(
    formatCountdown('2026-12-18T11:50:00.000Z', 'ACTIVE', null, now),
    'Overdue 10m',
  );
  assert.equal(
    formatCountdown('2026-12-18T11:50:00.000Z', 'SNOOZED', '2026-12-18T12:30:00.000Z', now),
    'Snoozed in 30m',
  );
});

test('normalizePhone, normalizePhoneForStorage, and phonesMatch handle WhatsApp formats', () => {
  assert.equal(normalizePhone('+91 98765-43210'), '919876543210');
  assert.equal(normalizePhone('0091 (98765) 43210'), '919876543210');
  assert.equal(normalizePhoneForStorage('+91 98765-43210'), '+919876543210');
  assert.equal(normalizePhoneForStorage('91 98765-43210'), '919876543210');
  assert.equal(phonesMatch('+91 98765 43210', '919876543210'), true);
  assert.equal(phonesMatch('0091-98765-43210', '+919876543210'), true);
  assert.equal(phonesMatch('9876543210', '+919876543210'), true);
  assert.equal(phonesMatch('+919876543210', '+919999988888'), false);
  assert.equal(phonesMatch('', '919876543210'), false);
});

test('normalizeTelegramUser and buildTelegramCallUrl enforce single leading @ and https format', () => {
  assert.equal(normalizeTelegramUser('sample_user'), '@sample_user');
  assert.equal(normalizeTelegramUser('@sample_user'), '@sample_user');
  assert.equal(normalizeTelegramUser('  @@sample_user  '), '@sample_user');
  assert.equal(normalizeTelegramUser('   '), '');
  assert.equal(
    buildTelegramCallUrl('sample_user', 'Submit lab report'),
    'https://api.callmebot.com/start.php?user=@sample_user&text=Submit%20lab%20report',
  );
  assert.equal(
    buildTelegramCallUrl('@@sample_user', 'Submit lab report'),
    'https://api.callmebot.com/start.php?user=@sample_user&text=Submit%20lab%20report',
  );
});

test('normalizeNtfyTopic trims slashes and whitespace', () => {
  assert.equal(normalizeNtfyTopic('  /my-private-topic/ '), 'my-private-topic');
  assert.equal(normalizeNtfyTopic('   '), '');
});

test('parseChannelResponseSnippet extracts clean messages from Meta, ntfy, and CallMeBot', () => {
  assert.equal(
    parseChannelResponseSnippet(
      JSON.stringify({ error: { message: 'Invalid OAuth access token.', code: 190 } }),
    ),
    'Invalid OAuth access token. (code 190)',
  );
  assert.equal(
    parseChannelResponseSnippet(JSON.stringify({ messages: [{ id: 'wamid.12345' }] })),
    'Message accepted by Meta (id: wamid.12345)',
  );
  assert.equal(
    parseChannelResponseSnippet(JSON.stringify({ id: 'abc123', message: 'URGENT ALARM' })),
    'Published (id: abc123) — URGENT ALARM',
  );
  assert.equal(
    parseChannelResponseSnippet('<p><b>Success!</b> Calling&nbsp;user now.</p>'),
    'Success! Calling user now.',
  );
});

test('isoToDateAndTimeInputs and dateAndTimeToKolkataIso round-trip in Asia/Kolkata', () => {
  // 2026-12-18T12:30:00Z is 18:00 IST (+05:30)
  assert.deepEqual(isoToDateAndTimeInputs('2026-12-18T12:30:00.000Z'), {
    date: '2026-12-18',
    time: '18:00',
  });
  assert.equal(
    dateAndTimeToKolkataIso('2026-12-18', '18:00'),
    '2026-12-18T18:00:00+05:30',
  );
  assert.deepEqual(isoToDateAndTimeInputs('2026-12-18T18:00:00+05:30'), {
    date: '2026-12-18',
    time: '18:00',
  });
});

test('formatAlarmLabel displays Today, Tomorrow, weekday, Snoozed, and Completed labels', () => {
  const now = new Date('2026-12-18T10:00:00+05:30');
  assert.equal(
    formatAlarmLabel('2026-12-18T18:00:00+05:30', 'ACTIVE', null, now),
    'Today · 6:00 PM',
  );
  assert.equal(
    formatAlarmLabel('2026-12-19T09:30:00+05:30', 'ACTIVE', null, now),
    'Tomorrow · 9:30 AM',
  );
  assert.equal(
    formatAlarmLabel('2026-12-21T07:15:00+05:30', 'ACTIVE', null, now),
    'Mon, Dec 21 · 7:15 AM',
  );
  assert.equal(
    formatAlarmLabel('2026-12-18T18:00:00+05:30', 'SNOOZED', '2026-12-18T18:30:00+05:30', now),
    'Snoozed · Today, 6:30 PM',
  );
  assert.equal(
    formatAlarmLabel('2026-12-18T18:00:00+05:30', 'DONE', null, now),
    'Completed',
  );
});


