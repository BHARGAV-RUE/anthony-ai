'use client';

import React, { useMemo, useState } from 'react';
import {
  BellRing,
  Check,
  Clock,
  MessageSquare,
  PhoneCall,
  Plus,
  Siren,
  Trash2,
} from 'lucide-react';
import { formatCountdown } from '@/lib/nagEngine';
import type { Task, TaskStatus, UserProfile } from '@/types/nagmind';

interface TasksViewProps {
  tasks: Task[];
  profile: UserProfile;
  loading: boolean;
  onDone: (id: number) => Promise<void>;
  onSnooze: (id: number, minutes: number) => Promise<void>;
  onTriggerAlert: (id: number) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onOpenQuickAdd: () => void;
  onRunSchedulerTick: () => Promise<string | null>;
}

type FilterTab = 'ACTIVE' | 'SNOOZED' | 'DONE' | 'ALL';

const STEP_LABELS: Record<number, string> = {
  0: 'Waiting for due time',
  1: 'Step 1/3 · WhatsApp alert',
  2: 'Step 2/3 · Telegram VoIP call',
  3: 'Step 3/3 · ntfy Urgent Alarm',
};

const PRIORITY_TEXT_STYLE: Record<Task['priority'], string> = {
  CRITICAL: 'text-rose-600 dark:text-rose-400 font-semibold',
  HIGH: 'text-orange-600 dark:text-orange-400 font-semibold',
  MEDIUM: 'text-amber-600 dark:text-amber-400 font-medium',
  LOW: 'text-slate-500 dark:text-slate-400 font-medium',
};

