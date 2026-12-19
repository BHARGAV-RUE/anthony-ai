'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  LogOut,
  MessageSquare,
  Moon,
  PhoneCall,
  Save,
  Send,
  Settings2,
  Slash,
  Sun,
} from 'lucide-react';
import type {
  AuthUser,
  IntegrationHealth,
  IntegrationStatusCard,
  UserProfile,
  WhatsAppProviderMode,
} from '@/types/nagmind';
import type { ThemeMode } from '@/hooks/useTheme';

interface SettingsViewProps {
  user: AuthUser;
  profile: UserProfile;
  integrations: IntegrationStatusCard[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSaveProfile: (next: UserProfile) => Promise<UserProfile>;
  onTestChannel: (channelId: string) => Promise<{
    status: 'SUCCESS' | 'FAILED' | 'MOCKED' | 'SKIPPED';
    message: string;
  }>;
  onRunSchedulerTick: () => Promise<string | null>;
  onSimulateWebhookReply: (text: string, fromPhone?: string) => Promise<string>;
  onLogout: () => Promise<void>;
}

const HEALTH_BADGE: Record<
  IntegrationHealth,
  { label: string; color: string; Icon: React.FC<{ className?: string }> }
> = {
  CONNECTED: {
    label: 'Connected',
    color: 'text-emerald-600 dark:text-emerald-400',
    Icon: CheckCircle2,
  },
  NOT_SET: {
    label: 'Not set',
    color: 'text-orange-600 dark:text-orange-400',
    Icon: AlertCircle,
  },
  MOCK_MODE: {
    label: 'Preview',
    color: 'text-amber-600 dark:text-amber-400',
    Icon: FlaskConical,
  },
  DISABLED: {
    label: 'Paused',
    color: 'text-slate-500 dark:text-slate-400',
    Icon: Slash,
  },
};

function friendlyTestLabel(status: 'SUCCESS' | 'FAILED' | 'MOCKED' | 'SKIPPED'): string {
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

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  profile,
  integrations,
  theme,
  onToggleTheme,
  onSaveProfile,
  onTestChannel,
  onRunSchedulerTick,
  onSimulateWebhookReply,
  onLogout,
}) => {
  const [draft, setDraft] = useState<UserProfile>(profile);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [pingFeedback, setPingFeedback] = useState<
    Record<string, { status: 'SUCCESS' | 'FAILED' | 'MOCKED' | 'SKIPPED'; message: string }>
  >({});
  const [testingId, setTestingId] = useState<string | null>(null);

  // Diagnostics inside Advanced Settings
  const [tickBusy, setTickBusy] = useState(false);
  const [tickNotice, setTickNotice] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('done');
  const [fromPhone, setFromPhone] = useState(profile.whatsapp_number || '');
  const [replyFeedback, setReplyFeedback] = useState<string | null>(null);
  const [sendingReply, setSendingReply] = useState(false);
  const phoneEditedRef = useRef(false);

  const isDirtyRef = useRef(false);
  const lastUserIdRef = useRef(profile.user_id);

  useEffect(() => {
    if (profile.user_id !== lastUserIdRef.current) {
      lastUserIdRef.current = profile.user_id;
      isDirtyRef.current = false;
      phoneEditedRef.current = false;
      setDraft(profile);
      setFromPhone(profile.whatsapp_number || '');
      setSaveMsg(null);
      setSaveError(null);
      return;
    }
    if (!isDirtyRef.current) {
      setDraft(profile);
    }
    if (!phoneEditedRef.current) {
      setFromPhone(profile.whatsapp_number || '');
    }
  }, [profile]);

  const updateDraft = (patch: Partial<UserProfile>) => {
    isDirtyRef.current = true;
    setSaveMsg(null);
    setSaveError(null);
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMsg(null);
    setSaveError(null);
    try {
      const saved = await onSaveProfile(draft);
      isDirtyRef.current = false;
      setDraft(saved);
      setSaveMsg('Settings saved.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (channelId: string, feedbackKey: string) => {
    setTestingId(feedbackKey);
    setSaveError(null);
    try {
      if (isDirtyRef.current) {
        const saved = await onSaveProfile(draft);
        isDirtyRef.current = false;
        setDraft(saved);
        setSaveMsg('Settings saved.');
      }
      const result = await onTestChannel(channelId);
      setPingFeedback((prev) => ({ ...prev, [feedbackKey]: result }));
    } catch (err) {
      setPingFeedback((prev) => ({
        ...prev,
        [feedbackKey]: {
          status: 'FAILED',
          message: err instanceof Error ? err.message : 'Unable to send test.',
        },
      }));
    } finally {
      setTestingId(null);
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

  const renderFeedback = (key: string) => {
    const fb = pingFeedback[key];
    if (!fb) return null;
    const toneClass =
      fb.status === 'SUCCESS'
        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
        : fb.status === 'FAILED'
          ? 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200'
          : fb.status === 'MOCKED'
            ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200'
            : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-700 dark:text-slate-300';
    return (
      <p
        role="status"
        data-testid={`test-result-${key}`}
        className={`mt-2 text-xs rounded-xl p-2.5 border break-words ${toneClass}`}
      >
        <strong className="font-semibold">{friendlyTestLabel(fb.status)}:</strong> {fb.message}
      </p>
    );
  };

  const serverCards = integrations.filter((c) => c.scope === 'server');
  const waTestChannel =
    draft.whatsapp_provider === 'callmebot' ? 'whatsapp_callmebot' : 'whatsapp_meta';

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Notification Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Signed in as <span className="font-medium text-slate-800 dark:text-slate-200">{user.email}</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition whitespace-nowrap"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-rose-500/40 bg-rose-500/5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 transition whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Main Simple Alert Settings Form */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Where should we reach you?
          </h2>
          {saveMsg && (
            <span role="status" className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {saveMsg}
            </span>
          )}
          {saveError && (
            <span role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
              {saveError}
            </span>
          )}
        </div>

        <div className="space-y-4">
          <div>
            <label
              htmlFor="profile-display-name"
              className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
            >
              Your Name
            </label>
            <input
              id="profile-display-name"
              type="text"
              value={draft.display_name}
              onChange={(e) => updateDraft({ display_name: e.target.value })}
              placeholder="e.g., Alex"
              className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          <div>
            <label
              htmlFor="profile-whatsapp-number"
              className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
            >
              Phone / WhatsApp Number
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="profile-whatsapp-number"
                type="tel"
                value={draft.whatsapp_number}
                onChange={(e) => updateDraft({ whatsapp_number: e.target.value })}
                placeholder="+91 98765 43210"
                className="flex-1 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              <button
                type="button"
                disabled={testingId === 'personal_whatsapp'}
                onClick={() => handleTest(waTestChannel, 'personal_whatsapp')}
                className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1C2536] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition whitespace-nowrap shrink-0"
              >
                <MessageSquare className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                <span>
                  {testingId === 'personal_whatsapp' ? 'Sending...' : 'Send Test Message'}
                </span>
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Used for WhatsApp reminders and replies like &ldquo;done&rdquo; or &ldquo;snooze 15&rdquo;.
            </p>
            {renderFeedback('personal_whatsapp')}
          </div>

          <div>
            <label
              htmlFor="profile-telegram-user"
              className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
            >
              Telegram Username
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="profile-telegram-user"
                type="text"
                value={draft.telegram_user || ''}
                onChange={(e) => updateDraft({ telegram_user: e.target.value || null })}
                placeholder="@yourname"
                className="flex-1 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              <button
                type="button"
                disabled={testingId === 'personal_telegram'}
                onClick={() => handleTest('telegram_callmebot', 'personal_telegram')}
                className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1C2536] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition whitespace-nowrap shrink-0"
              >
                <PhoneCall className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                <span>
                  {testingId === 'personal_telegram' ? 'Calling...' : 'Send Test Call'}
                </span>
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              To activate automated voice calls once on Telegram, send <span className="font-semibold text-slate-700 dark:text-slate-200">/start</span> to <span className="font-semibold text-slate-700 dark:text-slate-200">@CallMeBot_txtbot</span>.
            </p>
            {renderFeedback('personal_telegram')}
          </div>
        </div>

        <div className="pt-2 flex justify-end border-t border-slate-100 dark:border-slate-800/80">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 min-h-[46px] px-6 py-2 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-500 disabled:opacity-50 transition whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </form>

      {/* Collapsed-by-default Advanced Settings */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] overflow-hidden">
        <button
          type="button"
          aria-expanded={showAdvanced}
          onClick={() => setShowAdvanced((v) => !v)}
          data-testid="advanced-settings-toggle"
          className="w-full min-h-[56px] px-5 sm:px-6 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition"
        >
          <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-slate-800 dark:text-slate-200">
            <Settings2 className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>Advanced Settings</span>
          </span>
          {showAdvanced ? (
            <ChevronUp className="w-4 h-4 text-slate-500 dark:text-slate-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500 dark:text-slate-400" />
          )}
        </button>

        {showAdvanced && (
          <div
            data-testid="advanced-settings-panel"
            className="px-5 sm:px-6 pb-6 pt-2 space-y-6 border-t border-slate-100 dark:border-slate-800/80"
          >
            {/* Channel Delivery & Backup Alarm */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Delivery &amp; Backup Alarm
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="whatsapp-provider-select"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    WhatsApp Provider
                  </label>
                  <select
                    id="whatsapp-provider-select"
                    value={draft.whatsapp_provider}
                    onChange={(e) => {
                      const mode = e.target.value as WhatsAppProviderMode;
                      updateDraft({
                        whatsapp_provider: mode,
                        whatsapp_enabled: mode !== 'disabled',
                      });
                    }}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="meta">Meta Cloud API (Shared Gateway)</option>
                    <option value="callmebot">CallMeBot WhatsApp (Personal Key)</option>
                    <option value="mock">Preview / Mock Mode</option>
                    <option value="disabled">Disabled</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="profile-callmebot-key"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    CallMeBot WA Key (Optional)
                  </label>
                  <input
                    id="profile-callmebot-key"
                    type="password"
                    value={draft.callmebot_wa_api_key || ''}
                    onChange={(e) =>
                      updateDraft({ callmebot_wa_api_key: e.target.value || null })
                    }
                    placeholder="Only if using CallMeBot WA"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-ntfy-topic"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Private ntfy Topic Name
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="profile-ntfy-topic"
                    type="text"
                    value={draft.ntfy_topic || ''}
                    onChange={(e) => updateDraft({ ntfy_topic: e.target.value || null })}
                    placeholder="anthony-my-private-topic"
                    className="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={testingId === 'personal_ntfy'}
                    onClick={() => handleTest('ntfy', 'personal_ntfy')}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                    <span>
                      {testingId === 'personal_ntfy' ? 'Sending...' : 'Test ntfy'}
                    </span>
                  </button>
                </div>
                {renderFeedback('personal_ntfy')}
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1">
                <label className="inline-flex items-center gap-2 min-h-[40px] cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={draft.whatsapp_enabled}
                    onChange={(e) => updateDraft({ whatsapp_enabled: e.target.checked })}
                    className="w-4 h-4 accent-orange-600 rounded"
                  />
                  <span>WhatsApp Enabled</span>
                </label>

                <label className="inline-flex items-center gap-2 min-h-[40px] cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={draft.telegram_enabled}
                    onChange={(e) => updateDraft({ telegram_enabled: e.target.checked })}
                    className="w-4 h-4 accent-orange-600 rounded"
                  />
                  <span>Telegram Enabled</span>
                </label>

                <label className="inline-flex items-center gap-2 min-h-[40px] cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={draft.ntfy_enabled}
                    onChange={(e) => updateDraft({ ntfy_enabled: e.target.checked })}
                    className="w-4 h-4 accent-orange-600 rounded"
                  />
                  <span>ntfy.sh Enabled</span>
                </label>
              </div>
            </div>

            {/* Escalation Timing */}
            <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800/80">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Escalation Timing (Minutes After Due Time)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="step1-delay"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Step 1 (WhatsApp)
                  </label>
                  <input
                    id="step1-delay"
                    type="number"
                    min={0}
                    max={120}
                    value={draft.step1_delay_min}
                    onChange={(e) =>
                      updateDraft({ step1_delay_min: Number(e.target.value) || 0 })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="step2-delay"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Step 2 (Telegram Call)
                  </label>
                  <input
                    id="step2-delay"
                    type="number"
                    min={1}
                    max={240}
                    value={draft.step2_delay_min}
                    onChange={(e) =>
                      updateDraft({ step2_delay_min: Number(e.target.value) || 10 })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="step3-delay"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Step 3 (Backup Alarm)
                  </label>
                  <input
                    id="step3-delay"
                    type="number"
                    min={1}
                    max={360}
                    value={draft.step3_delay_min}
                    onChange={(e) =>
                      updateDraft({ step3_delay_min: Number(e.target.value) || 20 })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Saving...' : 'Save Advanced Settings'}</span>
                </button>
              </div>
            </div>

            {/* Shared Server Gateways */}
            {serverCards.length > 0 && (
              <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800/80">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Shared Server Gateways
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3" data-testid="server-gateway-cards">
                  {serverCards.map((card) => {
                    const badge = HEALTH_BADGE[card.health];
                    const StatusIcon = badge.Icon;
                    return (
                      <article
                        key={card.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] p-4 space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {card.name}
                          </h4>
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap ${badge.color}`}
                          >
                            <StatusIcon className="w-3 h-3" />
                            <span>{badge.label}</span>
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                          {card.detail}
                        </p>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Diagnostics & Webhook Testing */}
            <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800/80">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Diagnostics
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Manually trigger a scheduler check or simulate an incoming WhatsApp reply.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleTick}
                  disabled={tickBusy}
                  className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition whitespace-nowrap"
                >
                  <BellRing className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                  <span>{tickBusy ? 'Checking...' : 'Run Tick Now'}</span>
                </button>
              </div>
              {tickNotice && (
                <p role="status" className="text-xs font-mono text-slate-600 dark:text-slate-300">
                  {tickNotice}
                </p>
              )}

              <form
                onSubmit={handleWebhookTest}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] p-4 space-y-3"
              >
                <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Test WhatsApp Reply Webhook
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    id="webhook-from-input"
                    type="tel"
                    value={fromPhone}
                    onChange={(e) => {
                      phoneEditedRef.current = true;
                      setFromPhone(e.target.value);
                    }}
                    placeholder={profile.whatsapp_number || '+919876543210'}
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A26] px-3 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                  <input
                    id="webhook-reply-input"
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="done or snooze 15"
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A26] px-3 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setReplyText('done')}
                    className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                  >
                    done
                  </button>
                  <button
                    type="button"
                    onClick={() => setReplyText('snooze 15')}
                    className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                  >
                    snooze 15
                  </button>
                  <button
                    type="submit"
                    disabled={sendingReply}
                    className="min-h-[36px] px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-50 sm:ml-auto"
                  >
                    {sendingReply ? 'Sending...' : 'Send Test Reply'}
                  </button>
                </div>
                {replyFeedback && (
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    {replyFeedback}
                  </p>
                )}
              </form>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
