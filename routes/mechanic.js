const express = require('express');
const router = express.Router();
const notifications = require('../services/notifications');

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

// GET /api/mechanic/dashboard
router.get('/dashboard', (req, res) => {
  const mechanicId = req.session.user.mechanicId;
  const today = new Date().toISOString().split('T')[0];

  const todaysJobs = req.db.prepare(`
    SELECT a.*, st.name as service_name,
           m.model as motor_model, m.brand as motor_brand, m.plate_number, m.current_mileage,
           u.name as rider_name, u.phone as rider_phone
    FROM appointments a
    JOIN motorcycles m ON a.motorcycle_id = m.id
    LEFT JOIN service_types st ON a.service_type_id = st.id
    JOIN users u ON m.rider_id = u.id
    WHERE a.mechanic_id = ? AND a.appointment_date = ?
    ORDER BY a.appointment_time
  `).all(mechanicId, today);

  // Resolve multi-service names
  todaysJobs.forEach(j => {
    if (j.service_type_ids) j.service_name = getServiceNames(req.db, j.service_type_ids);
  });

  const todayStats = {
    total: todaysJobs.length,
    completed: todaysJobs.filter(j => j.status === 'completed').length,
    inProgress: todaysJobs.filter(j => j.status === 'in_progress').length,
    upcoming: todaysJobs.filter(j => ['pending', 'confirmed'].includes(j.status)).length
  };

  // This month's completed count
  const monthStart = today.substring(0, 7) + '-01';
  const monthCompleted = req.db.prepare(`
    SELECT COUNT(*) as count FROM appointments
    WHERE mechanic_id = ? AND status = 'completed'
    AND appointment_date >= ?
  `).get(mechanicId, monthStart).count;

  const mechProfile = req.db.prepare('SELECT * FROM mechanics WHERE id = ?').get(mechanicId);

  res.json({
    todaysJobs,
    todayStats,
    monthCompleted,
    availability: mechProfile ? mechProfile.availability : 'available',
    specialisation: mechProfile ? mechProfile.specialisation : ''
  });
});

// GET /api/mechanic/appointments
router.get('/appointments', (req, res) => {
  const mechanicId = req.session.user.mechanicId;
  const { status, date } = req.query;

  let query = `
    SELECT a.*, st.name as service_name,
           m.model as motor_model, m.brand as motor_brand, m.plate_number, m.current_mileage,
           u.name as rider_name, u.phone as rider_phone
    FROM appointments a
    JOIN motorcycles m ON a.motorcycle_id = m.id
    LEFT JOIN service_types st ON a.service_type_id = st.id
    JOIN users u ON m.rider_id = u.id
    WHERE a.mechanic_id = ?
  `;
  const params = [mechanicId];

  if (status && status !== 'all') {
    query += ' AND a.status = ?';
    params.push(status);
  }

  if (date) {
    query += ' AND a.appointment_date = ?';
    params.push(date);
  }

  query += ' ORDER BY a.appointment_date DESC, a.appointment_time';

  const appointments = req.db.prepare(query).all(...params);

  // Resolve multi-service names
  appointments.forEach(a => {
    if (a.service_type_ids) a.service_name = getServiceNames(req.db, a.service_type_ids);
  });

  res.json({ appointments });
});

