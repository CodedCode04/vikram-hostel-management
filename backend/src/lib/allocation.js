const {
  User, Room, Allocation, FeedbackLog, RoommateRequest, SwapRequest, Application, Invoice,
} = require('../models');
const { fail, found } = require('./http');
const { toPerson } = require('./ai');
const scoring = require('./scoring');

const weightsOf = (hostel) => {
  const w = hostel.matchingConfig?.weights;
  return { ...(w?.toObject?.() || w) };
};
const pairOf = (a, b) => (String(a) < String(b) ? [a, b] : [b, a]);
const same = (a, b) => String(a) === String(b);
const idsOf = (room) => room.occupants.map((o) => o._id);
/** Nobody can be matched with a person whose dealbreakers are unknown. */
const allAnswered = (room) => room.occupants.every((o) => o.profileCompletedAt);

/** A roommate agreement, and any open request, ends as soon as either person gets a bed, leaves or stops fitting. */
async function releasePartner(userId) {
  await User.updateMany({ $or: [{ partnerId: userId }, { _id: userId }] }, { $set: { partnerId: null } });
  await RoommateRequest.updateMany(
    { status: { $in: ['pending', 'accepted'] }, $or: [{ from: userId }, { to: userId }] },
    { $set: { status: 'cancelled' } },
  );
}

async function endStay(userId, roomId) {
  await Room.updateOne({ _id: roomId }, { $pull: { occupants: userId } });
  await Allocation.updateMany({ userId, roomId, to: null }, { $set: { to: new Date() } });
  await FeedbackLog.updateMany(
    { current: true, $or: [{ userA: userId }, { userB: userId }] },
    { $set: { current: false, endedAt: new Date() } },
  );
}

/** Starts a feedback row for each roommate this person does not have one with yet. Returns the weakest score. */
async function logPairs(hostel, user, others) {
  if (!user.profileCompletedAt) return null;
  const pairs = others.filter((o) => o.profileCompletedAt)
    .map((o) => ({ other: o, ...scoring.comparePair(toPerson(user), toPerson(o), weightsOf(hostel)) }));
  for (const p of pairs) {
    const [userA, userB] = pairOf(user._id, p.other._id);
    await FeedbackLog.updateOne(
      { userA, userB, current: true },
      { $setOnInsert: { hostelId: hostel._id, initialPredictedScore: p.score, featureDeltas: p.distances } },
      { upsert: true },
    );
  }
  return pairs.length ? Math.min(...pairs.map((p) => p.score)) : null;
}

async function settle({ hostel, user, room, others, method, byId }) {
  const score = await logPairs(hostel, user, others);
  await Allocation.create({ hostelId: hostel._id, userId: user._id, roomId: room._id, roomNumber: room.number, score, method, byId });
  return score;
}

const loadUser = async (hostel, userId) => found(await User.findOne({ _id: userId, hostelId: hostel._id, role: 'resident' }), 'That resident');
const loadRoom = async (hostel, roomId) => found(await Room.findOne({ _id: roomId, hostelId: hostel._id }).populate('occupants'), 'That room');

/** Refuses anything that may not happen, whoever asks. `others` are the people already in the room. */
function checkFit(user, room, others) {
  if (room.gender !== user.gender) fail(409, `Room ${room.number} is not open to ${user.name}.`);
  const silent = [user, ...others].find((p) => !p.profileCompletedAt);
  if (silent) fail(409, `${silent.name} has not answered the lifestyle questions yet, so dealbreakers cannot be checked.`);
  const clash = others.find((o) => !scoring.dealbreakerFree(toPerson(user), toPerson(o)));
  if (clash) fail(409, `${user.name} and ${clash.name} have a smoking or drinking dealbreaker.`);
}

/**
 * Give someone a bed, or move them. The write only goes through if the room still holds exactly the
 * people that were checked; if someone else got in first, everything is checked again.
 * `import` records where people already live, before they have answered anything.
 */
