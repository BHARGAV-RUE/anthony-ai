'use client';

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Clock,
  SkipForward,
  Trash2,
} from 'lucide-react';
import { formatAlarmLabel } from '@/lib/nagEngine';
import type { EscalationLog, LogStatus } from '@/types/nagmind';

interface LogsViewProps {
  logs: EscalationLog[];
  onClearLogs: () => Promise<void>;
}

const STATUS_META: Record<
  LogStatus,
  { label: string; color: string; Icon: React.FC<{ className?: string }> }
> = {
  SUCCESS: {
    label: 'Sent',
    color: 'text-emerald-600 dark:text-emerald-400',
    Icon: CheckCircle2,
  },
  MOCKED: {
    label: 'Preview',
    color: 'text-amber-600 dark:text-amber-400',
    Icon: Clock,
  },
  FAILED: {
    label: 'Failed',
    color: 'text-rose-600 dark:text-rose-400',
    Icon: AlertTriangle,
  },
  SKIPPED: {
    label: 'Paused',
    color: 'text-slate-500 dark:text-slate-400',
    Icon: SkipForward,
  },
};

function friendlyChannelName(channel: string): string {
  switch (channel) {
    case 'WHATSAPP_META':
    case 'WHATSAPP_CALLMEBOT':
      return 'WhatsApp message';
    case 'TELEGRAM_CALLMEBOT':
      return 'Telegram voice call';
    case 'NTFY':
      return 'Backup alarm';
    case 'USER_ACK':
      return 'Your update';
    default:
      return 'Reminder update';
  }
}

export const LogsView: React.FC<LogsViewProps> = ({ logs, onClearLogs }) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | LogStatus>('ALL');

  const filtered = useMemo(() => {
    if (statusFilter === 'ALL') return logs;
    return logs.filter((l) => l.status === statusFilter);
  }, [logs, statusFilter]);

  const now = new Date();

  return (
    <section className="max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Activity History
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            A timeline of your reminders, calls, snoozes, and completed tasks.
          </p>
        </div>

        {logs.length > 0 && (
          <button
            type="button"
            onClick={onClearLogs}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition whitespace-nowrap"
          >
            <Trash2 className="w-4 h-4" />
            <span>Clear History</span>
          </button>
        )}
      </div>

      <div
        role="tablist"
        aria-label="Filter activity by status"
        className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
      >
        {(
          [
            ['ALL', 'All'],
            ['SUCCESS', 'Sent'],
            ['MOCKED', 'Preview'],
            ['FAILED', 'Failed'],
            ['SKIPPED', 'Paused'],
          ] as const
        ).map(([status, label]) => (
          <button
            key={status}
            type="button"
            role="tab"
            aria-selected={statusFilter === status}
            onClick={() => setStatusFilter(status)}
            className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold transition whitespace-nowrap truncate ${
              statusFilter === status
                ? 'bg-white dark:bg-[#1C2536] text-slate-900 dark:text-slate-50 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          No activity recorded for this filter yet.
        </div>
      ) : (
        <div className="space-y-3" data-testid="logs-list">
          {filtered.map((entry) => {
            const meta = STATUS_META[entry.status];
            const StatusIcon = meta.Icon;
            const whenLabel = formatAlarmLabel(entry.created_at, undefined, null, now);
            return (
              <article
                key={entry.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {entry.task_title}
                  </h2>
                  <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.color}`}>
                    <StatusIcon className="w-3.5 h-3.5" />
                    <span>{meta.label}</span>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span>{friendlyChannelName(entry.channel)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{whenLabel}</span>
                </div>

                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200/70 dark:border-slate-800 rounded-xl p-3 break-words">
                  {entry.payload_summary}
                </p>

                {entry.response_snippet && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {entry.response_snippet}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