// PUT /api/mechanic/appointments/:id/status
router.put('/appointments/:id/status', (req, res) => {
  const mechanicId = req.session.user.mechanicId;
  const { status } = req.body;
  const appointmentId = req.params.id;

  if (!['in_progress', 'completed', 'cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  const appt = req.db.prepare('SELECT * FROM appointments WHERE id = ? AND mechanic_id = ?').get(appointmentId, mechanicId);
  if (!appt) {
    return res.status(404).json({ error: 'Appointment not found' });
  }

  req.db.prepare('UPDATE appointments SET status = ? WHERE id = ?').run(status, appointmentId);

  // Notify the rider of the status change (email + Telegram)
  notifications.notifyStatusChange(req.db, appointmentId, status)
    .catch(err => console.error('Notify status change failed:', err.message));

  // Update mechanic availability
  if (status === 'in_progress') {
    req.db.prepare("UPDATE mechanics SET availability = 'busy' WHERE id = ?").run(mechanicId);
  } else if (status === 'completed') {
    // Check if any other in_progress appointments
    const otherInProgress = req.db.prepare(
      "SELECT COUNT(*) as count FROM appointments WHERE mechanic_id = ? AND status = 'in_progress' AND id != ?"
    ).get(mechanicId, appointmentId).count;

    if (otherInProgress === 0) {
      req.db.prepare("UPDATE mechanics SET availability = 'available' WHERE id = ?").run(mechanicId);
    }
  }

  res.json({ success: true });
});

// POST /api/mechanic/service-log
router.post('/service-log', (req, res) => {
  const mechanicId = req.session.user.mechanicId;
  const {
    appointment_id, motorcycle_id, service_type_ids,
    service_date, mileage_at_service, notes,
    parts_inspected, condition, recommendation
  } = req.body;

  if (!motorcycle_id || !service_date || !mileage_at_service) {
    return res.status(400).json({ error: 'Motorcycle, service date, and mileage are required' });
  }

  let lastLogId = null;

  if (service_type_ids && Array.isArray(service_type_ids) && service_type_ids.length > 0) {
    const insertStmt = req.db.prepare(`
      INSERT INTO maintenance_logs
      (appointment_id, motorcycle_id, mechanic_id, service_type_id, service_date, mileage_at_service, notes, parts_inspected, condition, recommendation)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    try {
      req.db.exec('BEGIN TRANSACTION');
      for (const st_id of service_type_ids) {
        const result = insertStmt.run(
          appointment_id || null, motorcycle_id, mechanicId, st_id,
          service_date, parseInt(mileage_at_service), notes || null, parts_inspected || null,
          condition || 'good', recommendation || null
        );
        lastLogId = result.lastInsertRowid;
        
        // Clear related overdue/due_soon alerts for this motorcycle + service type
        const st = req.db.prepare('SELECT name FROM service_types WHERE id = ?').get(st_id);
        if (st) {
          req.db.prepare(
            "DELETE FROM notification_alerts WHERE motorcycle_id = ? AND is_read = 0 AND alert_message LIKE ?"
          ).run(motorcycle_id, `%${st.name}%`);
        }
      }
      req.db.exec('COMMIT');
    } catch (err) {
      req.db.exec('ROLLBACK');
      console.error(err);
      return res.status(500).json({ error: 'Failed to save service logs' });
    }
  } else {
    // Fallback if no specific service selected
    const result = req.db.prepare(`
      INSERT INTO maintenance_logs
      (appointment_id, motorcycle_id, mechanic_id, service_type_id, service_date, mileage_at_service, notes, parts_inspected, condition, recommendation)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      appointment_id || null, motorcycle_id, mechanicId, null,
      service_date, parseInt(mileage_at_service), notes || null, parts_inspected || null,
      condition || 'good', recommendation || null
    );
    lastLogId = result.lastInsertRowid;
  }

  // Update motorcycle mileage
  req.db.prepare('UPDATE motorcycles SET current_mileage = MAX(current_mileage, ?) WHERE id = ?')
    .run(parseInt(mileage_at_service), motorcycle_id);

  // Mark appointment as completed if provided
  if (appointment_id) {
    req.db.prepare("UPDATE appointments SET status = 'completed' WHERE id = ?").run(appointment_id);

    // Notify rider their service is done (email + Telegram)
    notifications.notifyStatusChange(req.db, appointment_id, 'completed')
      .catch(err => console.error('Notify completion failed:', err.message));

    // Check if any other in_progress
    const otherInProgress = req.db.prepare(
      "SELECT COUNT(*) as count FROM appointments WHERE mechanic_id = ? AND status = 'in_progress'"
    ).get(mechanicId).count;

    if (otherInProgress === 0) {
      req.db.prepare("UPDATE mechanics SET availability = 'available' WHERE id = ?").run(mechanicId);
    }
  }

  res.json({ success: true, logId: lastLogId });
});

// GET /api/mechanic/history
router.get('/history', (req, res) => {
  const mechanicId = req.session.user.mechanicId;
  const { period } = req.query;

  let dateFilter = '';
  if (period === 'month') {
    const monthStart = new Date().toISOString().substring(0, 7) + '-01';
    dateFilter = ` AND ml.service_date >= '${monthStart}'`;
  } else if (period === '3months') {
    const d = new Date();
    d.setMonth(d.getMonth() - 3);
    dateFilter = ` AND ml.service_date >= '${d.toISOString().split('T')[0]}'`;
  }

  const logs = req.db.prepare(`
    SELECT ml.*, st.name as service_name,
           m.model as motor_model, m.brand as motor_brand, m.plate_number,
           u.name as rider_name
    FROM maintenance_logs ml
    JOIN motorcycles m ON ml.motorcycle_id = m.id
    JOIN service_types st ON ml.service_type_id = st.id
    JOIN users u ON m.rider_id = u.id
    WHERE ml.mechanic_id = ? ${dateFilter}
    ORDER BY ml.service_date DESC
  `).all(mechanicId);

  // Stats
  const totalJobs = req.db.prepare(
    'SELECT COUNT(*) as count FROM maintenance_logs WHERE mechanic_id = ?'
  ).get(mechanicId).count;

  const monthStart = new Date().toISOString().substring(0, 7) + '-01';
  const thisMonth = req.db.prepare(
    'SELECT COUNT(*) as count FROM maintenance_logs WHERE mechanic_id = ? AND service_date >= ?'
  ).get(mechanicId, monthStart).count;

  const mostCommon = req.db.prepare(`
    SELECT st.name, COUNT(*) as count
    FROM maintenance_logs ml
    JOIN service_types st ON ml.service_type_id = st.id
    WHERE ml.mechanic_id = ?
    GROUP BY st.name ORDER BY count DESC LIMIT 1
  `).get(mechanicId);

  res.json({
    logs,
    stats: {
      totalJobs,
      thisMonth,
      mostCommon: mostCommon ? mostCommon.name : 'N/A',
      avgPerDay: thisMonth > 0 ? (thisMonth / new Date().getDate()).toFixed(1) : '0'
    }
  });
});

// PUT /api/mechanic/availability
router.put('/availability', (req, res) => {
  const mechanicId = req.session.user.mechanicId;
  const { availability } = req.body;

  if (!['available', 'busy', 'offline'].includes(availability)) {
    return res.status(400).json({ error: 'Invalid availability status' });
  }

  req.db.prepare('UPDATE mechanics SET availability = ? WHERE id = ?').run(availability, mechanicId);
  req.session.user.availability = availability;
  res.json({ success: true });
});

// GET /api/mechanic/motorcycle/:id
router.get('/motorcycle/:id', (req, res) => {
  const motoId = req.params.id;
  const moto = req.db.prepare(`
    SELECT m.*, u.name as rider_name, u.phone as rider_phone
    FROM motorcycles m
    JOIN users u ON m.rider_id = u.id
    WHERE m.id = ?
  `).get(motoId);

  if (!moto) return res.status(404).json({ error: 'Motorcycle not found' });

  const serviceTypes = req.db.prepare('SELECT * FROM service_types').all();
  const logs = req.db.prepare(`
    SELECT ml.*, st.name as service_name, st.km_interval
    FROM maintenance_logs ml
    JOIN service_types st ON ml.service_type_id = st.id
    WHERE ml.motorcycle_id = ?
    ORDER BY ml.service_date DESC
  `).all(motoId);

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

  res.json({ ...moto, services, overallStatus: worstStatus });
});

module.exports = router;
