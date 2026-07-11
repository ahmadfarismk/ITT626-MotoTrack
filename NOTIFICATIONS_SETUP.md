# MotoTrack — Notifications Setup (Email + Telegram)

MotoTrack sends **email** and **Telegram** notifications for:

| Event | Trigger | Channels |
|-------|---------|----------|
| Appointment booked | Rider books a service | Email + Telegram |
| Status changed | Mechanic sets in-progress / completed / cancelled | Email + Telegram |
| Upcoming reminder | Scheduler, `REMINDER_LEAD_HOURS` before the date | Email + Telegram |

Everything runs even **without** credentials — notifications simply become no-ops
and log `[skipped]`. To turn them on for your demo, follow the steps below.

## 1. Create your `.env`

Copy the template and edit it:

```bash
cp .env.example .env
```

## 2. Email (Gmail SMTP)

1. Turn on **2-Step Verification** for your Google account.
2. Visit <https://myaccount.google.com/apppasswords>, create an **App password**
   (type "Mail"). You'll get a 16-character code.
3. In `.env` set:

   ```
   SMTP_USER=youremail@gmail.com
   SMTP_PASS=the16charapppassword
   MAIL_FROM=MotoTrack <youremail@gmail.com>
   ```

On boot you should see `✉️  Email: connected to smtp.gmail.com as ...`.

## 3. Telegram Bot

1. In Telegram, open **@BotFather** → send `/newbot` → follow the prompts.
2. BotFather gives you a token like `123456789:AAE...`. Put it in `.env`:

   ```
   TELEGRAM_BOT_TOKEN=123456789:AAE...
   ```

3. Restart the server. You should see
   `📨 Telegram: bot @YourBot connected, starting reminder polling`.

### How a rider links their Telegram
1. Log in as a rider → **Notifications** (sidebar) → **Connect Telegram**.
2. The app shows a 6-character code and an "Open Telegram" deep link.
3. Tapping the link (or sending `/start <CODE>` to the bot) links the account.
   The bot replies "✅ Connected!" and future reminders arrive in that chat.

## 4. Reminder timing (optional)

```
REMINDER_LEAD_HOURS=24     # remind this many hours before the appointment
REMINDER_SCAN_MINUTES=30   # how often the scheduler checks
```

## Files added for this feature

| File | Purpose |
|------|---------|
| `config.js` | Loads `.env`, exposes typed config |
| `services/mailer.js` | Nodemailer transport + branded HTML emails |
| `services/telegram.js` | Bot API calls + long-polling account linking |
| `services/notifications.js` | Composes messages for each event |
| `services/scheduler.js` | Periodic reminder scan |
| `.env.example` | Configuration template |

Database columns added automatically by migration:
`users.telegram_chat_id`, `users.notify_email`, `appointments.reminder_sent`.
