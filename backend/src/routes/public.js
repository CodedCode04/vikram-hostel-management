const router = require('express').Router();
const { Hostel, Notice, Enquiry } = require('../models');
const { occupancy, none } = require('../lib/occupancy');
const { eligibilityProblems } = require('../lib/eligibility');
const { limit } = require('../middleware');
const { found } = require('../lib/http');
const s = require('../schemas');

// Publicly a bed is only free if nobody approved is waiting for it. Free beds per room size stay as counted.
const card = (h, occ) => ({
  id: h._id, slug: h.slug, name: h.name, nameHi: h.nameHi, type: h.type, city: h.city, status: h.status,
  reservedFor: h.reservedFor, established: h.established, description: h.description, photos: h.photos,
  facilities: h.facilities, fees: h.fees, mess: h.mess, occupancy: { ...(occ[h._id] || none), free: (occ[h._id] || none).open },
});

router.get('/hostels', async (_req, res) => {
  const [hostels, occ] = await Promise.all([Hostel.find().sort('createdAt').lean(), occupancy()]);
  res.json({ hostels: hostels.map((h) => card(h, occ)) });
});

router.get('/hostels/:slug', async (req, res) => {
  const h = found(await Hostel.findOne({ slug: String(req.params.slug) }).lean(), 'That hostel');
  const occ = await occupancy({ hostelId: h._id });
  res.json({ hostel: { ...card(h, occ), address: h.address, rules: h.rules, landmarks: h.landmarks, warden: h.warden, minDistanceKm: h.minDistanceKm } });
});

router.post('/eligibility', async (req, res) => {
  const answers = s.eligibility.parse(req.body);
  const [hostels, occ] = await Promise.all([Hostel.find().sort('createdAt').lean(), occupancy()]);
  res.json({ results: hostels.map((h) => {
    const problems = eligibilityProblems(h, answers, (occ[h._id] || none).open);
    return { slug: h.slug, name: h.name, eligible: !problems.length, problems, annualFee: h.fees.annual };
  }) });
});

router.get('/notices', async (_req, res) => {
  const notices = await Notice.find({ hostelId: null }).sort('-createdAt').limit(50).select('title body type important createdAt').lean();
  res.json({ notices });
});

router.post('/enquiries', limit(5, 60), async (req, res) => {
  await Enquiry.create(s.enquiry.parse(req.body));
  res.status(201).json({ ok: true });
});

module.exports = router;
