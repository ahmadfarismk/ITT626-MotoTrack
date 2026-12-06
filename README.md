# 🏍️ MotoTrack — Smart Motorcycle Maintenance Tracker

[![CI/CD](https://github.com/ahmadfarismk/ITT626-MotoTrack/actions/workflows/ci.yml/badge.svg)](https://github.com/ahmadfarismk/ITT626-MotoTrack/actions/workflows/ci.yml)

A web application that helps motorcycle riders track maintenance schedules, book
service appointments, and get reminders — while mechanics manage jobs and admins
oversee the whole system.

Built for **ITT626 Back-End Technology** using Node.js, Express, and `node:sqlite`,
with **email + Telegram** push notifications.

---

## What the app does

- **Riders** register their motorcycles, update mileage, get service alerts, book
  appointments, and receive **email + Telegram reminders**.
- **Mechanics** view assigned jobs, update their status, and submit service logs.
- **Admins** approve mechanics, manage users, and view system reports.

---

## DevOps: container and CI/CD pipeline

Every push runs a DevSecOps pipeline in GitHub Actions
([`.github/workflows/ci.yml`](.github/workflows/ci.yml)):

```
push ─► npm ci ─► npm audit ─► smoke test ─► docker build ─► container health check ─► Trivy scan ─► push to GHCR
         (fail on high/critical deps)        (boots the real server)   (HEALTHCHECK must report healthy)  (fail on fixable high/critical CVEs)   (main branch only)
```

| Piece | What it does |
|---|---|
| `Dockerfile` | `node:24-alpine`, production deps only, runs as the non-root `node` user, `HEALTHCHECK` on `/healthz` |
| `docker-compose.yml` | One-command run with the SQLite database on a named volume so data survives restarts |
| `GET /healthz` | Returns `{"status":"ok"}` after a real database query, or 503 if the database is down |
| `test/smoke.js` | Boots the server on a throwaway database and checks health, JSON 404s, auth on admin APIs and the home page |
| Secrets | `SESSION_SECRET` and SMTP/Telegram credentials come from environment variables, never from the image |

**Security fixes the pipeline found:** the first `npm audit` run flagged 4 vulnerable
dependencies (1 critical in `proxy-addr`, high in `body-parser` and `nodemailer`). They
were fixed by updating the lockfile and upgrading `nodemailer` to v10. The hardcoded
session secret was also moved to an environment variable.

### Run with Docker

```bash
export SESSION_SECRET=$(openssl rand -hex 32)   # or put it in .env
docker compose up -d
curl http://localhost:3000/healthz
```

Or pull the image the pipeline publishes:

```bash
docker run -d -p 3000:3000 -e SESSION_SECRET=change-me \
  -v mototrack-data:/app/data ghcr.io/ahmadfarismk/itt626-mototrack:latest
```

---

## Requirements

| Tool | Version | Notes |
|------|---------|-------|
| [Node.js](https://nodejs.org) | **v22.5 or newer** | The app uses the built-in `node:sqlite` module (no separate database server needed) |
| npm | comes with Node.js | Used to install dependencies |

Check your version:
```bash
node --version
```

---

## Installation

```bash
# 1. Clone the repository
git clone https://github.com/ahmadfarismk/ITT626-MotoTrack.git
cd ITT626-MotoTrack

# 2. Install dependencies
npm install
```

---

## Running the app

```bash
npm start
```

You should see:
```
✅ Database initialized
🏍️  MotoTrack server running at http://localhost:3000
```

Now open **http://localhost:3000** in your browser.

> The database (`database/mototrack.db`) is created automatically on first run and
> seeded with sample users, motorcycles, and appointments — so you can log in and
> explore immediately.

To stop the server, press `Ctrl + C` in the terminal.

---

## Demo accounts

Log in at http://localhost:3000. **Choose the correct role**, then enter the email and password.

| Role | Email | Password | Notes |
|------|-------|----------|-------|
| **Admin** | `admin@mototrack.com` | `admin123` | Full system control |
| **Rider** | `ahmad@mototrack.com` | `rider123` | Has motorcycles + appointments |
| **Rider** | `farid@mototrack.com` | `rider123` | |
| **Mechanic** | `hafiz@mototrack.com` | `mech123` | Active mechanic |
| **Mechanic** | `zul@mototrack.com` | `mech123` | Active mechanic |
| **Mechanic** | `faiz@mototrack.com` | `mech123` | *Pending* — shows the approval flow |

You can also **register a new account** from the login page (riders are active
immediately; mechanics stay *pending* until an admin approves them).

---

## How to use — by role

### 🧑 Rider

1. **Dashboard** — see your mileage overview, service alerts, and upcoming appointments.
2. **My motorcycles** — add a motorcycle, update its mileage, or remove it. Each bike
   shows service progress bars (green = OK, amber = due soon, red = overdue).
3. **Book service** — click *Book service* on a motorcycle (it pre-selects that bike),
   choose one or more service types, pick a date and time, and confirm. The system
   **auto-assigns an available mechanic**.
4. **Service history** — view all completed maintenance records.
5. **Notifications** — turn email notifications on/off, **connect Telegram**, and use
   *Send test reminder now* to preview a reminder instantly.

### 🔧 Mechanic

1. **Dashboard** — see today's jobs and quick stats (today's jobs, in progress, completed, this month).
2. **My appointments** — filter by status/date and update a job's status
   (*confirmed → in progress → completed*).
3. **Service log** — record the work done: mileage, parts inspected, condition, notes,
   and recommendations. Submitting a log marks the appointment complete and
   **notifies the rider**.
4. **Job history** — review your past jobs and stats.
5. **Availability** — set yourself *available / busy / offline* (only *available*
   mechanics get auto-assigned new bookings).

> New mechanics must be **approved by an admin** before they can log in.

### 🛡️ Admin

1. **Dashboard** — system stats and a list of mechanics **pending approval**.
2. **Manage riders** — search riders, activate or deactivate accounts.
3. **Manage mechanics** — **approve / reject** pending mechanics, or remove a mechanic.
4. **Reports** — appointment trends, service-type distribution, and mechanic
   performance over a chosen period (7 days / this month / 3 months).

---

## Email & Telegram notifications (optional)

MotoTrack sends **booking confirmations**, **status updates**, and **appointment
reminders** by email and Telegram. The app runs fine without them (they simply stay
disabled), but to enable real notifications:

1. Copy the template: `cp .env.example .env`
2. Fill in your Gmail App Password and Telegram bot token.
3. Restart the server.

📖 **Full step-by-step setup is in [`NOTIFICATIONS_SETUP.md`](NOTIFICATIONS_SETUP.md).**

> ⚠️ **Never commit your `.env` file** — it contains secrets and is already excluded
> by `.gitignore`.

---

## Inspecting the database

A helper script lets you view the data at any time:

```bash
node database/view.js            # summary — row counts per table
node database/view.js users      # dump a specific table
node database/view.js appointments
```

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| `EADDRINUSE: address already in use :::3000` | A server is already running on port 3000. Close the other terminal, or find & stop it: `netstat -ano \| findstr :3000` then `taskkill /PID <pid> /F` |
| Want a fresh database | Stop the server and delete `database/mototrack.db*`. It re-seeds on the next start. |
| Notifications not sending | Check `.env` values and the server console — it prints whether Email/Telegram connected on startup. See `NOTIFICATIONS_SETUP.md`. |
| Can't log in as a new mechanic | Mechanics need admin approval first (log in as admin → Manage mechanics → Approve). |

---

## Tech stack

- **Backend:** Node.js, Express, `node:sqlite`, express-session, bcryptjs
- **Notifications:** Nodemailer (Gmail SMTP) + Telegram Bot API
- **Frontend:** Vanilla JavaScript single-page app (no framework)
- **Architecture:** Two-tier (browser client ↔ Node/Express server + SQLite)

---

*Developed by Ahmad Faris bin Mohd Kamal — ITT626 Back-End Technology.*
