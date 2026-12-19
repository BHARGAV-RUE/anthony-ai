import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/auth';
import { createTask, listTasks } from '@/lib/db';
import { toKolkataIso } from '@/lib/nagEngine';
import type { ParsedTaskInput, Priority } from '@/types/nagmind';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const user = await requireAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  try {
    const tasks = await listTasks(user.id);
    return NextResponse.json({ tasks });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load tasks.' },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  const user = await requireAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  try {
    const body = (await req.json()) as Partial<ParsedTaskInput>;
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) {
      return NextResponse.json({ error: 'Task title is required.' }, { status: 400 });
    }

    const validPriorities: Priority[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
    const priority: Priority = validPriorities.includes(body.priority as Priority)
      ? (body.priority as Priority)
      : 'MEDIUM';

    const due_time =
      typeof body.due_time === 'string' && !Number.isNaN(Date.parse(body.due_time))
        ? body.due_time
        : toKolkataIso(new Date(Date.now() + 15 * 60_000));

    const task = await createTask(user.id, {
      title,
      notes: typeof body.notes === 'string' ? body.notes : '',
      due_time,
      repeat_interval_minutes: Math.max(
        1,
        Math.min(1440, Number(body.repeat_interval_minutes) || 10),
      ),
      priority,
      escalation_enabled: body.escalation_enabled !== false,
    });

    return NextResponse.json({ task }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create task.' },
      { status: 500 },
    );
  }
}
