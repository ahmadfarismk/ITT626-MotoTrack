const express = require('express');
const router = express.Router();
const notifications = require('../services/notifications');
const telegram = require('../services/telegram');

// Helper: resolve service type names from comma-separated IDs
function getServiceNames(db, serviceTypeIds) {
  if (!serviceTypeIds) return '';
  const ids = serviceTypeIds.split(',').map(id => parseInt(id.trim())).filter(id => !isNaN(id));
  if (ids.length === 0) return '';
  return ids.map(id => {
    const st = db.prepare('SELECT name FROM service_types WHERE id = ?').get(id);
    return st ? st.name : '';
  }).filter(Boolean).join(', ');
}

// GET /api/rider/dashboard
router.get('/dashboard', (req, res) => {
  const riderId = req.session.user.id;

  const motorcycles = req.db.prepare('SELECT * FROM motorcycles WHERE rider_id = ?').all(riderId);
  const motorcycleCount = motorcycles.length;

  // Count upcoming appointments
  const upcomingAppointments = req.db.prepare(`
    SELECT a.*, st.name as service_name, st.km_interval,
           m.model as motor_model, m.brand as motor_brand, m.plate_number,
           u.name as mechanic_name
    FROM appointments a
    JOIN motorcycles m ON a.motorcycle_id = m.id
    LEFT JOIN service_types st ON a.service_type_id = st.id
    LEFT JOIN mechanics mech ON a.mechanic_id = mech.id
    LEFT JOIN users u ON mech.user_id = u.id
    WHERE m.rider_id = ? AND a.status IN ('pending','confirmed')
    ORDER BY a.appointment_date, a.appointment_time
  `).all(riderId);

  // Resolve multi-service names
  upcomingAppointments.forEach(a => {
    if (a.service_type_ids) {
      a.service_name = getServiceNames(req.db, a.service_type_ids);
    }
  });

  // Get unread alerts
  const alerts = req.db.prepare(`
    SELECT na.*, m.model as motor_model, m.brand as motor_brand
    FROM notification_alerts na
    JOIN motorcycles m ON na.motorcycle_id = m.id
    WHERE na.rider_id = ? AND na.is_read = 0
    ORDER BY na.created_at DESC
  `).all(riderId);

  // Get service types for calculating intervals
  const serviceTypes = req.db.prepare('SELECT * FROM service_types').all();

  // Calculate service status for each motorcycle
  const motorcyclesWithStatus = motorcycles.map(moto => {
    const logs = req.db.prepare(`
      SELECT ml.*, st.name as service_name, st.km_interval
      FROM maintenance_logs ml
      JOIN service_types st ON ml.service_type_id = st.id
      WHERE ml.motorcycle_id = ?
      ORDER BY ml.service_date DESC
    `).all(moto.id);

    const services = serviceTypes.map(st => {
      const lastLog = logs.find(l => l.service_type_id === st.id);
      
      let kmSinceLast;
      let lastMileage;

      if (lastLog) {
        lastMileage = lastLog.mileage_at_service;
        kmSinceLast = moto.current_mileage - lastMileage;
      } else {
        kmSinceLast = moto.current_mileage % st.km_interval;
        lastMileage = moto.current_mileage - kmSinceLast;
      }

      const kmLeft = st.km_interval - kmSinceLast;
      const progress = Math.min(100, Math.round((kmSinceLast / st.km_interval) * 100));

      let status = 'ok';
      if (kmLeft <= 0) status = 'overdue';
      else if (kmLeft <= st.km_interval * 0.2) status = 'due_soon';

      return {
        ...st,
        lastMileage,
        kmSinceLast,
        kmLeft,
        progress,
        status
      };
    });

    const worstStatus = services.some(s => s.status === 'overdue') ? 'overdue'
      : services.some(s => s.status === 'due_soon') ? 'due_soon' : 'ok';

    return { ...moto, services, overallStatus: worstStatus };
  });

  res.json({
    motorcycleCount,
    motorcycles: motorcyclesWithStatus,
    upcomingAppointments,
    alerts,
    alertCount: alerts.length
  });
});

