'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  MessageSquare,
  Moon,
  PhoneCall,
  Sun,
} from 'lucide-react';
import type { UserProfile } from '@/types/nagmind';
import type { ThemeMode } from '@/hooks/useTheme';

interface OnboardingViewProps {
  profile: UserProfile;
  userEmail: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSaveProfile: (next: UserProfile) => Promise<UserProfile>;
  onTestChannel: (channelId: string) => Promise<{
    status: 'SUCCESS' | 'FAILED' | 'MOCKED' | 'SKIPPED';
    message: string;
  }>;
  onComplete: () => void;
  onSkip: () => void;
}

type FeedbackState = {
  status: 'SUCCESS' | 'FAILED' | 'MOCKED' | 'SKIPPED';
  message: string;
};

function friendlyTestLabel(status: FeedbackState['status']): string {
  switch (status) {
    case 'SUCCESS':
      return 'Sent';
    case 'FAILED':
      return 'Could not send';
    case 'MOCKED':
      return 'Needs setup';
    case 'SKIPPED':
      return 'Paused';
  }
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  profile,
  userEmail,
  theme,
  onToggleTheme,
  onSaveProfile,
  onTestChannel,
  onComplete,
  onSkip,
}) => {
  const [displayName, setDisplayName] = useState(profile.display_name || '');
  const [whatsappNumber, setWhatsappNumber] = useState(profile.whatsapp_number || '');
  const [telegramUser, setTelegramUser] = useState(profile.telegram_user || '');
  const [saving, setSaving] = useState(false);
  const [testingWa, setTestingWa] = useState(false);
  const [testingTg, setTestingTg] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [waFeedback, setWaFeedback] = useState<FeedbackState | null>(null);
  const [tgFeedback, setTgFeedback] = useState<FeedbackState | null>(null);

  const buildNextProfile = (): UserProfile => ({
    ...profile,
    display_name: displayName.trim(),
    whatsapp_number: whatsappNumber.trim(),
    whatsapp_provider: profile.whatsapp_provider || 'meta',
    whatsapp_enabled: true,
    telegram_user: telegramUser.trim() || null,
    telegram_enabled: true,
  });

  const handleTestWhatsApp = async () => {
    setErrorMsg(null);
    setWaFeedback(null);
    if (!whatsappNumber.trim()) {
      setWaFeedback({
        status: 'FAILED',
        message: 'Enter your WhatsApp number first (include country code, e.g. +91).',
      });
      return;
    }
    setTestingWa(true);
    try {
      await onSaveProfile(buildNextProfile());
      const res = await onTestChannel('whatsapp_meta');
      setWaFeedback(res);
    } catch (err) {
      setWaFeedback({
        status: 'FAILED',
        message: err instanceof Error ? err.message : 'Unable to send test message.',
      });
    } finally {
      setTestingWa(false);
    }
  };

  const handleTestTelegram = async () => {
    setErrorMsg(null);
    setTgFeedback(null);
    if (!telegramUser.trim()) {
      setTgFeedback({
        status: 'FAILED',
        message: 'Enter your Telegram username first (e.g. @yourname).',
      });
      return;
    }
    setTestingTg(true);
    try {
      await onSaveProfile(buildNextProfile());
      const res = await onTestChannel('telegram_callmebot');
      setTgFeedback(res);
    } catch (err) {
      setTgFeedback({
        status: 'FAILED',
        message: err instanceof Error ? err.message : 'Unable to place test call.',
      });
    } finally {
      setTestingTg(false);
    }
  };

  const handleSaveAndContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    try {
      await onSaveProfile(buildNextProfile());
      onComplete();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save your alert settings.');
    } finally {
      setSaving(false);
    }
  };

  const renderFeedback = (fb: FeedbackState | null, testId: string) => {
    if (!fb) return null;
    const tone =
      fb.status === 'SUCCESS'
        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
        : fb.status === 'FAILED'
          ? 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200'
          : 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200';
    return (
      <p
        role="status"
        data-testid={testId}
        className={`mt-2 rounded-xl border px-3 py-2 text-xs leading-relaxed break-words ${tone}`}
      >
        <strong className="font-semibold">{friendlyTestLabel(fb.status)}:</strong> {fb.message}
      </p>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="h-16 px-4 sm:px-6 max-w-4xl w-full mx-auto flex items-center justify-between">
        <div className="inline-flex items-center gap-2 text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
          <Bell className="w-5 h-5 text-orange-600 dark:text-orange-400" />
          <span>Anthony-ai</span>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-lg space-y-5">
          <div className="space-y-2 text-center sm:text-left">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600 dark:text-orange-400">
              <CheckCircle2 className="w-4 h-4" />
              <span>Welcome{userEmail ? `, ${userEmail}` : ''}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Setup Your Alerts
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Tell Anthony-ai where to message or call you when an important reminder is due. You can update these anytime in Settings.
            </p>
          </div>

          <form
            onSubmit={handleSaveAndContinue}
            data-testid="onboarding-form"
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-5 sm:p-6 space-y-5"
          >
            <div>
              <label
                htmlFor="onboarding-name"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Your Name
              </label>
              <input
                id="onboarding-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g., Alex"
                className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div>
              <label
                htmlFor="onboarding-whatsapp"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Phone / WhatsApp Number
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="onboarding-whatsapp"
                  type="tel"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="flex-1 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                <button
                  type="button"
                  disabled={testingWa}
                  onClick={handleTestWhatsApp}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1C2536] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition whitespace-nowrap shrink-0"
                >
                  <MessageSquare className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                  <span>{testingWa ? 'Sending...' : 'Send Test Message'}</span>
                </button>
              </div>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                Used for WhatsApp reminders and quick replies like &ldquo;done&rdquo; or &ldquo;snooze 15&rdquo;.
              </p>
              {renderFeedback(waFeedback, 'onboarding-wa-feedback')}
            </div>

            <div>
              <label
                htmlFor="onboarding-telegram"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Telegram Username
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="onboarding-telegram"
                  type="text"
                  value={telegramUser}
                  onChange={(e) => setTelegramUser(e.target.value)}
                  placeholder="@yourname"
                  className="flex-1 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                <button
                  type="button"
                  disabled={testingTg}
                  onClick={handleTestTelegram}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1C2536] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition whitespace-nowrap shrink-0"
                >
                  <PhoneCall className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                  <span>{testingTg ? 'Calling...' : 'Send Test Call'}</span>
                </button>
              </div>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                To activate automated voice calls once on Telegram, send <span className="font-semibold text-slate-700 dark:text-slate-200">/start</span> to <span className="font-semibold text-slate-700 dark:text-slate-200">@CallMeBot_txtbot</span>.
              </p>
              {renderFeedback(tgFeedback, 'onboarding-tg-feedback')}
            </div>

            {errorMsg && (
              <p
                role="alert"
                className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
              >
                {errorMsg}
              </p>
            )}

            <div className="pt-2 space-y-3">
              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[48px] rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-500 active:scale-[0.99] disabled:opacity-50 transition flex items-center justify-center gap-2"
              >
                <span>{saving ? 'Saving...' : 'Save & Continue'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onSkip}
                className="w-full min-h-[40px] rounded-xl text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition"
              >
                Skip for now
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
};
