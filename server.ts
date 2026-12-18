import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import {
  evaluateEscalationStep,
  parseReplyCommand,
  parseTaskFallback,
  toKolkataIso,
} from './src/lib/nagEngine.ts';
import type { ParsedTaskInput, Priority, RuntimeSettings, Task } from './src/types/nagmind.ts';
import { appendLog, getDb, saveDb } from './server/store.ts';
import {
  buildIntegrationStatusCards,
  dispatchNtfyAlarm,
  dispatchTelegramCall,
  dispatchWhatsApp,
} from './server/channels.ts';
import { buildProjectZipBuffer } from './server/zipBundle.ts';

const PORT = 3000;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
      timeout: 8000,
    },
  });
}

async function runEscalationTick(now: Date = new Date()): Promise<{ checked: number; triggered: number }> {
  const db = getDb();
  let triggered = 0;

  for (const task of db.tasks) {
    // Auto-resume snoozed tasks when snooze window expires
    if (task.status === 'SNOOZED' && task.snoozedUntil) {
      if (now.getTime() >= new Date(task.snoozedUntil).getTime()) {
        task.status = 'ACTIVE';
        task.snoozedUntil = null;
      }
    }

    const decision = evaluateEscalationStep(task, now, db.settings);
    if (!decision || !decision.shouldEscalate) continue;

    let result;
    if (decision.channelKind === 'WHATSAPP') {
      result = await dispatchWhatsApp(task, decision.nextStep, db.settings);
    } else if (decision.channelKind === 'TELEGRAM') {
      result = await dispatchTelegramCall(task, decision.nextStep, db.settings);
    } else {
      result = await dispatchNtfyAlarm(task, decision.nextStep, db.settings);
    }

    task.currentEscalationStep = decision.nextStep;
    task.lastEscalatedAt = toKolkataIso(now);
    appendLog(db, {
      taskId: task.id,
      taskTitle: task.title,
      stepNumber: decision.nextStep,
      channel: result.channel,
      status: result.status,
      payloadSummary: result.payloadSummary,
      responseDetail: result.responseDetail,
    });
    triggered++;
  }

  if (triggered > 0) {
    saveDb(db);
  }
  return { checked: db.tasks.length, triggered };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timezone: 'Asia/Kolkata', timestamp: toKolkataIso(new Date()) });
  });

  // Natural Language AI Task Parser
  app.post('/api/ai/parse', async (req, res) => {
    const prompt = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!prompt) {
      res.status(400).json({ error: 'Please enter a task description to parse.' });
      return;
    }

    const ai = getGeminiClient();
    const now = new Date();
    const nowKolkata = toKolkataIso(now);

    if (!ai) {
      const parsed = parseTaskFallback(prompt, now);
      res.json({
        mode: 'MOCKED',
        notice: 'GEMINI_API_KEY is not set — parsed locally in Mock Mode.',
        parsed,
      });
      return;
    }

    try {
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Gemini request timed out after 8s.')), 8000),
      );
      const interaction = await Promise.race([
        ai.interactions.create({
          model: 'gemini-4-hydrogen',
          input: `Current Asia/Kolkata timestamp: ${nowKolkata}\nUser phrase: "${prompt}"`,
          system_instruction:
            'You convert casual reminder requests into structured JSON tasks. ' +
            'Default timezone is Asia/Kolkata (+05:30). Always output a valid ISO-8601 timestamp with +05:30 offset for dueTime. ' +
            'If no time is specified, default dueTime to 15 minutes from current timestamp. ' +
            'If the user mentions nagging, persistent alerts, or urgent follow-up, set escalationEnabled=true and priority=HIGH or CRITICAL.',
          generation_config: { thinking_level: 'low' },
          store: false,
          response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string', description: 'Concise actionable task title' },
              notes: { type: 'string', description: 'Optional context or instructions' },
              dueTime: { type: 'string', description: 'ISO-8601 timestamp with +05:30 offset' },
              repeatIntervalMinutes: {
                type: 'integer',
                description: 'Minutes between persistent nag alerts (1-1440)',
              },
              priority: {
                type: 'string',
                description: 'One of LOW, MEDIUM, HIGH, CRITICAL',
              },
              escalationEnabled: {
                type: 'boolean',
                description: 'True if multi-step nagging escalation should run',
              },
            },
            required: [
              'title',
              'notes',
              'dueTime',
              'repeatIntervalMinutes',
              'priority',
              'escalationEnabled',
            ],
          },
        },
        }),
        timeoutPromise,
      ]);

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Gemini returned an empty response.' });
        return;
      }

      const rawParsed = JSON.parse(rawJson) as Partial<ParsedTaskInput>;
      const validPriorities: Priority[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
      const priority = validPriorities.includes(rawParsed.priority as Priority)
        ? (rawParsed.priority as Priority)
        : 'MEDIUM';

      const parsed: ParsedTaskInput = {
        title: (rawParsed.title || prompt).trim(),
        notes: (rawParsed.notes || '').trim(),
        dueTime:
          rawParsed.dueTime && !Number.isNaN(Date.parse(rawParsed.dueTime))
            ? rawParsed.dueTime
            : toKolkataIso(new Date(now.getTime() + 15 * 60_000)),
        repeatIntervalMinutes: Math.max(
          1,
          Math.min(1440, Number(rawParsed.repeatIntervalMinutes) || 10),
        ),
        priority,
        escalationEnabled: rawParsed.escalationEnabled ?? true,
      };

      res.json({
        mode: 'GEMINI',
        notice: 'Parsed with Gemini (gemini-4-hydrogen).',
        parsed,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to reach Gemini API';
      res.status(502).json({ error: `Gemini API error: ${message}` });
    }
  });

  // Tasks CRUD
  app.get('/api/tasks', (_req, res) => {
    const db = getDb();
    res.json({ tasks: db.tasks });
  });

  app.post('/api/tasks', (req, res) => {
    const body = req.body as Partial<ParsedTaskInput>;
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) {
      res.status(400).json({ error: 'Task title is required.' });
      return;
    }

    const db = getDb();
    const dueTime =
      typeof body.dueTime === 'string' && !Number.isNaN(Date.parse(body.dueTime))
        ? body.dueTime
        : toKolkataIso(new Date(Date.now() + 15 * 60_000));

    const validPriorities: Priority[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
    const priority: Priority = validPriorities.includes(body.priority as Priority)
      ? (body.priority as Priority)
      : 'MEDIUM';

    const task: Task = {
      id: db.nextTaskId++,
      title,
      notes: typeof body.notes === 'string' ? body.notes.trim() : '',
      dueTime,
      repeatIntervalMinutes: Math.max(1, Math.min(1440, Number(body.repeatIntervalMinutes) || 10)),
      priority,
      escalationEnabled: body.escalationEnabled !== false,
      status: 'ACTIVE',
      currentEscalationStep: 0,
      snoozedUntil: null,
      lastEscalatedAt: null,
      createdAt: toKolkataIso(new Date()),
      completedAt: null,
    };

    db.tasks.unshift(task);
    saveDb(db);
    res.status(201).json({ task });
  });

  app.patch('/api/tasks/:id', (req, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    const task = db.tasks.find((t) => t.id === id);
    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const body = req.body as Partial<Task>;
    if (typeof body.title === 'string' && body.title.trim()) task.title = body.title.trim();
    if (typeof body.notes === 'string') task.notes = body.notes.trim();
    if (typeof body.dueTime === 'string' && !Number.isNaN(Date.parse(body.dueTime))) {
      task.dueTime = body.dueTime;
    }
    if (typeof body.repeatIntervalMinutes === 'number') {
      task.repeatIntervalMinutes = Math.max(1, Math.min(1440, body.repeatIntervalMinutes));
    }
    if (body.priority) task.priority = body.priority;
    if (typeof body.escalationEnabled === 'boolean') {
      task.escalationEnabled = body.escalationEnabled;
    }
    saveDb(db);
    res.json({ task });
  });

  app.delete('/api/tasks/:id', (req, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    const before = db.tasks.length;
    db.tasks = db.tasks.filter((t) => t.id !== id);
    if (db.tasks.length === before) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    saveDb(db);
    res.json({ deletedId: id });
  });

  app.post('/api/tasks/:id/done', (req, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    const task = db.tasks.find((t) => t.id === id);
    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    task.status = 'DONE';
    task.snoozedUntil = null;
    task.completedAt = toKolkataIso(new Date());
    appendLog(db, {
      taskId: task.id,
      taskTitle: task.title,
      stepNumber: task.currentEscalationStep,
      channel: 'USER_ACK',
      status: 'SUCCESS',
      payloadSummary: 'Marked DONE via NagMind UI.',
      responseDetail: 'All further escalation stopped.',
    });
    saveDb(db);
    res.json({ task });
  });

  app.post('/api/tasks/:id/snooze', (req, res) => {
    const id = Number(req.params.id);
    const minutes = Math.max(1, Math.min(1440, Number(req.body?.minutes) || 10));
    const db = getDb();
    const task = db.tasks.find((t) => t.id === id);
    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    const until = toKolkataIso(new Date(Date.now() + minutes * 60_000));
    task.status = 'SNOOZED';
    task.snoozedUntil = until;
    task.currentEscalationStep = 0;
    appendLog(db, {
      taskId: task.id,
      taskTitle: task.title,
      stepNumber: 0,
      channel: 'USER_ACK',
      status: 'SUCCESS',
      payloadSummary: `Snoozed for ${minutes} minutes until ${until}.`,
      responseDetail: 'Escalation paused until snooze expires.',
    });
    saveDb(db);
    res.json({ task });
  });

  app.post('/api/tasks/:id/trigger-alert', async (req, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    const task = db.tasks.find((t) => t.id === id);
    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const nextStep = Math.min(3, task.currentEscalationStep + 1) as 1 | 2 | 3;
    let result;
    if (nextStep === 1) {
      result = await dispatchWhatsApp(task, nextStep, db.settings);
    } else if (nextStep === 2) {
      result = await dispatchTelegramCall(task, nextStep, db.settings);
    } else {
      result = await dispatchNtfyAlarm(task, nextStep, db.settings);
    }

    task.currentEscalationStep = nextStep;
    task.lastEscalatedAt = toKolkataIso(new Date());
    if (task.status === 'DONE') {
      task.status = 'ACTIVE';
      task.completedAt = null;
    }
    const log = appendLog(db, {
      taskId: task.id,
      taskTitle: task.title,
      stepNumber: nextStep,
      channel: result.channel,
      status: result.status,
      payloadSummary: result.payloadSummary,
      responseDetail: result.responseDetail,
    });
    saveDb(db);
    res.json({ task, log });
  });

  // Logs
  app.get('/api/logs', (_req, res) => {
    const db = getDb();
    res.json({ logs: db.logs });
  });

  app.delete('/api/logs', (_req, res) => {
    const db = getDb();
    db.logs = [];
    saveDb(db);
    res.json({ cleared: true });
  });

  // Settings & Integration Status
  app.get('/api/settings', (_req, res) => {
    const db = getDb();
    res.json({
      settings: db.settings,
      integrations: buildIntegrationStatusCards(db.settings),
    });
  });

  app.put('/api/settings', (req, res) => {
    const db = getDb();
    const incoming = req.body as Partial<RuntimeSettings>;
    if (
      incoming.whatsappProvider === 'meta' ||
      incoming.whatsappProvider === 'callmebot' ||
      incoming.whatsappProvider === 'mock' ||
      incoming.whatsappProvider === 'disabled'
    ) {
      db.settings.whatsappProvider = incoming.whatsappProvider;
    }
    if (typeof incoming.whatsappEnabled === 'boolean') {
      db.settings.whatsappEnabled = incoming.whatsappEnabled;
    }
    if (typeof incoming.telegramEnabled === 'boolean') {
      db.settings.telegramEnabled = incoming.telegramEnabled;
    }
    if (typeof incoming.ntfyEnabled === 'boolean') {
      db.settings.ntfyEnabled = incoming.ntfyEnabled;
    }
    if (typeof incoming.step1DelayMinutes === 'number') {
      db.settings.step1DelayMinutes = Math.max(0, Math.min(120, incoming.step1DelayMinutes));
    }
    if (typeof incoming.step2DelayMinutes === 'number') {
      db.settings.step2DelayMinutes = Math.max(1, Math.min(240, incoming.step2DelayMinutes));
    }
    if (typeof incoming.step3DelayMinutes === 'number') {
      db.settings.step3DelayMinutes = Math.max(1, Math.min(360, incoming.step3DelayMinutes));
    }
    saveDb(db);
    res.json({
      settings: db.settings,
      integrations: buildIntegrationStatusCards(db.settings),
    });
  });

  // Send Test Ping per Channel
  app.post('/api/channels/:channelId/test', async (req, res) => {
    const channelId = req.params.channelId.toUpperCase();
    const db = getDb();
    const syntheticTask: Task = {
      id: 0,
      title: 'NagMind Channel Test Ping',
      notes: 'Verifying escalation channel connectivity.',
      dueTime: toKolkataIso(new Date()),
      repeatIntervalMinutes: 10,
      priority: 'HIGH',
      escalationEnabled: true,
      status: 'ACTIVE',
      currentEscalationStep: 1,
      snoozedUntil: null,
      lastEscalatedAt: null,
      createdAt: toKolkataIso(new Date()),
      completedAt: null,
    };

    let result;
    if (channelId === 'WHATSAPP_META' || channelId === 'WHATSAPP_CALLMEBOT' || channelId === 'WHATSAPP') {
      const overrideSettings: RuntimeSettings = {
        ...db.settings,
        whatsappProvider:
          channelId === 'WHATSAPP_META'
            ? 'meta'
            : channelId === 'WHATSAPP_CALLMEBOT'
              ? 'callmebot'
              : db.settings.whatsappProvider,
      };
      result = await dispatchWhatsApp(syntheticTask, 1, overrideSettings);
    } else if (channelId === 'TELEGRAM_CALLMEBOT' || channelId === 'TELEGRAM') {
      result = await dispatchTelegramCall(syntheticTask, 2, db.settings);
    } else if (channelId === 'NTFY') {
      result = await dispatchNtfyAlarm(syntheticTask, 3, db.settings);
    } else {
      res.status(400).json({ error: `Unknown channel: ${channelId}` });
      return;
    }

    const log = appendLog(db, {
      taskId: null,
      taskTitle: 'Channel Test Ping',
      stepNumber: channelId === 'NTFY' ? 3 : channelId.includes('TELEGRAM') ? 2 : 1,
      channel: result.channel,
      status: result.status,
      payloadSummary: result.payloadSummary,
      responseDetail: result.responseDetail,
    });
    saveDb(db);
    res.json({ log });
  });

  // Meta WhatsApp Webhook Verification (GET) & Reply Handler (POST)
  app.get('/api/webhook/whatsapp', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    const expected = process.env.WHATSAPP_VERIFY_TOKEN || 'nagmind-verify-token';

    if (mode === 'subscribe' && token === expected) {
      res.status(200).send(challenge);
      return;
    }
    res.status(403).send('Forbidden');
  });

  app.post('/api/webhook/whatsapp', (req, res) => {
    // Support both Meta Graph API payload and direct JSON { text, taskId }
    const metaText =
      req.body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0]?.text?.body;
    const rawText = typeof metaText === 'string' ? metaText : req.body?.text;

    if (typeof rawText !== 'string' || !rawText.trim()) {
      res.status(200).json({ ignored: true });
      return;
    }

    const command = parseReplyCommand(rawText);
    const db = getDb();

    // Target explicit taskId or most recently escalated active task
    const targetTask =
      (command.action !== 'UNKNOWN' && command.taskId
        ? db.tasks.find((t) => t.id === command.taskId)
        : undefined) ||
      db.tasks
        .filter((t) => t.status !== 'DONE')
        .sort((a, b) => {
          const aTime = a.lastEscalatedAt ? Date.parse(a.lastEscalatedAt) : 0;
          const bTime = b.lastEscalatedAt ? Date.parse(b.lastEscalatedAt) : 0;
          return bTime - aTime;
        })[0];

    if (!targetTask || command.action === 'UNKNOWN') {
      appendLog(db, {
        taskId: targetTask?.id ?? null,
        taskTitle: targetTask?.title ?? 'WhatsApp Reply',
        stepNumber: 0,
        channel: 'WHATSAPP_WEBHOOK',
        status: 'SKIPPED',
        payloadSummary: `Incoming WhatsApp reply: "${rawText}"`,
        responseDetail: targetTask
          ? 'Unrecognized reply command. Expected "done" or "snooze <minutes>".'
          : 'No active tasks to acknowledge.',
      });
      saveDb(db);
      res.json({ handled: false, command });
      return;
    }

    if (command.action === 'DONE') {
      targetTask.status = 'DONE';
      targetTask.snoozedUntil = null;
      targetTask.completedAt = toKolkataIso(new Date());
      appendLog(db, {
        taskId: targetTask.id,
        taskTitle: targetTask.title,
        stepNumber: targetTask.currentEscalationStep,
        channel: 'WHATSAPP_WEBHOOK',
        status: 'SUCCESS',
        payloadSummary: `WhatsApp reply "${rawText}" -> Marked DONE`,
        responseDetail: 'Escalation stopped via WhatsApp webhook.',
      });
    } else if (command.action === 'SNOOZE') {
      const until = toKolkataIso(new Date(Date.now() + command.minutes * 60_000));
      targetTask.status = 'SNOOZED';
      targetTask.snoozedUntil = until;
      targetTask.currentEscalationStep = 0;
      appendLog(db, {
        taskId: targetTask.id,
        taskTitle: targetTask.title,
        stepNumber: 0,
        channel: 'WHATSAPP_WEBHOOK',
        status: 'SUCCESS',
        payloadSummary: `WhatsApp reply "${rawText}" -> Snoozed ${command.minutes}m`,
        responseDetail: `Escalation paused until ${until}.`,
      });
    }

    saveDb(db);
    res.json({ handled: true, task: targetTask, command });
  });

  // External Cron Trigger (optional CRON_SECRET protection)
  app.post('/api/cron/tick', async (req, res) => {
    const secret = (process.env.CRON_SECRET || '').trim();
    if (secret && req.headers['x-cron-secret'] !== secret) {
      res.status(401).json({ error: 'Invalid X-Cron-Secret header.' });
      return;
    }
    const summary = await runEscalationTick();
    res.json(summary);
  });

  // Downloadable Full Project Bundle (Java 21 Spring Boot Backend + Mobile PWA Frontend)
  app.get('/api/export/bundle.zip', (_req, res) => {
    try {
      const zipBuf = buildProjectZipBuffer(process.cwd());
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="nagmind-fullstack.zip"');
      res.send(zipBuf);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to build zip bundle.',
      });
    }
  });

  // Background 1-minute escalation scheduler
  setInterval(() => {
    runEscalationTick().catch((err) => {
      console.error('[NagMind Scheduler] Tick failed:', err);
    });
  }, 60_000);

  // Vite dev middleware vs static production dist
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NagMind server listening on http://localhost:${PORT}`);
  });
}

startServer();
