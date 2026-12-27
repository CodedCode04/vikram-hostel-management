const router = require('express').Router();
const {
  User, Room, Application, Allocation, FeedbackLog, Ticket, SwapRequest, Invoice, Notice, Upload,
} = require('../models');
const { fail, found } = require('../lib/http');
const { occupancy, none } = require('../lib/occupancy');
const { assignBed, exchange, exchangeOptions, vacate, weightsOf, allAnswered } = require('../lib/allocation');
const { addBills, changeBill, keyOf } = require('../lib/billing');
const { handover, resetPassword } = require('../lib/accounts');
const { trainingRows } = require('../lib/outcomes');
const scoring = require('../lib/scoring');
const ai = require('../lib/ai');
const s = require('../schemas');

const { toPerson } = ai;
// Everything below runs behind `tenant`: req.hostel is the only hostel this request may touch.
const own = (req, extra = {}) => ({ hostelId: req.hostel._id, ...extra });
const pro = (req, _res, next) => (req.hostel.plan === 'pro' ? next() : fail(403, 'AI allocation and insights are part of the Pro plan.'));

function describeRoom(room, hostel, people) {
  const weights = weightsOf(hostel);
  const pairs = [];
  for (let i = 0; i < people.length; i += 1) {
    for (let j = i + 1; j < people.length; j += 1) {
      const [p, q] = [people[i], people[j]];
      if (!p.profileCompletedAt || !q.profileCompletedAt) continue;
      const { score, distances, tags, cautions } = scoring.comparePair(toPerson(p), toPerson(q), weights);
      // Checked live: answers can change after two people moved in together.
      const clash = !scoring.dealbreakerFree(toPerson(p), toPerson(q));
      pairs.push({ a: p.name, b: q.name, score, tags, cautions, clash, risk: scoring.conflictRisk(distances, hostel.conflictModel) });
    }
  }
  return {
    id: room._id, number: room.number, floor: room.floor, capacity: room.capacity, gender: room.gender, status: room.status,
    occupants: people.map((p) => ({ id: p._id, name: p.name, course: p.course })),
    score: pairs.length ? Math.min(...pairs.map((p) => p.score)) : null,
    clash: pairs.some((p) => p.clash),
    unanswered: people.filter((p) => !p.profileCompletedAt).length,
    risk: pairs.length && hostel.conflictModel ? Math.max(...pairs.map((p) => p.risk)) : null,
    pairs,
  };
}

async function describeRooms(req) {
  const rooms = await Room.find(own(req)).sort('floor number').populate('occupants').lean();
  return rooms.map((r) => describeRoom(r, req.hostel, r.occupants));
}

router.get('/overview', async (req, res) => {
  const [occ, rooms, applications, seeking, noProfile, tickets, swaps, dues] = await Promise.all([
    occupancy(own(req)),
    describeRooms(req),
    Application.countDocuments(own(req, { status: 'pending' })),
    User.countDocuments(own(req, { role: 'resident', status: 'seeking_room' })),
    User.countDocuments(own(req, { role: 'resident', status: 'seeking_room', profileCompletedAt: null })),
    Ticket.countDocuments(own(req, { status: { $ne: 'resolved' } })),
    SwapRequest.countDocuments(own(req, { status: 'pending' })),
    Invoice.aggregate([{ $match: own(req, { status: { $in: ['due', 'submitted'] } }) }, { $group: { _id: '$status', total: { $sum: '$amount' }, count: { $sum: 1 } } }]),
  ]);
  const shared = rooms.filter((r) => r.score !== null);
  const bands = [[0, 40], [40, 55], [55, 70], [70, 85], [85, 101]].map(([from, to]) => ({
    from, to: Math.min(to, 100), rooms: shared.filter((r) => r.score >= from && r.score < to).length,
  }));
  const due = Object.fromEntries(dues.map((d) => [d._id, { total: d.total, count: d.count }]));
  res.json({
    hostel: { id: req.hostel._id, name: req.hostel.name, plan: req.hostel.plan, status: req.hostel.status },
    occupancy: occ[req.hostel._id] || none,
    todo: { applications, seeking, noProfile, tickets, swaps, paymentsToCheck: due.submitted?.count || 0 },
    unpaid: (due.due?.total || 0) + (due.submitted?.total || 0),
    harmony: { average: shared.length ? Math.round(shared.reduce((t, r) => t + r.score, 0) / shared.length) : null, bands },
    watch: shared.sort((a, b) => Number(b.clash) - Number(a.clash) || a.score - b.score).slice(0, 5),
  });
});