async function assignBed({ hostel, userId, roomId, method, byId }) {
  let startedIn;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const [user, room] = await Promise.all([loadUser(hostel, userId), loadRoom(hostel, roomId)]);
    if (attempt === 0) startedIn = user.roomId;
    if (!same(user.roomId, startedIn)) fail(409, `${user.name} was just moved by someone else. Refresh and try again.`);
    if (!['seeking_room', 'allocated'].includes(user.status)) fail(409, `${user.name} is not approved for a room.`);
    if (same(user.roomId, room._id)) fail(409, `${user.name} already lives in ${room.number}.`);
    if (room.status !== 'available') fail(409, `Room ${room.number} is under maintenance.`);
    if (room.occupants.length >= room.capacity) fail(409, `Room ${room.number} is full.`);
    if (method === 'import') { if (room.gender !== user.gender) fail(409, `Room ${room.number} is not open to ${user.name}.`); } else checkFit(user, room, room.occupants);

    const before = idsOf(room);
    const taken = await Room.updateOne(
      { _id: room._id, status: 'available', capacity: { $gt: before.length }, occupants: before },
      { $push: { occupants: user._id } },
    );
    if (!taken.modifiedCount) continue;
    const moved = await User.updateOne(
      { _id: user._id, roomId: user.roomId, status: user.status, updatedAt: user.updatedAt },
      { $set: { roomId: room._id, status: 'allocated', partnerId: null } },
    );
    if (!moved.modifiedCount) {
      await Room.updateOne({ _id: room._id }, { $pull: { occupants: user._id } });
      continue;
    }
    await releasePartner(user._id);
    if (user.roomId) await endStay(user._id, user.roomId);
    return { room, user, score: await settle({ hostel, user, room, others: room.occupants, method, byId }) };
  }
  return fail(409, 'This room keeps changing. Refresh and try again.');
}

const replaceIn = (roomId, out, into, extra = {}) => Room.updateOne({ _id: roomId, ...extra, occupants: out }, { $set: { 'occupants.$': into } });

/** Two people trade beds, so it works in a full hostel. Both new rooms are checked first. */
async function exchange({ hostel, userA, userB, byId }) {
  const [a, b] = await Promise.all([loadUser(hostel, userA), loadUser(hostel, userB)]);
  if (!a.roomId || !b.roomId || same(a.roomId, b.roomId)) fail(409, 'Choose two people who live in different rooms.');
  const [ra, rb] = await Promise.all([loadRoom(hostel, a.roomId), loadRoom(hostel, b.roomId)]);
  const withA = ra.occupants.filter((o) => !same(o._id, a._id));
  const withB = rb.occupants.filter((o) => !same(o._id, b._id));
  checkFit(b, ra, withA);
  checkFit(a, rb, withB);

  const swapIn = (room, out, into) => Room.updateOne(
    { _id: room._id, occupants: idsOf(room) },
    { $set: { occupants: idsOf(room).map((id) => (same(id, out._id) ? into._id : id)) } },
  );
  const changed = 'One of these rooms just changed. Refresh and try again.';
  if (!(await swapIn(ra, a, b)).modifiedCount) fail(409, changed);
  if (!(await swapIn(rb, b, a)).modifiedCount) {
    await replaceIn(ra._id, b._id, a._id);
    fail(409, changed);
  }
  const go = (u, to) => User.updateOne({ _id: u._id, roomId: u.roomId, updatedAt: u.updatedAt }, { $set: { roomId: to._id } });
  const [movedA, movedB] = [await go(a, rb), await go(b, ra)];
  if (!movedA.modifiedCount || !movedB.modifiedCount) {
    await replaceIn(ra._id, b._id, a._id);
    await replaceIn(rb._id, a._id, b._id);
    if (movedA.modifiedCount) await User.updateOne({ _id: a._id, roomId: rb._id }, { $set: { roomId: ra._id } });
    if (movedB.modifiedCount) await User.updateOne({ _id: b._id, roomId: ra._id }, { $set: { roomId: rb._id } });
    // Whoever left in the meantime must not be put back.
    for (const [u, r] of [[a, ra], [b, rb]]) {
      if (!await User.exists({ _id: u._id, roomId: r._id })) await Room.updateOne({ _id: r._id }, { $pull: { occupants: u._id } });
    }
    fail(409, changed);
  }
  await endStay(a._id, ra._id);
  await endStay(b._id, rb._id);
  await settle({ hostel, user: a, room: rb, others: withB, method: 'exchange', byId });
  await settle({ hostel, user: b, room: ra, others: withA, method: 'exchange', byId });
  return { a, b, roomA: rb.number, roomB: ra.number };
}

