const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const path = require('path');

// DB_PATH lets Docker keep the database on a mounted volume.
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'mototrack.db');

function initDatabase() {
  const db = new DatabaseSync(DB_PATH);

  // Enable WAL mode for better performance
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');

  // ─── Create Tables ───────────────────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      phone TEXT,
      role TEXT NOT NULL CHECK(role IN ('rider','mechanic','admin')),
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive','pending')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS motorcycles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rider_id INTEGER NOT NULL,
      model TEXT NOT NULL,
      brand TEXT NOT NULL,
      year INTEGER NOT NULL,
      plate_number TEXT NOT NULL,
      current_mileage INTEGER NOT NULL DEFAULT 0,
      type TEXT DEFAULT 'Standard',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (rider_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS mechanics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      specialisation TEXT DEFAULT 'General service',
      availability TEXT NOT NULL DEFAULT 'available' CHECK(availability IN ('available','busy','offline')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS service_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      km_interval INTEGER NOT NULL,
      days_interval INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      motorcycle_id INTEGER NOT NULL,
      mechanic_id INTEGER,
      service_type_id INTEGER,
      service_type_ids TEXT NOT NULL DEFAULT '',
      appointment_date TEXT NOT NULL,
      appointment_time TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','in_progress','completed','cancelled')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (motorcycle_id) REFERENCES motorcycles(id) ON DELETE CASCADE,
      FOREIGN KEY (mechanic_id) REFERENCES mechanics(id)
    );

    CREATE TABLE IF NOT EXISTS maintenance_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      appointment_id INTEGER,
      motorcycle_id INTEGER NOT NULL,
      mechanic_id INTEGER,
      service_type_id INTEGER,
      service_date TEXT NOT NULL,
      mileage_at_service INTEGER NOT NULL,
      notes TEXT,
      parts_inspected TEXT,
      condition TEXT DEFAULT 'good' CHECK(condition IN ('good','monitor','urgent')),
      recommendation TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (appointment_id) REFERENCES appointments(id),
      FOREIGN KEY (motorcycle_id) REFERENCES motorcycles(id) ON DELETE CASCADE,
      FOREIGN KEY (mechanic_id) REFERENCES mechanics(id),
      FOREIGN KEY (service_type_id) REFERENCES service_types(id)
    );

    CREATE TABLE IF NOT EXISTS notification_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      motorcycle_id INTEGER NOT NULL,
      rider_id INTEGER NOT NULL,
      alert_message TEXT NOT NULL,
      alert_type TEXT NOT NULL CHECK(alert_type IN ('overdue','due_soon','info')),
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (motorcycle_id) REFERENCES motorcycles(id) ON DELETE CASCADE,
      FOREIGN KEY (rider_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // ─── Migrations (add columns to existing databases) ──────────
  runMigrations(db);

  // ─── Seed Data (only if empty) ───────────────────────────────
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
  if (userCount === 0) {
    seedDatabase(db);
  }

  return db;
}

// SQLite can't do "ADD COLUMN IF NOT EXISTS", so check the table schema
// via PRAGMA and only add columns that are missing. Safe to run every boot.
function runMigrations(db) {
  const hasColumn = (table, column) =>
    db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === column);

  const migrations = [
    // Notification preferences + Telegram link on users
    { table: 'users', column: 'telegram_chat_id', ddl: 'ALTER TABLE users ADD COLUMN telegram_chat_id TEXT' },
    { table: 'users', column: 'notify_email', ddl: 'ALTER TABLE users ADD COLUMN notify_email INTEGER NOT NULL DEFAULT 1' },
    // Track whether a reminder was already sent for an appointment
    { table: 'appointments', column: 'reminder_sent', ddl: 'ALTER TABLE appointments ADD COLUMN reminder_sent INTEGER NOT NULL DEFAULT 0' }
  ];

  let applied = 0;
  for (const m of migrations) {
    if (!hasColumn(m.table, m.column)) {
      db.exec(m.ddl);
      applied++;
    }
  }
  if (applied) console.log(`🛠️  Applied ${applied} database migration(s)`);
}