// Rooms --------------------------------------------------------------------

router.get('/rooms', async (req, res) => res.json({ rooms: await describeRooms(req), hasModel: Boolean(req.hostel.conflictModel) }));

router.post('/rooms', async (req, res) => {
  const data = s.room.parse(req.body);
  const gender = { boys: 'male', girls: 'female' }[req.hostel.type] || data.gender || fail(400, 'Choose who this room is for.');
  if (await Room.exists(own(req, { number: data.number }))) fail(409, `Room ${data.number} already exists.`);
  await Room.create({ ...data, gender, hostelId: req.hostel._id });
  res.status(201).json({ ok: true });
});

router.patch('/rooms/:id', async (req, res) => {
  const data = s.roomPatch.parse(req.body);
  // The occupancy condition is part of the write, so a bed taken in the meantime cannot be cut away.
  const filter = own(req, { _id: req.params.id });
  if (data.number && await Room.exists(own(req, { number: data.number, _id: { $ne: req.params.id } }))) fail(409, `Room ${data.number} already exists.`);
  if (data.status === 'maintenance') filter.occupants = { $size: 0 };
  if (data.capacity) filter.$expr = { $lte: [{ $size: '$occupants' }, data.capacity] };
  const done = await Room.updateOne(filter, { $set: data });
  if (!done.matchedCount) {
    found(await Room.exists(own(req, { _id: req.params.id })), 'That room');
    fail(409, 'Move the residents out of this room first.');
  }
  res.json({ ok: true });
});

router.delete('/rooms/:id', async (req, res) => {
  const done = await Room.deleteOne(own(req, { _id: req.params.id, occupants: { $size: 0 } }));
  if (!done.deletedCount) {
    found(await Room.exists(own(req, { _id: req.params.id })), 'That room');
    fail(409, 'Move the residents out of this room first.');
  }
  res.json({ ok: true });
});

// Residents ----------------------------------------------------------------

router.get('/residents', async (req, res) => {
  const [people, debts] = await Promise.all([
    User.find(own(req, { role: 'resident' })).select('name email phone course gender status roomId roomType partnerId profileCompletedAt')
      .populate('roomId', 'number').sort('name').limit(5000).lean(),
    Invoice.aggregate([{ $match: own(req, { status: { $in: ['due', 'submitted'] } }) }, { $group: { _id: '$userId', owes: { $sum: '$amount' } } }]),
  ]);
  const owes = Object.fromEntries(debts.map((d) => [d._id, d.owes]));
  res.json({ residents: people.map((p) => ({
    id: p._id, name: p.name, email: p.email, phone: p.phone, course: p.course, status: p.status, room: p.roomId?.number || null,
    roomType: p.roomType, hasPartner: Boolean(p.partnerId), profileDone: Boolean(p.profileCompletedAt), owes: owes[p._id] || 0,
  })) });
});