/** Everyone this person could trade beds with, best first by whoever would be worse off. */
function exchangeOptions(person, rooms, weights) {
  const mine = rooms.find((r) => r.occupants.some((o) => same(o._id, person._id)));
  if (!mine || !allAnswered(mine)) return [];
  const others = (room, id) => room.occupants.filter((o) => !same(o._id, id));
  const fit = (p, group) => {
    if (!group.every((o) => scoring.dealbreakerFree(toPerson(p), toPerson(o)))) return undefined;
    return group.length ? Math.min(...group.map((o) => scoring.comparePair(toPerson(p), toPerson(o), weights).score)) : null;
  };
  return rooms.filter((r) => !same(r._id, mine._id) && r.gender === mine.gender && r.status === 'available' && allAnswered(r))
    .flatMap((r) => r.occupants.map((q) => ({ id: q._id, name: q.name, room: r.number, forThem: fit(q, others(mine, person._id)), forMe: fit(person, others(r, q._id)) })))
    .filter((o) => o.forThem !== undefined && o.forMe !== undefined)
    .sort((x, y) => Math.min(y.forThem ?? 100, y.forMe ?? 100) - Math.min(x.forThem ?? 100, x.forMe ?? 100))
    .slice(0, 6);
}

/** Check someone out: frees the bed, closes whatever they had open and reports the money still between them and the hostel. */
async function vacate({ hostel, userId }) {
  const user = await loadUser(hostel, userId);
  const left = await User.updateOne(
    { _id: user._id, roomId: user.roomId, status: { $ne: 'inactive' } },
    { $set: { roomId: null, status: 'inactive', partnerId: null } },
  );
  if (!left.modifiedCount) fail(409, user.status === 'inactive' ? `${user.name} has already left.` : `${user.name} was just moved by someone else. Refresh and try again.`);
  await releasePartner(user._id);
  if (user.roomId) await endStay(user._id, user.roomId);
  await SwapRequest.updateMany({ userId: user._id, status: 'pending' }, { $set: { status: 'cancelled', note: 'Checked out' } });
  await Application.updateMany({ userId: user._id, active: true }, { $set: { active: false, status: 'closed' } });
  const bills = await Invoice.find({ userId: user._id, hostelId: hostel._id }).lean();
  const sum = (list) => list.reduce((n, i) => n + i.amount, 0);
  return {
    user, owes: sum(bills.filter((i) => ['due', 'submitted'].includes(i.status) && i.kind !== 'deposit')),
    deposit: sum(bills.filter((i) => i.status === 'paid' && i.kind === 'deposit')),
  };
}

/** After answers change: an agreement that no longer works ends, and a new roommate clash is reported. */
async function recheck(hostel, user) {
  let partnerLost = false;
  if (user.partnerId) {
    const partner = await User.findById(user.partnerId);
    if (partner && !scoring.dealbreakerFree(toPerson(user), toPerson(partner))) { await releasePartner(user._id); partnerLost = true; }
  }
  if (user.roomId) {
    const room = await Room.findById(user.roomId).populate('occupants');
    await logPairs(hostel, user, room.occupants.filter((o) => !same(o._id, user._id)));
  }
  return { partnerLost };
}

/** Record trouble between roommates (all of them, or the one named). The conflict model learns from this. */
async function recordConflict(userId, outcome, aboutId) {
  const pairs = aboutId
    ? [{ userA: userId, userB: aboutId }, { userA: aboutId, userB: userId }]
    : [{ userA: userId }, { userB: userId }];
  await FeedbackLog.updateMany({ current: true, $or: pairs }, { $set: { outcome } });
}

module.exports = { assignBed, exchange, exchangeOptions, vacate, recheck, recordConflict, releasePartner, weightsOf, pairOf, allAnswered };
