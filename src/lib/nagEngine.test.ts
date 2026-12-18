import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateEscalationStep,
  formatCountdown,
  parseReplyCommand,
  parseTaskFallback,
} from './nagEngine';
import type { RuntimeSettings, Task } from '../types/nagmind';

const defaultSettings: RuntimeSettings = {
  whatsappProvider: 'mock',
  whatsappEnabled: true,
  telegramEnabled: true,
  ntfyEnabled: true,
  step1DelayMinutes: 0,
  step2DelayMinutes: 10,
  step3DelayMinutes: 20,
};

test('parseTaskFallback extracts repeat interval, priority, escalation, and title', () => {
  const now = new Date('2026-12-18T06:00:00.000Z'); // 11:30 AM IST
  const parsed = parseTaskFallback(
    'Nag me every 10 minutes after 6 PM to submit my assignment until I reply done',
    now,
  );
  assert.equal(parsed.repeatIntervalMinutes, 10);
  assert.equal(parsed.priority, 'HIGH');
  assert.equal(parsed.escalationEnabled, true);
  assert.match(parsed.title.toLowerCase(), /submit my assignment/);
  assert.ok(parsed.dueTime.endsWith('+05:30'));
});

test('evaluateEscalationStep progresses from Step 1 -> Step 2 -> Step 3 over delays', () => {
  const baseTask: Task = {
    id: 1,
    title: 'Submit assignment',
    notes: '',
    dueTime: '2026-12-18T12:30:00.000Z',
    repeatIntervalMinutes: 10,
    priority: 'HIGH',
    escalationEnabled: true,
    status: 'ACTIVE',
    currentEscalationStep: 0,
    snoozedUntil: null,
    lastEscalatedAt: null,
    createdAt: '2026-12-18T10:00:00.000Z',
    completedAt: null,
  };

  // Before due time
  assert.equal(
    evaluateEscalationStep(baseTask, new Date('2026-12-18T12:29:00.000Z'), defaultSettings),
    null,
  );

  // T = 0 min -> Step 1 WhatsApp
  const step1 = evaluateEscalationStep(
    baseTask,
    new Date('2026-12-18T12:30:00.000Z'),
    defaultSettings,
  );
  assert.equal(step1?.nextStep, 1);
  assert.equal(step1?.channelKind, 'WHATSAPP');

  // T + 10 min -> Step 2 Telegram Call (even if Step 1 fired at T=0)
  const taskAfterStep1: Task = {
    ...baseTask,
    currentEscalationStep: 1,
    lastEscalatedAt: '2026-12-18T12:30:00.000Z',
  };
  const step2 = evaluateEscalationStep(
    taskAfterStep1,
    new Date('2026-12-18T12:40:00.000Z'),
    defaultSettings,
  );
  assert.equal(step2?.nextStep, 2);
  assert.equal(step2?.channelKind, 'TELEGRAM');

  // T + 20 min -> Step 3 ntfy.sh Alarm
  const taskAfterStep2: Task = {
    ...baseTask,
    currentEscalationStep: 2,
    lastEscalatedAt: '2026-12-18T12:40:00.000Z',
  };
  const step3 = evaluateEscalationStep(
    taskAfterStep2,
    new Date('2026-12-18T12:50:00.000Z'),
    defaultSettings,
  );
  assert.equal(step3?.nextStep, 3);
  assert.equal(step3?.channelKind, 'NTFY');

  // DONE task never escalates
  assert.equal(
    evaluateEscalationStep(
      { ...baseTask, status: 'DONE' },
      new Date('2026-12-18T13:00:00.000Z'),
      defaultSettings,
    ),
    null,
  );
});

test('parseReplyCommand handles done and snooze commands', () => {
  assert.deepEqual(parseReplyCommand('done'), { action: 'DONE', taskId: undefined });
  assert.deepEqual(parseReplyCommand('done 4'), { action: 'DONE', taskId: 4 });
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
