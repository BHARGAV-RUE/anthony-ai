import { NextResponse } from 'next/server';
import {
  addLog,
  createDefaultProfile,
  getUserProfilesByIds,
  listAllEscalatableTasks,
  updateTaskAsSystem,
} from '@/lib/db';
import { evaluateEscalationStep, toKolkataIso } from '@/lib/nagEngine';
import { resolveChannelForStep } from '@/lib/channels/registry';

export const dynamic = 'force-dynamic';

function isAuthorized(req: Request): boolean {
  const secret = (process.env.CRON_SECRET || '').trim();
  if (!secret) return true;

  const authHeader = req.headers.get('authorization') || '';
  if (authHeader === `Bearer ${secret}`) return true;

  const headerSecret = req.headers.get('x-cron-secret') || '';
  if (headerSecret === secret) return true;

  const url = new URL(req.url);
  const querySecret = url.searchParams.get('secret') || '';
  return querySecret === secret;
}

async function handleTick(req: Request) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized cron request.' }, { status: 401 });
  }

  const now = new Date();
  const candidates = await listAllEscalatableTasks();
  const profilesMap = await getUserProfilesByIds(
    candidates.map((t) => t.user_id || '').filter(Boolean),
  );

  let triggered = 0;
  let mocked = 0;
  let errors = 0;

  for (const task of candidates) {
    const ownerProfile =
      (task.user_id && profilesMap[task.user_id]) ||
      createDefaultProfile(task.user_id || 'legacy', 'Owner');

    let workingTask = task;
    if (workingTask.status === 'SNOOZED' && workingTask.snoozed_until) {
      if (now.getTime() >= new Date(workingTask.snoozed_until).getTime()) {
        const resumed = await updateTaskAsSystem(workingTask.id, {
          status: 'ACTIVE',
          snoozed_until: null,
        });
        if (resumed) workingTask = resumed;
      }
    }

    const decision = evaluateEscalationStep(workingTask, now, ownerProfile);
    if (!decision || !decision.shouldEscalate) continue;

    const channel = resolveChannelForStep(decision.nextStep, ownerProfile);
    const result = await channel.send({
      task: workingTask,
      step: decision.nextStep,
      profile: ownerProfile,
    });

    await updateTaskAsSystem(workingTask.id, {
      current_escalation_step: decision.nextStep,
      last_escalated_at: toKolkataIso(now),
    });

    await addLog({
      user_id: workingTask.user_id,
      task_id: workingTask.id,
      task_title: workingTask.title,
      step_number: decision.nextStep,
      channel: result.channel,
      status: result.status,
      payload_summary: result.payload_summary,
      response_snippet: result.response_snippet,
    });

    triggered++;
    if (result.status === 'MOCKED') mocked++;
    if (result.status === 'FAILED') errors++;
  }

  return NextResponse.json({
    checked: candidates.length,
    triggered,
    mocked,
    errors,
    timestamp: toKolkataIso(now),
  });
}

export async function GET(req: Request) {
  return handleTick(req);
}

export async function POST(req: Request) {
  return handleTick(req);
}
