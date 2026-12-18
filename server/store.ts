import fs from 'node:fs';
import path from 'node:path';
import type { EscalationLog, RuntimeSettings, Task } from '../src/types/nagmind.ts';
import { toKolkataIso } from '../src/lib/nagEngine.ts';

export interface NagMindDatabase {
  nextTaskId: number;
  nextLogId: number;
  tasks: Task[];
  logs: EscalationLog[];
  settings: RuntimeSettings;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.join(DATA_DIR, 'nagmind-store.json');

function createInitialSeed(): NagMindDatabase {
  const now = Date.now();
  const minsFromNow = (m: number) => toKolkataIso(new Date(now + m * 60_000));

  const tasks: Task[] = [
    {
      id: 1,
      title: 'Submit Distributed Systems Assignment PDF',
      notes: 'Upload final report to portal before midnight cutoff.',
      dueTime: minsFromNow(-12),
      repeatIntervalMinutes: 10,
      priority: 'CRITICAL',
      escalationEnabled: true,
      status: 'ACTIVE',
      currentEscalationStep: 2,
      snoozedUntil: null,
      lastEscalatedAt: minsFromNow(-2),
      createdAt: minsFromNow(-180),
      completedAt: null,
    },
    {
      id: 2,
      title: 'Take evening Vitamin D + Magnesium dose',
      notes: 'After dinner with water.',
      dueTime: minsFromNow(25),
      repeatIntervalMinutes: 10,
      priority: 'HIGH',
      escalationEnabled: true,
      status: 'ACTIVE',
      currentEscalationStep: 0,
      snoozedUntil: null,
      lastEscalatedAt: null,
      createdAt: minsFromNow(-90),
      completedAt: null,
    },
    {
      id: 3,
      title: 'Pay AWS / GCP Billing Alert Review',
      notes: 'Verify e2-micro stays inside free tier.',
      dueTime: minsFromNow(-30),
      repeatIntervalMinutes: 15,
      priority: 'MEDIUM',
      escalationEnabled: true,
      status: 'SNOOZED',
      currentEscalationStep: 1,
      snoozedUntil: minsFromNow(18),
      lastEscalatedAt: minsFromNow(-12),
      createdAt: minsFromNow(-240),
      completedAt: null,
    },
    {
      id: 4,
      title: 'Sync Supabase Session Pooler backup',
      notes: 'Completed earlier today.',
      dueTime: minsFromNow(-300),
      repeatIntervalMinutes: 10,
      priority: 'LOW',
      escalationEnabled: false,
      status: 'DONE',
      currentEscalationStep: 1,
      snoozedUntil: null,
      lastEscalatedAt: minsFromNow(-295),
      createdAt: minsFromNow(-420),
      completedAt: minsFromNow(-280),
    },
  ];

  const logs: EscalationLog[] = [
    {
      id: 1,
      taskId: 1,
      taskTitle: 'Submit Distributed Systems Assignment PDF',
      stepNumber: 1,
      channel: 'WHATSAPP_MOCK',
      status: 'MOCKED',
      payloadSummary: 'WhatsApp alert: [CRITICAL] Submit Distributed Systems Assignment PDF — reply "done" or "snooze 15".',
      responseDetail: 'Mock Mode: WHATSAPP_TOKEN / CALLMEBOT_WA_API_KEY not configured.',
      createdAt: minsFromNow(-12),
    },
    {
      id: 2,
      taskId: 1,
      taskTitle: 'Submit Distributed Systems Assignment PDF',
      stepNumber: 2,
      channel: 'TELEGRAM_CALLMEBOT',
      status: 'MOCKED',
      payloadSummary: 'Telegram VoIP TTS call to @user: "Urgent NagMind reminder: Submit Distributed Systems Assignment PDF."',
      responseDetail: 'Mock Mode: TELEGRAM_USER not configured.',
      createdAt: minsFromNow(-2),
    },
    {
      id: 3,
      taskId: 3,
      taskTitle: 'Pay AWS / GCP Billing Alert Review',
      stepNumber: 1,
      channel: 'WHATSAPP_MOCK',
      status: 'MOCKED',
      payloadSummary: 'WhatsApp alert: [MEDIUM] Pay AWS / GCP Billing Alert Review',
      responseDetail: 'User snoozed task for 30 minutes via UI.',
      createdAt: minsFromNow(-12),
    },
  ];

  const envProvider = (process.env.WHATSAPP_PROVIDER || 'mock').toLowerCase();
  const whatsappProvider =
    envProvider === 'meta' || envProvider === 'callmebot' || envProvider === 'disabled'
      ? envProvider
      : 'mock';

  return {
    nextTaskId: 5,
    nextLogId: 4,
    tasks,
    logs,
    settings: {
      whatsappProvider,
      whatsappEnabled: whatsappProvider !== 'disabled',
      telegramEnabled: true,
      ntfyEnabled: true,
      step1DelayMinutes: 0,
      step2DelayMinutes: 10,
      step3DelayMinutes: 20,
    },
  };
}

let cachedDb: NagMindDatabase | null = null;

export function getDb(): NagMindDatabase {
  if (cachedDb) return cachedDb;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      cachedDb = JSON.parse(raw) as NagMindDatabase;
      return cachedDb;
    }
  } catch {
    // Fall back to fresh seed if store file is unreadable
  }
  cachedDb = createInitialSeed();
  saveDb(cachedDb);
  return cachedDb;
}

export function saveDb(db: NagMindDatabase): void {
  cachedDb = db;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpPath, STORE_PATH);
}

export function appendLog(
  db: NagMindDatabase,
  entry: Omit<EscalationLog, 'id' | 'createdAt'>,
): EscalationLog {
  const log: EscalationLog = {
    id: db.nextLogId++,
    createdAt: toKolkataIso(new Date()),
    ...entry,
  };
  db.logs.unshift(log);
  if (db.logs.length > 250) {
    db.logs = db.logs.slice(0, 250);
  }
  return log;
}
