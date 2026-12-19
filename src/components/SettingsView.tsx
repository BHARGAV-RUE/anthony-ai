'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FlaskConical,
  LogOut,
  Moon,
  Save,
  Send,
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
  onLogout: () => Promise<void>;
}

const HEALTH_BADGE: Record<
  IntegrationHealth,
  { label: string; color: string; Icon: React.FC<{ className?: string }> }
> = {
  CONNECTED: {
    label: 'CONNECTED',
    color: 'text-emerald-600 dark:text-emerald-400',
    Icon: CheckCircle2,
  },
  NOT_SET: {
    label: 'NOT_SET',
    color: 'text-orange-600 dark:text-orange-400',
    Icon: AlertCircle,
  },
  MOCK_MODE: {
    label: 'MOCK_MODE',
    color: 'text-amber-600 dark:text-amber-400',
    Icon: FlaskConical,
  },
  DISABLED: {
    label: 'DISABLED',
    color: 'text-slate-500 dark:text-slate-400',
    Icon: Slash,
  },
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  profile,
  integrations,
  theme,
  onToggleTheme,
  onSaveProfile,
  onTestChannel,
  onLogout,
}) => {
  const [draft, setDraft] = useState<UserProfile>(profile);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pingFeedback, setPingFeedback] = useState<
    Record<string, { status: 'SUCCESS' | 'FAILED' | 'MOCKED' | 'SKIPPED'; message: string }>
  >({});
  const [testingId, setTestingId] = useState<string | null>(null);
  const isDirtyRef = useRef(false);
  const lastUserIdRef = useRef(profile.user_id);

  useEffect(() => {
    if (profile.user_id !== lastUserIdRef.current) {
      lastUserIdRef.current = profile.user_id;
      isDirtyRef.current = false;
      setDraft(profile);
      setSaveMsg(null);
      setSaveError(null);
      return;
    }
    if (!isDirtyRef.current) {
      setDraft(profile);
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
      setSaveMsg('Saved to My Notification Profile.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCard = async (card: IntegrationStatusCard) => {
    const next = { ...draft };
    if (card.id === 'personal_whatsapp') {
      next.whatsapp_enabled = !draft.whatsapp_enabled;
      if (next.whatsapp_enabled && next.whatsapp_provider === 'disabled') {
        next.whatsapp_provider = 'meta';
      }
    } else if (card.id === 'personal_telegram') {
      next.telegram_enabled = !draft.telegram_enabled;
    } else if (card.id === 'personal_ntfy') {
      next.ntfy_enabled = !draft.ntfy_enabled;
    }
    setDraft(next);
    try {
      const saved = await onSaveProfile(next);
      isDirtyRef.current = false;
      setDraft(saved);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to update channel toggle.');
    }
  };

  const handlePing = async (card: IntegrationStatusCard) => {
    if (!card.testChannel) return;
    setTestingId(card.id);
    setSaveError(null);
    try {
      // If user edited fields without clicking Save first, persist before dispatching test ping
      if (isDirtyRef.current) {
        const saved = await onSaveProfile(draft);
        isDirtyRef.current = false;
        setDraft(saved);
        setSaveMsg('Saved to My Notification Profile.');
      }
      const result = await onTestChannel(card.testChannel);
      setPingFeedback((prev) => ({ ...prev, [card.id]: result }));
    } catch (err) {
      setPingFeedback((prev) => ({
        ...prev,
        [card.id]: {
          status: 'FAILED',
          message: err instanceof Error ? err.message : 'Failed to run test.',
        },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const personalCards = integrations.filter((c) => c.scope === 'personal');
  const serverCards = integrations.filter((c) => c.scope === 'server');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            My Notification Profile
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Signed in as <span className="font-mono text-xs">{user.email}</span> · Alerts route to your personal endpoints only.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition whitespace-nowrap"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}</span>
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

      {/* My Notification Profile Form */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-4 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Personal Contact Channels &amp; Escalation Timing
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="profile-display-name"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Display Name
            </label>
            <input
              id="profile-display-name"
              type="text"
              value={draft.display_name}
              onChange={(e) => updateDraft({ display_name: e.target.value })}
              placeholder="e.g., Bhargav"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="profile-whatsapp-number"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              WhatsApp Number (+91...)
            </label>
            <input
              id="profile-whatsapp-number"
              type="tel"
              value={draft.whatsapp_number}
              onChange={(e) => updateDraft({ whatsapp_number: e.target.value })}
              placeholder="+919876543210"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm font-mono text-slate-900 dark:text-slate-100"
            />
          </div>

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
              <option value="mock">Mock Mode</option>
              <option value="disabled">Disabled</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="profile-telegram-user"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Telegram @username (CallMeBot)
            </label>
            <input
              id="profile-telegram-user"
              type="text"
              value={draft.telegram_user || ''}
              onChange={(e) => updateDraft({ telegram_user: e.target.value || null })}
              placeholder="@your_telegram"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm font-mono text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="profile-ntfy-topic"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Private ntfy Topic Name
            </label>
            <input
              id="profile-ntfy-topic"
              type="text"
              value={draft.ntfy_topic || ''}
              onChange={(e) => updateDraft({ ntfy_topic: e.target.value || null })}
              placeholder="nagmind-my-private-topic"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm font-mono text-slate-900 dark:text-slate-100"
            />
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
              onChange={(e) => updateDraft({ callmebot_wa_api_key: e.target.value || null })}
              placeholder="Only if using CallMeBot WA"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm font-mono text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800/80">
          <div>
            <label
              htmlFor="step1-delay"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Step 1 Delay (WhatsApp, min)
            </label>
            <input
              id="step1-delay"
              type="number"
              min={0}
              max={120}
              value={draft.step1_delay_min}
              onChange={(e) => updateDraft({ step1_delay_min: Number(e.target.value) || 0 })}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm font-mono text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="step2-delay"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Step 2 Delay (Telegram, min)
            </label>
            <input
              id="step2-delay"
              type="number"
              min={1}
              max={240}
              value={draft.step2_delay_min}
              onChange={(e) => updateDraft({ step2_delay_min: Number(e.target.value) || 10 })}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm font-mono text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="step3-delay"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Step 3 Delay (ntfy.sh, min)
            </label>
            <input
              id="step3-delay"
              type="number"
              min={1}
              max={360}
              value={draft.step3_delay_min}
              onChange={(e) => updateDraft({ step3_delay_min: Number(e.target.value) || 20 })}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm font-mono text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800/80">
          <div className="flex flex-wrap items-center gap-5">
            <label className="inline-flex items-center gap-2 min-h-[44px] cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={draft.whatsapp_enabled}
                onChange={(e) => updateDraft({ whatsapp_enabled: e.target.checked })}
                className="w-4 h-4 accent-orange-600 rounded"
              />
              <span>WhatsApp Enabled</span>
            </label>

            <label className="inline-flex items-center gap-2 min-h-[44px] cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={draft.telegram_enabled}
                onChange={(e) => updateDraft({ telegram_enabled: e.target.checked })}
                className="w-4 h-4 accent-orange-600 rounded"
              />
              <span>Telegram Enabled</span>
            </label>

            <label className="inline-flex items-center gap-2 min-h-[44px] cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={draft.ntfy_enabled}
                onChange={(e) => updateDraft({ ntfy_enabled: e.target.checked })}
                className="w-4 h-4 accent-orange-600 rounded"
              />
              <span>ntfy.sh Enabled</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-500 disabled:opacity-50 transition whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save My Profile'}</span>
          </button>
        </div>
      </form>

      {/* Personal Channel Status Cards */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Your Personal Channel Status
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4" data-testid="personal-channel-cards">
          {personalCards.map((card) => {
            const badge = HEALTH_BADGE[card.health];
            const StatusIcon = badge.Icon;
            const isTesting = testingId === card.id;
            return (
              <article
                key={card.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {card.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{card.role}</p>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 text-xs font-mono font-semibold whitespace-nowrap ${badge.color}`}
                    >
                      <StatusIcon className="w-3.5 h-3.5" />
                      <span>{badge.label}</span>
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {card.detail}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                  <label className="inline-flex items-center gap-2 min-h-[44px] cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      aria-label={`Toggle ${card.name}`}
                      checked={card.enabled}
                      onChange={() => handleToggleCard(card)}
                      className="w-4 h-4 accent-orange-600 rounded"
                    />
                    <span>{card.enabled ? 'Enabled' : 'Disabled'}</span>
                  </label>

                  {card.testChannel && (
                    <button
                      type="button"
                      disabled={isTesting}
                      onClick={() => handlePing(card)}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                      <span>
                        {isTesting ? 'Testing...' : card.testLabel || 'Send Test Ping'}
                      </span>
                    </button>
                  )}
                </div>

                {pingFeedback[card.id] && (() => {
                  const fb = pingFeedback[card.id];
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
                      data-testid={`test-result-${card.id}`}
                      className={`text-xs font-mono rounded-xl p-2.5 border break-words ${toneClass}`}
                    >
                      <strong className="font-semibold">{fb.status}:</strong> {fb.message}
                    </p>
                  );
                })()}
              </article>
            );
          })}
        </div>
      </section>

      {/* Shared Server Gateways */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Shared Server Gateways
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4" data-testid="server-gateway-cards">
          {serverCards.map((card) => {
            const badge = HEALTH_BADGE[card.health];
            const StatusIcon = badge.Icon;
            return (
              <article
                key={card.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {card.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{card.role}</p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 text-xs font-mono font-semibold whitespace-nowrap ${badge.color}`}
                  >
                    <StatusIcon className="w-3.5 h-3.5" />
                    <span>{badge.label}</span>
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {card.detail}
                </p>

                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-1">
                  <span>Env:</span>
                  {card.envKeys.map((envKey, idx) => (
                    <React.Fragment key={envKey}>
                      {idx > 0 && <span aria-hidden="true">·</span>}
                      <span className="whitespace-nowrap">{envKey}</span>
                    </React.Fragment>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
