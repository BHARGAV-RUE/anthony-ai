# NagMind — Java 21 Spring Boot Backend & Setup Guide

## 1. Architecture Overview
- **Runtime:** Java 21 + Spring Boot 3.4 + Maven
- **Scheduler:** 60-second `@Scheduled(fixedRate = 60000)` background worker
- **Persistence:** Supabase PostgreSQL (Session Pooler port `5432`, IPv4-compatible) with automatic **H2 in-memory fallback** if `SUPABASE_DB_URL` is blank.
- **Pluggable Channels:** Every external provider implements `NotificationChannel` and registers via Spring's `ChannelRegistry`. Missing API keys automatically route to **Mock Mode** without startup crashes.

## 2. Where to Plug In Each Key

### A. Google Gemini AI (`GEMINI_API_KEY`)
1. Create a key in Google AI Studio.
2. Set `GEMINI_API_KEY=your_key` in `.env`.
3. `GeminiAiTaskParser` parses casual phrases into `ParsedTaskDto` (`Asia/Kolkata` timezone). If blank, `Mock` fallback regex parsing runs automatically.

### B. Supabase PostgreSQL Session Pooler (`SUPABASE_DB_URL`)
1. In Supabase Dashboard -> **Project Settings -> Database -> Connection String**, select **Session Pooler** (port **5432**, IPv4-compatible for GCP `e2-micro`).
2. Format as a JDBC URL:
   ```
   SUPABASE_DB_URL=jdbc:postgresql://aws-0-ap-south-1.pooler.supabase.com:5432/postgres?user=postgres.YOUR_REF&password=YOUR_PASSWORD
   ```
3. Leave blank to boot immediately on local H2 in-memory storage.

### C. WhatsApp (`WHATSAPP_PROVIDER` = `meta` | `callmebot` | `mock` | `disabled`)
- **Meta Cloud API (`meta`)**:
  - `WHATSAPP_TOKEN`: Permanent/System User Graph API Bearer token
  - `WHATSAPP_PHONE_ID`: WhatsApp Business Phone Number ID
  - `WHATSAPP_VERIFY_TOKEN`: Any secret string matching your Meta Webhook configuration (`GET /api/webhook/whatsapp`)
  - `MY_PHONE_NUMBER`: Destination number in E.164 format (e.g., `+919876543210`)
- **CallMeBot WhatsApp (`callmebot`)**:
  - Message the CallMeBot WhatsApp number `"I allow callmebot to send me messages"` to receive your `CALLMEBOT_WA_API_KEY`.
  - Set `CALLMEBOT_WA_API_KEY` and `MY_PHONE_NUMBER`.

### D. Telegram VoIP TTS Call (`TELEGRAM_USER`)
1. Authorize CallMeBot on Telegram via `@CallMeBot_txtbot` (`/start`).
2. Set `TELEGRAM_USER=@your_telegram_username`.
3. Step 2 triggers `http://api.callmebot.com/start.php?user=...&text=...`.

### E. ntfy.sh + MacroDroid Urgent Alarm (`NTFY_TOPIC`)
1. Choose a hard-to-guess topic name (e.g., `nagmind-alarm-94x2k`).
2. Install the **ntfy** Android app and subscribe to that topic, or configure **MacroDroid** to trigger on ntfy notification / HTTP webhook with `Priority: urgent` and launch a full-screen loud alarm or local SIM SMS.
3. Set `NTFY_TOPIC=nagmind-alarm-94x2k` (and optional `NTFY_BASE_URL=https://ntfy.sh`).

### F. Cron Secret (`CRON_SECRET`)
- Optional secret for `POST /api/cron/tick` via `X-Cron-Secret` header.

## 3. Running Locally
```bash
cd backend
mvn spring-boot:run
```

## 4. Deploying to GCP `e2-micro` (1 GB RAM)
1. Build JAR:
   ```bash
   mvn clean package -DskipTests
   ```
2. Copy `target/nagmind-backend-1.0.0.jar` and `.env` to `/opt/nagmind/`.
3. Install `systemd/nagmind.service` to `/etc/systemd/system/nagmind.service`:
   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable --now nagmind
   sudo journalctl -u nagmind -f
   ```
