const { Room, User } = require('../models');

/** Beds, free beds, beds promised to approved students, and free beds by room size, for one hostel or all of them. */
async function occupancy(match = {}) {
  const waiting = User.aggregate([
    { $match: { ...match, role: 'resident', status: 'seeking_room' } }, { $group: { _id: '$hostelId', n: { $sum: 1 } } },
  ]);
  const rows = await Room.aggregate([
    { $match: match },
    { $project: { hostelId: 1, capacity: 1, open: { $eq: ['$status', 'available'] }, taken: { $size: '$occupants' } } },
    { $group: {
      _id: { hostelId: '$hostelId', capacity: '$capacity' },
      rooms: { $sum: 1 }, beds: { $sum: '$capacity' }, taken: { $sum: '$taken' },
      free: { $sum: { $cond: ['$open', { $subtract: ['$capacity', '$taken'] }, 0] } },
    } },
    { $sort: { '_id.capacity': 1 } },
  ]);
  const out = {};
  for (const r of rows) {
    const h = (out[r._id.hostelId] ||= { rooms: 0, beds: 0, taken: 0, free: 0, promised: 0, types: [] });
    h.rooms += r.rooms; h.beds += r.beds; h.taken += r.taken; h.free += r.free;
    h.types.push({ capacity: r._id.capacity, rooms: r.rooms, beds: r.beds, free: r.free });
  }
  for (const { _id, n } of await waiting) if (out[_id]) out[_id].promised = n;
  // `free` is empty beds; `open` is what a new applicant could still get.
  for (const h of Object.values(out)) h.open = Math.max(0, h.free - h.promised);
  return out;
}
const none = { rooms: 0, beds: 0, taken: 0, free: 0, promised: 0, open: 0, types: [] };

module.exports = { occupancy, none };
