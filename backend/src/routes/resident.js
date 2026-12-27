const router = require('express').Router();
const {
  Hostel, User, Room, Application, Upload, Invoice, Notice, Ticket, SwapRequest, RoommateRequest, FeedbackLog,
} = require('../models');
const { fail, found } = require('../lib/http');
const { occupancy, none } = require('../lib/occupancy');
const { eligibilityProblems } = require('../lib/eligibility');
const { recordConflict, recheck, releasePartner, weightsOf, pairOf, allAnswered } = require('../lib/allocation');
const { limit } = require('../middleware');
const scoring = require('../lib/scoring');
const ai = require('../lib/ai');
const s = require('../schemas');

const { toPerson } = ai;

const MAGIC = [['image/jpeg', 'ffd8ff'], ['image/png', '89504e470d0a1a0a'], ['image/webp', '52494646']];
function decodeImage(dataUrl, what) {
  const data = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
  // Trust the bytes, not the type the browser claims.
  const hit = MAGIC.find(([, sig]) => data.subarray(0, sig.length / 2).toString('hex') === sig);
  if (!hit) fail(400, `Upload ${what} as a JPG, PNG or WebP image.`);
  return { mime: hit[0], data };
}

/** Fixed once approved. Otherwise anyone could toggle an answer and watch who disappears from their matches. */
const dealbreakersLocked = (u) => Boolean(u.profileCompletedAt) && ['seeking_room', 'allocated'].includes(u.status) && !u.dealbreakersOpen;

async function myHostel(req) {
  if (!req.user.hostelId) fail(409, 'You are not part of a hostel yet. Apply to one first.');
  return Hostel.findById(req.user.hostelId);
}

const answersOf = (u) => (u.profileCompletedAt ? {
  ...toPerson(u).hardConstraints,
  sleep: u.softProfile.sleepScore, shift: u.softProfile.shiftScore,
  hours: Math.round(4 + u.softProfile.workHoursNorm * 10), cleanliness: Math.round(1 + u.softProfile.cleanlinessNorm * 4), noise: u.softProfile.noiseScore,
  sports: u.softProfile.sports, bio: u.softProfile.bio || '', roomType: u.roomType,
} : null);

router.get('/', async (req, res) => {
  const me = req.user;
  const [application, room, invoices, tickets, swaps, notices] = await Promise.all([
    Application.findOne({ userId: me._id }).sort('-createdAt').populate('hostelId', 'name slug').lean(),
    me.roomId && Room.findById(me.roomId).populate('occupants').lean(),
    Invoice.find({ userId: me._id }).sort('-createdAt').lean(),
    Ticket.find({ userId: me._id }).sort('-createdAt').lean(),
    SwapRequest.find({ userId: me._id }).sort('-createdAt').lean(),
    Notice.find({ hostelId: { $in: [null, me.hostelId].filter((x, i) => i === 0 || x) } }).sort('-createdAt').limit(6).lean(),
  ]);
  let home = null;
  if (room) {
    const hostel = await myHostel(req);
    const matesLeft = room.occupants.filter((o) => String(o._id) !== String(me._id));
    const logs = await FeedbackLog.find({ current: true, $or: [{ userA: me._id }, { userB: me._id }] }).lean();
    const mates = matesLeft.map((o) => {
      const known = me.profileCompletedAt && o.profileCompletedAt;
      const { score, tags, cautions } = known ? scoring.comparePair(toPerson(me), toPerson(o), weightsOf(hostel)) : { score: null, tags: [], cautions: [] };
      const log = logs.find((l) => String(l.userA) === String(o._id) || String(l.userB) === String(o._id));
      const myRating = log && (String(log.userA) === String(me._id) ? log.ratingA : log.ratingB);
      return { id: o._id, name: o.name, course: o.course, phone: o.phone, score, tags, cautions, myRating: myRating || null };
    });
    home = { number: room.number, floor: room.floor, capacity: room.capacity, mates };
  }
  res.json({ status: me.status, application, room: home, invoices, tickets, swaps, notices, answers: answersOf(me), dealbreakersLocked: dealbreakersLocked(me) });
});

