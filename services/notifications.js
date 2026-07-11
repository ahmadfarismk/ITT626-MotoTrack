// ─── Notifications orchestrator ───────────────────────────────────
// Turns app events (booking, status change, upcoming reminder) into
// email + Telegram messages. Each function is defensive: a failure in
// one channel never breaks the request flow.
const mailer = require('./mailer');
const telegram = require('./telegram');
const config = require('../config');

function serviceNames(db, ids) {
  if (!ids) return '';
  return String(ids).split(',')
    .map(id => parseInt(id.trim()))
    .filter(id => !isNaN(id))
    .map(id => {
      const st = db.prepare('SELECT name FROM service_types WHERE id = ?').get(id);
      return st ? st.name : '';
    })
    .filter(Boolean)
    .join(', ');
}

// Fetch the rider + bike + services for an appointment id.
function loadAppointment(db, appointmentId) {
  const a = db.prepare(`
    SELECT a.*, m.model, m.brand, m.plate_number, m.rider_id,
           u.name AS rider_name, u.email AS rider_email, u.telegram_chat_id,
           u.notify_email,
           mu.name AS mechanic_name
    FROM appointments a
    JOIN motorcycles m ON a.motorcycle_id = m.id
    JOIN users u ON m.rider_id = u.id
    LEFT JOIN mechanics mech ON a.mechanic_id = mech.id
    LEFT JOIN users mu ON mech.user_id = mu.id
    WHERE a.id = ?
  `).get(appointmentId);
  if (a) a.services = serviceNames(db, a.service_type_ids || a.service_type_id);
  return a;
}

// ─── Event: appointment booked ────────────────────────────────────
async function notifyAppointmentBooked(db, appointmentId) {
  const a = loadAppointment(db, appointmentId);
  if (!a) return;
  const bike = `${a.brand} ${a.model} (${a.plate_number})`;
  const when = `${a.appointment_date} at ${a.appointment_time}`;

  if (a.notify_email !== 0 && a.rider_email) {
    await mailer.sendMail({
      to: a.rider_email,
      subject: `✅ Appointment booked — ${a.services}`,
      text: `Hi ${a.rider_name}, your ${a.services} for ${bike} is booked for ${when} with ${a.mechanic_name || 'a mechanic'}.`,
      html: mailer.layout('Your appointment is booked ✅', `
        <p>Hi <b>${a.rider_name}</b>,</p>
        <p>Your booking has been confirmed:</p>
        <table style="width:100%;border-collapse:collapse;margin:12px 0">
          <tr><td style="padding:6px 0;color:#64748b">Service</td><td style="padding:6px 0;font-weight:600">${a.services}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b">Motorcycle</td><td style="padding:6px 0;font-weight:600">${bike}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b">Date &amp; time</td><td style="padding:6px 0;font-weight:600">${when}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b">Mechanic</td><td style="padding:6px 0;font-weight:600">${a.mechanic_name || 'To be assigned'}</td></tr>
        </table>
        <p>We'll remind you ${config.reminders.leadHours} hours before. Ride safe! 🏍️</p>`)
    });
  }

  await telegram.sendMessage(a.telegram_chat_id,
    `✅ <b>Appointment booked</b>\n\n🔧 ${a.services}\n🏍️ ${bike}\n📅 ${when}\n👨‍🔧 ${a.mechanic_name || 'To be assigned'}\n\nWe'll remind you before it's due.`);
}

// ─── Event: appointment status changed by mechanic ────────────────
async function notifyStatusChange(db, appointmentId, status) {
  const a = loadAppointment(db, appointmentId);
  if (!a) return;
  const bike = `${a.brand} ${a.model} (${a.plate_number})`;

  const labels = {
    confirmed: 'confirmed ✅',
    in_progress: 'now in progress 🔧',
    completed: 'completed 🎉',
    cancelled: 'cancelled ❌'
  };
  const label = labels[status] || status;

  if (a.notify_email !== 0 && a.rider_email) {
    await mailer.sendMail({
      to: a.rider_email,
      subject: `Appointment ${status} — ${bike}`,
      text: `Hi ${a.rider_name}, your ${a.services} appointment for ${bike} is ${label}.`,
      html: mailer.layout(`Appointment ${label}`, `
        <p>Hi <b>${a.rider_name}</b>,</p>
        <p>Your <b>${a.services}</b> appointment for <b>${bike}</b> is <b>${label}</b>.</p>
        ${status === 'completed' ? '<p>Your maintenance log has been updated. Check the app for the mechanic\'s notes and recommendations.</p>' : ''}`)
    });
  }

  await telegram.sendMessage(a.telegram_chat_id,
    `🔔 <b>Update</b>\n\nYour ${a.services} appointment for ${bike} is <b>${label}</b>.`);
}

