import { NextResponse } from 'next/server';
import {
  createDemoUser,
  findDemoUserByEmail,
  findDemoUserById,
  isSupabaseConfigured,
  verifyDemoPassword,
} from '@/lib/db';
import { signDemoToken } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (isSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Demo auth is disabled when Supabase Auth is configured.' },
      { status: 404 },
    );
  }

  try {
    const body = (await req.json()) as {
      mode?: 'login' | 'signup' | 'demo_switch';
      email?: string;
      password?: string;
      displayName?: string;
      userId?: string;
    };

    if (body.mode === 'demo_switch') {
      const target = findDemoUserById((body.userId || '').trim());
      if (!target || !target.isQuickDemo) {
        return NextResponse.json({ error: 'Demo account not found.' }, { status: 404 });
      }
      const user = {
        id: target.id,
        email: target.email,
        display_name: target.display_name,
      };
      return NextResponse.json({ user, token: signDemoToken(user) });
    }

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'Valid email address is required.' }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json(
        { error: 'Password must be at least 6 characters.' },
        { status: 400 },
      );
    }

    if (body.mode === 'signup') {
      const user = createDemoUser(email, password, body.displayName || '');
      return NextResponse.json({ user, token: signDemoToken(user) }, { status: 201 });
    }

    const existing = findDemoUserByEmail(email);
    if (!existing || !existing.passwordHash || !verifyDemoPassword(password, existing.passwordHash)) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }
    const user = {
      id: existing.id,
      email: existing.email,
      display_name: existing.display_name,
    };
    return NextResponse.json({ user, token: signDemoToken(user) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Authentication failed.' },
      { status: 400 },
    );
  }
}
