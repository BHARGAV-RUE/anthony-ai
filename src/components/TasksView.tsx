'use client';

import React, { useMemo, useState } from 'react';
import {
  BellRing,
  Calendar,
  Check,
  Clock,
  MessageSquare,
  Pencil,
  PhoneCall,
  Plus,
  Siren,
  Trash2,
  X,
} from 'lucide-react';
import {
  dateAndTimeToKolkataIso,
  formatAlarmLabel,
  formatCountdown,
  isoToDateAndTimeInputs,
} from '@/lib/nagEngine';
import type { ParsedTaskInput, Priority, Task, TaskStatus, UserProfile } from '@/types/nagmind';

interface TasksViewProps {
  tasks: Task[];
  profile: UserProfile;
  loading: boolean;
  onDone: (id: number) => Promise<void>;
  onSnooze: (id: number, minutes: number) => Promise<void>;
  onUpdateTask: (id: number, patch: Partial<ParsedTaskInput>) => Promise<void>;
  onTriggerAlert: (id: number) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onOpenQuickAdd: () => void;
}

type FilterTab = 'ACTIVE' | 'SNOOZED' | 'DONE' | 'ALL';

const STEP_LABELS: Record<number, string> = {
  0: 'Scheduled',
  1: 'WhatsApp sent',
  2: 'Voice call sent',
  3: 'Backup alarm sent',
};

const PRIORITY_LABELS: Record<Task['priority'], string> = {
  CRITICAL: 'Urgent',
  HIGH: 'High',
  MEDIUM: 'Medium',
  LOW: 'Low',
};

const PRIORITY_TEXT_STYLE: Record<Task['priority'], string> = {
  CRITICAL: 'text-rose-600 dark:text-rose-400 font-semibold',
  HIGH: 'text-orange-600 dark:text-orange-400 font-semibold',
  MEDIUM: 'text-amber-600 dark:text-amber-400 font-medium',
  LOW: 'text-slate-500 dark:text-slate-400 font-medium',
};

interface EditDraft {
  id: number;
  title: string;
  notes: string;
  date: string;
  time: string;
  repeat_interval_minutes: number;
  priority: Priority;
  escalation_enabled: boolean;
}

