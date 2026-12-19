import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/auth';
import { clearLogs, listLogs } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const user = await requireAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  try {
    const logs = await listLogs(user.id);
    return NextResponse.json({ logs });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load logs.' },
      { status: 500 },
    );
  }
}

export async function DELETE(req: Request) {
  const user = await requireAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  try {
    await clearLogs(user.id);
    return NextResponse.json({ cleared: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to clear logs.' },
      { status: 500 },
    );
  }
}
