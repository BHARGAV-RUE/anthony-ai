# Anthony-ai — Multi-User Persistent AI Task Reminder PWA

Mobile-first multi-user personal AI task reminder PWA built with **Next.js (App Router, TypeScript)**, **Supabase Auth + PostgreSQL (RLS)**, **Vercel (Hobby Plan)**, and **`cron-job.org`**.

Each user signs in with their own account and saves their own WhatsApp number, Telegram `@username`, private `ntfy` topic, channel toggles, and escalation delays in **My Notification Profile** (`user_profiles`).

---

## 1. Supabase Setup (Auth + RLS Schema)

1. Create a free Supabase project.
2. Open **SQL Editor**, paste [`supabase/schema.sql`](./supabase/schema.sql), and click **Run**.
   - Creates `user_profiles`, `tasks`, and `escalation_logs` with `user_id` indexes and Row Level Security (RLS) policies.
   - Safe to run on both fresh projects and upgrades from the single-user schema.
3. Under **Authentication → Providers → Email**, ensure Email/Password sign-up is enabled.
4. Copy your Project URL, `anon` public key, and `service_role` secret key from **Project Settings → API**.

---

## 2. Vercel Environment Variables (Shared Keys Only)

| Variable | Scope | Description |
| --- | --- | --- |
| `SUPABASE_URL` | Server | Supabase Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Server | Supabase `service_role` secret key (used by `/api/tick`, `/api/webhook/whatsapp`, and JWT checks) |
| `NEXT_PUBLIC_SUPABASE_URL` | Client + Server | Supabase Project URL for browser Auth |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client + Server | Supabase `anon` public key for browser Auth |
| `GEMINI_API_KEY` | Server | Shared Google Gemini API key for natural-language parsing |
| `CRON_SECRET` | Server | Secret string protecting `/api/tick` |
| `WHATSAPP_TOKEN` | Server | Shared Meta WhatsApp Cloud API access token |
| `WHATSAPP_PHONE_ID` | Server | Shared Meta WhatsApp Business Phone Number ID |
| `WHATSAPP_VERIFY_TOKEN` | Server | Meta webhook verification token |
| `NTFY_BASE_URL` | Server | Defaults to `https://ntfy.sh` |

*(Per-user `whatsapp_number`, `callmebot_wa_api_key`, `telegram_user`, and `ntfy_topic` are stored per account in `user_profiles` via **Settings → My Notification Profile**.)*

---

## 3. Free 1-Minute Scheduler (`cron-job.org`)

Create a 1-minute (`* * * * *`) `GET` job pointing to:

```text
https://<your-app>.vercel.app/api/tick?secret=<CRON_SECRET>
```

`/api/tick` checks due `ACTIVE` tasks across all users and routes Step 1 (WhatsApp), Step 2 (Telegram VoIP), and Step 3 (`ntfy.sh`) to each task owner's saved endpoints.

---

## 4. Two-Way WhatsApp Reply Webhook

- **Callback URL**: `https://<your-app>.vercel.app/api/webhook/whatsapp`
- **Verify token**: value of `WHATSAPP_VERIFY_TOKEN`

Incoming replies (`done`, `ok`, `stop`, `snooze 15`) match the sender's `from` phone number against `user_profiles.whatsapp_number` (normalized) and update only that user's most recently alerted active task.
