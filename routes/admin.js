const express = require('express');
const router = express.Router();

// Remove a mechanic safely. appointments.mechanic_id and
// maintenance_logs.mechanic_id reference mechanics(id) without ON DELETE
// CASCADE, so we must detach those references first or the DELETE fails
// with a FOREIGN KEY constraint error. Past appointments/logs are kept
// (mechanic set to NULL) so rider history isn't destroyed.
function removeMechanicByUserId(db, userId) {
  const mech = db.prepare('SELECT id FROM mechanics WHERE user_id = ?').get(userId);
  db.exec('BEGIN');
  try {
    if (mech) {
      db.prepare('UPDATE appointments SET mechanic_id = NULL WHERE mechanic_id = ?').run(mech.id);
      db.prepare('UPDATE maintenance_logs SET mechanic_id = NULL WHERE mechanic_id = ?').run(mech.id);
    }
    db.prepare('DELETE FROM mechanics WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// GET /api/admin/dashboard
router.get('/dashboard', (req, res) => {
  const totalRiders = req.db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'rider'").get().count;
  const activeMechanics = req.db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'mechanic' AND status = 'active'").get().count;
  const pendingApprovals = req.db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'mechanic' AND status = 'pending'").get().count;

  const today = new Date().toISOString().split('T')[0];
  const todayAppointments = req.db.prepare(
    "SELECT COUNT(*) as count FROM appointments WHERE appointment_date = ?"
  ).get(today).count;

  // Pending mechanic approvals with details
  const pendingMechanics = req.db.prepare(`
    SELECT u.id, u.name, u.email, u.phone, u.created_at, m.specialisation
    FROM users u
    JOIN mechanics m ON m.user_id = u.id
    WHERE u.role = 'mechanic' AND u.status = 'pending'
    ORDER BY u.created_at DESC
  `).all();

  // Recent activity
  const recentAppointments = req.db.prepare(`
    SELECT a.*, st.name as service_name,
           m.model as motor_model, m.brand as motor_brand,
           u.name as rider_name, mu.name as mechanic_name
    FROM appointments a
    JOIN motorcycles m ON a.motorcycle_id = m.id
    JOIN service_types st ON a.service_type_id = st.id
    JOIN users u ON m.rider_id = u.id
    LEFT JOIN mechanics mech ON a.mechanic_id = mech.id
    LEFT JOIN users mu ON mech.user_id = mu.id
    ORDER BY a.created_at DESC LIMIT 5
  `).all();

  const recentRegistrations = req.db.prepare(`
    SELECT id, name, email, role, status, created_at
    FROM users
    ORDER BY created_at DESC LIMIT 5
  `).all();

  res.json({
    stats: { totalRiders, activeMechanics, todayAppointments, pendingApprovals },
    pendingMechanics,
    recentAppointments,
    recentRegistrations
  });
});

// GET /api/admin/riders
router.get('/riders', (req, res) => {
  const { search, status } = req.query;

  let query = "SELECT * FROM users WHERE role = 'rider'";
  const params = [];

  if (status && status !== 'all') {
    query += ' AND status = ?';
    params.push(status);
  }

  if (search) {
    query += ' AND (name LIKE ? OR email LIKE ? OR phone LIKE ?)';
    const s = `%${search}%`;
    params.push(s, s, s);
  }

  query += ' ORDER BY created_at DESC';

  const riders = req.db.prepare(query).all(...params);

  // Enrich with motorcycle count and alert count
  const result = riders.map(r => {
    const bikeCount = req.db.prepare('SELECT COUNT(*) as count FROM motorcycles WHERE rider_id = ?').get(r.id).count;
    const alertCount = req.db.prepare('SELECT COUNT(*) as count FROM notification_alerts WHERE rider_id = ? AND is_read = 0').get(r.id).count;
    const { password, ...safe } = r;
    return { ...safe, bikeCount, alertCount };
  });

  res.json({ riders: result });
});

// PUT /api/admin/riders/:id/status
router.put('/riders/:id/status', (req, res) => {
  const { status } = req.body;
  if (!['active', 'inactive'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  const user = req.db.prepare("SELECT * FROM users WHERE id = ? AND role = 'rider'").get(req.params.id);
  if (!user) return res.status(404).json({ error: 'Rider not found' });

  req.db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ success: true });
});

// GET /api/admin/mechanics
router.get('/mechanics', (req, res) => {
  const mechanics = req.db.prepare(`
    SELECT u.id, u.name, u.email, u.phone, u.status, u.created_at,
           m.id as mechanic_id, m.specialisation, m.availability
    FROM users u
    JOIN mechanics m ON m.user_id = u.id
    WHERE u.role = 'mechanic'
    ORDER BY u.status, u.created_at DESC
  `).all();

  const today = new Date().toISOString().split('T')[0];

  const result = mechanics.map(mech => {
    const todayJobs = req.db.prepare(
      "SELECT COUNT(*) as count FROM appointments WHERE mechanic_id = ? AND appointment_date = ? AND status != 'cancelled'"
    ).get(mech.mechanic_id, today).count;

    return { ...mech, todayJobs };
  });

  res.json({ mechanics: result });
});

// PUT /api/admin/mechanics/:id/approve
router.put('/mechanics/:id/approve', (req, res) => {
  const { action } = req.body; // 'approve' or 'reject'

  const user = req.db.prepare("SELECT * FROM users WHERE id = ? AND role = 'mechanic'").get(req.params.id);
  if (!user) return res.status(404).json({ error: 'Mechanic not found' });

  try {
    if (action === 'approve') {
      req.db.prepare("UPDATE users SET status = 'active' WHERE id = ?").run(req.params.id);
      req.db.prepare("UPDATE mechanics SET availability = 'available' WHERE user_id = ?").run(req.params.id);
    } else if (action === 'reject') {
      removeMechanicByUserId(req.db, req.params.id);
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Approve/reject mechanic failed:', err.message);
    res.status(500).json({ error: 'Could not update mechanic' });
  }
});

// DELETE /api/admin/mechanics/:id
router.delete('/mechanics/:id', (req, res) => {
  const user = req.db.prepare("SELECT * FROM users WHERE id = ? AND role = 'mechanic'").get(req.params.id);
  if (!user) return res.status(404).json({ error: 'Mechanic not found' });

  try {
    removeMechanicByUserId(req.db, req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error('Remove mechanic failed:', err.message);
    res.status(500).json({ error: 'Could not remove mechanic' });
  }
});

// GET /api/admin/reports
router.get('/reports', (req, res) => {
  const { period } = req.query;
  let dateFilter = '';
  const monthStart = new Date().toISOString().substring(0, 7) + '-01';

  if (period === '7days') {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    dateFilter = ` AND appointment_date >= '${d.toISOString().split('T')[0]}'`;
  } else if (period === '3months') {
    const d = new Date();
    d.setMonth(d.getMonth() - 3);
    dateFilter = ` AND appointment_date >= '${d.toISOString().split('T')[0]}'`;
  } else {
    dateFilter = ` AND appointment_date >= '${monthStart}'`;
  }

  // Total appointments
  const totalAppointments = req.db.prepare(
    `SELECT COUNT(*) as count FROM appointments WHERE 1=1 ${dateFilter}`
  ).get().count;

  const completedAppointments = req.db.prepare(
    `SELECT COUNT(*) as count FROM appointments WHERE status = 'completed' ${dateFilter}`
  ).get().count;

  const alertsSent = req.db.prepare(
    `SELECT COUNT(*) as count FROM notification_alerts WHERE created_at >= '${monthStart}'`
  ).get().count;

  const newRegistrations = req.db.prepare(
    `SELECT COUNT(*) as count FROM users WHERE role = 'rider' AND created_at >= '${monthStart}'`
  ).get().count;

  let chartQuery = '';
  let chartLabel = 'Appointments per day';

  if (period === '7days') {
    chartQuery = `
      SELECT a.appointment_date as date, COUNT(*) as count,
             GROUP_CONCAT(u.name, ', ') as riders
      FROM appointments a
      JOIN motorcycles m ON a.motorcycle_id = m.id
      JOIN users u ON m.rider_id = u.id
      WHERE a.appointment_date >= date('now', '-7 days')
      GROUP BY a.appointment_date
      ORDER BY a.appointment_date
    `;
  } else if (period === '3months') {
    chartLabel = 'Appointments per week';
    chartQuery = `
      SELECT strftime('%Y-%W', a.appointment_date) as week, 
             MIN(a.appointment_date) as date, 
             COUNT(*) as count,
             GROUP_CONCAT(u.name, ', ') as riders
      FROM appointments a
      JOIN motorcycles m ON a.motorcycle_id = m.id
      JOIN users u ON m.rider_id = u.id
      WHERE a.appointment_date >= date('now', '-3 months')
      GROUP BY week
      ORDER BY week
    `;
  } else {
    // Default (last 30 days)
    chartQuery = `
      SELECT a.appointment_date as date, COUNT(*) as count,
             GROUP_CONCAT(u.name, ', ') as riders
      FROM appointments a
      JOIN motorcycles m ON a.motorcycle_id = m.id
      JOIN users u ON m.rider_id = u.id
      WHERE a.appointment_date >= date('now', '-30 days')
      GROUP BY a.appointment_date
      ORDER BY a.appointment_date
    `;
  }

  const chartData = req.db.prepare(chartQuery).all();

  // Service type distribution
  const serviceTypeStats = req.db.prepare(`
    SELECT st.name, COUNT(*) as count
    FROM appointments a
    JOIN service_types st ON a.service_type_id = st.id
    WHERE a.status = 'completed' ${dateFilter}
    GROUP BY st.name
    ORDER BY count DESC
  `).all();

  // Mechanic performance
  const mechanicPerformance = req.db.prepare(`
    SELECT u.name, m.id as mechanic_id,
           COUNT(CASE WHEN a.status = 'completed' THEN 1 END) as completed,
           COUNT(*) as total,
           (SELECT st2.name FROM maintenance_logs ml2
            JOIN service_types st2 ON ml2.service_type_id = st2.id
            WHERE ml2.mechanic_id = m.id
            GROUP BY st2.name ORDER BY COUNT(*) DESC LIMIT 1) as most_common
    FROM mechanics m
    JOIN users u ON m.user_id = u.id
    LEFT JOIN appointments a ON a.mechanic_id = m.id ${dateFilter}
    WHERE u.status = 'active'
    GROUP BY m.id
    ORDER BY completed DESC
  `).all();

  res.json({
    stats: {
      totalAppointments,
      completedAppointments,
      completionRate: totalAppointments > 0 ? Math.round((completedAppointments / totalAppointments) * 100) : 0,
      alertsSent,
      newRegistrations
    },
    chartData,
    chartLabel,
    serviceTypeStats,
    mechanicPerformance
  });
});

module.exports = router;
