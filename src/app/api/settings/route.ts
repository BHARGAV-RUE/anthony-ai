import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/auth';
import { getUserProfile, upsertUserProfile } from '@/lib/db';
import { buildIntegrationCards } from '@/lib/channels/registry';
import {
  normalizeNtfyTopic,
  normalizePhoneForStorage,
  normalizeTelegramUser,
} from '@/lib/nagEngine';
import type { UserProfile, WhatsAppProviderMode } from '@/types/nagmind';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const user = await requireAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  try {
    const profile = await getUserProfile(user.id, user.display_name);
    return NextResponse.json({
      profile,
      integrations: buildIntegrationCards(profile),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load profile.' },
      { status: 500 },
    );
  }
}

export async function PATCH(req: Request) {
  const user = await requireAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  try {
    const incoming = (await req.json()) as Partial<UserProfile>;
    const patch: Partial<Omit<UserProfile, 'user_id'>> = {};

    if (typeof incoming.display_name === 'string') {
      patch.display_name = incoming.display_name.trim().slice(0, 80);
    }
    if (typeof incoming.whatsapp_number === 'string') {
      patch.whatsapp_number = normalizePhoneForStorage(incoming.whatsapp_number).slice(0, 32);
    }
    if (incoming.callmebot_wa_api_key === null || typeof incoming.callmebot_wa_api_key === 'string') {
      const cleaned = (incoming.callmebot_wa_api_key || '').trim();
      patch.callmebot_wa_api_key = cleaned ? cleaned.slice(0, 128) : null;
    }
    if (incoming.telegram_user === null || typeof incoming.telegram_user === 'string') {
      const cleaned = normalizeTelegramUser(incoming.telegram_user);
      patch.telegram_user = cleaned ? cleaned.slice(0, 64) : null;
    }
    if (incoming.ntfy_topic === null || typeof incoming.ntfy_topic === 'string') {
      const cleaned = normalizeNtfyTopic(incoming.ntfy_topic);
      patch.ntfy_topic = cleaned ? cleaned.slice(0, 128) : null;
    }

    const validProviders: WhatsAppProviderMode[] = ['meta', 'callmebot', 'mock', 'disabled'];
    if (incoming.whatsapp_provider && validProviders.includes(incoming.whatsapp_provider)) {
      patch.whatsapp_provider = incoming.whatsapp_provider;
    }
    if (typeof incoming.whatsapp_enabled === 'boolean') {
      patch.whatsapp_enabled = incoming.whatsapp_enabled;
    }
    if (typeof incoming.telegram_enabled === 'boolean') {
      patch.telegram_enabled = incoming.telegram_enabled;
    }
    if (typeof incoming.ntfy_enabled === 'boolean') {
      patch.ntfy_enabled = incoming.ntfy_enabled;
    }
    if (typeof incoming.step1_delay_min === 'number') {
      patch.step1_delay_min = Math.max(0, Math.min(120, incoming.step1_delay_min));
    }
    if (typeof incoming.step2_delay_min === 'number') {
      patch.step2_delay_min = Math.max(1, Math.min(240, incoming.step2_delay_min));
    }
    if (typeof incoming.step3_delay_min === 'number') {
      patch.step3_delay_min = Math.max(1, Math.min(360, incoming.step3_delay_min));
    }

    const updated = await upsertUserProfile(user.id, patch);
    return NextResponse.json({
      profile: updated,
      integrations: buildIntegrationCards(updated),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update profile.' },
      { status: 500 },
    );
  }
}