router.post('/application', async (req, res) => {
  const data = s.application.parse(req.body);
  const me = req.user;
  if (['seeking_room', 'allocated'].includes(me.status)) fail(409, 'You already have a place in a hostel.');
  if (await Application.exists({ userId: me._id, active: true })) fail(409, 'You already have an open application.');
  const hostel = found(await Hostel.findById(data.hostelId), 'That hostel');
  const occ = (await occupancy({ hostelId: hostel._id }))[hostel._id] || none;
  const problems = eligibilityProblems(hostel, { gender: me.gender, ...data }, occ.open);
  if (problems.length) fail(409, `You cannot apply to ${hostel.name}: ${problems[0].toLowerCase()}.`);
  if (data.roomType && !occ.types.some((t) => t.capacity === data.roomType)) fail(409, `${hostel.name} has no ${data.roomType}-seater rooms.`);
  const files = [decodeImage(data.idProof, 'your ID'), decodeImage(data.addressProof, 'your address proof')];
  const application = await Application.create({
    userId: me._id, hostelId: hostel._id, roomType: data.roomType, category: data.category,
    distanceKm: data.distanceKm,
  });
  const [idProof, addressProof] = await Upload.insertMany(files.map((f) => ({ ownerId: me._id, hostelId: hostel._id, ...f })));
  application.set({ idProofId: idProof._id, addressProofId: addressProof._id });
  await application.save();
  await User.updateOne({ _id: me._id }, { $set: { roomType: data.roomType } });
  res.status(201).json({ ok: true });
});

router.delete('/application', async (req, res) => {
  const done = await Application.updateOne(
    { userId: req.user._id, active: true, status: 'pending' },
    { $set: { status: 'closed', active: false, note: 'Withdrawn by the student' } },
  );
  if (!done.modifiedCount) fail(409, 'There is no pending application to withdraw.');
  await Upload.deleteMany({ ownerId: req.user._id });
  res.json({ ok: true });
});

router.put('/profile', async (req, res) => {
  const a = s.profile.parse(req.body);
  const now = toPerson(req.user).hardConstraints;
  if (dealbreakersLocked(req.user) && Object.keys(now).some((k) => now[k] !== a[k])) fail(409, 'Your smoking and drinking answers are fixed once you are approved. Ask your warden to reopen them.');
  req.user.set({
    hardConstraints: { smokes: a.smokes, acceptsSmoker: a.acceptsSmoker, drinks: a.drinks, acceptsDrinker: a.acceptsDrinker },
    softProfile: {
      sleepScore: a.sleep, shiftScore: a.shift, workHoursNorm: (a.hours - 4) / 10, cleanlinessNorm: (a.cleanliness - 1) / 4,
      noiseScore: a.noise, sports: a.sports, bio: a.bio,
    },
    roomType: a.roomType,
    profileCompletedAt: new Date(),
    dealbreakersOpen: false,
  });
  await req.user.save();
  const { partnerLost } = req.user.hostelId ? await recheck(await myHostel(req), req.user) : {};
  res.json({ ok: true, partnerLost: Boolean(partnerLost) });
});

/** Suggests an answer to the noise question from what someone wrote. They decide; nothing is stored. */
router.post('/read-bio', limit(30, 15), async (req, res) => res.json({ noise: await ai.readBio(s.bio.parse(req.body).text) }));

/** Stage 1: tenant, gender, status, room size and dealbreakers are all filtered in MongoDB. */
function candidateFilter(me) {
  const h = me.hardConstraints;
  return {
    _id: { $ne: me._id }, hostelId: me.hostelId, role: 'resident', gender: me.gender, status: 'seeking_room',
    profileCompletedAt: { $ne: null },
    ...(me.roomType && { roomType: { $in: [0, me.roomType] } }),
    ...(!h.acceptsSmoker && { 'hardConstraints.smokes': false }),
    ...(h.smokes && { 'hardConstraints.acceptsSmoker': true }),
    ...(!h.acceptsDrinker && { 'hardConstraints.drinks': false }),
    ...(h.drinks && { 'hardConstraints.acceptsDrinker': true }),
  };
}

