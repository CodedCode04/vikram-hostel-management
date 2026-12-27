const jwt = require('jsonwebtoken');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { ZodError } = require('zod');
const config = require('./config');
const { User, Hostel } = require('./models');
const { HttpError, fail, found } = require('./lib/http');

const COOKIE = 'hostel_session';
const crossSite = config.webOrigins.length > 0;
const cookieOptions = {
  httpOnly: true, secure: config.production, sameSite: crossSite && config.production ? 'none' : 'lax', path: '/',
};

function startSession(res, user) {
  const token = jwt.sign({ sub: String(user._id), v: user.tokenVersion }, config.jwtSecret, { expiresIn: `${config.sessionDays}d` });
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: config.sessionDays * 864e5 });
}
const endSession = (res) => res.clearCookie(COOKIE, cookieOptions);

/** Loads the user on every request, so a deactivated account or changed role takes effect immediately. */
async function readSession(req, _res, next) {
  const token = req.cookies?.[COOKIE];
  if (token) {
    try {
      const { sub, v } = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
      const user = await User.findById(sub);
      if (user && user.tokenVersion === v) req.user = user;
    } catch (err) {
      if (!(err instanceof jwt.JsonWebTokenError)) throw err;
    }
  }
  next();
}

const allow = (...roles) => (req, _res, next) => {
  if (!req.user) fail(401, 'Sign in to continue.');
  if (!roles.includes(req.user.role)) fail(403, 'Your account cannot do that.');
  if (req.user.mustChangePassword) fail(403, 'Choose your own password first.');
  next();
};

/**
 * Tenant isolation. Wardens are pinned to their own hostel whatever they ask for; only a super admin
 * may name one. Every warden query must filter on req.hostel._id.
 */
async function tenant(req, _res, next) {
  const id = req.user.role === 'super_admin' ? req.query.hostelId : req.user.hostelId;
  if (!id) fail(400, 'Choose a hostel first.');
  req.hostel = found(await Hostel.findById(String(id)), 'That hostel');
  next();
}

/** Cookies are sent automatically, so a write must come from our own pages. */
function sameOrigin(req, _res, next) {
  const { origin } = req.headers;
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || !origin) return next();
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  let ok = config.webOrigins.includes(origin);
  try { ok ||= new URL(origin).host === host; } catch { /* malformed origin: refuse */ }
  if (!ok) fail(403, 'This request came from an unknown site.');
  return next();
}

const limit = (max, minutes, extra) => rateLimit({
  windowMs: minutes * 60_000, limit: max, standardHeaders: true, legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test' && !process.env.TEST_RATE_LIMIT,
  handler: (_req, res) => res.status(429).json({ message: 'Too many attempts. Wait a few minutes and try again.' }),
  ...extra,
});
/** A whole campus shares one address, so only wrong passwords count, and mostly against the account being tried. */
const loginLimits = [
  limit(10, 15, { skipSuccessfulRequests: true, keyGenerator: (req) => `${ipKeyGenerator(req.ip)}|${String(req.body?.email).trim().toLowerCase().slice(0, 200)}` }),
  limit(200, 15, { skipSuccessfulRequests: true }),
];

// eslint-disable-next-line no-unused-vars
function errors(err, _req, res, _next) {
  if (err instanceof HttpError) return res.status(err.status).json({ message: err.message });
  if (err instanceof ZodError) {
    const fields = Object.fromEntries(err.issues.map((i) => [i.path.join('.'), i.message]));
    return res.status(400).json({ message: err.issues[0].message, fields });
  }
  if (err.name === 'CastError') return res.status(404).json({ message: 'That record was not found.' });
  if (err.code === 11000) return res.status(409).json({ message: 'That already exists.' });
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ message: err.status === 413 ? 'That file is too large.' : 'The request could not be read.' });
  }
  console.error(err);
  return res.status(500).json({ message: 'Something broke on our side. Try again.' });
}

module.exports = { startSession, endSession, readSession, allow, tenant, sameOrigin, limit, loginLimits, errors };