router.get('/residents/:id', async (req, res) => {
  const p = found(await User.findOne(own(req, { _id: req.params.id, role: 'resident' })).populate('partnerId', 'name').lean(), 'That resident');
  const canMove = ['seeking_room', 'allocated'].includes(p.status) && p.profileCompletedAt;
  const [candidates, history, housed, bills] = await Promise.all([
    canMove ? Room.find(own(req, {
      gender: p.gender, status: 'available', _id: { $ne: p.roomId },
      $expr: { $lt: [{ $size: '$occupants' }, '$capacity'] }, ...(p.roomType && { capacity: p.roomType }),
    })).sort('number').populate('occupants').lean() : [],
    Allocation.find(own(req, { userId: p._id })).sort('-from').lean(),
    canMove && p.roomId ? Room.find(own(req, { gender: p.gender, 'occupants.0': { $exists: true } })).populate('occupants').lean() : [],
    Invoice.find(own(req, { userId: p._id })).sort('-createdAt').lean(),
  ]);
  const rooms = candidates.filter(allAnswered);
  const { result, engine } = await ai.rankRooms(toPerson(p), rooms.map((r) => ({
    id: String(r._id), capacity: r.capacity, occupants: r.occupants.map(toPerson),
  })), weightsOf(req.hostel));
  const byId = new Map(rooms.map((r) => [String(r._id), r]));
  const names = new Map(rooms.flatMap((r) => r.occupants.map((o) => [String(o._id), o.name])));
  const shape = (r) => ({
    id: r.roomId, number: byId.get(r.roomId).number, capacity: byId.get(r.roomId).capacity, score: r.score,
    pairs: r.pairs.map((x) => ({ name: names.get(x.userId), score: x.score, tags: x.tags, cautions: x.cautions })),
  });
  res.json({
    resident: {
      id: p._id, name: p.name, email: p.email, phone: p.phone, course: p.course, status: p.status, roomId: p.roomId, roomType: p.roomType,
      partner: p.partnerId?.name || null, profileDone: Boolean(p.profileCompletedAt), bio: p.softProfile?.bio, sports: p.softProfile?.sports || [], dealbreakersOpen: Boolean(p.dealbreakersOpen),
    },
    bills,
    exchanges: exchangeOptions(p, housed, weightsOf(req.hostel)),
    engine,
    shared: result.filter((r) => r.score !== null).slice(0, 8).map(shape),
    empty: result.filter((r) => r.score === null).slice(0, 8).map(shape),
    history: history.map((h) => ({ room: h.roomNumber, from: h.from, to: h.to, score: h.score, method: h.method })),
  });
});

router.post('/assign', async (req, res) => {
  const data = s.assign.parse(req.body);
  const { room, user, score } = await assignBed({ hostel: req.hostel, ...data, method: 'manual', byId: req.user._id });
  res.json({ message: `${user.name} is now in room ${room.number}.`, score });
});

router.post('/residents/:id/vacate', async (req, res) => {
  const { owes, deposit } = await vacate({ hostel: req.hostel, userId: req.params.id });
  res.json({ owes, deposit });
});

router.post('/residents/checkout', async (req, res) => {
  const { userIds } = s.checkout.parse(req.body);
  const out = { left: [], failed: [] };
  for (const userId of new Set(userIds)) {
    try {
      const { user, owes, deposit } = await vacate({ hostel: req.hostel, userId });
      out.left.push({ name: user.name, email: user.email, phone: user.phone, owes, deposit });
    } catch (err) {
      if (!err.status) throw err;
      out.failed.push({ userId, reason: err.message });
    }
  }
  res.json(out);
});

router.post('/exchange', async (req, res) => {
  const { a, b, roomA, roomB } = await exchange({ hostel: req.hostel, ...s.exchange.parse(req.body), byId: req.user._id });
  res.json({ message: `${a.name} is now in ${roomA} and ${b.name} in ${roomB}.` });
});

/** For residents who already live here. Rows are independent: a bad one is reported and the rest go in. */
router.post('/residents/import', async (req, res) => {
  const { rows } = s.importRows.parse(req.body);
  const fixed = { boys: 'male', girls: 'female' }[req.hostel.type];
  const results = [];
  for (const raw of rows) {
    const row = s.importRow.safeParse(raw);
    if (!row.success) { results.push({ name: raw?.name, email: raw?.email, error: row.error.issues[0].message }); continue; }
    const { room: number, gender: given, ...data } = row.data;
    const base = { name: data.name, email: data.email };
    try {
      const gender = fixed || given || fail(400, 'Say male or female: this hostel has both.');
      if (await User.exists({ email: data.email })) fail(409, 'This email already has an account.');
      const room = number ? found(await Room.findOne(own(req, { number })), `Room ${number}`) : null;
      if (room && room.occupants.length >= room.capacity) fail(409, `Room ${number} is full.`);
      const { password, fields } = await handover();
      const user = await User.create({ ...data, ...fields, gender, hostelId: req.hostel._id, status: 'seeking_room' });
      if (room) {
        try {
          await assignBed({ hostel: req.hostel, userId: user._id, roomId: room._id, method: 'import', byId: req.user._id });
        } catch (err) {
          if (!err.status) throw err;
          results.push({ ...base, password, error: `Account made, but no bed: ${err.message}` });
          continue;
        }
      }
      results.push({ ...base, password, room: number || null });
    } catch (err) {
      if (!err.status) throw err;
      results.push({ ...base, error: err.message });
    }
  }
  res.status(201).json({ results });
});

