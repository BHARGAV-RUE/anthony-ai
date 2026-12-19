import { NextResponse } from 'next/server';
import { listDemoQuickAccounts } from '@/lib/db';

export const dynamic = 'force-dynamic';

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function GET() {
  const serverUrl = (process.env.SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const publicUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const publicAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();

  const anySupabaseSet = Boolean(serverUrl || serviceKey || publicUrl || publicAnonKey);

  const missingEnvVars: string[] = [];
  const invalidEnvVars: string[] = [];

  if (anySupabaseSet) {
    if (!serverUrl) missingEnvVars.push('SUPABASE_URL');
    else if (!isValidHttpUrl(serverUrl)) invalidEnvVars.push('SUPABASE_URL');

    if (!serviceKey) missingEnvVars.push('SUPABASE_SERVICE_ROLE_KEY');

    if (!publicUrl) missingEnvVars.push('NEXT_PUBLIC_SUPABASE_URL');
    else if (!isValidHttpUrl(publicUrl)) invalidEnvVars.push('NEXT_PUBLIC_SUPABASE_URL');

    if (!publicAnonKey) missingEnvVars.push('NEXT_PUBLIC_SUPABASE_ANON_KEY');
  }

  const supabaseAuthEnabled =
    anySupabaseSet && missingEnvVars.length === 0 && invalidEnvVars.length === 0;

  let configError: string | null = null;
  if (anySupabaseSet && !supabaseAuthEnabled) {
    const parts: string[] = [];
    if (missingEnvVars.length > 0) {
      parts.push(`Missing: ${missingEnvVars.join(', ')}`);
    }
    if (invalidEnvVars.length > 0) {
      parts.push(`Invalid URL format: ${invalidEnvVars.join(', ')}`);
    }
    configError = `Supabase Auth environment variables are incomplete or invalid (${parts.join('; ')}).`;
  }

  return NextResponse.json({
    supabaseAuthEnabled,
    supabaseUrl: supabaseAuthEnabled ? publicUrl : null,
    supabaseAnonKey: supabaseAuthEnabled ? publicAnonKey : null,
    demoMode: !anySupabaseSet,
    demoAccounts: !anySupabaseSet ? listDemoQuickAccounts() : [],
    configError,
    missingEnvVars,
    invalidEnvVars,
  });
}