// GET /api/rider/motorcycles
router.get('/motorcycles', (req, res) => {
  const riderId = req.session.user.id;
  console.log('[DEBUG] /motorcycles — riderId:', riderId);
  const motorcycles = req.db.prepare('SELECT * FROM motorcycles WHERE rider_id = ?').all(riderId);
  console.log('[DEBUG] /motorcycles — found:', motorcycles.length, 'motorcycles');
  const serviceTypes = req.db.prepare('SELECT * FROM service_types').all();

  const result = motorcycles.map(moto => {
    const logs = req.db.prepare(`
      SELECT ml.*, st.name as service_name, st.km_interval
      FROM maintenance_logs ml
      JOIN service_types st ON ml.service_type_id = st.id
      WHERE ml.motorcycle_id = ?
      ORDER BY ml.service_date DESC
    `).all(moto.id);

    const services = serviceTypes.map(st => {
      const lastLog = logs.find(l => l.service_type_id === st.id);
      
      let kmSinceLast;
      let lastMileage;

      if (lastLog) {
        lastMileage = lastLog.mileage_at_service;
        kmSinceLast = moto.current_mileage - lastMileage;
      } else {
        kmSinceLast = moto.current_mileage % st.km_interval;
        lastMileage = moto.current_mileage - kmSinceLast;
      }

      const kmLeft = st.km_interval - kmSinceLast;
      const progress = Math.min(100, Math.round((kmSinceLast / st.km_interval) * 100));

      let status = 'ok';
      if (kmLeft <= 0) status = 'overdue';
      else if (kmLeft <= st.km_interval * 0.2) status = 'due_soon';

      return { ...st, lastMileage, kmSinceLast, kmLeft, progress, status };
    });

    const worstStatus = services.some(s => s.status === 'overdue') ? 'overdue'
      : services.some(s => s.status === 'due_soon') ? 'due_soon' : 'ok';

    return { ...moto, services, overallStatus: worstStatus };
  });

  res.json({ motorcycles: result });
});

