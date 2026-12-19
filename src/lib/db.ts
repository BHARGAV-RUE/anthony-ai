import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AuthUser,
  EscalationLog,
  ParsedTaskInput,
  Task,
  UserProfile,
} from '@/types/nagmind';
import { phonesMatch, toKolkataIso } from '@/lib/nagEngine';

export interface DemoUserRecord extends AuthUser {
  passwordHash?: string;
  isQuickDemo?: boolean;
}

interface MultiUserMockStore {
  nextTaskId: number;
  nextLogId: number;
  users: DemoUserRecord[];
  profiles: Record<string, UserProfile>;
  tasks: Task[];
  logs: EscalationLog[];
}

const DATA_FILE = path.join('/tmp', 'nagmind-next-store-v2.json');

export function isSupabaseConfigured(): boolean {
  return Boolean(
    (process.env.SUPABASE_URL || '').trim() &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
  );
}

export function getSupabaseAdminClient(): SupabaseClient | null {
  const url = (process.env.SUPABASE_URL || '').trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function createDefaultProfile(userId: string, displayName = ''): UserProfile {
  return {
    user_id: userId,
    display_name: displayName,
    whatsapp_number: '',
    whatsapp_provider: 'meta',
    callmebot_wa_api_key: null,
    telegram_user: null,
    ntfy_topic: null,
    whatsapp_enabled: true,
    telegram_enabled: true,
    ntfy_enabled: true,
    step1_delay_min: 0,
    step2_delay_min: 10,
    step3_delay_min: 20,
    updated_at: toKolkataIso(new Date()),
  };
}

function createSeedStore(): MultiUserMockStore {
  const now = Date.now();
  const minsFromNow = (m: number) => toKolkataIso(new Date(now + m * 60_000));

  const ownerId = '11111111-1111-4111-8111-111111111111';
  const friendId = '22222222-2222-4222-8222-222222222222';

  return {
    nextTaskId: 6,
    nextLogId: 5,
    users: [
      {
        id: ownerId,
        email: 'you@nagmind.demo',
        display_name: 'You (Demo)',
        isQuickDemo: true,
      },
      {
        id: friendId,
        email: 'aarav@nagmind.demo',
        display_name: 'Aarav (Friend Demo)',
        isQuickDemo: true,
      },
    ],
    profiles: {
      [ownerId]: {
        user_id: ownerId,
        display_name: 'You',
        whatsapp_number: '+919876543210',
        whatsapp_provider: 'meta',
        callmebot_wa_api_key: null,
        telegram_user: '@nagmind_you',
        ntfy_topic: 'nagmind-you-alerts',
        whatsapp_enabled: true,
        telegram_enabled: true,
        ntfy_enabled: true,
        step1_delay_min: 0,
        step2_delay_min: 10,
        step3_delay_min: 20,
        updated_at: minsFromNow(-10),
      },
      [friendId]: {
        user_id: friendId,
        display_name: 'Aarav',
        whatsapp_number: '+919988776655',
        whatsapp_provider: 'meta',
        callmebot_wa_api_key: null,
        telegram_user: '@aarav_demo',
        ntfy_topic: 'nagmind-aarav-alarm',
        whatsapp_enabled: true,
        telegram_enabled: true,
        ntfy_enabled: true,
        step1_delay_min: 0,
        step2_delay_min: 10,
        step3_delay_min: 20,
        updated_at: minsFromNow(-10),
      },
    },
    tasks: [
      {
        id: 1,
        user_id: ownerId,
        title: 'Submit Distributed Systems Assignment PDF',
        notes: 'Upload final report to portal before midnight cutoff.',
        due_time: minsFromNow(-12),
        repeat_interval_minutes: 10,
        priority: 'CRITICAL',
        escalation_enabled: true,
        status: 'ACTIVE',
        current_escalation_step: 2,
        snoozed_until: null,
        last_escalated_at: minsFromNow(-2),
        created_at: minsFromNow(-180),
        completed_at: null,
      },
      {
        id: 2,
        user_id: ownerId,
        title: 'Take evening Vitamin D + Magnesium dose',
        notes: 'After dinner with water.',
        due_time: minsFromNow(25),
        repeat_interval_minutes: 10,
        priority: 'HIGH',
        escalation_enabled: true,
        status: 'ACTIVE',
        current_escalation_step: 0,
        snoozed_until: null,
        last_escalated_at: null,
        created_at: minsFromNow(-90),
        completed_at: null,
      },
      {
        id: 3,
        user_id: ownerId,
        title: 'Review Vercel & Supabase RLS policies',
        notes: 'Confirm per-user isolation across tasks and profiles.',
        due_time: minsFromNow(-30),
        repeat_interval_minutes: 15,
        priority: 'MEDIUM',
        escalation_enabled: true,
        status: 'SNOOZED',
        current_escalation_step: 1,
        snoozed_until: minsFromNow(18),
        last_escalated_at: minsFromNow(-12),
        created_at: minsFromNow(-240),
        completed_at: null,
      },
      {
        id: 4,
        user_id: friendId,
        title: 'Pay monthly hostel electricity bill',
        notes: 'Aarav personal reminder — isolated from other users.',
        due_time: minsFromNow(-5),
        repeat_interval_minutes: 10,
        priority: 'HIGH',
        escalation_enabled: true,
        status: 'ACTIVE',
        current_escalation_step: 1,
        snoozed_until: null,
        last_escalated_at: minsFromNow(-5),
        created_at: minsFromNow(-60),
        completed_at: null,
      },
      {
        id: 5,
        user_id: ownerId,
        title: 'Run Supabase schema.sql migration',
        notes: 'Completed multi-user setup.',
        due_time: minsFromNow(-300),
        repeat_interval_minutes: 10,
        priority: 'LOW',
        escalation_enabled: false,
        status: 'DONE',
        current_escalation_step: 1,
        snoozed_until: null,
        last_escalated_at: minsFromNow(-295),
        created_at: minsFromNow(-420),
        completed_at: minsFromNow(-280),
      },
    ],
    logs: [
      {
        id: 1,
        user_id: ownerId,
        task_id: 1,
        task_title: 'Submit Distributed Systems Assignment PDF',
        step_number: 1,
        channel: 'WHATSAPP_META',
        status: 'MOCKED',
        payload_summary:
          'Meta Cloud API -> +919876543210: [NagMind Step 1 | CRITICAL] Submit Distributed Systems Assignment PDF.',
        response_snippet: 'Mock Mode: Shared Meta WhatsApp Gateway keys missing on server.',
        created_at: minsFromNow(-12),
      },
      {
        id: 2,
        user_id: ownerId,
        task_id: 1,
        task_title: 'Submit Distributed Systems Assignment PDF',
        step_number: 2,
        channel: 'TELEGRAM_CALLMEBOT',
        status: 'MOCKED',
        payload_summary:
          'Telegram VoIP TTS call -> @nagmind_you: "Urgent NagMind reminder. Step 2. Submit Distributed Systems Assignment PDF."',
        response_snippet: 'Preview/Demo mode: external CallMeBot call simulated.',
        created_at: minsFromNow(-2),
      },
      {
        id: 3,
        user_id: ownerId,
        task_id: 3,
        task_title: 'Review Vercel & Supabase RLS policies',
        step_number: 1,
        channel: 'WHATSAPP_META',
        status: 'MOCKED',
        payload_summary: 'Meta Cloud API -> +919876543210: Review Vercel & Supabase RLS policies',
        response_snippet: 'User snoozed task for 30 minutes.',
        created_at: minsFromNow(-12),
      },
      {
        id: 4,
        user_id: friendId,
        task_id: 4,
        task_title: 'Pay monthly hostel electricity bill',
        step_number: 1,
        channel: 'WHATSAPP_META',
        status: 'MOCKED',
        payload_summary:
          'Meta Cloud API -> +919988776655: [NagMind Step 1 | HIGH] Pay monthly hostel electricity bill.',
        response_snippet: 'Mock Mode: Shared Meta WhatsApp Gateway keys missing on server.',
        created_at: minsFromNow(-5),
      },
    ],
  };
}

const globalForStore = globalThis as unknown as { __nagmindMultiStore?: MultiUserMockStore };

function loadMockStore(): MultiUserMockStore {
  if (globalForStore.__nagmindMultiStore) return globalForStore.__nagmindMultiStore;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8')) as MultiUserMockStore;
      if (parsed && Array.isArray(parsed.users) && parsed.profiles) {
        globalForStore.__nagmindMultiStore = parsed;
        return parsed;
      }
    }
  } catch {
    // ignore read errors
  }
  const seed = createSeedStore();
  globalForStore.__nagmindMultiStore = seed;
  saveMockStore(seed);
  return seed;
}