export const TasksView: React.FC<TasksViewProps> = ({
  tasks,
  profile,
  loading,
  onDone,
  onSnooze,
  onTriggerAlert,
  onDelete,
  onOpenQuickAdd,
  onRunSchedulerTick,
}) => {
  const [filter, setFilter] = useState<FilterTab>('ACTIVE');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [tickBusy, setTickBusy] = useState(false);
  const [tickNotice, setTickNotice] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map: Record<TaskStatus | 'ALL', number> = {
      ACTIVE: 0,
      SNOOZED: 0,
      DONE: 0,
      ALL: tasks.length,
    };
    for (const t of tasks) map[t.status]++;
    return map;
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    if (filter === 'ALL') return tasks;
    return tasks.filter((t) => t.status === filter);
  }, [tasks, filter]);

  const handleAction = async (id: number, fn: () => Promise<void>) => {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  const handleTick = async () => {
    setTickBusy(true);
    setTickNotice(null);
    try {
      const msg = await onRunSchedulerTick();
      if (msg) setTickNotice(msg);
    } finally {
      setTickBusy(false);
    }
  };

  const now = new Date();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Active Reminders
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Persistent escalation driven by <code className="font-mono text-xs">/api/tick</code> until acknowledged.
            </p>
          </div>

          <button
            type="button"
            onClick={handleTick}
            disabled={tickBusy}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 disabled:opacity-50 transition whitespace-nowrap shrink-0"
          >
            <BellRing className="w-4 h-4 text-orange-600 dark:text-orange-400" />
            <span>{tickBusy ? 'Checking...' : 'Run Tick Now'}</span>
          </button>
        </div>

        {tickNotice && (
          <p role="status" className="text-xs font-mono text-slate-600 dark:text-slate-300">
            {tickNotice}
          </p>
        )}

        <div
          role="tablist"
          aria-label="Filter reminders by status"
          className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
        >
          {(
            [
              ['ACTIVE', `Active (${counts.ACTIVE})`],
              ['SNOOZED', `Snoozed (${counts.SNOOZED})`],
              ['DONE', `Done (${counts.DONE})`],
              ['ALL', `All (${counts.ALL})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              onClick={() => setFilter(key)}
              className={`flex-1 min-h-[40px] px-1.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition whitespace-nowrap ${
                filter === key
                  ? 'bg-white dark:bg-[#1C2536] text-slate-900 dark:text-slate-50 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Loading reminders...
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-8 text-center space-y-4">
            <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
              No reminders in {filter.toLowerCase()}
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Use Quick Add AI to turn casual phrases or voice notes into persistent multi-channel reminders.
            </p>
            <button
              type="button"
              onClick={onOpenQuickAdd}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-500 transition whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Task with AI</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3" data-testid="tasks-list">
            {filteredTasks.map((task) => {
              const countdown = formatCountdown(
                task.due_time,
                task.status,
                task.snoozed_until,
                now,
              );
              const isOverdue = countdown.startsWith('Overdue') && task.status === 'ACTIVE';
              const isBusy = busyId === task.id;

              return (
                <article
                  key={task.id}
                  data-testid={`task-card-${task.id}`}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-4 sm:p-5 space-y-4 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <h2
                        className={`text-base sm:text-lg font-semibold leading-snug ${
                          task.status === 'DONE'
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-slate-50'
                        }`}
                      >
                        {task.title}
                      </h2>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className={PRIORITY_TEXT_STYLE[task.priority]}>
                          {task.priority}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-mono ${
                            isOverdue
                              ? 'text-rose-600 dark:text-rose-400 font-semibold'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {countdown}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">
                          Every {task.repeat_interval_minutes}m
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {task.escalation_enabled
                            ? STEP_LABELS[task.current_escalation_step] || 'Escalation active'
                            : 'Single alert'}
                        </span>
                      </div>

                      {task.notes && (
                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed pt-0.5">
                          {task.notes}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      aria-label={`Delete ${task.title}`}
                      disabled={isBusy}
                      onClick={() => handleAction(task.id, () => onDelete(task.id))}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {task.escalation_enabled && task.status !== 'DONE' && (
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      {[
                        {
                          step: 1,
                          label: 'WhatsApp',
                          sub: `T+${profile.step1_delay_min}m`,
                          Icon: MessageSquare,
                        },
                        {
                          step: 2,
                          label: 'Telegram',
                          sub: `T+${profile.step2_delay_min}m`,
                          Icon: PhoneCall,
                        },
                        {
                          step: 3,
                          label: 'ntfy.sh',
                          sub: `T+${profile.step3_delay_min}m`,
                          Icon: Siren,
                        },
                      ].map(({ step, label, sub, Icon }) => {
                        const reached = task.current_escalation_step >= step;
                        const active = task.current_escalation_step === step;
                        return (
                          <div
                            key={step}
                            className={`rounded-xl px-2 sm:px-2.5 py-2 border text-[11px] sm:text-xs transition ${
                              active
                                ? 'border-orange-500/60 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                                : reached
                                  ? 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                                  : 'border-slate-200/80 dark:border-slate-800 text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            <div className="flex items-center gap-1 sm:gap-1.5 font-semibold whitespace-nowrap">
                              <Icon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                              <span>{label}</span>
                            </div>
                            <div className="mt-0.5 font-mono text-[11px] opacity-80">
                              {active ? 'Active' : reached ? 'Sent' : sub}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                    {task.status !== 'DONE' && (
                      <button
                        type="button"
                        aria-label={`Mark ${task.title} done`}
                        disabled={isBusy}
                        onClick={() => handleAction(task.id, () => onDone(task.id))}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 active:scale-[0.98] disabled:opacity-50 transition whitespace-nowrap shrink-0"
                      >
                        <Check className="w-4 h-4" />
                        <span>Done</span>
                      </button>
                    )}

                    {task.status !== 'DONE' && (
                      <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 overflow-hidden">
                        <span className="pl-3 pr-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Snooze</span>
                        </span>
                        {[
                          { label: '+10m', mins: 10 },
                          { label: '+30m', mins: 30 },
                          { label: '+1h', mins: 60 },
                        ].map((opt) => (
                          <button
                            key={opt.mins}
                            type="button"
                            aria-label={`Snooze ${task.title} ${opt.label}`}
                            disabled={isBusy}
                            onClick={() => handleAction(task.id, () => onSnooze(task.id, opt.mins))}
                            className="min-h-[44px] px-2.5 text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-50 transition whitespace-nowrap"
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      aria-label={`Trigger test alert for ${task.title}`}
                      disabled={isBusy}
                      onClick={() => handleAction(task.id, () => onTriggerAlert(task.id))}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-orange-500/40 text-orange-700 dark:text-orange-300 bg-orange-500/5 hover:bg-orange-500/15 text-xs font-semibold disabled:opacity-50 transition whitespace-nowrap shrink-0 w-full sm:w-auto sm:ml-auto"
                    >
                      <BellRing className="w-4 h-4" />
                      <span>Test Alert</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <aside className="lg:col-span-4 space-y-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Escalation Protocol
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Triggered by <code className="font-mono">cron-job.org</code> hitting <code className="font-mono">/api/tick</code> every minute until acknowledged.
          </p>

          <ol className="space-y-3 pt-1">
            <li className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 text-slate-700 dark:text-slate-200">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  1. WhatsApp Message
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                  T+{profile.step1_delay_min}m · {profile.whatsapp_number || 'Not set'}
                </p>
              </div>
            </li>

            <li className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 text-slate-700 dark:text-slate-200">
                <PhoneCall className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  2. Telegram VoIP TTS Call
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                  T+{profile.step2_delay_min}m · {profile.telegram_enabled ? profile.telegram_user || 'Not set' : 'Disabled'}
                </p>
              </div>
            </li>

            <li className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-orange-500/10 flex items-center justify-center shrink-0 text-orange-600 dark:text-orange-400">
                <Siren className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  3. ntfy.sh + MacroDroid Alarm
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                  T+{profile.step3_delay_min}m · {profile.ntfy_enabled ? profile.ntfy_topic || 'Not set' : 'Disabled'}
                </p>
              </div>
            </li>
          </ol>

          <button
            type="button"
            onClick={onOpenQuickAdd}
            className="w-full min-h-[44px] rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-500 active:scale-[0.98] transition flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>New AI Reminder</span>
          </button>
        </div>
      </aside>
    </div>
  );
};
