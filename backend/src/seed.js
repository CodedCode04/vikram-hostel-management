const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const {
  Hostel, User, Room, Application, Allocation, FeedbackLog, Ticket, SwapRequest, Invoice, Notice,
} = require('./models');
const scoring = require('./lib/scoring');
const { weightsOf, pairOf } = require('./lib/allocation');
const hostels = require('./data/hostels.json');
const notices = require('./data/notices.json');

const DEMO_PASSWORD = 'hostel-demo';
const NAMES = {
  male: ['Aarav', 'Vivek', 'Rohit', 'Aditya', 'Karan', 'Manish', 'Nikhil', 'Harsh', 'Deepak', 'Siddharth', 'Arjun', 'Pranav', 'Yash', 'Tarun', 'Ankit', 'Mohit', 'Rajat', 'Gaurav', 'Shubham', 'Imran', 'Kunal', 'Ravi', 'Sameer', 'Dev', 'Akash'],
  female: ['Ananya', 'Kavya', 'Pooja', 'Riya', 'Sneha', 'Neha', 'Isha', 'Divya', 'Shreya', 'Aditi', 'Megha', 'Nidhi', 'Simran', 'Fatima', 'Pallavi', 'Tanvi', 'Swati', 'Kritika', 'Jyoti', 'Mansi', 'Payal', 'Ritu', 'Bhavna', 'Zoya', 'Anjali'],
  last: ['Sharma', 'Verma', 'Patel', 'Yadav', 'Malviya', 'Joshi', 'Chouhan', 'Tiwari', 'Rathore', 'Khan', 'Solanki', 'Mishra', 'Gupta', 'Meena', 'Jain', 'Parmar', 'Dubey', 'Pandey', 'Kushwaha', 'Nagar'],
};
const COURSES = ['BSc Physics', 'BA Sanskrit', 'BCom', 'MSc Chemistry', 'BTech CSE', 'MBA', 'BPharm', 'MA History', 'BCA', 'LLB'];
// Types of people, not uniform noise, so matching and personas have something real to find.
const TYPES = [
  { sleep: [0, 0, 0.5], shift: [0, 0, 0.5], hours: [6, 9], clean: [3, 5], sports: ['running', 'yoga', 'cricket', 'badminton', 'kabaddi', 'gym'], n: [2, 4], noise: [0, 0, 0.5], bio: ['Up at 5.30 for a run, asleep by 10.', 'Morning cricket practice most days, so I need quiet after ten.', 'I like the window open and the lights off early.'] },
  { sleep: [1, 1, 0.5], shift: [0.5, 1, 1], hours: [10, 13], clean: [3, 5], sports: ['chess', 'reading', 'music'], n: [0, 2], noise: [0, 0, 0], bio: ['Preparing for GATE. I study quietly till 2 AM with a desk lamp.', 'UPSC aspirant. Long silent study hours at night, headphones always on.', 'I read late and keep to myself. Please no loud calls after 11.'] },
  { sleep: [1, 1, 0.5], shift: [0.5, 0.5, 1], hours: [4, 7], clean: [1, 3], sports: ['gaming', 'music', 'movies', 'football'], n: [2, 4], noise: [1, 1, 0.5], bio: ['Gaming with friends on Discord most nights.', 'Friends drop by a lot and there is usually music on.', 'Late dinners, movies, and I am not fussy about mess.'] },
  { sleep: [0.5, 0.5, 0], shift: [0, 0.5, 0], hours: [6, 9], clean: [3, 5], sports: ['cooking', 'art', 'movies', 'table tennis', 'volleyball'], n: [1, 3], noise: [0.5, 0.5, 0, 1], bio: ['Easygoing. I like a clean room and a shared chai in the evening.', 'Classes in the day, home by six, happy to split chores.', ''] },
];

/** Small seeded generator: the same demo hostel every time. */
function random(seed) {
  let a = seed;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  const pick = (list) => list[int(0, list.length - 1)];
  return { next, int, pick, sample: (list, n) => [...list].map((x) => [next(), x]).sort((x, y) => x[0] - y[0]).slice(0, n).map((x) => x[1]) };
}

function buildRooms(hostel, beds) {
  const rooms = [];
  let left = beds;
  let i = 0;
  while (left > 0) {
    const capacity = Math.min(left, i % 10 === 0 ? 1 : i % 5 < 3 ? 2 : 3);
    const floor = Math.floor(i / 24);
    rooms.push({
      _id: new mongoose.Types.ObjectId(), hostelId: hostel._id, floor, number: `${floor}${String((i % 24) + 1).padStart(2, '0')}`,
      capacity, gender: hostel.type === 'girls' ? 'female' : 'male', occupants: [], status: 'available',
    });
    left -= capacity;
    i += 1;
  }
  return rooms;
}