router.get('/matches', async (req, res) => {
  const me = req.user;
  const hostel = await myHostel(req);
  if (!me.profileCompletedAt) return res.json({ needsProfile: true, matches: [], rooms: [], requests: [] });
  const weights = weightsOf(hostel);
  const [people, partlyFree, requests] = await Promise.all([
    me.status === 'seeking_room' ? User.find(candidateFilter(me)).limit(2000).lean() : [],
    me.status === 'seeking_room' ? Room.find({
      hostelId: hostel._id, gender: me.gender, status: 'available', 'occupants.0': { $exists: true },
      $expr: { $lt: [{ $size: '$occupants' }, '$capacity'] }, ...(me.roomType && { capacity: me.roomType }),
    }).populate('occupants').lean() : [],
    RoommateRequest.find({ $or: [{ from: me._id }, { to: me._id }], status: { $in: ['pending', 'accepted'] } })
      .populate('from to', 'name course').lean(),
  ]);
  const rooms = partlyFree.filter(allAnswered);
  const target = toPerson(me);
  const [ranked, openRooms] = await Promise.all([
    ai.match(target, people.map(toPerson), weights),
    ai.rankRooms(target, rooms.map((r) => ({ id: String(r._id), capacity: r.capacity, occupants: r.occupants.map(toPerson) })), weights),
  ]);
  const person = new Map(people.map((p) => [String(p._id), p]));
  const room = new Map(rooms.map((r) => [String(r._id), r]));
  return res.json({
    engine: ranked.engine,
    partnerId: me.partnerId,
    considered: people.length,
    matches: ranked.result.slice(0, 24).map((m) => {
      const p = person.get(m.userId);
      return { id: m.userId, name: p.name, course: p.course, bio: p.softProfile.bio, taken: Boolean(p.partnerId), score: m.score, tags: m.tags, cautions: m.cautions };
    }),
    rooms: openRooms.result.slice(0, 6).map((r) => {
      const doc = room.get(r.roomId);
      return { id: r.roomId, number: doc.number, capacity: doc.capacity, occupied: doc.occupants.length, score: r.score, tags: r.pairs[0].tags, cautions: r.pairs[0].cautions };
    }),
    requests: requests.map((r) => ({ id: r._id, status: r.status, mine: String(r.from._id) === String(me._id), person: String(r.from._id) === String(me._id) ? r.to : r.from })),
  });
});

router.post('/requests', async (req, res) => {
  const to = s.id.parse(req.body?.userId);
  const me = req.user;
  await myHostel(req);
  if (me.status !== 'seeking_room' || !me.profileCompletedAt) fail(409, 'You can ask for a roommate once you are approved and have filled in your lifestyle profile.');
  if (me.partnerId) fail(409, 'You already have an agreed roommate.');
  const other = await User.findOne({ ...candidateFilter(me), $and: [{ _id: to }] });
  if (!other) fail(409, 'You two cannot share a room. Refresh your matches.');
  if (other.partnerId) fail(409, `${other.name} already has an agreed roommate.`);
  if (await RoommateRequest.exists({ status: 'pending', $or: [{ from: me._id, to }, { from: to, to: me._id }] })) fail(409, 'There is already a request between you two.');
  if (await RoommateRequest.countDocuments({ from: me._id, status: 'pending' }) >= 5) fail(409, 'You have 5 requests waiting. Cancel one first.');
  await RoommateRequest.create({ hostelId: me.hostelId, from: me._id, to });
  res.status(201).json({ ok: true });
});

