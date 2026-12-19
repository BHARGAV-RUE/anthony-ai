import crypto from 'node:crypto';
import { getSupabaseAdminClient, isSupabaseConfigured } from '@/lib/db';
import type { AuthUser } from '@/types/nagmind';

const globalForAuth = globalThis as unknown as { __nagmindSessionSecret?: string };

function getDemoSigningSecret(): string {
  const envSecret = (process.env.CRON_SECRET || '').trim();
  if (envSecret) return envSecret;
  if (!globalForAuth.__nagmindSessionSecret) {
    globalForAuth.__nagmindSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalForAuth.__nagmindSessionSecret;
}

interface DemoTokenPayload {
  sub: string;
  email: string;
  display_name: string;
  exp: number;
}

export function signDemoToken(user: AuthUser): string {
  const payload: DemoTokenPayload = {
    sub: user.id,
    email: user.email,
    display_name: user.display_name,
    exp: Date.now() + 7 * 24 * 60 * 60_000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getDemoSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `demo.${encoded}.${sig}`;
}

function verifyDemoToken(token: string): AuthUser | null {
  if (!token.startsWith('demo.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getDemoSigningSecret())
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf-8'),
    ) as DemoTokenPayload;
    if (!parsed.sub || Date.now() > parsed.exp) return null;
    return {
      id: parsed.sub,
      email: parsed.email || '',
      display_name: parsed.display_name || parsed.email?.split('@')[0] || 'User',
    };
  } catch {
    return null;
  }
}

export async function requireAuthenticatedUser(req: Request): Promise<AuthUser | null> {
  const authHeader = req.headers.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match ? match[1].trim() : '';
  if (!token) return null;

  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdminClient();
    if (!sb) return null;
    const { data, error } = await sb.auth.getUser(token);
    if (error || !data?.user) return null;
    const metaName =
      typeof data.user.user_metadata?.display_name === 'string'
        ? data.user.user_metadata.display_name
        : '';
    return {
      id: data.user.id,
      email: data.user.email || '',
      display_name: metaName || data.user.email?.split('@')[0] || 'User',
    };
  }

  return verifyDemoToken(token);
}
