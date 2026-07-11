// Loads environment variables from .env (if present) and exposes a
// single typed config object for the rest of the app.
require('dotenv').config();

const smtpConfigured = Boolean(
  process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
);

const telegramConfigured = Boolean(process.env.TELEGRAM_BOT_TOKEN);

module.exports = {
  port: parseInt(process.env.PORT) || 3000,
  appUrl: process.env.APP_URL || 'http://localhost:3000',

  smtp: {
    configured: smtpConfigured,
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || process.env.SMTP_USER || 'MotoTrack <no-reply@mototrack.com>'
  },

  telegram: {
    configured: telegramConfigured,
    token: process.env.TELEGRAM_BOT_TOKEN || ''
  },

  reminders: {
    leadHours: parseInt(process.env.REMINDER_LEAD_HOURS) || 24,
    scanMinutes: parseInt(process.env.REMINDER_SCAN_MINUTES) || 30
  }
};