router.patch('/requests/:id', async (req, res) => {
  const action = s.z.enum(['accept', 'decline', 'cancel']).parse(req.body?.action);
  const me = req.user;
  const r = found(await RoommateRequest.findOne({ _id: req.params.id, $or: [{ from: me._id }, { to: me._id }] }), 'That request');
  const mine = String(r.from) === String(me._id);

  if (action === 'accept') {
    if (mine || r.status !== 'pending') fail(409, 'That request can no longer be accepted.');
    const free = { status: 'seeking_room', partnerId: null };
    const a = await User.updateOne({ _id: r.from, ...free }, { $set: { partnerId: r.to } });
    if (!a.modifiedCount) fail(409, 'They have already agreed to share with someone else.');
    const b = await User.updateOne({ _id: r.to, ...free }, { $set: { partnerId: r.from } });
    if (!b.modifiedCount) {
      await User.updateOne({ _id: r.from, partnerId: r.to }, { $set: { partnerId: null } });
      fail(409, 'You already have an agreed roommate.');
    }
    r.status = 'accepted';
    await r.save();
    const both = [r.from, r.to];
    await RoommateRequest.updateMany({ status: 'pending', $or: [{ from: { $in: both } }, { to: { $in: both } }] }, { $set: { status: 'cancelled' } });
  } else {
    if (r.status === 'accepted') {
      await releasePartner(me._id);
    } else if (r.status !== 'pending') fail(409, 'That request is already closed.');
    r.status = action === 'decline' ? 'declined' : 'cancelled';
    await r.save();
  }
  res.json({ ok: true });
});

const isRoommate = async (me, id) => me.roomId && Room.exists({ _id: me.roomId, occupants: { $all: [me._id, id] } });

router.post('/tickets', async (req, res) => {
  const data = s.ticket.parse(req.body);
  const hostel = await myHostel(req);
  if (data.aboutId && !await isRoommate(req.user, data.aboutId)) fail(400, 'Choose one of your current roommates.');
  const room = req.user.roomId && await Room.findById(req.user.roomId).lean();
  const { aboutId, ...fields } = data;
  await Ticket.create({ ...fields, hostelId: hostel._id, userId: req.user._id, roomNumber: room?.number });
  if (data.category === 'roommate') await recordConflict(req.user._id, 'complaint_logged', aboutId);
  res.status(201).json({ ok: true });
});

router.post('/swaps', async (req, res) => {
  const { aboutId, ...data } = s.swap.parse(req.body);
  const me = req.user;
  if (!me.roomId) fail(409, 'You need a room before you can ask to change it.');
  if (aboutId && !await isRoommate(me, aboutId)) fail(400, 'Choose one of your current roommates.');
  if (await SwapRequest.exists({ userId: me._id, status: 'pending' })) fail(409, 'Your warden is already looking at a room change for you.');
  const room = await Room.findById(me.roomId).lean();
  await SwapRequest.create({ ...data, hostelId: me.hostelId, userId: me._id, fromRoomId: room._id, fromRoom: room.number });
  if (data.reason === 'roommate') await recordConflict(me._id, 'swap_requested', aboutId);
  res.status(201).json({ ok: true });
});

router.post('/ratings', async (req, res) => {
  const { userId, rating } = s.rating.parse(req.body);
  const [userA, userB] = pairOf(req.user._id, userId);
  const log = found(await FeedbackLog.findOne({ userA, userB, current: true }), 'That roommate');
  log[String(userA) === String(req.user._id) ? 'ratingA' : 'ratingB'] = rating;
  await log.save();
  res.json({ ok: true });
});

router.post('/invoices/:id/pay', async (req, res) => {
  const { paymentRef } = s.payment.parse(req.body);
  const done = await Invoice.updateOne(
    { _id: req.params.id, userId: req.user._id, status: { $in: ['due', 'submitted'] } },
    { $set: { status: 'submitted', paymentRef, note: '' }, $push: { history: { byId: req.user._id, action: 'submitted', note: paymentRef } } },
  );
  if (!done.matchedCount) fail(404, 'That bill was not found, or is already settled.');
  res.json({ ok: true });
});

module.exports = router;