function saveMockStore(store: MultiUserMockStore): void {
  globalForStore.__nagmindMultiStore = store;
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch {
    // Serverless fallback stays in memory
  }
}

export function hashDemoPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyDemoPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const expected = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (expected.length !== derived.length) return false;
  return crypto.timingSafeEqual(expected, derived);
}

export function listDemoQuickAccounts(): AuthUser[] {
  const store = loadMockStore();
  return store.users
    .filter((u) => u.isQuickDemo)
    .map(({ id, email, display_name }) => ({ id, email, display_name }));
}

export function findDemoUserById(id: string): DemoUserRecord | null {
  return loadMockStore().users.find((u) => u.id === id) ?? null;
}

export function findDemoUserByEmail(email: string): DemoUserRecord | null {
  const clean = email.trim().toLowerCase();
  return loadMockStore().users.find((u) => u.email.toLowerCase() === clean) ?? null;
}

export function createDemoUser(
  email: string,
  password: string,
  displayName: string,
): AuthUser {
  const store = loadMockStore();
  const cleanEmail = email.trim().toLowerCase();
  if (store.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    throw new Error('An account with that email already exists.');
  }
  const id = crypto.randomUUID();
  const cleanName = displayName.trim() || cleanEmail.split('@')[0] || 'User';
  const record: DemoUserRecord = {
    id,
    email: cleanEmail,
    display_name: cleanName,
    passwordHash: hashDemoPassword(password),
  };
  store.users.push(record);
  store.profiles[id] = createDefaultProfile(id, cleanName);
  saveMockStore(store);
  return { id, email: cleanEmail, display_name: cleanName };
}