// ─── Send a reminder for one (already-loaded) appointment ─────────
// Shared by the scheduled scan and the on-demand "test reminder" button.
// Returns which channels actually delivered, so callers can report back.
async function dispatchReminder(a) {
  const bike = `${a.brand} ${a.model} (${a.plate_number})`;
  const when = `${a.appointment_date} at ${a.appointment_time}`;
  const result = { emailed: false, telegrammed: false, email: a.rider_email };

  if (a.notify_email !== 0 && a.rider_email) {
    const r = await mailer.sendMail({
      to: a.rider_email,
      subject: `⏰ Reminder: ${a.services}`,
      text: `Reminder: your ${a.services} for ${bike} is scheduled for ${when}.`,
      html: mailer.layout('Upcoming appointment reminder ⏰', `
        <p>Hi <b>${a.rider_name}</b>,</p>
        <p>This is a friendly reminder about your upcoming appointment:</p>
        <table style="width:100%;border-collapse:collapse;margin:12px 0">
          <tr><td style="padding:6px 0;color:#64748b">Service</td><td style="padding:6px 0;font-weight:600">${a.services}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b">Motorcycle</td><td style="padding:6px 0;font-weight:600">${bike}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b">Date &amp; time</td><td style="padding:6px 0;font-weight:600">${when}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b">Mechanic</td><td style="padding:6px 0;font-weight:600">${a.mechanic_name || 'To be assigned'}</td></tr>
        </table>
        <p>See you soon! 🏍️</p>`)
    });
    result.emailed = Boolean(r && r.sent);
  }

  if (a.telegram_chat_id) {
    const r = await telegram.sendMessage(a.telegram_chat_id,
      `⏰ <b>Appointment reminder</b>\n\n🔧 ${a.services}\n🏍️ ${bike}\n📅 ${when}\n👨‍🔧 ${a.mechanic_name || 'To be assigned'}\n\nSee you soon!`);
    result.telegrammed = Boolean(r && r.ok);
  }

  return result;
}

// ─── Reminder scan (called on a timer by the scheduler) ───────────
// Finds pending/confirmed appointments whose date falls within the lead
// window and that haven't been reminded yet, then sends + marks them.
async function sendDueReminders(db) {
  const now = new Date();
  const cutoff = new Date(now.getTime() + config.reminders.leadHours * 60 * 60 * 1000);
  const todayStr = now.toISOString().split('T')[0];
  const cutoffStr = cutoff.toISOString().split('T')[0];

  const due = db.prepare(`
    SELECT a.id
    FROM appointments a
    WHERE a.status IN ('pending','confirmed')
      AND a.reminder_sent = 0
      AND a.appointment_date >= ?
      AND a.appointment_date <= ?
  `).all(todayStr, cutoffStr);

  if (!due.length) return 0;

  let sent = 0;
  for (const row of due) {
    const a = loadAppointment(db, row.id);
    if (!a) continue;
    await dispatchReminder(a);
    db.prepare('UPDATE appointments SET reminder_sent = 1 WHERE id = ?').run(a.id);
    sent++;
  }
  if (sent) console.log(`⏰ Sent ${sent} appointment reminder(s)`);
  return sent;
}

// ─── On-demand: remind a rider's next upcoming appointment ────────
// Used by the "Send test reminder now" button. Does NOT set reminder_sent,
// so the real scheduled reminder still fires later. Returns a summary.
async function sendReminderNow(db, riderId) {
  const todayStr = new Date().toISOString().split('T')[0];
  const next = db.prepare(`
    SELECT a.id
    FROM appointments a
    JOIN motorcycles m ON a.motorcycle_id = m.id
    WHERE m.rider_id = ?
      AND a.status IN ('pending','confirmed')
      AND a.appointment_date >= ?
    ORDER BY a.appointment_date ASC, a.appointment_time ASC
    LIMIT 1
  `).get(riderId, todayStr);

  if (!next) return { found: false };

  const a = loadAppointment(db, next.id);
  const result = await dispatchReminder(a);
  console.log(`⏰ Test reminder sent for appointment #${a.id} (email=${result.emailed}, telegram=${result.telegrammed})`);
  return {
    found: true,
    appointment: { id: a.id, services: a.services, date: a.appointment_date, time: a.appointment_time },
    ...result
  };
}

module.exports = { notifyAppointmentBooked, notifyStatusChange, sendDueReminders, sendReminderNow };
