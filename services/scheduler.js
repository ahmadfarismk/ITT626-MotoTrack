// ─── Reminder scheduler ───────────────────────────────────────────
// Periodically scans for appointments that are due for a reminder and
// dispatches them via the notifications service. Runs in-process using
// setInterval — no external cron needed (keeps this a simple two-tier app).
const config = require('../config');
const notifications = require('./notifications');

function start(db) {
  const runScan = () => {
    notifications.sendDueReminders(db).catch(err =>
      console.error('⏰ Reminder scan error:', err.message));
  };

  // Run once shortly after boot, then on the configured interval.
  setTimeout(runScan, 5000);
  const everyMs = config.reminders.scanMinutes * 60 * 1000;
  setInterval(runScan, everyMs);

  console.log(`⏰ Reminder scheduler running every ${config.reminders.scanMinutes} min ` +
    `(lead time ${config.reminders.leadHours}h)`);
}

module.exports = { start };