export async function getUserProfile(
  userId: string,
  fallbackDisplayName = '',
): Promise<UserProfile> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('user_profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (data) return data as UserProfile;

    const defaults = createDefaultProfile(userId, fallbackDisplayName);
    const { data: inserted, error: insErr } = await sb
      .from('user_profiles')
      .upsert(defaults)
      .select('*')
      .single();
    if (insErr) throw new Error(insErr.message);
    return inserted as UserProfile;
  }

  const store = loadMockStore();
  if (!store.profiles[userId]) {
    store.profiles[userId] = createDefaultProfile(userId, fallbackDisplayName);
    saveMockStore(store);
  }
  return { ...store.profiles[userId] };
}

export async function upsertUserProfile(
  userId: string,
  patch: Partial<Omit<UserProfile, 'user_id'>>,
): Promise<UserProfile> {
  const current = await getUserProfile(userId);
  const next: UserProfile = {
    ...current,
    ...patch,
    user_id: userId,
    updated_at: toKolkataIso(new Date()),
  };

  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('user_profiles')
      .upsert(next, { onConflict: 'user_id' })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as UserProfile;
  }

  const store = loadMockStore();
  store.profiles[userId] = next;
  const userIdx = store.users.findIndex((u) => u.id === userId);
  if (userIdx !== -1 && next.display_name) {
    store.users[userIdx] = { ...store.users[userIdx], display_name: next.display_name };
  }
  saveMockStore(store);
  return { ...next };
}

export async function getUserProfilesByIds(
  userIds: string[],
): Promise<Record<string, UserProfile>> {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  const map: Record<string, UserProfile> = {};
  if (uniqueIds.length === 0) return map;

  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('user_profiles')
      .select('*')
      .in('user_id', uniqueIds);
    if (error) throw new Error(error.message);
    for (const row of (data || []) as UserProfile[]) {
      map[row.user_id] = row;
    }
    return map;
  }

  const store = loadMockStore();
  for (const id of uniqueIds) {
    if (store.profiles[id]) {
      map[id] = { ...store.profiles[id] };
    }
  }
  return map;
}

export async function findUserProfileByPhone(rawPhone: string): Promise<UserProfile | null> {
  if (!rawPhone || !rawPhone.trim()) return null;

  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('user_profiles')
      .select('*')
      .neq('whatsapp_number', '');
    if (error) throw new Error(error.message);
    const profiles = (data || []) as UserProfile[];
    return profiles.find((p) => phonesMatch(p.whatsapp_number, rawPhone)) ?? null;
  }

  const store = loadMockStore();
  return (
    Object.values(store.profiles).find((p) => phonesMatch(p.whatsapp_number, rawPhone)) ?? null
  );
}

export async function listTasks(userId: string): Promise<Task[]> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('tasks')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []) as Task[];
  }
  return loadMockStore().tasks.filter((t) => t.user_id === userId);
}

export async function getTaskById(id: number, userId: string): Promise<Task | null> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('tasks')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as Task | null) ?? null;
  }
  return loadMockStore().tasks.find((t) => t.id === id && t.user_id === userId) ?? null;
}