function seedDatabase(db) {
  const hash = (pw) => bcrypt.hashSync(pw, 10);

  // ─── Users ─────────────────────────────────────────────────
  const insertUser = db.prepare(
    'INSERT INTO users (name, email, password, phone, role, status) VALUES (?, ?, ?, ?, ?, ?)'
  );

  // Admin (ID 1)
  insertUser.run('Admin', 'admin@mototrack.com', hash('admin123'), '+60 10-000 0000', 'admin', 'active');

  // Riders (ID 2, 3)
  insertUser.run('Ahmad Razif', 'ahmad@mototrack.com', hash('rider123'), '+60 12-345 6789', 'rider', 'active');
  insertUser.run('Farid Danial', 'farid@mototrack.com', hash('rider123'), '+60 19-222 3344', 'rider', 'active');

  // Mechanics (active) (ID 4, 5)
  insertUser.run('Hafiz bin Rashid', 'hafiz@mototrack.com', hash('mech123'), '+60 14-111 2233', 'mechanic', 'active');
  insertUser.run('Zulkifli Ahmad', 'zul@mototrack.com', hash('mech123'), '+60 15-444 5566', 'mechanic', 'active');

  // Mechanics (pending approval) (ID 6)
  insertUser.run('Ahmad Faiz', 'faiz@mototrack.com', hash('mech123'), '+60 18-999 1100', 'mechanic', 'pending');

  // ─── Mechanic Profiles ─────────────────────────────────────
  const insertMechanic = db.prepare(
    'INSERT INTO mechanics (user_id, specialisation, availability) VALUES (?, ?, ?)'
  );
  insertMechanic.run(4, 'Engine & Drivetrain', 'available'); // mech_id 1
  insertMechanic.run(5, 'Tyres & Brakes', 'busy');           // mech_id 2
  insertMechanic.run(6, 'General service', 'offline');       // mech_id 3

  // ─── Service Types ─────────────────────────────────────────
  const insertService = db.prepare(
    'INSERT INTO service_types (name, km_interval, days_interval) VALUES (?, ?, ?)'
  );
  insertService.run('Oil change', 3000, 90);
  insertService.run('Tyre inspection', 6000, 180);
  insertService.run('Chain lubrication', 1000, 30);
  insertService.run('Brake pad check', 10000, 365);
  insertService.run('Air filter', 8000, 180);
  insertService.run('Full service', 5000, 120);

  // ─── Motorcycles ───────────────────────────────────────────
  const insertMotorcycle = db.prepare(
    'INSERT INTO motorcycles (rider_id, model, brand, year, plate_number, current_mileage, type) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  insertMotorcycle.run(2, 'CBR 600RR', 'Honda', 2021, 'WXY 1234', 8320, 'Sport');      // bike 1
  insertMotorcycle.run(2, 'Y15ZR', 'Yamaha', 2022, 'ABC 5678', 4200, 'Underbone');    // bike 2
  insertMotorcycle.run(3, 'Wave 125', 'Honda', 2020, 'JKL 9012', 15400, 'Underbone'); // bike 3

  // ─── Appointments ──────────────────────────────────────────
  const insertAppointment = db.prepare(
    'INSERT INTO appointments (motorcycle_id, mechanic_id, service_type_id, service_type_ids, appointment_date, appointment_time, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  // Completed appointments
  insertAppointment.run(1, 1, 6, '1,3,6', '2026-03-12', '10:00 AM', 'completed'); // appt 1
  insertAppointment.run(1, 2, 1, '1', '2026-01-04', '9:00 AM', 'completed');      // appt 2
  insertAppointment.run(1, 1, 2, '2', '2025-10-20', '2:00 PM', 'completed');      // appt 3

  // Today's appointments for mechanic Hafiz (mech_id 1)
  insertAppointment.run(1, 1, 1, '1', '2026-05-16', '9:00 AM', 'completed');      // appt 4
  insertAppointment.run(2, 1, 3, '3,5', '2026-05-16', '11:00 AM', 'in_progress'); // appt 5
  insertAppointment.run(3, 1, 2, '2', '2026-05-16', '2:00 PM', 'confirmed');      // appt 6

  // Upcoming for rider Ahmad (bike 1)
  insertAppointment.run(1, 1, 1, '1,3', '2026-05-24', '10:00 AM', 'confirmed');   // appt 7

  // ─── Maintenance Logs ──────────────────────────────────────
  const insertLog = db.prepare(
    'INSERT INTO maintenance_logs (appointment_id, motorcycle_id, mechanic_id, service_type_id, service_date, mileage_at_service, notes, parts_inspected, condition, recommendation) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  insertLog.run(1, 1, 1, 6, '2026-03-12', 5640, 'Full service completed. Oil, brakes, chain all serviced.', 'Oil,Brakes,Chain', 'good', 'Next full service at 10,640 km');
  insertLog.run(2, 1, 2, 1, '2026-01-04', 2800, 'Engine oil replaced. No issues found.', 'Engine oil', 'good', 'Next oil change at 5,800 km');
  insertLog.run(3, 1, 1, 2, '2025-10-20', 800, 'Front tyre replaced. Rear tyre in good condition.', 'Front tyre,Rear tyre', 'good', 'Next tyre inspection at 6,800 km');
  insertLog.run(4, 1, 1, 1, '2026-05-16', 8320, 'Oil change completed successfully.', 'Engine oil,Oil filter', 'good', 'Next oil change at 11,320 km');

  // ─── Notification Alerts ───────────────────────────────────
  const insertAlert = db.prepare(
    'INSERT INTO notification_alerts (motorcycle_id, rider_id, alert_message, alert_type, is_read) VALUES (?, ?, ?, ?, ?)'
  );
  insertAlert.run(1, 2, 'Oil change overdue — Honda CBR 600RR (320 km past interval)', 'overdue', 0);
  insertAlert.run(2, 2, 'Chain lubrication due soon — Yamaha Y15ZR (800 km remaining)', 'due_soon', 0);
  insertAlert.run(3, 3, 'Tyre inspection due soon — Honda Wave 125', 'due_soon', 0);

  console.log('✅ Database seeded with sample data');
}

module.exports = { initDatabase };