function buildPerson(r, hostel, passwordHash, index) {
  const gender = hostel.type === 'girls' ? 'female' : 'male';
  const t = r.pick(TYPES);
  const smokes = r.next() < 0.1;
  const drinks = r.next() < 0.12;
  return {
    _id: new mongoose.Types.ObjectId(), demo: true, passwordHash, role: 'resident', gender, hostelId: hostel._id,
    name: `${r.pick(NAMES[gender])} ${r.pick(NAMES.last)}`, email: `${hostel.slug}.${index}@demo.hostel`, course: r.pick(COURSES),
    phone: `+91 90000 ${String(10000 + index).slice(-5)}`,
    status: 'seeking_room', roomType: 0,
    hardConstraints: { smokes, acceptsSmoker: smokes || r.next() < 0.35, drinks, acceptsDrinker: drinks || r.next() < 0.45 },
    softProfile: {
      sleepScore: r.pick(t.sleep), shiftScore: r.pick(t.shift), workHoursNorm: (r.int(...t.hours) - 4) / 10,
      cleanlinessNorm: (r.int(...t.clean) - 1) / 4, noiseScore: r.pick(t.noise), sports: r.sample(t.sports, r.int(...t.n)), bio: r.pick(t.bio),
    },
    profileCompletedAt: new Date(),
  };
}

/** Hostels and rooms only, with no made-up people. Safe for production. */
async function seedCatalogue() {
  const docs = [];
  for (const { beds, ...h } of hostels) {
    const hostel = await Hostel.create(h);
    const rooms = buildRooms(hostel, beds);
    await Room.insertMany(rooms);
    docs.push({ hostel, rooms });
  }
  return docs;
}

