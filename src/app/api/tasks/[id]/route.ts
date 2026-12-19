import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/auth';
import {
  addLog,
  deleteTask,
  getTaskById,
  getUserProfile,
  updateTask,
} from '@/lib/db';
import { toKolkataIso } from '@/lib/nagEngine';
import { resolveChannelForStep } from '@/lib/channels/registry';
import type { Priority, Task, TaskStatus } from '@/types/nagmind';

export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await requireAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  const { id } = await context.params;
  const numId = Number(id);
  if (!Number.isInteger(numId)) {
    return NextResponse.json({ error: 'Invalid task ID.' }, { status: 400 });
  }
  const task = await getTaskById(numId, user.id);
  if (!task) {
    return NextResponse.json({ error: 'Task not found.' }, { status: 404 });
  }
  return NextResponse.json({ task });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await requireAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  try {
    const { id } = await context.params;
    const numId = Number(id);
    if (!Number.isInteger(numId)) {
      return NextResponse.json({ error: 'Invalid task ID.' }, { status: 400 });
    }

    const existing = await getTaskById(numId, user.id);
    if (!existing) {
      return NextResponse.json({ error: 'Task not found.' }, { status: 404 });
    }

    const body = (await req.json()) as Partial<Task> & {
      snooze_minutes?: number;
      trigger_alert?: boolean;
    };

    if (body.trigger_alert) {
      const profile = await getUserProfile(user.id, user.display_name);
      const nextStep = Math.min(3, existing.current_escalation_step + 1) as 1 | 2 | 3;
      const channel = resolveChannelForStep(nextStep, profile);
      const result = await channel.send({ task: existing, step: nextStep, profile });

      const updated = await updateTask(numId, user.id, {
        status: existing.status === 'DONE' ? 'ACTIVE' : existing.status,
        completed_at: existing.status === 'DONE' ? null : existing.completed_at,
        current_escalation_step: nextStep,
        last_escalated_at: toKolkataIso(new Date()),
      });

      const log = await addLog({
        user_id: user.id,
        task_id: numId,
        task_title: existing.title,
        step_number: nextStep,
        channel: result.channel,
        status: result.status,
        payload_summary: result.payload_summary,
        response_snippet: result.response_snippet,
      });

      return NextResponse.json({ task: updated, log });
    }

    const patch: Partial<Omit<Task, 'id' | 'created_at' | 'user_id'>> = {};

    if (typeof body.title === 'string' && body.title.trim()) {
      patch.title = body.title.trim();
      patch.current_escalation_step = 0;
    }
    if (typeof body.notes === 'string') {
      patch.notes = body.notes.trim();
    }
    if (typeof body.due_time === 'string' && !Number.isNaN(Date.parse(body.due_time))) {
      patch.due_time = body.due_time;
      patch.current_escalation_step = 0;
    }
    if (typeof body.repeat_interval_minutes === 'number') {
      patch.repeat_interval_minutes = Math.max(1, Math.min(1440, body.repeat_interval_minutes));
    }
    const validPriorities: Priority[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
    if (body.priority && validPriorities.includes(body.priority)) {
      patch.priority = body.priority;
    }
    if (typeof body.escalation_enabled === 'boolean') {
      patch.escalation_enabled = body.escalation_enabled;
    }

    const validStatuses: TaskStatus[] = ['ACTIVE', 'DONE', 'SNOOZED'];
    if (body.status && validStatuses.includes(body.status)) {
      patch.status = body.status;
      if (body.status === 'DONE') {
        patch.snoozed_until = null;
        patch.completed_at = toKolkataIso(new Date());
        await addLog({
          user_id: user.id,
          task_id: numId,
          task_title: existing.title,
          step_number: existing.current_escalation_step,
          channel: 'USER_ACK',
          status: 'SUCCESS',
          payload_summary: 'Marked DONE via NagMind UI.',
          response_snippet: 'All further escalation stopped.',
        });
      } else if (body.status === 'SNOOZED') {
        const mins = Math.max(1, Math.min(1440, Number(body.snooze_minutes) || 10));
        const until =
          typeof body.snoozed_until === 'string' && !Number.isNaN(Date.parse(body.snoozed_until))
            ? body.snoozed_until
            : toKolkataIso(new Date(Date.now() + mins * 60_000));
        patch.snoozed_until = until;
        patch.current_escalation_step = 0;
        await addLog({
          user_id: user.id,
          task_id: numId,
          task_title: existing.title,
          step_number: 0,
          channel: 'USER_ACK',
          status: 'SUCCESS',
          payload_summary: `Snoozed until ${until}.`,
          response_snippet: 'Escalation step reset; paused until snooze expires.',
        });
      } else {
        patch.snoozed_until = null;
        patch.completed_at = null;
      }
    }

    const updated = await updateTask(numId, user.id, patch);
    return NextResponse.json({ task: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update task.' },
      { status: 500 },
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await requireAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  const { id } = await context.params;
  const numId = Number(id);
  if (!Number.isInteger(numId)) {
    return NextResponse.json({ error: 'Invalid task ID.' }, { status: 400 });
  }
  const ok = await deleteTask(numId, user.id);
  if (!ok) {
    return NextResponse.json({ error: 'Task not found.' }, { status: 404 });
  }
  return NextResponse.json({ deletedId: numId });
}
