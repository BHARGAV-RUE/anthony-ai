'use client';

import React, { useEffect, useState } from 'react';
import { Sparkles, Check, AlertCircle, Mic, MicOff, Calendar, Clock } from 'lucide-react';
import {
  dateAndTimeToKolkataIso,
  isoToDateAndTimeInputs,
  parseTaskFallback,
  toKolkataIso,
} from '@/lib/nagEngine';
import type { ParsedTaskInput, Priority } from '@/types/nagmind';

interface QuickAddViewProps {
  onParseTask: (text: string) => Promise<{
    mode: string;
    notice?: string;
    parsed: ParsedTaskInput;
  }>;
  onCreateTask: (input: ParsedTaskInput) => Promise<void>;
  onSavedNavigate: () => void;
}

const EXAMPLE_PHRASES = [
  'Call mom tomorrow at 6 PM',
  'Remind me every 10 minutes after 6 PM to submit my assignment until I reply done',
  'Remind me in 20 minutes to turn off the stove',
];

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const QuickAddView: React.FC<QuickAddViewProps> = ({
  onParseTask,
  onCreateTask,
  onSavedNavigate,
}) => {
  const [naturalText, setNaturalText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [parseNotice, setParseNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [listening, setListening] = useState(false);

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [repeatInterval, setRepeatInterval] = useState(10);
  const [priority, setPriority] = useState<Priority>('HIGH');
  const [escalationEnabled, setEscalationEnabled] = useState(true);
  const [hasParsedPreview, setHasParsedPreview] = useState(false);

  useEffect(() => {
    const initial = isoToDateAndTimeInputs(
      toKolkataIso(new Date(Date.now() + 15 * 60_000)),
    );
    setDueDate((prev) => prev || initial.date);
    setDueTime((prev) => prev || initial.time);

    const win = window as unknown as {
      SpeechRecognition?: unknown;
      webkitSpeechRecognition?: unknown;
    };
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
  }, []);

  const applyParsedDraft = (parsed: ParsedTaskInput) => {
    const parts = isoToDateAndTimeInputs(parsed.due_time);
    setTitle(parsed.title || '');
    setNotes(parsed.notes || '');
    setDueDate(parts.date);
    setDueTime(parts.time);
    setRepeatInterval(parsed.repeat_interval_minutes || 10);
    setPriority(parsed.priority || 'MEDIUM');
    setEscalationEnabled(parsed.escalation_enabled ?? true);
  };

  const handleVoiceInput = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Recognition) return;

    const rec = new Recognition();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setListening(true);
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setNaturalText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const handleParse = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!naturalText.trim()) {
      setErrorMsg('Type or speak what you want to be reminded about first.');
      return;
    }

    setErrorMsg(null);
    setParseNotice(null);
    setParsing(true);
    try {
      const data = await onParseTask(naturalText.trim());
      applyParsedDraft(data.parsed);
      setParseNotice(
        data.notice || 'Filled in automatically. Review the date and time before saving.',
      );
      setHasParsedPreview(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not read that automatically. Try filling in the fields directly.',
      );
    } finally {
      setParsing(false);
    }
  };

  const handleQuickFill = () => {
    if (!naturalText.trim()) return;
    applyParsedDraft(parseTaskFallback(naturalText.trim()));
    setErrorMsg(null);
    setParseNotice('Filled in automatically. Please double-check the date and time.');
    setHasParsedPreview(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('Please enter a reminder title.');
      return;
    }
    if (!dueDate || !dueTime) {
      setErrorMsg('Please pick both a date and a time.');
      return;
    }

    setErrorMsg(null);
    setSaving(true);
    try {
      const combinedDueTime = dateAndTimeToKolkataIso(dueDate, dueTime);
      await onCreateTask({
        title: title.trim(),
        notes: notes.trim(),
        due_time: combinedDueTime,
        repeat_interval_minutes: Math.max(1, Math.min(1440, repeatInterval || 10)),
        priority,
        escalation_enabled: escalationEnabled,
      });
      setNaturalText('');
      setTitle('');
      setNotes('');
      setHasParsedPreview(false);
      setParseNotice(null);
      onSavedNavigate();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save your reminder.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-7 space-y-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            New Reminder
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Type or speak naturally and Anthony-ai will fill in the date, time, and repeat schedule for you.
          </p>
        </div>

        <form
          onSubmit={handleParse}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-4 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="quick-add-input"
              className="block text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              What should Anthony-ai remind you about?
            </label>

            {speechSupported && (
              <button
                type="button"
                onClick={handleVoiceInput}
                disabled={listening}
                aria-label="Dictate reminder using microphone"
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition whitespace-nowrap"
              >
                {listening ? (
                  <MicOff className="w-4 h-4 text-rose-500" />
                ) : (
                  <Mic className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                )}
                <span>{listening ? 'Listening...' : 'Speak'}</span>
              </button>
            )}
          </div>

          <textarea
            id="quick-add-input"
            rows={3}
            value={naturalText}
            onChange={(e) => setNaturalText(e.target.value)}
            placeholder="e.g., Call mom tomorrow at 6 PM"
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
                  onClick={handleQuickFill}
                  className="min-h-[36px] px-3 py-1 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold hover:opacity-90 whitespace-nowrap"
                >
                  Quick Fill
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
              <span>{parsing ? 'Understanding...' : 'Fill with AI'}</span>
            </button>

            {!hasParsedPreview && (
              <button
                type="button"
                onClick={() => {
                  setHasParsedPreview(true);
                  if (naturalText.trim() && !title) {
                    setTitle(naturalText.trim());
                  }
                }}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition whitespace-nowrap"
              >
                Enter Details Manually
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="lg:col-span-5">
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-4 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {hasParsedPreview ? 'Review Reminder' : 'Reminder Details'}
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              IST Time
            </span>
          </div>

          <div className="space-y-3.5">
            <div>
              <label
                htmlFor="parsed-title"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Reminder Title
              </label>
              <input
                id="parsed-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Call mom"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div>
              <label
                htmlFor="parsed-notes"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Notes (Optional)
              </label>
              <input
                id="parsed-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any extra detail or link"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="parsed-date"
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  <Calendar className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                  <span>Date</span>
                </label>
                <input
                  id="parsed-date"
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <div>
                <label
                  htmlFor="parsed-time"
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  <Clock className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                  <span>Time</span>
                </label>
                <input
                  id="parsed-time"
                  type="time"
                  required
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="parsed-repeat"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Repeat Every (min)
                </label>
                <input
                  id="parsed-repeat"
                  type="number"
                  min={1}
                  max={1440}
                  value={repeatInterval}
                  onChange={(e) =>
                    setRepeatInterval(Math.max(1, Number(e.target.value) || 10))
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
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
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as Priority)}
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
                checked={escalationEnabled}
                onChange={(e) => setEscalationEnabled(e.target.checked)}
                className="w-5 h-5 accent-orange-600 rounded"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={saving || !title.trim()}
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