export async function listAllEscalatableTasks(): Promise<Task[]> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('tasks')
      .select('*')
      .in('status', ['ACTIVE', 'SNOOZED']);
    if (error) throw new Error(error.message);
    return (data || []) as Task[];
  }
  return loadMockStore().tasks.filter((t) => t.status === 'ACTIVE' || t.status === 'SNOOZED');
}

export async function listEscalatableTasksForUser(userId: string): Promise<Task[]> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('tasks')
      .select('*')
      .eq('user_id', userId)
      .in('status', ['ACTIVE', 'SNOOZED']);
    if (error) throw new Error(error.message);
    return (data || []) as Task[];
  }
  return loadMockStore().tasks.filter(
    (t) => t.user_id === userId && (t.status === 'ACTIVE' || t.status === 'SNOOZED'),
  );
}

export async function createTask(userId: string, input: ParsedTaskInput): Promise<Task> {
  const sb = getSupabaseAdminClient();
  const payload = {
    user_id: userId,
    title: input.title.trim(),
    notes: (input.notes || '').trim(),
    due_time: input.due_time,
    repeat_interval_minutes: Math.max(1, Math.min(1440, input.repeat_interval_minutes || 10)),
    priority: input.priority || 'MEDIUM',
    escalation_enabled: input.escalation_enabled !== false,
    status: 'ACTIVE' as const,
    current_escalation_step: 0,
    snoozed_until: null,
    last_escalated_at: null,
    completed_at: null,
  };

  if (sb) {
    const { data, error } = await sb.from('tasks').insert(payload).select('*').single();
    if (error) throw new Error(error.message);
    return data as Task;
  }

  const store = loadMockStore();
  const task: Task = {
    id: store.nextTaskId++,
    created_at: toKolkataIso(new Date()),
    ...payload,
  };
  store.tasks.unshift(task);
  saveMockStore(store);
  return task;
}

export async function updateTask(
  id: number,
  userId: string,
  patch: Partial<Omit<Task, 'id' | 'created_at' | 'user_id'>>,
): Promise<Task | null> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('tasks')
      .update(patch)
      .eq('id', id)
      .eq('user_id', userId)
      .select('*')
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as Task | null) ?? null;
  }

  const store = loadMockStore();
  const idx = store.tasks.findIndex((t) => t.id === id && t.user_id === userId);
  if (idx === -1) return null;
  store.tasks[idx] = { ...store.tasks[idx], ...patch };
  saveMockStore(store);
  return store.tasks[idx];
}

export async function updateTaskAsSystem(
  id: number,
  patch: Partial<Omit<Task, 'id' | 'created_at'>>,
): Promise<Task | null> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('tasks')
      .update(patch)
      .eq('id', id)
      .select('*')
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as Task | null) ?? null;
  }

  const store = loadMockStore();
  const idx = store.tasks.findIndex((t) => t.id === id);
  if (idx === -1) return null;
  store.tasks[idx] = { ...store.tasks[idx], ...patch };
  saveMockStore(store);
  return store.tasks[idx];
}

export async function deleteTask(id: number, userId: string): Promise<boolean> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { error, count } = await sb
      .from('tasks')
      .delete({ count: 'exact' })
      .eq('id', id)
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
    return (count ?? 0) > 0;
  }

  const store = loadMockStore();
  const before = store.tasks.length;
  store.tasks = store.tasks.filter((t) => !(t.id === id && t.user_id === userId));
  saveMockStore(store);
  return store.tasks.length < before;
}

export async function listLogs(userId: string, limit = 150): Promise<EscalationLog[]> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('escalation_logs')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return (data || []) as EscalationLog[];
  }
  return loadMockStore()
    .logs.filter((l) => l.user_id === userId)
    .slice(0, limit);
}

export async function addLog(
  entry: Omit<EscalationLog, 'id' | 'created_at'>,
): Promise<EscalationLog> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('escalation_logs')
      .insert(entry)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as EscalationLog;
  }

  const store = loadMockStore();
  const log: EscalationLog = {
    id: store.nextLogId++,
    created_at: toKolkataIso(new Date()),
    ...entry,
  };
  store.logs.unshift(log);
  if (store.logs.length > 400) store.logs = store.logs.slice(0, 400);
  saveMockStore(store);
  return log;
}

export async function clearLogs(userId: string): Promise<void> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { error } = await sb.from('escalation_logs').delete().eq('user_id', userId);
    if (error) throw new Error(error.message);
    return;
  }
  const store = loadMockStore();
  store.logs = store.logs.filter((l) => l.user_id !== userId);
  saveMockStore(store);
}

export { createDefaultProfile };
