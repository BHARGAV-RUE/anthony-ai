'use client';

import React, { useState } from 'react';
import { Bell, LogIn, Moon, Sun, UserPlus, Users } from 'lucide-react';
import {
  getSupabaseBrowserClient,
  type SupabaseRuntimeConfig,
} from '@/lib/supabaseBrowser';
import type { AuthUser } from '@/types/nagmind';
import type { ThemeMode } from '@/hooks/useTheme';

interface AuthScreenProps {
  supabaseAuthEnabled: boolean;
  supabaseRuntimeConfig?: SupabaseRuntimeConfig;
  configError?: string | null;
  demoMode: boolean;
  demoAccounts: AuthUser[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onAuthenticated: (user: AuthUser, token: string) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  supabaseAuthEnabled,
  supabaseRuntimeConfig,
  configError,
  demoMode,
  demoAccounts,
  theme,
  onToggleTheme,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!email.trim() || !password) {
      setErrorMsg('Enter both email and password.');
      return;
    }

    setBusy(true);
    try {
      if (supabaseAuthEnabled) {
        const sb = getSupabaseBrowserClient(supabaseRuntimeConfig);
        if (!sb) {
          setErrorMsg(
            'Supabase client configuration is missing or invalid. Check NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.',
          );
          return;
        }

        if (mode === 'signup') {
          const { data, error } = await sb.auth.signUp({
            email: email.trim(),
            password,
            options: {
              data: {
                display_name: displayName.trim() || email.trim().split('@')[0],
              },
            },
          });
          if (error) {
            setErrorMsg(error.message);
            return;
          }
          if (data.session && data.user) {
            onAuthenticated(
              {
                id: data.user.id,
                email: data.user.email || email.trim(),
                display_name:
                  (data.user.user_metadata?.display_name as string) ||
                  displayName.trim() ||
                  email.trim().split('@')[0],
              },
              data.session.access_token,
            );
          } else {
            setInfoMsg('Account created. Check your inbox to confirm your email, then sign in.');
            setMode('login');
          }
          return;
        }

        const { data, error } = await sb.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        if (data.session && data.user) {
          onAuthenticated(
            {
              id: data.user.id,
              email: data.user.email || email.trim(),
              display_name:
                (data.user.user_metadata?.display_name as string) ||
                email.trim().split('@')[0],
            },
            data.session.access_token,
          );
        }
        return;
      }

      if (demoMode) {
        const res = await fetch('/api/auth/demo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode,
            email: email.trim(),
            password,
            displayName: displayName.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error || 'Authentication failed.');
          return;
        }
        onAuthenticated(data.user as AuthUser, data.token as string);
        return;
      }

      setErrorMsg('Supabase Auth environment variables are incomplete.');
    } catch {
      setErrorMsg('Unable to reach authentication service.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickDemo = async (userId: string) => {
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await fetch('/api/auth/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'demo_switch', userId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to launch demo user.');
        return;
      }
      onAuthenticated(data.user as AuthUser, data.token as string);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="h-16 px-4 sm:px-6 max-w-5xl w-full mx-auto flex items-center justify-between">
        <div className="inline-flex items-center gap-2 text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
          <Bell className="w-5 h-5 text-orange-600 dark:text-orange-400" />
          <span>NagMind</span>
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
        <div className="w-full max-w-md space-y-5">
          <div className="space-y-1.5 text-center sm:text-left">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              {mode === 'login' ? 'Sign in to NagMind' : 'Create your NagMind account'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Private reminders and personal WhatsApp, Telegram, and ntfy escalation channels per user.
            </p>
          </div>

          {configError && (
            <div
              role="alert"
              data-testid="auth-config-error"
              className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs leading-relaxed text-rose-700 dark:text-rose-300"
            >
              <strong className="font-semibold block mb-0.5">Authentication Configuration Issue</strong>
              <span>{configError}</span>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-5 sm:p-6 space-y-5">
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                }}
                className={`flex-1 min-h-[40px] rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white dark:bg-[#1C2536] text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => {
                  setMode('signup');
                  setErrorMsg(null);
                }}
                className={`flex-1 min-h-[40px] rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                  mode === 'signup'
                    ? 'bg-white dark:bg-[#1C2536] text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Sign Up
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'signup' && (
                <div>
                  <label
                    htmlFor="auth-display-name"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Display Name
                  </label>
                  <input
                    id="auth-display-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g., Bhargav"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              {errorMsg && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
                >
                  {errorMsg}
                </p>
              )}

              {infoMsg && (
                <p
                  role="status"
                  className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300"
                >
                  {infoMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[48px] rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-500 disabled:opacity-50 transition flex items-center justify-center gap-2"
              >
                {mode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                <span>
                  {busy
                    ? 'Please wait...'
                    : mode === 'login'
                      ? 'Sign In'
                      : 'Create Account'}
                </span>
              </button>
            </form>

            {demoMode && demoAccounts.length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <Users className="w-3.5 h-3.5" />
                  <span>Demo Preview Fallback (Supabase keys not set)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {demoAccounts.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      disabled={busy}
                      onClick={() => handleQuickDemo(acc.id)}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-left hover:border-orange-500/60 transition"
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {acc.display_name}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {acc.email}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
