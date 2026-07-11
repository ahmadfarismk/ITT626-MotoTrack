// ─── Database viewer ──────────────────────────────────────────────
// Prints the contents of the MotoTrack database so you can verify that
// data is being saved correctly.
//
//   Usage:
//     node database/view.js            → show a summary of every table
//     node database/view.js users      → dump one table in full
//     node database/view.js appointments
//
// Safe to run while the server is running (it opens the DB read-only-ish
// and respects the WAL, so you always see the latest committed data).
const { DatabaseSync } = require('node:sqlite');
const path = require('path');

const db = new DatabaseSync(path.join(__dirname, 'mototrack.db'));

const TABLES = [
  'users', 'motorcycles', 'mechanics', 'service_types',
  'appointments', 'maintenance_logs', 'notification_alerts'
];

const arg = process.argv[2];

function dump(table) {
  const rows = db.prepare(`SELECT * FROM ${table}`).all();
  console.log(`\n═══ ${table.toUpperCase()} (${rows.length} rows) ═══`);
  if (!rows.length) { console.log('  (empty)'); return; }
  // Hide password hashes so the output stays readable
  const clean = rows.map(r => {
    if (r.password) return { ...r, password: '••• (hashed)' };
    return r;
  });
  console.table(clean);
}

if (arg) {
  if (!TABLES.includes(arg)) {
    console.log(`Unknown table "${arg}". Valid tables:\n  ${TABLES.join(', ')}`);
  } else {
    dump(arg);
  }
} else {
  console.log('MotoTrack database summary\n──────────────────────────');
  for (const t of TABLES) {
    const count = db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get().c;
    console.log(`  ${t.padEnd(20)} ${count} rows`);
  }
  console.log('\nRun "node database/view.js <table>" to see a full table.');
}
