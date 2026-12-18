import React, { useState } from 'react';
import { Sparkles, Check, AlertCircle } from 'lucide-react';
import { parseTaskFallback, toKolkataIso } from '../lib/nagEngine';
import type { ParsedTaskInput, Priority } from '../types/nagmind';

interface QuickAddViewProps {
  onCreateTask: (input: ParsedTaskInput) => Promise<void>;
  onSavedNavigate: () => void;
}

const EXAMPLE_PHRASES = [
  'Nag me every 10 minutes after 6 PM to submit my assignment until I reply done',
  'Remind me in 20 minutes to turn off the oven — critical priority',
  'Every 30 minutes remind me to drink water starting at 4 PM',
];

export const QuickAddView: React.FC<QuickAddViewProps> = ({
  onCreateTask,
  onSavedNavigate,
}) => {
  const [naturalText, setNaturalText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [parseNotice, setParseNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [draft, setDraft] = useState<ParsedTaskInput>({
    title: '',
    notes: '',
    dueTime: toKolkataIso(new Date(Date.now() + 15 * 60_000)),
    repeatIntervalMinutes: 10,
    priority: 'HIGH',
    escalationEnabled: true,
  });
  const [hasParsedPreview, setHasParsedPreview] = useState(false);

  const handleParse = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!naturalText.trim()) {
      setErrorMsg('Type a task phrase first (e.g., "Nag me every 10 minutes after 6 PM...").');
      return;
    }

    setErrorMsg(null);
    setParseNotice(null);
    setParsing(true);
    try {
      const res = await fetch('/api/ai/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: naturalText.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to parse reminder.');
        return;
      }
      setDraft(data.parsed);
      setParseNotice(data.notice || `Parsed (${data.mode})`);
      setHasParsedPreview(true);
    } catch {
      setErrorMsg('Could not reach backend parser.');
    } finally {
      setParsing(false);
    }
  };

  const handleUseLocalParser = () => {
    if (!naturalText.trim()) return;
    setDraft(parseTaskFallback(naturalText.trim()));
    setErrorMsg(null);
    setParseNotice('Parsed locally via Mock Mode fallback parser.');
    setHasParsedPreview(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim()) {
      setErrorMsg('Task title cannot be empty.');
      return;
    }
    setErrorMsg(null);
    setSaving(true);
    try {
      await onCreateTask(draft);
      setNaturalText('');
      setHasParsedPreview(false);
      setParseNotice(null);
      onSavedNavigate();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save task.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-7 space-y-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Quick Add with AI
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Describe your reminder naturally. Review and adjust extracted fields before saving.
          </p>
        </div>

        <form
          onSubmit={handleParse}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-4 sm:p-6 space-y-4"
        >
          <label
            htmlFor="quick-add-input"
            className="block text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            What should NagMind remind you about?
          </label>
          <textarea
            id="quick-add-input"
            rows={3}
            value={naturalText}
            onChange={(e) => setNaturalText(e.target.value)}
            placeholder="Nag me every 10 minutes after 6 PM to submit my assignment until I reply done"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3.5 py-3 text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
          />

          <div className="flex flex-wrap gap-2">
            {EXAMPLE_PHRASES.map((phrase, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setNaturalText(phrase)}
                className="text-left text-xs px-3 py-2 min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition"
              >
                {phrase}
              </button>
            ))}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              {naturalText.trim() && (
                <button
                  type="button"
                  onClick={handleUseLocalParser}
                  className="min-h-[36px] px-3 py-1 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold hover:opacity-90 whitespace-nowrap"
                >
                  Use Local Parser
                </button>
              )}
            </div>
          )}

          {parseNotice && (
            <div
              role="status"
              className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"
            >
              {parseNotice}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={parsing}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-500 active:scale-[0.98] disabled:opacity-50 transition whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              <span>{parsing ? 'Parsing...' : 'Parse with AI'}</span>
            </button>

            {!hasParsedPreview && (
              <button
                type="button"
                onClick={() => {
                  setHasParsedPreview(true);
                  if (naturalText.trim() && !draft.title) {
                    setDraft((d) => ({ ...d, title: naturalText.trim() }));
                  }
                }}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition whitespace-nowrap"
              >
                Edit Fields Manually
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Editable Parsed Preview */}
      <section className="lg:col-span-5">
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-4 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {hasParsedPreview ? 'Parsed Task Preview' : 'Task Fields'}
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Asia/Kolkata
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="parsed-title"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Title
              </label>
              <input
                id="parsed-title"
                type="text"
                required
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="Submit my assignment"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div>
              <label
                htmlFor="parsed-notes"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Notes
              </label>
              <input
                id="parsed-notes"
                type="text"
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                placeholder="Optional context or portal link"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div>
              <label
                htmlFor="parsed-due"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Due Time (ISO Timestamp)
              </label>
              <input
                id="parsed-due"
                type="text"
                required
                value={draft.dueTime}
                onChange={(e) => setDraft({ ...draft, dueTime: e.target.value })}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="parsed-repeat"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Repeat (min)
                </label>
                <input
                  id="parsed-repeat"
                  type="number"
                  min={1}
                  max={1440}
                  value={draft.repeatIntervalMinutes}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      repeatIntervalMinutes: Math.max(1, Number(e.target.value) || 10),
                    })
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <div>
                <label
                  htmlFor="parsed-priority"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Priority
                </label>
                <select
                  id="parsed-priority"
                  value={draft.priority}
                  onChange={(e) =>
                    setDraft({ ...draft, priority: e.target.value as Priority })
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 pt-1 min-h-[44px] cursor-pointer">
              <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Enable Persistent Escalation (Nag Mode)
              </span>
              <input
                type="checkbox"
                checked={draft.escalationEnabled}
                onChange={(e) =>
                  setDraft({ ...draft, escalationEnabled: e.target.checked })
                }
                className="w-5 h-5 accent-orange-600 rounded"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={saving || !draft.title.trim()}
            className="w-full min-h-[48px] rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold hover:opacity-90 disabled:opacity-40 transition flex items-center justify-center gap-2"
          >
            <Check className="w-4 h-4" />
            <span>{saving ? 'Saving Reminder...' : 'Save Reminder'}</span>
          </button>
        </form>
      </section>
    </div>
  );
};
