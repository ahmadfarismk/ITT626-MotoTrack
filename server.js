const config = require('./config');
const express = require('express');
const session = require('express-session');
const cors = require('cors');
const path = require('path');
const { initDatabase } = require('./database/init');
const mailer = require('./services/mailer');
const telegram = require('./services/telegram');
const scheduler = require('./services/scheduler');

const app = express();
const PORT = config.port;

// ─── Initialize Database ──────────────────────────────────────
const db = initDatabase();
console.log('✅ Database initialized');

// ─── Initialize Notification Services ─────────────────────────
mailer.init();
telegram.init(db);
scheduler.start(db);

// ─── Middleware ────────────────────────────────────────────────
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
  // Real deployments must set SESSION_SECRET; the fallback is for local dev only.
  secret: process.env.SESSION_SECRET || 'mototrack-dev-only-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, maxAge: 24 * 60 * 60 * 1000 } // 24 hours
}));

// ─── Health Check (used by Docker HEALTHCHECK and CI) ─────────
app.get('/healthz', (req, res) => {
  try {
    db.prepare('SELECT 1').get();
    res.json({ status: 'ok', uptime: Math.round(process.uptime()) });
  } catch (err) {
    res.status(503).json({ status: 'error', error: 'database unavailable' });
  }
});

// ─── Static Files ─────────────────────────────────────────────
app.use(express.static(path.join(__dirname, 'public')));

// ─── Make db available to routes ──────────────────────────────
app.use((req, res, next) => {
  req.db = db;
  next();
});

// ─── Auth Middleware ──────────────────────────────────────────
function requireAuth(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ error: 'Unauthorized — please log in' });
  }
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.session.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!roles.includes(req.session.user.role)) {
      return res.status(403).json({ error: 'Forbidden — insufficient permissions' });
    }
    next();
  };
}

// ─── Routes ───────────────────────────────────────────────────
const authRoutes = require('./routes/auth');
const riderRoutes = require('./routes/rider');
const mechanicRoutes = require('./routes/mechanic');
const adminRoutes = require('./routes/admin');

app.use('/api/auth', authRoutes);
app.use('/api/rider', requireAuth, requireRole('rider'), riderRoutes);
app.use('/api/mechanic', requireAuth, requireRole('mechanic'), mechanicRoutes);
app.use('/api/admin', requireAuth, requireRole('admin'), adminRoutes);

// ─── Unknown API routes → JSON 404 (not the HTML app shell) ──
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

// ─── SPA Fallback ─────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ─── Global Error Handler ─────────────────────────────────────
// Ensures API errors always return JSON so the frontend never receives
// an HTML error page (which would cause "JSON.parse: unexpected character").
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err.message);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

// ─── Start Server ─────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🏍️  MotoTrack server running at http://localhost:${PORT}\n`);
});