router.post('/residents/:id/reset-password', async (req, res) => {
  const user = found(await User.findOne(own(req, { _id: req.params.id, role: 'resident' })), 'That resident');
  res.json({ password: await resetPassword(user) });
});

/** Smoking and drinking answers lock on approval. This allows one correction. */
router.post('/residents/:id/reopen-dealbreakers', async (req, res) => {
  const done = await User.updateOne(own(req, { _id: req.params.id, role: 'resident' }), { $set: { dealbreakersOpen: true } });
  if (!done.matchedCount) fail(404, 'That resident was not found.');
  res.json({ ok: true });
});

// Applications -------------------------------------------------------------

router.get('/applications', async (req, res) => {
  const list = await Application.find(own(req)).sort('-createdAt').limit(300).populate('userId', 'name email phone gender course').lean();
  res.json({ applications: list.map(({ userId, ...a }) => ({ ...a, id: a._id, student: userId })) });
});

router.get('/uploads/:id', async (req, res) => {
  const file = found(await Upload.findOne(own(req, { _id: req.params.id })), 'That file');
  res.set({ 'Content-Type': file.mime, 'Content-Disposition': 'inline' }).send(file.data);
});

router.patch('/applications/:id', async (req, res) => {
  const { approve, note } = s.decision.parse(req.body);
  const stamp = { note, decidedBy: req.user._id, decidedAt: new Date() };
  if (approve) {
    const occ = await occupancy(own(req));
    if (!occ[req.hostel._id]?.open) fail(409, 'Every free bed is already promised to an approved resident.');
  }
  const app = await Application.findOneAndUpdate(
    own(req, { _id: req.params.id, status: 'pending' }),
    { $set: approve ? { ...stamp, status: 'approved' } : { ...stamp, status: 'rejected', active: false } },
    { new: true },
  );
  if (!app) fail(409, 'This application has already been decided.');
  await Upload.deleteMany({ _id: { $in: [app.idProofId, app.addressProofId] } });
  if (approve) {
    await User.updateOne({ _id: app.userId }, { $set: { hostelId: req.hostel._id, status: 'seeking_room', roomType: app.roomType, roomId: null, partnerId: null } });
    const { annual, deposit } = req.hostel.fees;
    const base = { hostelId: req.hostel._id, userId: app.userId, dueOn: new Date(Date.now() + 14 * 864e5) };
    await addBills([
      annual && { ...base, title: 'Annual hostel fee', amount: annual, billKey: `${app._id}:annual` },
      deposit && { ...base, title: 'Security deposit (refundable)', amount: deposit, kind: 'deposit', billKey: `${app._id}:deposit` },
    ].filter(Boolean));
  }
  res.json({ ok: true });
});

// Batch allocation ---------------------------------------------------------

router.post('/allocate/preview', pro, async (req, res) => {
  const [people, partlyFree, seeking] = await Promise.all([
    User.find(own(req, { role: 'resident', status: 'seeking_room', profileCompletedAt: { $ne: null } })).sort('createdAt _id').limit(400).lean(),
    Room.find(own(req, { status: 'available', $expr: { $lt: [{ $size: '$occupants' }, '$capacity'] } })).sort('number').limit(1000).populate('occupants').lean(),
    User.countDocuments(own(req, { role: 'resident', status: 'seeking_room' })),
  ]);
  const rooms = partlyFree.filter(allAnswered);
  if (!people.length) fail(409, 'Nobody with a finished lifestyle profile is waiting for a room.');
  if (!rooms.length) fail(409, 'There are no free beds to allocate.');

  // A room holds one gender, so each gender is its own independent problem.
  const plans = [];
  for (const gender of ['male', 'female']) {
    const residents = people.filter((p) => p.gender === gender);
    const open = rooms.filter((r) => r.gender === gender);
    if (residents.length && open.length) {
      const partners = residents.filter((p) => p.partnerId && String(p._id) < String(p.partnerId)).map((p) => [String(p._id), String(p.partnerId)]);
      plans.push(await ai.allocate({
        residents: residents.map(toPerson), partners, weights: weightsOf(req.hostel), timeBudget: 4,
        rooms: open.map((r) => ({ id: String(r._id), capacity: r.capacity, occupants: r.occupants.map(toPerson) })),
      }));
    } else if (residents.length) {
      plans.push({ rooms: [], unplaced: residents.map((p) => ({ userId: String(p._id), reason: 'No free beds' })), metrics: null });
    }
  }
  const name = new Map([...people, ...rooms.flatMap((r) => r.occupants)].map((p) => [String(p._id), p.name]));
  const byId = new Map(rooms.map((r) => [String(r._id), r]));
  res.json({
    metrics: plans.map((p) => p.metrics).filter(Boolean),
    withoutProfile: seeking - people.length,
    rooms: plans.flatMap((p) => p.rooms).map((r) => {
      const room = byId.get(r.roomId);
      return {
        id: r.roomId, number: room.number, capacity: room.capacity, score: r.score,
        existing: room.occupants.map((o) => o.name),
        added: r.added.map((id) => ({ id, name: name.get(id) })),
        pairs: r.pairs.map((x) => ({ a: name.get(x.a), b: name.get(x.b), score: x.score, tags: x.tags, cautions: x.cautions })),
      };
    }).sort((a, b) => a.number.localeCompare(b.number, 'en', { numeric: true })),
    unplaced: plans.flatMap((p) => p.unplaced).map((u) => ({ ...u, name: name.get(u.userId) })),
  });
});