// POST /api/rider/motorcycles
router.post('/motorcycles', (req, res) => {
  const riderId = req.session.user.id;
  const { model, brand, year, plate_number, current_mileage, type } = req.body;

  if (!model || !brand || !year || !plate_number) {
    return res.status(400).json({ error: 'Model, brand, year, and plate number are required' });
  }

  const result = req.db.prepare(
    'INSERT INTO motorcycles (rider_id, model, brand, year, plate_number, current_mileage, type) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(riderId, model, brand, parseInt(year), plate_number, parseInt(current_mileage) || 0, type || 'Standard');

  res.json({ success: true, id: result.lastInsertRowid });
});

// PUT /api/rider/motorcycles/:id/mileage
router.put('/motorcycles/:id/mileage', (req, res) => {
  const riderId = req.session.user.id;
  const motorId = req.params.id;
  const { mileage } = req.body;

  const moto = req.db.prepare('SELECT * FROM motorcycles WHERE id = ? AND rider_id = ?').get(motorId, riderId);
  if (!moto) {
    return res.status(404).json({ error: 'Motorcycle not found' });
  }

  req.db.prepare('UPDATE motorcycles SET current_mileage = ? WHERE id = ?').run(parseInt(mileage), motorId);

  // Check and generate alerts
  const serviceTypes = req.db.prepare('SELECT * FROM service_types').all();
  const newMileage = parseInt(mileage);

  serviceTypes.forEach(st => {
    const lastLog = req.db.prepare(`
      SELECT mileage_at_service FROM maintenance_logs
      WHERE motorcycle_id = ? AND service_type_id = ?
      ORDER BY service_date DESC LIMIT 1
    `).get(motorId, st.id);

    const lastMileage = lastLog ? lastLog.mileage_at_service : 0;
    const kmLeft = st.km_interval - (newMileage - lastMileage);

    if (kmLeft <= 0) {
      // Check if overdue alert already exists
      const existing = req.db.prepare(
        "SELECT id FROM notification_alerts WHERE motorcycle_id = ? AND alert_type = 'overdue' AND is_read = 0 AND alert_message LIKE ?"
      ).get(motorId, `%${st.name}%`);

      if (!existing) {
        req.db.prepare(
          'INSERT INTO notification_alerts (motorcycle_id, rider_id, alert_message, alert_type) VALUES (?, ?, ?, ?)'
        ).run(motorId, riderId, `${st.name} overdue — ${moto.brand} ${moto.model} (${Math.abs(kmLeft)} km past interval)`, 'overdue');
      }
    } else if (kmLeft <= st.km_interval * 0.2) {
      const existing = req.db.prepare(
        "SELECT id FROM notification_alerts WHERE motorcycle_id = ? AND alert_type = 'due_soon' AND is_read = 0 AND alert_message LIKE ?"
      ).get(motorId, `%${st.name}%`);

      if (!existing) {
        req.db.prepare(
          'INSERT INTO notification_alerts (motorcycle_id, rider_id, alert_message, alert_type) VALUES (?, ?, ?, ?)'
        ).run(motorId, riderId, `${st.name} due soon — ${moto.brand} ${moto.model} (${kmLeft} km remaining)`, 'due_soon');
      }
    }
  });

  res.json({ success: true });
});

// GET /api/rider/service-types
router.get('/service-types', (req, res) => {
  const serviceTypes = req.db.prepare('SELECT * FROM service_types').all();
  res.json({ serviceTypes });
});

// POST /api/rider/appointments
router.post('/appointments', (req, res) => {
  const { motorcycle_id, service_type_ids, appointment_date, appointment_time } = req.body;

  // Support both old single ID and new array
  let ids = service_type_ids;
  if (!ids && req.body.service_type_id) {
    ids = [String(req.body.service_type_id)];
  }

  if (!motorcycle_id || !ids || ids.length === 0 || !appointment_date || !appointment_time) {
    return res.status(400).json({ error: 'All fields are required. Select at least one service type.' });
  }

  // Verify motorcycle belongs to rider
  const moto = req.db.prepare('SELECT * FROM motorcycles WHERE id = ? AND rider_id = ?').get(motorcycle_id, req.session.user.id);
  if (!moto) {
    return res.status(404).json({ error: 'Motorcycle not found' });
  }

  // Auto-assign an available mechanic
  const mechanic = req.db.prepare(`
    SELECT m.id, u.name, m.specialisation
    FROM mechanics m
    JOIN users u ON m.user_id = u.id
    WHERE m.availability IN ('available') AND u.status = 'active'
    ORDER BY (
      SELECT COUNT(*) FROM appointments a
      WHERE a.mechanic_id = m.id AND a.appointment_date = ? AND a.status != 'cancelled'
    ) ASC
    LIMIT 1
  `).get(appointment_date);

  if (!mechanic) {
    return res.status(400).json({ error: 'No available mechanic for this date' });
  }

  // Create ONE appointment with all service types
  const idsString = ids.join(',');
  const primaryServiceId = parseInt(ids[0]);

  const result = req.db.prepare(
    'INSERT INTO appointments (motorcycle_id, mechanic_id, service_type_id, service_type_ids, appointment_date, appointment_time, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(motorcycle_id, mechanic.id, primaryServiceId, idsString, appointment_date, appointment_time, 'pending');

  // Resolve service names for the response
  const serviceNames = getServiceNames(req.db, idsString);

  // Fire-and-forget: email + Telegram confirmation (never blocks booking)
  notifications.notifyAppointmentBooked(req.db, result.lastInsertRowid)
    .catch(err => console.error('Notify booking failed:', err.message));

  res.json({
    success: true,
    appointmentId: result.lastInsertRowid,
    services: serviceNames,
    mechanic: { name: mechanic.name, specialisation: mechanic.specialisation }
  });
});

// GET /api/rider/appointments
router.get('/appointments', (req, res) => {
  const riderId = req.session.user.id;

  const appointments = req.db.prepare(`
    SELECT a.*, st.name as service_name, st.km_interval,
           m.model as motor_model, m.brand as motor_brand, m.plate_number,
           u.name as mechanic_name, mech.specialisation
    FROM appointments a
    JOIN motorcycles m ON a.motorcycle_id = m.id
    LEFT JOIN service_types st ON a.service_type_id = st.id
    LEFT JOIN mechanics mech ON a.mechanic_id = mech.id
    LEFT JOIN users u ON mech.user_id = u.id
    WHERE m.rider_id = ?
    ORDER BY a.appointment_date DESC, a.appointment_time
  `).all(riderId);

  // Resolve multi-service names
  appointments.forEach(a => {
    if (a.service_type_ids) {
      a.service_name = getServiceNames(req.db, a.service_type_ids);
    }
  });

  res.json({ appointments });
});

// GET /api/rider/history
router.get('/history', (req, res) => {
  const riderId = req.session.user.id;
  const motorId = req.query.motorcycle_id;

  let query = `
    SELECT ml.*, st.name as service_name,
           m.model as motor_model, m.brand as motor_brand, m.plate_number,
           u.name as mechanic_name
    FROM maintenance_logs ml
    JOIN motorcycles m ON ml.motorcycle_id = m.id
    JOIN service_types st ON ml.service_type_id = st.id
    LEFT JOIN mechanics mech ON ml.mechanic_id = mech.id
    LEFT JOIN users u ON mech.user_id = u.id
    WHERE m.rider_id = ?
  `;
  const params = [riderId];

  if (motorId) {
    query += ' AND ml.motorcycle_id = ?';
    params.push(motorId);
  }

  query += ' ORDER BY ml.service_date DESC';

  const logs = req.db.prepare(query).all(...params);
  res.json({ logs });
});

// GET /api/rider/notifications
router.get('/notifications', (req, res) => {
  const riderId = req.session.user.id;

  const alerts = req.db.prepare(`
    SELECT na.*, m.model as motor_model, m.brand as motor_brand
    FROM notification_alerts na
    JOIN motorcycles m ON na.motorcycle_id = m.id
    WHERE na.rider_id = ?
    ORDER BY na.created_at DESC
    LIMIT 20
  `).all(riderId);

  res.json({ alerts });
});

// PUT /api/rider/notifications/:id/read
router.put('/notifications/:id/read', (req, res) => {
  req.db.prepare('UPDATE notification_alerts SET is_read = 1 WHERE id = ? AND rider_id = ?')
    .run(req.params.id, req.session.user.id);
  res.json({ success: true });
});

// ─── Notification settings ────────────────────────────────────
// GET /api/rider/notification-settings
router.get('/notification-settings', (req, res) => {
  const u = req.db.prepare(
    'SELECT email, notify_email, telegram_chat_id FROM users WHERE id = ?'
  ).get(req.session.user.id);
  res.json({
    email: u.email,
    notify_email: u.notify_email !== 0,
    telegram_linked: Boolean(u.telegram_chat_id),
    telegram_configured: telegram.isConfigured()
  });
});

// PUT /api/rider/notification-settings — toggle email, or unlink Telegram
router.put('/notification-settings', (req, res) => {
  const { notify_email, unlink_telegram } = req.body;

  if (typeof notify_email === 'boolean') {
    req.db.prepare('UPDATE users SET notify_email = ? WHERE id = ?')
      .run(notify_email ? 1 : 0, req.session.user.id);
  }
  if (unlink_telegram) {
    req.db.prepare('UPDATE users SET telegram_chat_id = NULL WHERE id = ?')
      .run(req.session.user.id);
  }
  res.json({ success: true });
});

// POST /api/rider/reminders/test — send a reminder now for the rider's
// next upcoming appointment (for live demos). Does not affect the real
// scheduled reminder.
router.post('/reminders/test', async (req, res) => {
  try {
    const result = await notifications.sendReminderNow(req.db, req.session.user.id);
    if (!result.found) {
      return res.status(400).json({ error: 'No upcoming appointment to remind. Book one first.' });
    }
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('Test reminder failed:', err.message);
    res.status(500).json({ error: 'Failed to send reminder' });
  }
});

// POST /api/rider/telegram/link-code — generate a code to link Telegram
router.post('/telegram/link-code', (req, res) => {
  if (!telegram.isConfigured()) {
    return res.status(400).json({ error: 'Telegram bot is not configured on the server' });
  }
  const { code, botUsername, deepLink } = telegram.createLinkCode(req.session.user.id);
  res.json({ code, botUsername, deepLink });
});

// DELETE /api/rider/motorcycles/:id
router.delete('/motorcycles/:id', (req, res) => {
  const riderId = req.session.user.id;
  const moto = req.db.prepare('SELECT * FROM motorcycles WHERE id = ? AND rider_id = ?').get(req.params.id, riderId);
  if (!moto) return res.status(404).json({ error: 'Not found' });

  req.db.prepare('DELETE FROM motorcycles WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