async function seedDemo(password) {
  const passwordHash = await bcrypt.hash(password, 10);
  const r = random(2026);
  const catalogue = await seedCatalogue();
  await Notice.insertMany(notices.map(({ date, ...n }) => ({ ...n, createdAt: new Date(date), updatedAt: new Date(date) })), { timestamps: false });
  await User.create({ name: 'Demo Chief Warden', email: 'admin@demo.hostel', passwordHash, role: 'super_admin', status: 'inactive', demo: true });

  for (const { hostel, rooms } of catalogue) {
    await User.create({ name: `Demo Warden, ${hostel.name.split(' ')[0]}`, email: `warden.${hostel.slug}@demo.hostel`, passwordHash, role: 'warden', hostelId: hostel._id, status: 'inactive', demo: true });
    if (hostel.status !== 'active') continue;
    const weights = weightsOf(hostel);
    const beds = rooms.reduce((n, x) => n + x.capacity, 0);
    const people = Array.from({ length: Math.round(beds * 0.92) }, (_, i) => buildPerson(r, hostel, passwordHash, i + 1));
    const residents = people.slice(0, Math.round(beds * 0.7)); // the rest are this session's intake

    // Existing residents were placed first come, first served, as a hostel without this system would.
    const allocations = []; const logs = []; const invoices = [];
    for (const p of residents) {
      const room = rooms.find((x) => x.occupants.length < x.capacity && x.occupants.every((o) => scoring.dealbreakerFree(p, o)));
      if (!room) continue;
      const pairs = room.occupants.map((o) => ({ o, ...scoring.comparePair(p, o, weights) }));
      room.occupants.push(p);
      Object.assign(p, { status: 'allocated', roomId: room._id });
      allocations.push({ hostelId: hostel._id, userId: p._id, roomId: room._id, roomNumber: room.number, method: 'seed', score: pairs.length ? Math.min(...pairs.map((x) => x.score)) : null });
      for (const x of pairs) {
        const [userA, userB] = pairOf(p._id, x.o._id);
        logs.push({ hostelId: hostel._id, userA, userB, initialPredictedScore: x.score, featureDeltas: x.distances, demo: true });
      }
      const paid = r.next() < 0.82;
      const status = paid ? 'paid' : r.next() < 0.3 ? 'submitted' : 'due';
      invoices.push({ hostelId: hostel._id, userId: p._id, title: 'Mess fee, this month', amount: hostel.mess.monthlyFee, dueOn: new Date(Date.now() + 9 * 864e5), status, ...(paid && { paidAt: new Date() }), paymentRef: status !== 'due' ? `DEMO${r.int(1e8, 9e8)}` : undefined });
    }

    // Simulated past pairs, so the conflict model has something to learn from. Marked demo everywhere.
    for (let i = 0; i < beds; i += 1) {
      const [a, b] = r.sample(people, 2);
      const { distances: d, score } = scoring.comparePair(a, b, weights);
      const z = -3.6 + 3.2 * d.cleanliness + 2.4 * d.sleep + 1.2 * d.noise + 0.5 * d.workShift + 0.3 * d.workHours;
      const bad = r.next() < 1 / (1 + Math.exp(-z));
      const [userA, userB] = pairOf(a._id, b._id);
      logs.push({
        hostelId: hostel._id, userA, userB, initialPredictedScore: score, featureDeltas: d, demo: true, current: false,
        startedAt: new Date(Date.now() - 300 * 864e5), endedAt: new Date(Date.now() - 60 * 864e5),
        outcome: bad ? r.pick(['swap_requested', 'complaint_logged']) : 'active', ratingA: bad ? r.int(1, 3) : r.int(3, 5),
      });
    }

    const housed = people.filter((p) => p.roomId);
    const [t1, t2, t3, s1] = r.sample(housed.slice(1), 4);
    const number = (p) => rooms.find((x) => x._id === p.roomId).number;
    const hid = { hostelId: hostel._id };
    await Promise.all([
      User.insertMany(people),
      Room.bulkWrite(rooms.map((x) => ({ updateOne: { filter: { _id: x._id }, update: { $set: { occupants: x.occupants.map((o) => o._id) } } } }))),
      Allocation.insertMany(allocations), FeedbackLog.insertMany(logs), Invoice.insertMany(invoices),
      Ticket.insertMany([
        { ...hid, userId: t1._id, roomNumber: number(t1), category: 'maintenance', subject: 'Ceiling fan makes a grinding noise', body: 'It started two nights ago and gets worse at full speed.' },
        { ...hid, userId: t2._id, roomNumber: number(t2), category: 'internet', subject: 'Wi-Fi drops every evening', body: 'The connection goes from about 8 PM till 10 PM on this corridor.', status: 'in_progress', reply: 'The network team is replacing the access point this week.' },
        { ...hid, userId: t3._id, roomNumber: number(t3), category: 'mess', subject: 'Dinner runs out by 8.30', body: 'Those of us with evening labs reach the mess after the rotis are finished.' },
      ]),
      SwapRequest.create({ ...hid, userId: s1._id, fromRoomId: s1.roomId, fromRoom: number(s1), reason: 'roommate', details: 'We keep very different hours and neither of us is sleeping properly.' }),
    ]);
    const applicants = Array.from({ length: 3 }, (_, i) => {
      const p = buildPerson(r, hostel, passwordHash, people.length + i + 1);
      return { ...p, hostelId: null, status: 'applicant', softProfile: undefined, hardConstraints: undefined, profileCompletedAt: undefined };
    });
    await User.insertMany(applicants);
    await Application.insertMany(applicants.map((p) => ({
      ...hid, userId: p._id, roomType: r.pick([0, 2, 3]), category: hostel.reservedFor || r.pick(['General', 'OBC', 'SC/ST']),
      distanceKm: r.int(30, 400),
    })));
  }

  // Two easy-to-remember student logins: one looking for a room, one already living in one.
  const home = catalogue[0].hostel._id;
  const seeker = await User.findOne({ hostelId: home, status: 'seeking_room' }).sort('_id');
  const shared = await Room.findOne({ hostelId: home, 'occupants.1': { $exists: true } }).sort('number');
  const resident = { _id: shared.occupants[0] };
  await User.updateOne({ _id: seeker._id }, { $set: { email: 'student@demo.hostel' } });
  await User.updateOne({ _id: resident._id }, { $set: { email: 'resident@demo.hostel' } });
}

/** Local development only. A marker stays while the data is being made, so an interrupted start is redone, not kept half finished. */
async function seedIfEmpty() {
  const marker = mongoose.connection.collection('seeding');
  if (await marker.countDocuments()) await mongoose.connection.dropDatabase();
  else if (await Hostel.estimatedDocumentCount()) return;
  await marker.insertOne({ startedAt: new Date() });
  await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes())); // dropping the database dropped these too
  console.log('Empty database: creating the demo hostels...');
  await seedDemo(DEMO_PASSWORD);
  await marker.drop();
  console.log(`Demo logins (password "${DEMO_PASSWORD}"): student@demo.hostel, resident@demo.hostel, warden.sandipini@demo.hostel, admin@demo.hostel`);
}

module.exports = { seedCatalogue, seedDemo, seedIfEmpty, DEMO_PASSWORD };
