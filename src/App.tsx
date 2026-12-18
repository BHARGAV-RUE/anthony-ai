import { useCallback, useEffect, useState } from 'react';
import {
  CheckSquare,
  PlusCircle,
  History,
  SlidersHorizontal,
  Bell,
  Sun,
  Moon,
} from 'lucide-react';
import { TasksView } from './components/TasksView';
import { QuickAddView } from './components/QuickAddView';
import { LogsView } from './components/LogsView';
import { SettingsView } from './components/SettingsView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { useTheme } from './hooks/useTheme';
import type {
  AppSettingsResponse,
  EscalationLog,
  IntegrationStatusCard,
  ParsedTaskInput,
  RuntimeSettings,
  Task,
} from './types/nagmind';

type Screen = 'tasks' | 'add' | 'logs' | 'settings';

const DEFAULT_SETTINGS: RuntimeSettings = {
  whatsappProvider: 'mock',
  whatsappEnabled: true,
  telegramEnabled: true,
  ntfyEnabled: true,
  step1DelayMinutes: 0,
  step2DelayMinutes: 10,
  step3DelayMinutes: 20,
};

export default function App() {
  const [screen, setScreen] = useState<Screen>('tasks');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [logs, setLogs] = useState<EscalationLog[]>([]);
  const [settings, setSettings] = useState<RuntimeSettings>(DEFAULT_SETTINGS);
  const [integrations, setIntegrations] = useState<IntegrationStatusCard[]>([]);
  const [loading, setLoading] = useState(true);
  const { theme, toggleTheme } = useTheme();

  const refreshAll = useCallback(async () => {
    try {
      const [tasksRes, logsRes, settingsRes] = await Promise.all([
        fetch('/api/tasks'),
        fetch('/api/logs'),
        fetch('/api/settings'),
      ]);
      if (tasksRes.ok) {
        const tData = await tasksRes.json();
        setTasks(tData.tasks || []);
      }
      if (logsRes.ok) {
        const lData = await logsRes.json();
        setLogs(lData.logs || []);
      }
      if (settingsRes.ok) {
        const sData = (await settingsRes.json()) as AppSettingsResponse;
        setSettings(sData.settings);
        setIntegrations(sData.integrations);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
    const timer = window.setInterval(refreshAll, 30_000);
    return () => window.clearInterval(timer);
  }, [refreshAll]);

  const handleCreateTask = async (input: ParsedTaskInput) => {
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to save task');
    }
    await refreshAll();
  };

  const handleDone = async (id: number) => {
    await fetch(`/api/tasks/${id}/done`, { method: 'POST' });
    await refreshAll();
  };

  const handleSnooze = async (id: number, minutes: number) => {
    await fetch(`/api/tasks/${id}/snooze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ minutes }),
    });
    await refreshAll();
  };

  const handleTriggerAlert = async (id: number) => {
    await fetch(`/api/tasks/${id}/trigger-alert`, { method: 'POST' });
    await refreshAll();
  };

  const handleDelete = async (id: number) => {
    await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
    await refreshAll();
  };

  const handleClearLogs = async () => {
    await fetch('/api/logs', { method: 'DELETE' });
    await refreshAll();
  };

  const handleSaveSettings = async (next: RuntimeSettings) => {
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(next),
    });
    if (res.ok) {
      const data = (await res.json()) as AppSettingsResponse;
      setSettings(data.settings);
      setIntegrations(data.integrations);
    }
  };

  const handleTestChannel = async (channelId: string) => {
    const res = await fetch(`/api/channels/${encodeURIComponent(channelId)}/test`, {
      method: 'POST',
    });
    const data = await res.json();
    await refreshAll();
    if (!res.ok) return data.error || 'Test ping failed';
    return `${data.log.status}: ${data.log.responseDetail}`;
  };

  const handleSimulateWebhookReply = async (text: string) => {
    const res = await fetch('/api/webhook/whatsapp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    const data = await res.json();
    await refreshAll();
    if (data.handled) {
      return `Acknowledged "${data.task?.title}" (${data.command?.action}).`;
    }
    return 'Reply logged as unrecognized or no active task found.';
  };

  const handleRunSchedulerTick = async () => {
    await fetch('/api/cron/tick', { method: 'POST' });
    await refreshAll();
  };

  const navItems: Array<{
    id: Screen;
    label: string;
    Icon: React.FC<{ className?: string }>;
  }> = [
    { id: 'tasks', label: 'Tasks', Icon: CheckSquare },
    { id: 'add', label: 'Quick Add', Icon: PlusCircle },
    { id: 'logs', label: 'Logs', Icon: History },
    { id: 'settings', label: 'Settings', Icon: SlidersHorizontal },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 pb-24 md:pb-12">
      {/* Mobile Top Bar (<= 56px, visible < md) */}
      <header className="md:hidden sticky top-0 z-30 h-14 px-4 flex items-center justify-between bg-white/90 dark:bg-[#0B0F17]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setScreen('tasks')}
          className="inline-flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0"
        >
          <Bell className="w-5 h-5 text-orange-600 dark:text-orange-400" />
          <span>NagMind</span>
        </button>

        <div className="flex items-center gap-1.5">
          <PWAInstallButton />
          <button
            type="button"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={toggleTheme}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Desktop Top Header (3-Zone Top Bar Contract: Brand — Nav Links — 1 Primary Action) */}
      <header className="hidden md:block sticky top-0 z-30 bg-white/90 dark:bg-[#0B0F17]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto h-16 px-6 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setScreen('tasks')}
            className="inline-flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0"
          >
            <Bell className="w-5 h-5 text-orange-600 dark:text-orange-400" />
            <span>NagMind</span>
          </button>

          <nav aria-label="Primary navigation" className="flex items-center gap-7">
            {navItems.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setScreen(id)}
                className={`min-h-[44px] text-sm font-medium transition whitespace-nowrap shrink-0 border-b-2 ${
                  screen === id
                    ? 'text-slate-900 dark:text-slate-50 border-orange-600 dark:border-orange-400 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setScreen('add')}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-500 transition whitespace-nowrap shrink-0"
            >
              New Reminder
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-8">
        {screen === 'tasks' && (
          <TasksView
            tasks={tasks}
            settings={settings}
            loading={loading}
            onDone={handleDone}
            onSnooze={handleSnooze}
            onTriggerAlert={handleTriggerAlert}
            onDelete={handleDelete}
            onOpenQuickAdd={() => setScreen('add')}
            onRunSchedulerTick={handleRunSchedulerTick}
          />
        )}

        {screen === 'add' && (
          <QuickAddView
            onCreateTask={handleCreateTask}
            onSavedNavigate={() => setScreen('tasks')}
          />
        )}

        {screen === 'logs' && (
          <LogsView
            logs={logs}
            onClearLogs={handleClearLogs}
            onSimulateWebhookReply={handleSimulateWebhookReply}
          />
        )}

        {screen === 'settings' && (
          <SettingsView
            settings={settings}
            integrations={integrations}
            theme={theme}
            onToggleTheme={toggleTheme}
            onSaveSettings={handleSaveSettings}
            onTestChannel={handleTestChannel}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Tab Bar (64px) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-white/95 dark:bg-[#0B0F17]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 items-center"
      >
        {navItems.map(({ id, label, Icon }) => {
          const active = screen === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setScreen(id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition ${
                active
                  ? 'text-orange-600 dark:text-orange-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                {label}
              </span>
            </button>
          );
        })}
      </nav>

      <OfflineIndicator />
    </div>
  );
}