/** Each move is checked again as it is made: the hostel may have changed since the preview. */
router.post('/allocate/commit', pro, async (req, res) => {
  const { assignments } = s.plan.parse(req.body);
  const skipped = [];
  let placed = 0;
  // Rooms do not affect each other, so fill eight at a time; people within a room go in one by one.
  const queue = [...Map.groupBy(assignments, (a) => a.roomId).values()];
  const worker = async () => {
    for (let group = queue.shift(); group; group = queue.shift()) {
      for (const a of group) {
        try {
          if (!await User.exists(own(req, { _id: a.userId, status: 'seeking_room' }))) fail(409, 'One student was no longer waiting for a room.');
          await assignBed({ hostel: req.hostel, ...a, method: 'batch', byId: req.user._id });
          placed += 1;
        } catch (err) {
          if (!err.status) throw err;
          skipped.push({ userId: a.userId, reason: err.message });
        }
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  res.json({ placed, skipped });
});

// Requests -----------------------------------------------------------------

router.get('/requests', async (req, res) => {
  const [tickets, swaps] = await Promise.all([
    Ticket.find(own(req)).sort('-createdAt').limit(200).populate('userId', 'name phone').lean(),
    SwapRequest.find(own(req)).sort('-createdAt').limit(200).populate('userId', 'name phone').lean(),
  ]);
  const shape = ({ userId, ...x }) => ({ ...x, id: x._id, student: userId });
  res.json({ tickets: tickets.map(shape), swaps: swaps.map(shape) });
});

router.patch('/tickets/:id', async (req, res) => {
  const data = s.ticketUpdate.parse(req.body);
  const done = await Ticket.updateOne(own(req, { _id: req.params.id }), { $set: { ...data, resolvedAt: data.status === 'resolved' ? new Date() : null } });
  if (!done.matchedCount) fail(404, 'That request was not found.');
  res.json({ ok: true });
});

router.patch('/swaps/:id', async (req, res) => {
  const { approve, roomId, exchangeWith, note } = s.swapDecision.parse(req.body);
  const swap = found(await SwapRequest.findOne(own(req, { _id: req.params.id })), 'That request');
  if (swap.status !== 'pending') fail(409, 'This request has already been decided.');
  if (approve) {
    if (exchangeWith) {
      swap.toRoom = (await exchange({ hostel: req.hostel, userA: swap.userId, userB: exchangeWith, byId: req.user._id })).roomA;
    } else {
      if (!roomId) fail(400, 'Choose the new room.');
      swap.toRoom = (await assignBed({ hostel: req.hostel, userId: swap.userId, roomId, method: 'swap', byId: req.user._id })).room.number;
    }
  }
  swap.status = approve ? 'approved' : 'declined';
  swap.note = note;
  await swap.save();
  res.json({ ok: true });
});

// Fees ---------------------------------------------------------------------

const PAGE = 50;
router.get('/invoices', async (req, res) => {
  const { status, page, q } = s.bills.parse(req.query);
  const filter = own(req, { status });
  if (q) {
    const name = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.userId = { $in: await User.distinct('_id', own(req, { name })) };
  }
  const [list, totals, matching] = await Promise.all([
    // Unpaid bills are listed oldest first, so an old debt is never the one that drops off the end.
    Invoice.find(filter).sort(status === 'due' ? 'dueOn _id' : '-updatedAt _id').skip(page * PAGE).limit(PAGE).populate('userId', 'name').lean(),
    Invoice.aggregate([{ $match: own(req) }, { $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$amount' } } }]),
    Invoice.countDocuments(filter),
  ]);
  res.json({
    invoices: list.map(({ userId, ...i }) => ({ ...i, id: i._id, student: userId })), matching, pages: Math.ceil(matching / PAGE),
    totals: Object.fromEntries(totals.map((t) => [t._id, { count: t.count, amount: t.amount }])),
  });
});

/** Bill everyone with a room, or one person. The title is the key: nobody is billed twice for the same thing. */
router.post('/invoices', async (req, res) => {
  const { userId, ...data } = s.invoice.parse(req.body);
  const who = userId ? { _id: userId } : { status: 'allocated' };
  const people = await User.find(own(req, { role: 'resident', ...who })).select('_id').lean();
  if (!people.length) fail(userId ? 404 : 409, userId ? 'That resident was not found.' : 'Nobody lives here yet, so there is no one to bill.');
  const count = await addBills(people.map((p) => ({ ...data, billKey: keyOf(data.title), userId: p._id, hostelId: req.hostel._id })));
  if (!count) fail(409, `${userId ? 'They already have' : 'Everyone already has'} a bill called “${data.title}”. Use a different name, such as the month.`);
  res.status(201).json({ count, skipped: people.length - count });
});

router.patch('/invoices/:id', async (req, res) => {
  await changeBill(own(req, { _id: req.params.id }), s.billAction.parse(req.body), req.user._id);
  res.json({ ok: true });
});

// Notices ------------------------------------------------------------------

router.get('/notices', async (req, res) => res.json({ notices: await Notice.find(own(req)).sort('-createdAt').lean() }));
router.post('/notices', async (req, res) => {
  await Notice.create({ ...s.notice.parse(req.body), hostelId: req.hostel._id, createdBy: req.user._id });
  res.status(201).json({ ok: true });
});
router.delete('/notices/:id', async (req, res) => {
  const done = await Notice.deleteOne(own(req, { _id: req.params.id }));
  if (!done.deletedCount) fail(404, 'That notice was not found.');
  res.json({ ok: true });
});

// Matching settings and insights -------------------------------------------

router.get('/matching', (req, res) => res.json({ weights: weightsOf(req.hostel), source: req.hostel.matchingConfig.source, model: req.hostel.conflictModel }));

router.put('/matching', async (req, res) => {
  req.hostel.set({ 'matchingConfig.weights': s.weights.parse(req.body), 'matchingConfig.source': 'manual' });
  await req.hostel.save();
  res.json({ ok: true });
});

router.get('/personas', pro, async (req, res) => {
  const people = await User.find(own(req, { role: 'resident', status: { $in: ['seeking_room', 'allocated'] }, profileCompletedAt: { $ne: null } }))
    .limit(5000).lean();
  const out = await ai.personas(people.map(toPerson));
  res.json({ ...out, total: people.length, personas: out.personas.map(({ members, ...p }) => p) });
});

async function trainOn(req) {
  const rows = trainingRows(await FeedbackLog.find(own(req)).lean());
  return { result: await ai.train(rows.map(({ demo, ...row }) => row), weightsOf(req.hostel)), demoRows: rows.filter((r) => r.demo).length };
}

router.get('/training', pro, async (req, res) => {
  const { result, demoRows } = await trainOn(req);
  res.json({ ...result, demoRows, current: weightsOf(req.hostel) });
});

/** Retrains here rather than accepting numbers from the browser. */
router.post('/training/apply', pro, async (req, res) => {
  const { result } = await trainOn(req);
  if (!result.trained) fail(409, result.reason);
  if (!result.recommended) fail(409, 'The learned weights do not beat the current ones, so they were not applied.');
  req.hostel.set({ 'matchingConfig.weights': result.weights, 'matchingConfig.source': 'learned', conflictModel: result.model });
  await req.hostel.save();
  res.json({ ok: true });
});

module.exports = router;
