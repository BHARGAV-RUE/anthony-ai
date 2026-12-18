import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  Slash,
  Send,
  Sun,
  Moon,
  Download,
  Save,
} from 'lucide-react';
import type {
  IntegrationHealth,
  IntegrationStatusCard,
  RuntimeSettings,
  WhatsAppProviderMode,
} from '../types/nagmind';
import type { ThemeMode } from '../hooks/useTheme';

interface SettingsViewProps {
  settings: RuntimeSettings;
  integrations: IntegrationStatusCard[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSaveSettings: (next: RuntimeSettings) => Promise<void>;
  onTestChannel: (channelId: string) => Promise<string>;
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
  MOCK_MODE: {
    label: 'Mock Mode',
    color: 'text-amber-600 dark:text-amber-400',
    Icon: FlaskConical,
  },
  DISABLED: {
    label: 'Disabled',
    color: 'text-slate-500 dark:text-slate-400',
    Icon: Slash,
  },
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  integrations,
  theme,
  onToggleTheme,
  onSaveSettings,
  onTestChannel,
}) => {
  const [draft, setDraft] = useState<RuntimeSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [pingFeedback, setPingFeedback] = useState<Record<string, string>>({});
  const [testingId, setTestingId] = useState<string | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMsg(null);
    try {
      await onSaveSettings(draft);
      setSaveMsg('Escalation settings saved.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCard = async (card: IntegrationStatusCard) => {
    let next = { ...draft };
    if (card.id === 'whatsapp_meta') {
      if (draft.whatsappEnabled && draft.whatsappProvider === 'meta') {
        next.whatsappEnabled = false;
      } else {
        next.whatsappEnabled = true;
        next.whatsappProvider = 'meta';
      }
    } else if (card.id === 'whatsapp_callmebot') {
      if (draft.whatsappEnabled && draft.whatsappProvider === 'callmebot') {
        next.whatsappEnabled = false;
      } else {
        next.whatsappEnabled = true;
        next.whatsappProvider = 'callmebot';
      }
    } else if (card.id === 'telegram') {
      next.telegramEnabled = !draft.telegramEnabled;
    } else if (card.id === 'ntfy') {
      next.ntfyEnabled = !draft.ntfyEnabled;
    }
    setDraft(next);
    await onSaveSettings(next);
  };

  const handlePing = async (card: IntegrationStatusCard) => {
    if (!card.testChannel) return;
    setTestingId(card.id);
    try {
      const msg = await onTestChannel(card.testChannel);
      setPingFeedback((prev) => ({ ...prev, [card.id]: msg }));
    } finally {
      setTestingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Connections &amp; Keys Manager
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Configure pluggable channels, escalation delays, theme, and download the Java 21 Spring Boot backend.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition whitespace-nowrap"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}</span>
          </button>

          <a
            href="/api/export/bundle.zip"
            download="nagmind-fullstack.zip"
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-500 transition whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Download Java + PWA (.zip)</span>
          </a>
        </div>
      </div>

      {/* Escalation Timing & Provider Form */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-4 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Escalation Timing &amp; WhatsApp Provider
          </h2>
          {saveMsg && (
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {saveMsg}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label
              htmlFor="whatsapp-provider-select"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              WhatsApp Provider
            </label>
            <select
              id="whatsapp-provider-select"
              value={draft.whatsappProvider}
              onChange={(e) => {
                const mode = e.target.value as WhatsAppProviderMode;
                setDraft({
                  ...draft,
                  whatsappProvider: mode,
                  whatsappEnabled: mode !== 'disabled',
                });
              }}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="meta">Meta Cloud API</option>
              <option value="callmebot">CallMeBot WhatsApp</option>
              <option value="mock">Mock Mode</option>
              <option value="disabled">Disabled</option>
            </select>
          </div>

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
              value={draft.step1DelayMinutes}
              onChange={(e) =>
                setDraft({ ...draft, step1DelayMinutes: Number(e.target.value) || 0 })
              }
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
              value={draft.step2DelayMinutes}
              onChange={(e) =>
                setDraft({ ...draft, step2DelayMinutes: Number(e.target.value) || 10 })
              }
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
              value={draft.step3DelayMinutes}
              onChange={(e) =>
                setDraft({ ...draft, step3DelayMinutes: Number(e.target.value) || 20 })
              }
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm font-mono text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Escalation Timing'}</span>
          </button>
        </div>
      </form>

      {/* Integration Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="integration-cards">
        {integrations.map((card) => {
          const badge = HEALTH_BADGE[card.health];
          const StatusIcon = badge.Icon;
          const isTesting = testingId === card.id;
          return (
            <article
              key={card.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {card.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {card.role}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${badge.color}`}
                  >
                    <StatusIcon className="w-4 h-4" />
                    <span>{badge.label}</span>
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {card.detail}
                </p>

                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all">
                  Env: {card.envKeys.join(' · ')}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                {card.canToggle ? (
                  <label className="inline-flex items-center gap-2 min-h-[44px] cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      aria-label={`Enable ${card.name}`}
                      checked={card.enabled}
                      onChange={() => handleToggleCard(card)}
                      className="w-4 h-4 accent-orange-600 rounded"
                    />
                    <span>{card.enabled ? 'Channel Active' : 'Enable Channel'}</span>
                  </label>
                ) : (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Server environment key
                  </span>
                )}

                {card.testChannel && (
                  <button
                    type="button"
                    disabled={isTesting}
                    onClick={() => handlePing(card)}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                    <span>{isTesting ? 'Pinging...' : 'Send Test Ping'}</span>
                  </button>
                )}
              </div>

              {pingFeedback[card.id] && (
                <p className="text-xs font-mono text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#0B0F17] rounded-xl p-2.5 border border-slate-200 dark:border-slate-800">
                  {pingFeedback[card.id]}
                </p>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
};
