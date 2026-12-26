const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const config = require('./config');
const { connect } = require('./db');
const { readSession, sameOrigin, errors, allow, tenant } = require('./middleware');

const app = express();
app.set('trust proxy', 1);
app.use(helmet());
app.use((req, res, next) => {
  const { origin } = req.headers;
  if (!config.webOrigins.includes(origin)) return next();
  res.set({ 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', Vary: 'Origin' });
  if (req.method !== 'OPTIONS') return next();
  return res.set({ 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE', 'Access-Control-Allow-Headers': 'Content-Type' }).sendStatus(204);
});
app.use(compression());

app.use('/api', async (_req, res, next) => {
  try {
    await connect();
    next();
  } catch (err) {
    console.error('Database unavailable:', err.message);
    res.status(503).json({ message: 'The hostel database is not reachable right now. Try again in a minute.' });
  }
});
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.use(sameOrigin, cookieParser());
app.use('/api/resident/application', express.json({ limit: '4300kb' })); // carries two photos; Vercel stops at 4.5 MB
app.use(express.json({ limit: '100kb' }));
app.use('/api', readSession, (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

app.use('/api/auth', require('./routes/auth'));
app.use('/api/public', require('./routes/public'));
app.use('/api/resident', allow('resident'), require('./routes/resident'));
app.use('/api/warden', allow('warden', 'super_admin'), tenant, require('./routes/warden'));
app.use('/api/admin', allow('super_admin'), require('./routes/admin'));
app.use('/api', (_req, res) => res.status(404).json({ message: 'Unknown address.' }));
app.use(errors);

module.exports = app;
