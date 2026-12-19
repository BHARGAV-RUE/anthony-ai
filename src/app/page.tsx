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
import { OnboardingView } from '@/components/OnboardingView';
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
  const [authSlow, setAuthSlow] = useState(false);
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
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [onboardingSkipped, setOnboardingSkipped] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const syncVersionRef = useRef(0);
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    let active = true;
    let settled = false;
    let unsubscribe: (() => void) | undefined;
    const controller = new AbortController();

    const finish = () => {
      if (!active || settled) return;
      settled = true;
      setAuthReady(true);
    };

    const slowTimer = window.setTimeout(() => {
      if (active && !settled) setAuthSlow(true);
    }, 2_500);

    const fetchTimeout = window.setTimeout(() => {
      controller.abort();
    }, 6_000);

    const hardFallbackTimer = window.setTimeout(() => {
      if (active && !settled) {
        setAuthConfigError(
          'Sign-in check took too long to respond. Continue below or refresh to retry.',
        );
        finish();
      }
    }, 7_500);

    (async () => {
      try {
        const res = await fetch('/api/auth/config', {
          cache: 'no-store',
          signal: controller.signal,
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
            setAuthConfigError('Sign-in service could not be started. Please refresh to retry.');
          } else {
            const sessionPromise = sb.auth.getSession();
            const timeoutPromise = new Promise<never>((_, reject) =>
              window.setTimeout(
                () => reject(new Error('Supabase Auth session check timed out.')),
                5_000,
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

            try {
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
            } catch {
              // Non-fatal: login form still works without live listener
            }
          }
        }
      } catch (err) {
        if (active) {
          setAuthConfigError(
            err instanceof Error
              ? err.name === 'AbortError'
                ? 'Timed out while loading authentication configuration.'
                : `Failed to load auth configuration: ${err.message}`
              : 'Failed to load auth configuration.',
          );
        }
      } finally {
        window.clearTimeout(slowTimer);
        window.clearTimeout(fetchTimeout);
        window.clearTimeout(hardFallbackTimer);
        finish();
      }
    })();

    return () => {
      active = false;
      window.clearTimeout(slowTimer);
      window.clearTimeout(fetchTimeout);
      window.clearTimeout(hardFallbackTimer);
      controller.abort();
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
      const results = await Promise.allSettled([
        authFetch('/api/tasks'),
        authFetch('/api/logs'),
        authFetch('/api/settings'),
      ]);

      if (versionAtStart !== syncVersionRef.current) return;

      const [tasksResult, logsResult, settingsResult] = results;
      let anyUnauthorized = false;
      let anyNetworkFailure = false;
      let anySuccess = false;

      if (tasksResult.status === 'fulfilled') {
        if (tasksResult.value.status === 401) {
          anyUnauthorized = true;
        } else if (tasksResult.value.ok) {
          const tData = await tasksResult.value.json().catch(() => null);
          if (tData) {
            setTasks(tData.tasks || []);
            anySuccess = true;
          }
        }
      } else {
        anyNetworkFailure = true;
      }

      if (logsResult.status === 'fulfilled') {
        if (logsResult.value.status === 401) {
          anyUnauthorized = true;
        } else if (logsResult.value.ok) {
          const lData = await logsResult.value.json().catch(() => null);
          if (lData) {
            setLogs(lData.logs || []);
            anySuccess = true;
          }
        }
      } else {
        anyNetworkFailure = true;
      }

      if (settingsResult.status === 'fulfilled') {
        if (settingsResult.value.status === 401) {
          anyUnauthorized = true;
        } else if (settingsResult.value.ok) {
          const sData = (await settingsResult.value.json().catch(() => null)) as SettingsApiResponse | null;
          if (sData) {
            setProfile(sData.profile);
            setIntegrations(sData.integrations);
            setSettingsLoaded(true);
            anySuccess = true;
          }
        }
      } else {
        anyNetworkFailure = true;
      }

      if (anyUnauthorized) {
        setUser(null);
        setToken(null);
        setSyncError(null);
        return;
      }

      if (anyNetworkFailure) {
        setSyncError('Connection interrupted while syncing. Retrying automatically.');
      } else if (anySuccess) {
        setSyncError(null);
      }
    } catch {
      if (versionAtStart === syncVersionRef.current) {
        setSyncError('Connection interrupted while syncing. Retrying automatically.');
      }
    } finally {
      setLoading(false);
    }
  }, [authFetch, token]);

  useEffect(() => {
    if (!user || !token) return;
    void refreshAll();
    const timer = window.setInterval(() => {
      void refreshAll();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [user, token, refreshAll]);

  const handleAuthenticated = (nextUser: AuthUser, nextToken: string) => {
    syncVersionRef.current += 1;
    setSyncError(null);
    setSettingsLoaded(false);
    setOnboardingSkipped(false);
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
      try {
        const sb = getSupabaseBrowserClient(supabaseRuntimeConfig);
        await sb?.auth.signOut();
      } catch {
        // Clear local session even if signOut request fails offline
      }
    }
    setUser(null);
    setToken(null);
    setSyncError(null);
    setSettingsLoaded(false);
    setOnboardingSkipped(false);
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
    try {
      await authFetch(`/api/tasks/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'DONE' }),
      });
      await refreshAll();
    } catch {
      setSyncError('Unable to reach the server to mark that task done.');
    }
  };

  const handleSnooze = async (id: number, minutes: number) => {
    syncVersionRef.current += 1;
    try {
      await authFetch(`/api/tasks/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'SNOOZED', snooze_minutes: minutes }),
      });
      await refreshAll();
    } catch {
      setSyncError('Unable to reach the server to snooze that reminder.');
    }
  };

  const handleUpdateTask = async (id: number, patch: Partial<ParsedTaskInput>) => {
    syncVersionRef.current += 1;
    const res = await authFetch(`/api/tasks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Could not update reminder.');
    }
    await refreshAll();
  };

  const handleTriggerAlert = async (id: number) => {
    syncVersionRef.current += 1;
    try {
      await authFetch(`/api/tasks/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trigger_alert: true }),
      });
      await refreshAll();
    } catch {
      setSyncError('Unable to reach the server to trigger an alert.');
    }
  };

  const handleDelete = async (id: number) => {
    syncVersionRef.current += 1;
    try {
      await authFetch(`/api/tasks/${id}`, { method: 'DELETE' });
      await refreshAll();
    } catch {
      setSyncError('Unable to reach the server to delete that task.');
    }
  };

  const handleClearLogs = async () => {
    syncVersionRef.current += 1;
    try {
      await authFetch('/api/logs', { method: 'DELETE' });
      await refreshAll();
    } catch {
      setSyncError('Unable to reach the server to clear logs.');
    }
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
    try {
      const res = await authFetch('/api/webhook/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, from: fromPhone }),
      });
      const data = await res.json().catch(() => ({}));
      await refreshAll();
      if (data.handled) {
        return `Acknowledged "${data.task?.title}" for ${data.matchedUser || 'user'} (${data.command?.action}).`;
      }
      return data.reason || 'Reply logged as unrecognized or no active task found.';
    } catch {
      return 'Network error sending simulated webhook reply.';
    }
  };

  const handleRunSchedulerTick = async () => {
    try {
      const res = await fetch('/api/tick', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      await refreshAll();
      if (!res.ok) {
        return data.error || 'Tick protected by CRON_SECRET — call via cron-job.org with secret.';
      }
      return `Checked ${data.checked} task(s), triggered ${data.triggered} alert(s) (${data.mocked} mocked).`;
    } catch {
      return 'Network error running scheduler tick.';
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#0B0F17] text-slate-600 dark:text-slate-300 flex flex-col items-center justify-center gap-3 px-4 text-center text-sm">
        <p>{authSlow ? 'Still getting things ready...' : 'Loading Anthony-ai...'}</p>
        {authSlow && (
          <button
            type="button"
            onClick={() => setAuthReady(true)}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A26] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            Continue to Sign In
          </button>
        )}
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

  const needsOnboarding =
    settingsLoaded &&
    !onboardingSkipped &&
    !(profile.whatsapp_number || '').trim() &&
    !(profile.telegram_user || '').trim();

  if (needsOnboarding) {
    return (
      <OnboardingView
        profile={profile}
        userEmail={user.email}
        theme={theme}
        onToggleTheme={toggleTheme}
        onSaveProfile={handleSaveProfile}
        onTestChannel={handleTestChannel}
        onComplete={() => {
          setOnboardingSkipped(true);
          setScreen('tasks');
        }}
        onSkip={() => {
          setOnboardingSkipped(true);
          setScreen('tasks');
        }}
      />
    );
  }

  const navItems: Array<{
    id: Screen;
    label: string;
    Icon: React.FC<{ className?: string }>;
  }> = [
    { id: 'tasks', label: 'Reminders', Icon: CheckSquare },
    { id: 'add', label: 'Quick Add', Icon: PlusCircle },
    { id: 'logs', label: 'History', Icon: History },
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
          <span>Anthony-ai</span>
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
            <span>Anthony-ai</span>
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
        {syncError && (
          <div
            role="status"
            data-testid="sync-error-banner"
            className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200"
          >
            <span>{syncError}</span>
            <button
              type="button"
              onClick={() => void refreshAll()}
              className="min-h-[36px] px-3 py-1 rounded-lg border border-amber-500/40 font-semibold hover:bg-amber-500/15 transition whitespace-nowrap"
            >
              Retry Sync
            </button>
          </div>
        )}
        {screen === 'tasks' && (
          <TasksView
            tasks={tasks}
            profile={profile}
            loading={loading}
            onDone={handleDone}
            onSnooze={handleSnooze}
            onUpdateTask={handleUpdateTask}
            onTriggerAlert={handleTriggerAlert}
            onDelete={handleDelete}
            onOpenQuickAdd={() => setScreen('add')}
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
            onClearLogs={handleClearLogs}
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
            onRunSchedulerTick={handleRunSchedulerTick}
            onSimulateWebhookReply={handleSimulateWebhookReply}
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
