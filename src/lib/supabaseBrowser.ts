import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseRuntimeConfig {
  url?: string | null;
  anonKey?: string | null;
}

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function resolveSupabasePublicConfig(runtime?: SupabaseRuntimeConfig): {
  url: string;
  anonKey: string;
  error: string | null;
} {
  const url = ((runtime?.url || process.env.NEXT_PUBLIC_SUPABASE_URL) || '').trim();
  const anonKey = (
    (runtime?.anonKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) ||
    ''
  ).trim();

  if (!url || !anonKey) {
    const missing: string[] = [];
    if (!url) missing.push('NEXT_PUBLIC_SUPABASE_URL');
    if (!anonKey) missing.push('NEXT_PUBLIC_SUPABASE_ANON_KEY');
    return {
      url,
      anonKey,
      error: `Missing Supabase browser Auth config: ${missing.join(', ')}.`,
    };
  }

  if (!isValidHttpUrl(url)) {
    return {
      url,
      anonKey,
      error: 'Invalid NEXT_PUBLIC_SUPABASE_URL format (expected https://... URL).',
    };
  }

  return { url, anonKey, error: null };
}

export function isSupabaseAuthConfigured(runtime?: SupabaseRuntimeConfig): boolean {
  return resolveSupabasePublicConfig(runtime).error === null;
}

export function getSupabaseBrowserClient(
  runtime?: SupabaseRuntimeConfig,
): SupabaseClient | null {
  const resolved = resolveSupabasePublicConfig(runtime);
  if (resolved.error) return null;

  const key = `${resolved.url}::${resolved.anonKey.slice(0, 12)}`;
  if (cachedClient && cachedKey === key) return cachedClient;

  try {
    cachedClient = createClient(resolved.url, resolved.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    cachedKey = key;
    return cachedClient;
  } catch {
    return null;
  }
}
