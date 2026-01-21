const express = require('express');
const session = require('express-session');
const path = require('path');
const db = require('./database');
const apiRoutes = require('./routes/api');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PIN = process.env.ADMIN_PIN || '1234';

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(__dirname, 'public/uploads')));
app.use('/css', express.static(path.join(__dirname, 'public/css')));
app.use('/js', express.static(path.join(__dirname, 'public/js')));

app.use(session({
  secret: process.env.SESSION_SECRET || 'dishes-system-secret-key',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000 } // 24 hours
}));

// Auth middleware for backoffice
const requireAuth = (req, res, next) => {
  if (req.session.authenticated) {
    next();
  } else {
    res.redirect('/backoffice/login');
  }
};

// API routes
app.use('/api', apiRoutes);

// PIN verification endpoint
app.post('/backoffice/verify-pin', (req, res) => {
  const { pin } = req.body;
  if (pin === ADMIN_PIN) {
    req.session.authenticated = true;
    res.json({ success: true });
  } else {
    res.json({ success: false, message: 'Incorrect PIN' });
  }
});

// Logout
app.get('/backoffice/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/backoffice/login');
});

// Backoffice login page
app.get('/backoffice/login', (req, res) => {
  res.sendFile(path.join(__dirname, 'views/login.html'));
});

// Backoffice main (protected)
app.get('/backoffice', requireAuth, (req, res) => {
  res.sendFile(path.join(__dirname, 'views/backoffice.html'));
});

// Kitchen staff view
app.get('/kitchen', (req, res) => {
  res.sendFile(path.join(__dirname, 'views/staff.html'));
});

// Bar staff view
app.get('/bar', (req, res) => {
  res.sendFile(path.join(__dirname, 'views/staff.html'));
});

// Root redirect
app.get('/', (req, res) => {
  res.redirect('/backoffice');
});

// Initialize database and start server
async function start() {
  await db.init();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Dishes System running on http://localhost:${PORT}`);
    console.log(`Kitchen view: http://localhost:${PORT}/kitchen`);
    console.log(`Bar view: http://localhost:${PORT}/bar`);
    console.log(`Backoffice: http://localhost:${PORT}/backoffice`);
  });
}

start().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
