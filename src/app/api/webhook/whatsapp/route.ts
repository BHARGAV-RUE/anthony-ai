import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/auth';
import {
  addLog,
  findUserProfileByPhone,
  getUserProfile,
  listEscalatableTasksForUser,
  updateTaskAsSystem,
} from '@/lib/db';
import { parseReplyCommand, toKolkataIso } from '@/lib/nagEngine';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token') || '';
  const challenge = url.searchParams.get('hub.challenge') || '';
  const expected = (process.env.WHATSAPP_VERIFY_TOKEN || '').trim();

  if (!expected) {
    return NextResponse.json(
      { error: 'WHATSAPP_VERIFY_TOKEN is not configured on the server.' },
      { status: 503 },
    );
  }

  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  const tokensMatch = a.length === b.length && crypto.timingSafeEqual(a, b);

  if (mode === 'subscribe' && tokensMatch) {
    return new NextResponse(challenge, { status: 200 });
  }
  return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      text?: string;
      from?: string;
      entry?: Array<{
        changes?: Array<{
          value?: {
            messages?: Array<{
              from?: string;
              text?: { body?: string };
            }>;
          };
        }>;
      }>;
    };

    const metaMessage = body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
    const rawText = typeof metaMessage?.text?.body === 'string' ? metaMessage.text.body : body?.text;
    const rawFrom = typeof metaMessage?.from === 'string' ? metaMessage.from : body?.from;

    if (typeof rawText !== 'string' || !rawText.trim()) {
      return NextResponse.json({ ignored: true });
    }

    // Match incoming phone against user_profiles.whatsapp_number.
    // For logged-in UI simulation without an explicit phone number, fall back to the caller's own user_id.
    let targetUserId: string | null = null;
    let senderLabel = rawFrom || 'Unknown sender';

    if (typeof rawFrom === 'string' && rawFrom.trim()) {
      const matchedProfile = await findUserProfileByPhone(rawFrom);
      if (!matchedProfile) {
        return NextResponse.json({
          handled: false,
          ignored: true,
          reason: `No user profile matched WhatsApp number "${rawFrom}".`,
        });
      }
      targetUserId = matchedProfile.user_id;
      senderLabel = matchedProfile.display_name || matchedProfile.whatsapp_number || rawFrom;
    } else {
      const authUser = await requireAuthenticatedUser(req);
      if (!authUser) {
        return NextResponse.json({
          handled: false,
          ignored: true,
          reason: 'Incoming webhook payload missing sender phone number ("from").',
        });
      }
      targetUserId = authUser.id;
      const profile = await getUserProfile(authUser.id, authUser.display_name);
      senderLabel = profile.whatsapp_number || authUser.display_name || authUser.email;
    }

    const command = parseReplyCommand(rawText);
    const activeTasks = await listEscalatableTasksForUser(targetUserId);
    const targetTask =
      (command.action !== 'UNKNOWN' && command.taskId
        ? activeTasks.find((t) => t.id === command.taskId)
        : undefined) ||
      activeTasks.sort((a, b) => {
        const aMs = a.last_escalated_at ? Date.parse(a.last_escalated_at) : Date.parse(a.created_at);
        const bMs = b.last_escalated_at ? Date.parse(b.last_escalated_at) : Date.parse(b.created_at);
        return bMs - aMs;
      })[0];

    if (!targetTask || command.action === 'UNKNOWN') {
      await addLog({
        user_id: targetUserId,
        task_id: targetTask?.id ?? null,
        task_title: targetTask?.title ?? 'WhatsApp Reply',
        step_number: 0,
        channel: 'WHATSAPP_WEBHOOK',
        status: 'SKIPPED',
        payload_summary: `WhatsApp reply from ${senderLabel}: "${rawText}"`,
        response_snippet: targetTask
          ? 'Unrecognized command. Expected "done", "ok", "stop", or "snooze <minutes>".'
          : 'No active tasks to acknowledge for this user.',
      });
      return NextResponse.json({ handled: false, command, matchedUser: senderLabel });
    }

    if (command.action === 'DONE') {
      const updated = await updateTaskAsSystem(targetTask.id, {
        status: 'DONE',
        snoozed_until: null,
        completed_at: toKolkataIso(new Date()),
      });
      await addLog({
        user_id: targetUserId,
        task_id: targetTask.id,
        task_title: targetTask.title,
        step_number: targetTask.current_escalation_step,
        channel: 'WHATSAPP_WEBHOOK',
        status: 'SUCCESS',
        payload_summary: `WhatsApp reply from ${senderLabel} ("${rawText}") -> Marked DONE`,
        response_snippet: 'Escalation stopped via WhatsApp webhook.',
      });
      return NextResponse.json({
        handled: true,
        task: updated,
        command,
        matchedUser: senderLabel,
      });
    }

    const until = toKolkataIso(new Date(Date.now() + command.minutes * 60_000));
    const updated = await updateTaskAsSystem(targetTask.id, {
      status: 'SNOOZED',
      snoozed_until: until,
      current_escalation_step: 0,
    });
    await addLog({
      user_id: targetUserId,
      task_id: targetTask.id,
      task_title: targetTask.title,
      step_number: 0,
      channel: 'WHATSAPP_WEBHOOK',
      status: 'SUCCESS',
      payload_summary: `WhatsApp reply from ${senderLabel} ("${rawText}") -> Snoozed ${command.minutes}m`,
      response_snippet: `Escalation paused until ${until}.`,
    });
    return NextResponse.json({
      handled: true,
      task: updated,
      command,
      matchedUser: senderLabel,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Webhook processing failed.' },
      { status: 500 },
    );
  }
}
