const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

test.before(h.setup);
test.after(h.teardown);

const PNG = `data:image/png;base64,${Buffer.from('89504e470d0a1a0a00', 'hex').toString('base64')}`;
const apply = (hostel, extra) => ({ hostelId: String(hostel._id), roomType: 2, category: 'General', distanceKm: 80, idProof: PNG, addressProof: PNG, ...extra });
const profile = { smokes: false, acceptsSmoker: false, drinks: false, acceptsDrinker: true, sleep: 1, shift: 0.5, noise: 0, hours: 10, cleanliness: 4, sports: ['chess'], bio: 'Quiet nights', roomType: 2 };

test('from application to room to rating', async () => {
  const hostel = await h.makeHostel();
  const user = await h.makeUser();
  const student = await h.login(user);
  const warden = await h.login(await h.makeUser({ role: 'warden', hostelId: hostel._id }));
  const mate = await h.makeResident(hostel, { soft: { sleepScore: 1 }, hard: { acceptsDrinker: true } });
  const room = await h.makeRoom(hostel);
  await h.house(room, mate);

  assert.equal((await student.post('/api/resident/application').send(apply(hostel, { distanceKm: 5 }))).status, 409);
  assert.equal((await student.post('/api/resident/application').send(apply(hostel, { addressProof: undefined }))).status, 400);
  assert.equal((await student.post('/api/resident/application').send(apply(hostel, { idProof: 'data:image/png;base64,PHNjcmlwdD4=' }))).status, 400);
  assert.equal((await student.post('/api/resident/application').send(apply(hostel))).status, 201);
  assert.equal((await student.post('/api/resident/application').send(apply(hostel))).status, 409);

  const [app] = (await warden.get('/api/warden/applications')).body.applications;
  assert.equal((await warden.get(`/api/warden/uploads/${app.idProofId}`)).headers['content-type'], 'image/png');
  assert.equal((await warden.patch(`/api/warden/applications/${app.id}`).send({ approve: true })).status, 200);
  assert.equal((await warden.patch(`/api/warden/applications/${app.id}`).send({ approve: true })).status, 409);

  assert.equal(await h.models.Upload.countDocuments({ ownerId: user._id }), 0, 'identity papers are deleted once decided');

  assert.equal((await student.get('/api/resident/matches')).body.needsProfile, true);
  assert.equal((await student.put('/api/resident/profile').send(profile)).status, 200);
  const matches = (await student.get('/api/resident/matches')).body;
  assert.equal(matches.engine, 'built-in');
  assert.equal(matches.rooms[0].number, room.number);

  const detail = (await warden.get(`/api/warden/residents/${user._id}`)).body;
  assert.equal(detail.shared[0].id, String(room._id));
  assert.equal((await warden.post('/api/warden/assign').send({ userId: String(user._id), roomId: String(room._id) })).status, 200);

  const home = (await student.get('/api/resident')).body;
  assert.equal(home.room.mates[0].name, mate.name);
  assert.deepEqual(home.invoices.map((i) => i.status).sort(), ['due', 'due']);
  assert.equal((await student.post('/api/resident/ratings').send({ userId: String(mate._id), rating: 5 })).status, 200);
  let log = await h.models.FeedbackLog.findOne({ hostelId: hostel._id });
  assert.equal(log.outcome, 'active', 'a good first day is not evidence yet');
  assert.equal(log.ratingA ?? log.ratingB, 5);

  // A later request to move because of the roommate outweighs the good rating.
  const next = await h.makeRoom(hostel);
  assert.equal((await student.post('/api/resident/swaps').send({ reason: 'roommate', details: 'Noise', aboutId: String(mate._id) })).status, 201);
  const [swap] = (await warden.get('/api/warden/requests')).body.swaps;
  assert.equal((await warden.patch(`/api/warden/swaps/${swap.id}`).send({ approve: true, roomId: String(next._id) })).status, 200);
  log = await h.models.FeedbackLog.findOne({ hostelId: hostel._id });
  assert.equal(log.outcome, 'swap_requested');
  assert.equal(log.current, false);
  assert.deepEqual((await h.models.Room.findById(room._id)).occupants.map(String), [String(mate._id)]);
  assert.equal(await h.models.Allocation.countDocuments({ userId: user._id, to: null }), 1);
});

