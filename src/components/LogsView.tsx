'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  FlaskConical,
  SkipForward,
  Trash2,
  Send,
} from 'lucide-react';
import type { EscalationLog, LogStatus } from '@/types/nagmind';

interface LogsViewProps {
  logs: EscalationLog[];
  defaultPhone: string;
  onClearLogs: () => Promise<void>;
  onSimulateWebhookReply: (text: string, fromPhone?: string) => Promise<string>;
}

const STATUS_META: Record<
  LogStatus,
  { label: string; color: string; Icon: React.FC<{ className?: string }> }
> = {
  SUCCESS: {
    label: 'SUCCESS',
    color: 'text-emerald-600 dark:text-emerald-400',
    Icon: CheckCircle2,
  },
  MOCKED: {
    label: 'MOCKED',
    color: 'text-amber-600 dark:text-amber-400',
    Icon: FlaskConical,
  },
  FAILED: {
    label: 'FAILED',
    color: 'text-rose-600 dark:text-rose-400',
    Icon: AlertTriangle,
  },
  SKIPPED: {
    label: 'SKIPPED',
    color: 'text-slate-500 dark:text-slate-400',
    Icon: SkipForward,
  },
};

export const LogsView: React.FC<LogsViewProps> = ({
  logs,
  defaultPhone,
  onClearLogs,
  onSimulateWebhookReply,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | LogStatus>('ALL');
  const [replyText, setReplyText] = useState('done');
  const [fromPhone, setFromPhone] = useState(defaultPhone);
  const [replyFeedback, setReplyFeedback] = useState<string | null>(null);
  const [sendingReply, setSendingReply] = useState(false);
  const phoneEditedRef = useRef(false);

  useEffect(() => {
    if (!phoneEditedRef.current) {
      setFromPhone(defaultPhone);
    }
  }, [defaultPhone]);

  const filtered = useMemo(() => {
    if (statusFilter === 'ALL') return logs;
    return logs.filter((l) => l.status === statusFilter);
  }, [logs, statusFilter]);

  const handleWebhookTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    setSendingReply(true);
    try {
      const msg = await onSimulateWebhookReply(
        replyText.trim(),
        fromPhone.trim() || undefined,
      );
      setReplyFeedback(msg);
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Escalation History
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Delivered, mocked, failed, and skipped alerts across WhatsApp, Telegram, and ntfy.
            </p>
          </div>

          {logs.length > 0 && (
            <button
              type="button"
              onClick={onClearLogs}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" />
              <span>Clear Logs</span>
            </button>
          )}
        </div>

        <div
          role="tablist"
          aria-label="Filter logs by delivery status"
          className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
        >
          {(['ALL', 'SUCCESS', 'MOCKED', 'FAILED', 'SKIPPED'] as const).map((status) => (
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
              {status === 'ALL' ? 'All' : status}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No escalation log entries match this filter yet.
          </div>
        ) : (
          <div className="space-y-3" data-testid="logs-list">
            {filtered.map((entry) => {
              const meta = STATUS_META[entry.status];
              const StatusIcon = meta.Icon;
              return (
                <article
                  key={entry.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {entry.task_title}
                    </h2>
                    <span className={`inline-flex items-center gap-1.5 text-xs font-mono font-semibold ${meta.color}`}>
                      <StatusIcon className="w-3.5 h-3.5" />
                      <span>{meta.label}</span>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono text-slate-500 dark:text-slate-400">
                    <span>{entry.channel}</span>
                    <span aria-hidden="true">·</span>
                    <span>Step {entry.step_number}</span>
                    <span aria-hidden="true">·</span>
                    <span>{entry.created_at}</span>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200/70 dark:border-slate-800 rounded-xl p-3 font-mono break-words">
                    {entry.payload_summary}
                  </p>

                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {entry.response_snippet}
                  </p>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <aside className="lg:col-span-4 space-y-4">
        <form
          onSubmit={handleWebhookTest}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-5 space-y-3"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Test WhatsApp Reply Webhook
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Simulates an incoming POST to <code className="font-mono">/api/webhook/whatsapp</code> with commands like <code className="font-mono">done</code>, <code className="font-mono">stop</code>, or <code className="font-mono">snooze 15</code>.
          </p>

          <label htmlFor="webhook-from-input" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Sender WhatsApp Number
          </label>
          <input
            id="webhook-from-input"
            type="tel"
            value={fromPhone}
            onChange={(e) => {
              phoneEditedRef.current = true;
              setFromPhone(e.target.value);
            }}
            placeholder={defaultPhone || '+919876543210'}
            className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
          />

          <label htmlFor="webhook-reply-input" className="sr-only">
            Simulated WhatsApp reply text
          </label>
          <input
            id="webhook-reply-input"
            type="text"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="done or snooze 15"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
          />

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setReplyText('done')}
              className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              done
            </button>
            <button
              type="button"
              onClick={() => setReplyText('snooze 15')}
              className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              snooze 15
            </button>
          </div>

          <button
            type="submit"
            disabled={sendingReply}
            className="w-full min-h-[44px] rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition flex items-center justify-center gap-2"
          >
            <Send className="w-4 h-4" />
            <span>{sendingReply ? 'Sending...' : 'Send Simulated Reply'}</span>
          </button>

          {replyFeedback && (
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300 pt-1">
              {replyFeedback}
            </p>
          )}
        </form>
      </aside>
    </div>
  );
};
