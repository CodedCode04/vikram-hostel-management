require('dotenv').config({ quiet: true });

const production = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

function required(name, devValue) {
  if (process.env[name]) return process.env[name];
  if (production) throw new Error(`${name} must be set in production`);
  return devValue;
}

module.exports = {
  production,
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI || '',
  jwtSecret: required('JWT_SECRET', 'dev-only-secret-change-me'),
  aiUrl: process.env.AI_SERVICE_URL || (production ? '' : 'http://127.0.0.1:8000'),
  aiKey: process.env.AI_SERVICE_URL ? required('AI_INTERNAL_KEY', 'dev-internal-key') : 'dev-internal-key',
  // Only needed when the frontend is on a different domain from the API.
  webOrigins: (process.env.WEB_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean),
  sessionDays: 7,
};
