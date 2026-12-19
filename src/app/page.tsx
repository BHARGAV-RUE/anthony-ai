'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  CheckSquare,
  History,
  LogOut,
  Moon,
  PlusCircle,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { AuthScreen } from '@/components/AuthScreen';
import { TasksView } from '@/components/TasksView';
import { QuickAddView } from '@/components/QuickAddView';
import { LogsView } from '@/components/LogsView';
import { SettingsView } from '@/components/SettingsView';
import { OfflineIndicator, PWAInstallButton } from '@/components/PWAInstallButton';
import { getSupabaseBrowserClient } from '@/lib/supabaseBrowser';
import { useTheme } from '@/hooks/useTheme';
import type {
  AuthUser,
  EscalationLog,
  IntegrationStatusCard,
  ParsedTaskInput,
  SettingsApiResponse,
  Task,
  UserProfile,
} from '@/types/nagmind';

type Screen = 'tasks' | 'add' | 'logs' | 'settings';

const DEFAULT_PROFILE: UserProfile = {
  user_id: '',
  display_name: '',
  whatsapp_number: '',
  whatsapp_provider: 'meta',
  callmebot_wa_api_key: null,
  telegram_user: null,
  ntfy_topic: null,
  whatsapp_enabled: true,
  telegram_enabled: true,
  ntfy_enabled: true,
  step1_delay_min: 0,
  step2_delay_min: 10,
  step3_delay_min: 20,
};

