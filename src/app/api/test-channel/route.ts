import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/auth';
import { addLog, getUserProfile } from '@/lib/db';
import { getChannelById } from '@/lib/channels/registry';
import { toKolkataIso } from '@/lib/nagEngine';
import type { Task } from '@/types/nagmind';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const user = await requireAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  try {
    const body = (await req.json()) as { channel?: string };
    const channelId = (body?.channel || '').trim().toLowerCase();
    const channel = getChannelById(channelId);
    if (!channel) {
      return NextResponse.json({ error: `Unknown channel: ${channelId}` }, { status: 400 });
    }

    const profile = await getUserProfile(user.id, user.display_name);
    const nowIso = toKolkataIso(new Date());
    const syntheticTask: Task = {
      id: 0,
      user_id: user.id,
      title: 'NagMind Channel Test Ping',
      notes: 'Verifying personal notification channel.',
      due_time: nowIso,
      repeat_interval_minutes: 10,
      priority: 'HIGH',
      escalation_enabled: true,
      status: 'ACTIVE',
      current_escalation_step: 1,
      snoozed_until: null,
      last_escalated_at: null,
      created_at: nowIso,
      completed_at: null,
    };

    const step = channelId === 'ntfy' ? 3 : channelId === 'telegram_callmebot' ? 2 : 1;
    const overriddenProfile =
      channelId === 'whatsapp_meta'
        ? { ...profile, whatsapp_provider: 'meta' as const }
        : channelId === 'whatsapp_callmebot'
          ? { ...profile, whatsapp_provider: 'callmebot' as const }
          : profile;

    const result = await channel.send({
      task: syntheticTask,
      step,
      profile: overriddenProfile,
    });

    const log = await addLog({
      user_id: user.id,
      task_id: null,
      task_title: 'Channel Test Ping',
      step_number: step,
      channel: result.channel,
      status: result.status,
      payload_summary: result.payload_summary,
      response_snippet: result.response_snippet,
    });

    return NextResponse.json({
      log,
      status: result.status,
      message: result.response_snippet,
      payload: result.payload_summary,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Test ping failed.' },
      { status: 500 },
    );
  }
}
