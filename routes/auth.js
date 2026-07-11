const express = require('express');
const bcrypt = require('bcryptjs');
const router = express.Router();

// POST /api/auth/login
router.post('/login', (req, res) => {
  const { email, password, role } = req.body;

  if (!email || !password || !role) {
    return res.status(400).json({ error: 'Email, password, and role are required' });
  }

  let user;
  if (role === 'mechanic') {
    user = req.db.prepare("SELECT * FROM users WHERE email = ? AND role IN ('mechanic', 'admin')").get(email);
  } else {
    user = req.db.prepare('SELECT * FROM users WHERE email = ? AND role = ?').get(email, role);
  }

  if (!user) {
    return res.status(401).json({ error: 'Invalid email or role' });
  }

  if (!bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: 'Invalid password' });
  }

  if (user.status === 'pending') {
    return res.status(403).json({ error: 'Your account is pending admin approval' });
  }

  if (user.status === 'inactive') {
    return res.status(403).json({ error: 'Your account has been deactivated. Contact admin.' });
  }

  // Set session
  req.session.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role
  };

  // If mechanic, also include mechanic profile
  if (user.role === 'mechanic') {
    const mechProfile = req.db.prepare('SELECT * FROM mechanics WHERE user_id = ?').get(user.id);
    if (mechProfile) {
      req.session.user.mechanicId = mechProfile.id;
      req.session.user.specialisation = mechProfile.specialisation;
      req.session.user.availability = mechProfile.availability;
    }
  }

  res.json({ success: true, user: req.session.user });
});

// POST /api/auth/register
router.post('/register', (req, res) => {
  const { name, email, password, phone, role, specialisation } = req.body;

  if (!name || !email || !password || !role) {
    return res.status(400).json({ error: 'Name, email, password, and role are required' });
  }

  if (!['rider', 'mechanic'].includes(role)) {
    return res.status(400).json({ error: 'Can only register as rider or mechanic' });
  }

  // Check if email already exists
  const existing = req.db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    return res.status(409).json({ error: 'Email already registered' });
  }

  const hashedPassword = bcrypt.hashSync(password, 10);
  const status = role === 'mechanic' ? 'pending' : 'active';

  const result = req.db.prepare(
    'INSERT INTO users (name, email, password, phone, role, status) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(name, email, hashedPassword, phone || null, role, status);

  // If mechanic, also create mechanic profile
  if (role === 'mechanic') {
    req.db.prepare(
      'INSERT INTO mechanics (user_id, specialisation, availability) VALUES (?, ?, ?)'
    ).run(result.lastInsertRowid, specialisation || 'General service', 'offline');
  }

  if (status === 'pending') {
    return res.json({ success: true, message: 'Account created. Awaiting admin approval.' });
  }

  // Auto-login for riders
  req.session.user = {
    id: result.lastInsertRowid,
    name,
    email,
    phone: phone || null,
    role
  };

  res.json({ success: true, user: req.session.user });
});

// GET /api/auth/me
router.get('/me', (req, res) => {
  if (!req.session.user) {
    return res.status(401).json({ error: 'Not logged in' });
  }
  res.json({ user: req.session.user });
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

module.exports = router;
