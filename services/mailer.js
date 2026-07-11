// ─── Email service (nodemailer + Gmail SMTP) ──────────────────────
// Sends HTML emails. If SMTP isn't configured in .env, every send is a
// safe no-op that just logs — so the app runs fine without credentials.
const nodemailer = require('nodemailer');
const config = require('../config');

let transporter = null;

function init() {
  if (!config.smtp.configured) {
    console.log('✉️  Email: SMTP not configured — email notifications disabled (set SMTP_* in .env)');
    return;
  }
  transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.port === 465, // 465 = SSL, 587 = STARTTLS
    auth: { user: config.smtp.user, pass: config.smtp.pass }
  });

  transporter.verify()
    .then(() => console.log(`✉️  Email: connected to ${config.smtp.host} as ${config.smtp.user}`))
    .catch(err => console.warn('✉️  Email: SMTP verify failed —', err.message));
}

async function sendMail({ to, subject, html, text }) {
  if (!transporter) {
    console.log(`✉️  [email skipped — not configured] to=${to} subject="${subject}"`);
    return { skipped: true };
  }
  if (!to) return { skipped: true };
  try {
    const info = await transporter.sendMail({
      from: config.smtp.from,
      to, subject, text, html
    });
    console.log(`✉️  Email sent to ${to} (${info.messageId})`);
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.error(`✉️  Email failed to ${to}:`, err.message);
    return { error: err.message };
  }
}

// ─── Branded HTML wrapper ─────────────────────────────────────────
function layout(title, bodyHtml) {
  return `
  <div style="font-family:Segoe UI,Arial,sans-serif;background:#f4f5f7;padding:24px">
    <div style="max-width:520px;margin:0 auto;background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,.08)">
      <div style="background:#0f172a;padding:20px 24px;color:#fff">
        <div style="font-size:20px;font-weight:700">🏍️ MotoTrack</div>
        <div style="font-size:12px;opacity:.7">Smart Motorcycle Maintenance Tracker</div>
      </div>
      <div style="padding:24px;color:#1e293b;font-size:14px;line-height:1.6">
        <h2 style="margin:0 0 12px;font-size:18px">${title}</h2>
        ${bodyHtml}
      </div>
      <div style="padding:16px 24px;background:#f8fafc;color:#64748b;font-size:11px;text-align:center">
        This is an automated message from MotoTrack. Please do not reply.
      </div>
    </div>
  </div>`;
}

module.exports = { init, sendMail, layout };
