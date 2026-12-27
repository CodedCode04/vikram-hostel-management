const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { Hostel, Room, User, Notice, Enquiry } = require('../models');
const { occupancy, none } = require('../lib/occupancy');
const { fail, found } = require('../lib/http');
const { handover, resetPassword } = require('../lib/accounts');
const s = require('../schemas');

router.get('/hostels', async (_req, res) => {
  const [hostels, occ, counts, wardens] = await Promise.all([
    Hostel.find().sort('createdAt').lean(),
    occupancy(),
    User.aggregate([{ $match: { role: 'resident', hostelId: { $ne: null } } }, { $group: { _id: { h: '$hostelId', s: '$status' }, n: { $sum: 1 } } }]),
    User.find({ role: 'warden' }).select('name email hostelId').lean(),
  ]);
  const seeking = Object.fromEntries(counts.filter((c) => c._id.s === 'seeking_room').map((c) => [c._id.h, c.n]));
  res.json({ hostels: hostels.map((h) => ({
    id: h._id, slug: h.slug, name: h.name, type: h.type, city: h.city, status: h.status, plan: h.plan,
    occupancy: occ[h._id] || none, seeking: seeking[h._id] || 0,
    wardens: wardens.filter((w) => String(w.hostelId) === String(h._id)).map((w) => ({ id: w._id, name: w.name, email: w.email })),
    details: {
      name: h.name, description: h.description || '', annualFee: h.fees.annual, deposit: h.fees.deposit, minDistanceKm: h.minDistanceKm,
      facilities: h.facilities, rules: h.rules, wardenName: h.warden?.name || '', wardenPhone: h.warden?.phone || '', wardenEmail: h.warden?.email || '',
      messFee: h.mess?.monthlyFee || 0, messIncharge: h.mess?.incharge || '', messPhone: h.mess?.phone || '',
      breakfast: h.mess?.timings?.breakfast || '', lunch: h.mess?.timings?.lunch || '', dinner: h.mess?.timings?.dinner || '',
    },
  })) });
});

router.post('/hostels', async (req, res) => {
  const d = s.hostel.parse(req.body);
  const slug = d.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!slug) fail(400, 'Use letters or numbers in the hostel name.');
  if (await Hostel.exists({ slug })) fail(409, 'A hostel with this name already exists.');
  if (await User.exists({ email: d.wardenEmail })) fail(409, 'That warden email already has an account.');
  const hostel = await Hostel.create({
    slug, name: d.name, type: d.type, city: d.city, description: d.description, address: d.city,
    fees: { annual: d.annualFee, deposit: d.deposit }, warden: { name: d.wardenName, email: d.wardenEmail },
  });
  const gender = { boys: 'male', girls: 'female' }[d.type];
  const rooms = [];
  for (let f = 1; f <= d.floors; f += 1) {
    for (let r = 1; r <= d.roomsPerFloor; r += 1) {
      // In a mixed hostel floors alternate; the warden can add rooms of either kind later.
      rooms.push({ hostelId: hostel._id, number: `${f}${String(r).padStart(2, '0')}`, floor: f, capacity: d.capacity, gender: gender || (f % 2 ? 'female' : 'male') });
    }
  }
  await Room.insertMany(rooms);
  await User.create({ name: d.wardenName, email: d.wardenEmail, passwordHash: await bcrypt.hash(d.wardenPassword, 10), role: 'warden', hostelId: hostel._id, status: 'inactive', mustChangePassword: true });
  res.status(201).json({ id: hostel._id });
});

const FIELDS = {
  annualFee: 'fees.annual', deposit: 'fees.deposit', wardenName: 'warden.name', wardenPhone: 'warden.phone', wardenEmail: 'warden.email',
  messFee: 'mess.monthlyFee', messIncharge: 'mess.incharge', messPhone: 'mess.phone',
  breakfast: 'mess.timings.breakfast', lunch: 'mess.timings.lunch', dinner: 'mess.timings.dinner',
};
router.patch('/hostels/:id', async (req, res) => {
  const data = s.hostelPatch.parse(req.body);
  const set = Object.fromEntries(Object.entries(data).map(([k, v]) => [FIELDS[k] || k, v]));
  const done = await Hostel.updateOne({ _id: req.params.id }, { $set: set });
  if (!done.matchedCount) fail(404, 'That hostel was not found.');
  res.json({ ok: true });
});

router.post('/hostels/:id/wardens', async (req, res) => {
  const data = s.newWarden.parse(req.body);
  const hostel = found(await Hostel.findById(req.params.id), 'That hostel');
  if (await User.exists({ email: data.email })) fail(409, 'That email already has an account.');
  const { password, fields } = await handover();
  await User.create({ ...data, ...fields, role: 'warden', hostelId: hostel._id, status: 'inactive' });
  res.status(201).json({ password });
});
router.delete('/wardens/:id', async (req, res) => {
  const done = await User.deleteOne({ _id: req.params.id, role: 'warden' });
  if (!done.deletedCount) fail(404, 'That warden was not found.');
  res.json({ ok: true });
});

/** For wardens, and students who have not joined a hostel yet. Other chief wardens are out of reach. */
router.post('/accounts/reset', async (req, res) => {
  const { email } = s.accountReset.parse(req.body);
  const user = found(await User.findOne({ email, role: { $ne: 'super_admin' } }), 'That account');
  res.json({ name: user.name, password: await resetPassword(user) });
});

router.get('/enquiries', async (_req, res) => res.json({ enquiries: await Enquiry.find().sort('handled -createdAt').limit(200).lean() }));
router.post('/enquiries/:id/handled', async (req, res) => {
  await Enquiry.updateOne({ _id: req.params.id }, { $set: { handled: true } });
  res.json({ ok: true });
});

router.get('/notices', async (_req, res) => res.json({ notices: await Notice.find({ hostelId: null }).sort('-createdAt').lean() }));
router.post('/notices', async (req, res) => {
  await Notice.create({ ...s.notice.parse(req.body), hostelId: null, createdBy: req.user._id });
  res.status(201).json({ ok: true });
});
router.delete('/notices/:id', async (req, res) => {
  await Notice.deleteOne({ _id: req.params.id, hostelId: null });
  res.json({ ok: true });
});

module.exports = router;
