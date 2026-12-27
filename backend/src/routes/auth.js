const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { User, Hostel } = require('../models');
const { startSession, endSession, limit, loginLimits } = require('../middleware');
const { fail } = require('../lib/http');
const s = require('../schemas');

const decoy = bcrypt.hashSync('nobody-has-this-password', 10);

async function session(user) {
  const hostel = user.hostelId && await Hostel.findById(user.hostelId).select('name slug plan type').lean();
  return {
    user: {
      id: user._id, name: user.name, email: user.email, role: user.role, gender: user.gender, status: user.status,
      mustChangePassword: user.mustChangePassword,
      profileDone: Boolean(user.profileCompletedAt),
      hostel: hostel ? { id: hostel._id, name: hostel.name, slug: hostel.slug, plan: hostel.plan, type: hostel.type } : null,
    },
  };
}

// Registration only ever creates residents. Wardens are created by a super admin.
router.post('/register', limit(400, 60), async (req, res) => {
  const { password, ...data } = s.register.parse(req.body);
  if (await User.exists({ email: data.email })) fail(409, 'An account with this email already exists. Sign in instead.');
  const user = await User.create({ ...data, passwordHash: await bcrypt.hash(password, 10), role: 'resident' });
  startSession(res, user);
  res.status(201).json(await session(user));
});

router.post('/login', loginLimits, async (req, res) => {
  const { email, password } = s.login.parse(req.body);
  const user = await User.findOne({ email }).select('+passwordHash');
  // Always hash, so response time does not reveal which emails exist.
  const ok = await bcrypt.compare(password, user?.passwordHash || decoy);
  if (!user || !ok) fail(401, 'That email and password do not match.');
  startSession(res, user);
  res.json(await session(user));
});

router.post('/logout', (_req, res) => { endSession(res); res.json({ ok: true }); });

router.get('/me', async (req, res) => res.json(req.user ? await session(req.user) : { user: null }));

router.post('/password', limit(10, 15), async (req, res) => {
  if (!req.user) fail(401, 'Sign in to continue.');
  const { current, next } = s.changePassword.parse(req.body);
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!await bcrypt.compare(current, user.passwordHash)) fail(400, 'Your current password is not right.');
  user.passwordHash = await bcrypt.hash(next, 10);
  user.mustChangePassword = false;
  user.tokenVersion += 1; // signs out every other device
  await user.save();
  startSession(res, user);
  res.json({ ok: true });
});

module.exports = router;
