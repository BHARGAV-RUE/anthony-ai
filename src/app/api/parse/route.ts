import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { requireAuthenticatedUser } from '@/lib/auth';
import { parseTaskFallback, toKolkataIso } from '@/lib/nagEngine';
import type { ParsedTaskInput, Priority } from '@/types/nagmind';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const user = await requireAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  try {
    const body = (await req.json()) as { text?: string };
    const prompt = typeof body?.text === 'string' ? body.text.trim() : '';
    if (!prompt) {
      return NextResponse.json(
        { error: 'Please enter a task description to parse.' },
        { status: 400 },
      );
    }

    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    const now = new Date();
    const nowKolkata = toKolkataIso(now);

    if (!apiKey) {
      const parsed = parseTaskFallback(prompt, now);
      return NextResponse.json({
        mode: 'LOCAL',
        notice: 'Filled in automatically for you.',
        parsed,
      });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: 8000,
      },
    });

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Gemini request timed out after 8s.')), 8000),
    );

    const interaction = await Promise.race([
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `Current Asia/Kolkata timestamp: ${nowKolkata}\nUser phrase: "${prompt}"`,
        system_instruction:
          'Convert casual reminder requests into structured JSON tasks. ' +
          'Default timezone is Asia/Kolkata (+05:30). Always output a valid ISO-8601 timestamp with +05:30 offset for due_time. ' +
          'If no time is specified, default due_time to 15 minutes from current timestamp. ' +
          'If the user mentions nagging, persistent alerts, or urgent follow-up, set escalation_enabled=true and priority=HIGH or CRITICAL.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              notes: { type: 'string' },
              due_time: { type: 'string' },
              repeat_interval_minutes: { type: 'integer' },
              priority: { type: 'string' },
              escalation_enabled: { type: 'boolean' },
            },
            required: [
              'title',
              'notes',
              'due_time',
              'repeat_interval_minutes',
              'priority',
              'escalation_enabled',
            ],
          },
        },
      }),
      timeoutPromise,
    ]);

    const rawJson = interaction.output_text?.trim();
    if (!rawJson) {
      return NextResponse.json({ error: 'Gemini returned an empty response.' }, { status: 502 });
    }

    const rawParsed = JSON.parse(rawJson) as Partial<ParsedTaskInput>;
    const validPriorities: Priority[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
    const priority = validPriorities.includes(rawParsed.priority as Priority)
      ? (rawParsed.priority as Priority)
      : 'MEDIUM';

    const parsed: ParsedTaskInput = {
      title: (rawParsed.title || prompt).trim(),
      notes: (rawParsed.notes || '').trim(),
      due_time:
        rawParsed.due_time && !Number.isNaN(Date.parse(rawParsed.due_time))
          ? rawParsed.due_time
          : toKolkataIso(new Date(now.getTime() + 15 * 60_000)),
      repeat_interval_minutes: Math.max(
        1,
        Math.min(1440, Number(rawParsed.repeat_interval_minutes) || 10),
      ),
      priority,
      escalation_enabled: rawParsed.escalation_enabled ?? true,
    };

    return NextResponse.json({
      mode: 'AI',
      notice: 'Filled in automatically with AI. Review the date and time before saving.',
      parsed,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to reach Gemini API.';
    return NextResponse.json({ error: `Gemini API error: ${message}` }, { status: 502 });
  }
}