export default function HomePage() {
  const [authReady, setAuthReady] = useState(false);
  const [supabaseAuthEnabled, setSupabaseAuthEnabled] = useState(false);
  const [supabaseRuntimeConfig, setSupabaseRuntimeConfig] = useState<{
    url: string | null;
    anonKey: string | null;
  }>({ url: null, anonKey: null });
  const [authConfigError, setAuthConfigError] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<AuthUser[]>([]);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const [screen, setScreen] = useState<Screen>('tasks');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [logs, setLogs] = useState<EscalationLog[]>([]);
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [integrations, setIntegrations] = useState<IntegrationStatusCard[]>([]);
  const [loading, setLoading] = useState(false);
  const syncVersionRef = useRef(0);
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    (async () => {
      try {
        const res = await fetch('/api/auth/config', {
          cache: 'no-store',
          signal: AbortSignal.timeout(8_000),
        });
        if (!res.ok) {
          throw new Error(`Auth config endpoint returned HTTP ${res.status}.`);
        }
        const cfg = (await res.json()) as {
          supabaseAuthEnabled: boolean;
          supabaseUrl?: string | null;
          supabaseAnonKey?: string | null;
          demoMode: boolean;
          demoAccounts: AuthUser[];
          configError?: string | null;
        };
        if (!active) return;

        setSupabaseAuthEnabled(cfg.supabaseAuthEnabled);
        setSupabaseRuntimeConfig({
          url: cfg.supabaseUrl || null,
          anonKey: cfg.supabaseAnonKey || null,
        });
        setAuthConfigError(cfg.configError || null);
        setDemoMode(cfg.demoMode);
        setDemoAccounts(cfg.demoAccounts || []);

        if (cfg.supabaseAuthEnabled) {
          const sb = getSupabaseBrowserClient({
            url: cfg.supabaseUrl,
            anonKey: cfg.supabaseAnonKey,
          });
          if (!sb) {
            setAuthConfigError(
              'Supabase Auth client could not be initialized. Verify NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.',
            );
          } else {
            const sessionPromise = sb.auth.getSession();
            const timeoutPromise = new Promise<never>((_, reject) =>
              window.setTimeout(
                () => reject(new Error('Supabase Auth session check timed out.')),
                6_000,
              ),
            );
            try {
              const { data, error } = await Promise.race([sessionPromise, timeoutPromise]);
              if (error) {
                setAuthConfigError(`Supabase Auth error: ${error.message}`);
              } else if (active && data.session?.user) {
                setToken(data.session.access_token);
                setUser({
                  id: data.session.user.id,
                  email: data.session.user.email || '',
                  display_name:
                    (data.session.user.user_metadata?.display_name as string) ||
                    data.session.user.email?.split('@')[0] ||
                    'User',
                });
              }
            } catch (sessionErr) {
              if (active) {
                setAuthConfigError(
                  sessionErr instanceof Error
                    ? sessionErr.message
                    : 'Unable to reach Supabase Auth.',
                );
              }
            }

            const sub = sb.auth.onAuthStateChange((_event, session) => {
              if (!active) return;
              if (session?.user) {
                setToken(session.access_token);
                setUser({
                  id: session.user.id,
                  email: session.user.email || '',
                  display_name:
                    (session.user.user_metadata?.display_name as string) ||
                    session.user.email?.split('@')[0] ||
                    'User',
                });
              } else {
                setToken(null);
                setUser(null);
              }
            });
            unsubscribe = () => sub.data.subscription.unsubscribe();
          }
        }
      } catch (err) {
        if (active) {
          setAuthConfigError(
            err instanceof Error
              ? `Failed to load auth configuration: ${err.message}`
              : 'Failed to load auth configuration.',
          );
        }
      } finally {
        if (active) setAuthReady(true);
      }
    })();

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const authFetch = useCallback(
    (input: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      if (token) headers.set('Authorization', `Bearer ${token}`);
      return fetch(input, { ...init, headers, cache: 'no-store' });
    },
    [token],
  );

  const refreshAll = useCallback(async () => {
    if (!token) return;
    const versionAtStart = syncVersionRef.current;
    setLoading(true);
    try {
      const [tasksRes, logsRes, settingsRes] = await Promise.all([
        authFetch('/api/tasks'),
        authFetch('/api/logs'),
        authFetch('/api/settings'),
      ]);

      if (versionAtStart !== syncVersionRef.current) return;

      if (tasksRes.status === 401 || logsRes.status === 401 || settingsRes.status === 401) {
        setUser(null);
        setToken(null);
        return;
      }

      if (tasksRes.ok) {
        const tData = await tasksRes.json();
        setTasks(tData.tasks || []);
      }
      if (logsRes.ok) {
        const lData = await logsRes.json();
        setLogs(lData.logs || []);
      }
      if (settingsRes.ok) {
        const sData = (await settingsRes.json()) as SettingsApiResponse;
        setProfile(sData.profile);
        setIntegrations(sData.integrations);
      }
    } finally {
      setLoading(false);
    }
  }, [authFetch, token]);

  useEffect(() => {
    if (!user || !token) return;
    refreshAll();
    const timer = window.setInterval(refreshAll, 30_000);
    return () => window.clearInterval(timer);
  }, [user, token, refreshAll]);

  const handleAuthenticated = (nextUser: AuthUser, nextToken: string) => {
    syncVersionRef.current += 1;
    setTasks([]);
    setLogs([]);
    setProfile({
      ...DEFAULT_PROFILE,
      user_id: nextUser.id,
      display_name: nextUser.display_name,
    });
    setIntegrations([]);
    setUser(nextUser);
    setToken(nextToken);
    setScreen('tasks');
  };

  const handleLogout = async () => {
    syncVersionRef.current += 1;
    if (supabaseAuthEnabled) {
      const sb = getSupabaseBrowserClient(supabaseRuntimeConfig);
      await sb?.auth.signOut();
    }
    setUser(null);
    setToken(null);
    setTasks([]);
    setLogs([]);
    setProfile(DEFAULT_PROFILE);
    setIntegrations([]);
    setScreen('tasks');
  };

  const handleParseTask = async (text: string) => {
    const res = await authFetch('/api/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to parse reminder.');
    }
    return data as { mode: string; notice?: string; parsed: ParsedTaskInput };
  };

  const handleCreateTask = async (input: ParsedTaskInput) => {
    syncVersionRef.current += 1;
    const res = await authFetch('/api/tasks', {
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
    syncVersionRef.current += 1;
    await authFetch(`/api/tasks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'DONE' }),
    });
    await refreshAll();
  };

  const handleSnooze = async (id: number, minutes: number) => {
    syncVersionRef.current += 1;
    await authFetch(`/api/tasks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'SNOOZED', snooze_minutes: minutes }),
    });
    await refreshAll();
  };

  const handleTriggerAlert = async (id: number) => {
    syncVersionRef.current += 1;
    await authFetch(`/api/tasks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trigger_alert: true }),
    });
    await refreshAll();
  };

  const handleDelete = async (id: number) => {
    syncVersionRef.current += 1;
    await authFetch(`/api/tasks/${id}`, { method: 'DELETE' });
    await refreshAll();
  };

  const handleClearLogs = async () => {
    syncVersionRef.current += 1;
    await authFetch('/api/logs', { method: 'DELETE' });
    await refreshAll();
  };

  const handleSaveProfile = async (next: UserProfile): Promise<UserProfile> => {
    syncVersionRef.current += 1;
    const res = await authFetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(next),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<SettingsApiResponse> & {
      error?: string;
    };
    if (!res.ok || !data.profile) {
      throw new Error(data.error || 'Failed to save notification profile.');
    }
    setProfile(data.profile);
    if (data.integrations) {
      setIntegrations(data.integrations);
    }
    return data.profile;
  };

  const handleTestChannel = async (
    channelId: string,
  ): Promise<{ status: 'SUCCESS' | 'FAILED' | 'MOCKED' | 'SKIPPED'; message: string }> => {
    try {
      const res = await authFetch('/api/test-channel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: channelId }),
      });
      const data = await res.json().catch(() => ({}));
      await refreshAll();
      if (!res.ok) {
        return {
          status: 'FAILED',
          message: data.error || `Test failed (HTTP ${res.status}).`,
        };
      }
      const status = (data.status || data.log?.status || 'FAILED') as
        | 'SUCCESS'
        | 'FAILED'
        | 'MOCKED'
        | 'SKIPPED';
      const message = String(data.message || data.log?.response_snippet || 'No response message.');
      return { status, message };
    } catch (err) {
      return {
        status: 'FAILED',
        message: err instanceof Error ? err.message : 'Network error calling test endpoint.',
      };
    }
  };

  const handleSimulateWebhookReply = async (text: string, fromPhone?: string) => {
    const res = await authFetch('/api/webhook/whatsapp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, from: fromPhone }),
    });
    const data = await res.json();
    await refreshAll();
    if (data.handled) {
      return `Acknowledged "${data.task?.title}" for ${data.matchedUser || 'user'} (${data.command?.action}).`;
    }
    return data.reason || 'Reply logged as unrecognized or no active task found.';
  };

  const handleRunSchedulerTick = async () => {
    const res = await fetch('/api/tick', { method: 'POST' });
    const data = await res.json();
    await refreshAll();
    if (!res.ok) {
      return data.error || 'Tick protected by CRON_SECRET — call via cron-job.org with secret.';
    }
    return `Checked ${data.checked} task(s), triggered ${data.triggered} alert(s) (${data.mocked} mocked).`;
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#0B0F17] text-slate-500 dark:text-slate-400 flex items-center justify-center text-sm">
        Loading NagMind...
      </div>
    );
  }

  if (!user || !token) {
    return (
      <AuthScreen
        supabaseAuthEnabled={supabaseAuthEnabled}
        supabaseRuntimeConfig={supabaseRuntimeConfig}
        configError={authConfigError}
        demoMode={demoMode}
        demoAccounts={demoAccounts}
        theme={theme}
        onToggleTheme={toggleTheme}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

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
      {/* Mobile Top Bar (<= 56px) */}
      <header className="md:hidden sticky top-0 z-30 h-14 px-4 flex items-center justify-between bg-white/90 dark:bg-[#0B0F17]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setScreen('tasks')}
          className="inline-flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0"
        >
          <Bell className="w-5 h-5 text-orange-600 dark:text-orange-400" />
          <span>NagMind</span>
        </button>

        <div className="flex items-center gap-1">
          <PWAInstallButton />
          <button
            type="button"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={toggleTheme}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
          <button
            type="button"
            aria-label="Sign out"
            onClick={handleLogout}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Desktop 3-Zone Top Bar */}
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

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[44px] px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition whitespace-nowrap shrink-0"
            >
              Sign out
            </button>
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

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-8">
        {screen === 'tasks' && (
          <TasksView
            tasks={tasks}
            profile={profile}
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
            onParseTask={handleParseTask}
            onCreateTask={handleCreateTask}
            onSavedNavigate={() => setScreen('tasks')}
          />
        )}

        {screen === 'logs' && (
          <LogsView
            logs={logs}
            defaultPhone={profile.whatsapp_number}
            onClearLogs={handleClearLogs}
            onSimulateWebhookReply={handleSimulateWebhookReply}
          />
        )}

        {screen === 'settings' && (
          <SettingsView
            user={user}
            profile={profile}
            integrations={integrations}
            theme={theme}
            onToggleTheme={toggleTheme}
            onSaveProfile={handleSaveProfile}
            onTestChannel={handleTestChannel}
            onLogout={handleLogout}
          />
        )}
      </main>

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