export const TasksView: React.FC<TasksViewProps> = ({
  tasks,
  profile,
  loading,
  onDone,
  onSnooze,
  onUpdateTask,
  onTriggerAlert,
  onDelete,
  onOpenQuickAdd,
}) => {
  const [filter, setFilter] = useState<FilterTab>('ACTIVE');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [editing, setEditing] = useState<EditDraft | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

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

  const openEditModal = (task: Task) => {
    const parts = isoToDateAndTimeInputs(task.due_time);
    setEditError(null);
    setEditing({
      id: task.id,
      title: task.title,
      notes: task.notes || '',
      date: parts.date,
      time: parts.time,
      repeat_interval_minutes: task.repeat_interval_minutes || 10,
      priority: task.priority,
      escalation_enabled: task.escalation_enabled,
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.title.trim()) {
      setEditError('Please enter a reminder title.');
      return;
    }
    if (!editing.date || !editing.time) {
      setEditError('Please select both a date and a time.');
      return;
    }
    setEditSaving(true);
    setEditError(null);
    try {
      await onUpdateTask(editing.id, {
        title: editing.title.trim(),
        notes: editing.notes.trim(),
        due_time: dateAndTimeToKolkataIso(editing.date, editing.time),
        repeat_interval_minutes: Math.max(1, Math.min(1440, editing.repeat_interval_minutes || 10)),
        priority: editing.priority,
        escalation_enabled: editing.escalation_enabled,
      });
      setEditing(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not update reminder.');
    } finally {
      setEditSaving(false);
    }
  };

  const now = new Date();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Your Reminders
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Anthony-ai keeps following up until you mark a reminder done.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenQuickAdd}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-500 active:scale-[0.98] transition whitespace-nowrap shrink-0 md:hidden"
          >
            <Plus className="w-4 h-4" />
            <span>New</span>
          </button>
        </div>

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
            Loading your reminders...
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-8 text-center space-y-4">
            <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
              No {filter === 'ALL' ? '' : `${filter.toLowerCase()} `}reminders yet
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Add a reminder by typing something simple like &ldquo;Call mom tomorrow at 6 PM&rdquo; and Anthony-ai will take care of the rest.
            </p>
            <button
              type="button"
              onClick={onOpenQuickAdd}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-500 transition whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add a Reminder</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3" data-testid="tasks-list">
            {filteredTasks.map((task) => {
              const alarmLabel = formatAlarmLabel(
                task.due_time,
                task.status,
                task.snoozed_until,
                now,
              );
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
                  <div className="flex items-start justify-between gap-2">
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
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-200">
                          <Clock className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                          <span>{alarmLabel}</span>
                        </span>
                        {task.status !== 'DONE' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                isOverdue
                                  ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                  : 'text-slate-600 dark:text-slate-300'
                              }
                            >
                              {countdown}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className={PRIORITY_TEXT_STYLE[task.priority]}>
                          {PRIORITY_LABELS[task.priority]}
                        </span>
                        {task.escalation_enabled && task.current_escalation_step > 0 && task.status !== 'DONE' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{STEP_LABELS[task.current_escalation_step]}</span>
                          </>
                        )}
                      </div>

                      {task.notes && (
                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed pt-0.5">
                          {task.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        aria-label={`Edit ${task.title}`}
                        disabled={isBusy}
                        onClick={() => openEditModal(task)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${task.title}`}
                        disabled={isBusy}
                        onClick={() => handleAction(task.id, () => onDelete(task.id))}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {task.escalation_enabled && task.status !== 'DONE' && (
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      {[
                        {
                          step: 1,
                          label: 'WhatsApp',
                          Icon: MessageSquare,
                        },
                        {
                          step: 2,
                          label: 'Voice Call',
                          Icon: PhoneCall,
                        },
                        {
                          step: 3,
                          label: 'Backup Alarm',
                          Icon: Siren,
                        },
                      ].map(({ step, label, Icon }) => {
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
                            <div className="flex items-center gap-1 sm:gap-1.5 font-semibold whitespace-nowrap truncate">
                              <Icon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                              <span className="truncate">{label}</span>
                            </div>
                            <div className="mt-0.5 text-[11px] opacity-80">
                              {active ? 'Active' : reached ? 'Sent' : `Step ${step}`}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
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
                          { label: '10m', mins: 10 },
                          { label: '30m', mins: 30 },
                          { label: '1h', mins: 60 },
                        ].map((opt) => (
                          <button
                            key={opt.mins}
                            type="button"
                            aria-label={`Snooze ${task.title} ${opt.label}`}
                            disabled={isBusy}
                            onClick={() => handleAction(task.id, () => onSnooze(task.id, opt.mins))}
                            className="min-h-[44px] px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-50 transition whitespace-nowrap"
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      aria-label={`Send reminder alert now for ${task.title}`}
                      disabled={isBusy}
                      onClick={() => handleAction(task.id, () => onTriggerAlert(task.id))}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-orange-500/40 text-orange-700 dark:text-orange-300 bg-orange-500/5 hover:bg-orange-500/15 text-xs font-semibold disabled:opacity-50 transition whitespace-nowrap shrink-0 w-full sm:w-auto sm:ml-auto"
                    >
                      <BellRing className="w-4 h-4" />
                      <span>Remind Now</span>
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
            How Anthony-ai Reminds You
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            When a reminder is due, we gently follow up across your chosen channels until you reply &ldquo;done&rdquo;.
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
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {profile.whatsapp_number || 'Add number in Settings'}
                </p>
              </div>
            </li>

            <li className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 text-slate-700 dark:text-slate-200">
                <PhoneCall className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  2. Telegram Voice Call
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {profile.telegram_enabled
                    ? profile.telegram_user || 'Add username in Settings'
                    : 'Paused'}
                </p>
              </div>
            </li>

            <li className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-orange-500/10 flex items-center justify-center shrink-0 text-orange-600 dark:text-orange-400">
                <Siren className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  3. Urgent Backup Alarm
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {profile.ntfy_enabled && profile.ntfy_topic ? 'Ready' : 'Optional backup'}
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
            <span>New Reminder</span>
          </button>
        </div>
      </aside>

      {/* Edit Reminder Modal */}
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-task-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
        >
          <form
            onSubmit={handleSaveEdit}
            data-testid="edit-task-modal"
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-5 sm:p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="edit-task-title"
                className="text-lg font-semibold text-slate-900 dark:text-slate-50"
              >
                Edit Reminder
              </h2>
              <button
                type="button"
                aria-label="Close edit dialog"
                onClick={() => setEditing(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label
                htmlFor="edit-title"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Reminder Title
              </label>
              <input
                id="edit-title"
                type="text"
                required
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div>
              <label
                htmlFor="edit-notes"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Notes (Optional)
              </label>
              <input
                id="edit-notes"
                type="text"
                value={editing.notes}
                onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="edit-date"
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  <Calendar className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                  <span>Date</span>
                </label>
                <input
                  id="edit-date"
                  type="date"
                  required
                  value={editing.date}
                  onChange={(e) => setEditing({ ...editing, date: e.target.value })}
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-time"
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  <Clock className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                  <span>Time</span>
                </label>
                <input
                  id="edit-time"
                  type="time"
                  required
                  value={editing.time}
                  onChange={(e) => setEditing({ ...editing, time: e.target.value })}
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="edit-repeat"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Repeat Every (min)
                </label>
                <input
                  id="edit-repeat"
                  type="number"
                  min={1}
                  max={1440}
                  value={editing.repeat_interval_minutes}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      repeat_interval_minutes: Math.max(1, Number(e.target.value) || 10),
                    })
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-priority"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Priority
                </label>
                <select
                  id="edit-priority"
                  value={editing.priority}
                  onChange={(e) =>
                    setEditing({ ...editing, priority: e.target.value as Priority })
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="CRITICAL">Urgent</option>
                </select>
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 pt-1 min-h-[44px] cursor-pointer">
              <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Keep reminding me until I reply Done
              </span>
              <input
                type="checkbox"
                checked={editing.escalation_enabled}
                onChange={(e) =>
                  setEditing({ ...editing, escalation_enabled: e.target.checked })
                }
                className="w-5 h-5 accent-orange-600 rounded"
              />
            </label>

            {editError && (
              <p
                role="alert"
                className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
              >
                {editError}
              </p>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="flex-1 min-h-[44px] rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-500 disabled:opacity-50 transition"
              >
                {editSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