test('ten people racing for two beds: exactly two get in', async () => {
  const hostel = await h.makeHostel();
  const warden = await h.login(await h.makeUser({ role: 'warden', hostelId: hostel._id }));
  const room = await h.makeRoom(hostel);
  const people = await Promise.all(Array.from({ length: 10 }, () => h.makeResident(hostel)));
  const codes = await Promise.all(people.map(async (p) => (await warden.post('/api/warden/assign').send({ userId: String(p._id), roomId: String(room._id) })).status));
  assert.equal(codes.filter((c) => c === 200).length, 2);
  assert.equal((await h.models.Room.findById(room._id)).occupants.length, 2);
  assert.equal(await h.models.User.countDocuments({ hostelId: hostel._id, status: 'allocated' }), 2);
});

test('one person sent to many rooms at once ends up in one', async () => {
  const hostel = await h.makeHostel();
  const warden = await h.login(await h.makeUser({ role: 'warden', hostelId: hostel._id }));
  const rooms = await Promise.all(Array.from({ length: 6 }, () => h.makeRoom(hostel)));
  const p = await h.makeResident(hostel);
  await Promise.all(rooms.map((r) => warden.post('/api/warden/assign').send({ userId: String(p._id), roomId: String(r._id) })));
  const holding = await h.models.Room.find({ occupants: p._id });
  assert.equal(holding.length, 1);
  assert.equal(String((await h.models.User.findById(p._id)).roomId), String(holding[0]._id));
});

test('dealbreakers hold in matches, requests and manual moves', async () => {
  const hostel = await h.makeHostel();
  const warden = await h.login(await h.makeUser({ role: 'warden', hostelId: hostel._id }));
  const smoker = await h.makeResident(hostel, { hard: { smokes: true, acceptsSmoker: true } });
  const strict = await h.makeResident(hostel);
  const relaxed = await h.makeResident(hostel, { hard: { acceptsSmoker: true } });
  const agent = await h.login(strict);
  assert.deepEqual((await agent.get('/api/resident/matches')).body.matches.map((m) => m.id), [String(relaxed._id)]);
  assert.equal((await agent.post('/api/resident/requests').send({ userId: String(smoker._id) })).status, 409);
  const room = await h.makeRoom(hostel, { occupants: [smoker._id] });
  assert.equal((await warden.post('/api/warden/assign').send({ userId: String(strict._id), roomId: String(room._id) })).status, 409);
});

test('a roommate request makes a pair, and only one', async () => {
  const hostel = await h.makeHostel();
  const [a, b, c] = await Promise.all([1, 2, 3].map(() => h.makeResident(hostel)));
  const [A, B, C] = await Promise.all([a, b, c].map(h.login));
  await A.post('/api/resident/requests').send({ userId: String(b._id) });
  await C.post('/api/resident/requests').send({ userId: String(b._id) });
  const waiting = (await B.get('/api/resident/matches')).body.requests;
  const answers = await Promise.all(waiting.map((r) => B.patch(`/api/resident/requests/${r.id}`).send({ action: 'accept' })));
  assert.deepEqual(answers.map((r) => r.status).sort(), [200, 409]);
  const paired = await h.models.User.find({ hostelId: hostel._id, partnerId: { $ne: null } });
  assert.equal(paired.length, 2);
  assert.equal(String(paired[0].partnerId), String(paired[1]._id));
});

test('allocation says so when the AI service is down, and the plan gate works', async () => {
  const hostel = await h.makeHostel({ plan: 'basic' });
  const warden = await h.login(await h.makeUser({ role: 'warden', hostelId: hostel._id }));
  await h.makeResident(hostel);
  await h.makeRoom(hostel);
  assert.equal((await warden.post('/api/warden/allocate/preview')).status, 403);
  await h.models.Hostel.updateOne({ _id: hostel._id }, { plan: 'pro' });
  assert.equal((await warden.post('/api/warden/allocate/preview')).status, 503);
});

test('eligibility explains itself', async () => {
  await h.makeHostel({ slug: 'reserved', reservedFor: 'SC/ST' });
  const { results } = (await h.request(h.app).post('/api/public/eligibility').send({ gender: 'male', category: 'General', distanceKm: 50 })).body;
  assert.deepEqual(results.find((r) => r.slug === 'reserved').problems, ['Reserved for SC/ST students', 'No beds left']);
});
