const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const { trainingRows } = require('../src/lib/outcomes');

test.before(h.setup);
test.after(h.teardown);

const smoker = { hard: { smokes: true, acceptsSmoker: true } };
const answers = { smokes: false, acceptsSmoker: false, drinks: false, acceptsDrinker: false, sleep: 0.5, shift: 0.5, noise: 0, hours: 9, cleanliness: 3, sports: [], bio: '', roomType: 0 };
const assign = (warden, user, room) => warden.post('/api/warden/assign').send({ userId: String(user._id), roomId: String(room._id) });

test('a smoker and a no-smokers student sent to one empty room at once never both get in', async () => {
  const hostel = await h.makeHostel();
  const warden = await h.makeWarden(hostel);
  for (let i = 0; i < 15; i += 1) {
    const room = await h.makeRoom(hostel);
    const [a, b] = [await h.makeResident(hostel, smoker), await h.makeResident(hostel)];
    const codes = (await Promise.all([assign(warden, a, room), assign(warden, b, room)])).map((r) => r.status);
    assert.deepEqual(codes.sort(), [200, 409]);
    assert.equal((await h.models.Room.findById(room._id)).occupants.length, 1);
  }
});

test('two compatible people arriving at once both get in and get a feedback row', async () => {
  const hostel = await h.makeHostel();
  const warden = await h.makeWarden(hostel);
  const room = await h.makeRoom(hostel);
  const people = [await h.makeResident(hostel), await h.makeResident(hostel)];
  const codes = (await Promise.all(people.map((p) => assign(warden, p, room)))).map((r) => r.status);
  assert.deepEqual(codes, [200, 200]);
  assert.equal(await h.models.FeedbackLog.countDocuments({ hostelId: hostel._id, current: true }), 1);
});

test('dealbreaker answers lock on approval, so matches cannot be probed', async () => {
  const hostel = await h.makeHostel();
  const [me, mate] = [await h.makeResident(hostel), await h.makeResident(hostel)];
  const [student, warden] = [await h.login(me), await h.makeWarden(hostel)];
  const save = (extra) => student.put('/api/resident/profile').send({ ...answers, ...extra });
  assert.equal((await save({ acceptsSmoker: true })).status, 409);
  assert.equal((await save({ sleep: 1 })).status, 200, 'everything else can still change');
  assert.equal('distances' in (await student.get('/api/resident/matches')).body.matches[0], false);

  // A warden allows one correction. It makes a real clash, which has to show up.
  await h.house(await h.makeRoom(hostel), me, mate);
  assert.equal((await warden.post(`/api/warden/residents/${me._id}/reopen-dealbreakers`)).status, 200);
  assert.equal((await save({ smokes: true, acceptsSmoker: true })).status, 200);
  assert.equal((await save({ smokes: false })).status, 409, 'one correction only');
  const [watched] = (await warden.get('/api/warden/overview')).body.watch;
  assert.equal(watched.clash, true);
});

test('an agreement ends when answers clash or one of the two gets a room', async () => {
  const hostel = await h.makeHostel();
  const warden = await h.makeWarden(hostel);
  const pair = async () => {
    const two = [await h.makeResident(hostel), await h.makeResident(hostel)];
    const [A, B] = await Promise.all(two.map(h.login));
    await A.post('/api/resident/requests').send({ userId: String(two[1]._id) });
    const [r] = (await B.get('/api/resident/matches')).body.requests;
    assert.equal((await B.patch(`/api/resident/requests/${r.id}`).send({ action: 'accept' })).status, 200);
    return { two, A, B };
  };
  const one = await pair();
  await warden.post(`/api/warden/residents/${one.two[0]._id}/reopen-dealbreakers`);
  assert.equal((await one.A.put('/api/resident/profile').send({ ...answers, smokes: true, acceptsSmoker: true })).body.partnerLost, true);
  assert.deepEqual((await one.B.get('/api/resident/matches')).body.requests, []);

  const other = await pair();
  assert.equal((await assign(warden, other.two[0], await h.makeRoom(hostel))).status, 200);
  const view = (await other.B.get('/api/resident/matches')).body;
  assert.deepEqual([view.partnerId, view.requests], [null, []]);
});

test('two people can trade beds in a full hostel, dealbreakers included', async () => {
  const hostel = await h.makeHostel();
  const warden = await h.makeWarden(hostel);
  const [a, b, c, d, s] = [await h.makeResident(hostel), await h.makeResident(hostel), await h.makeResident(hostel), await h.makeResident(hostel), await h.makeResident(hostel, smoker)];
  const [r1, r2, r3] = [await h.makeRoom(hostel), await h.makeRoom(hostel), await h.makeRoom(hostel, { capacity: 1 })];
  await h.house(r1, a, b); await h.house(r2, c, d); await h.house(r3, s);
  const trade = (x, y) => warden.post('/api/warden/exchange').send({ userA: String(x._id), userB: String(y._id) });

  const options = (await warden.get(`/api/warden/residents/${a._id}`)).body.exchanges;
  assert.deepEqual(options.map((o) => o.id).sort(), [c, d].map((x) => String(x._id)).sort(), 'the smoker would clash with b');
  assert.equal((await trade(a, s)).status, 409);
  assert.equal((await trade(a, c)).status, 200);
  const inside = async (r) => (await h.models.Room.findById(r._id)).occupants.map(String).sort();
  assert.deepEqual(await inside(r1), [b, c].map((x) => String(x._id)).sort());
  assert.deepEqual(await inside(r2), [a, d].map((x) => String(x._id)).sort());
  assert.equal(await h.models.FeedbackLog.countDocuments({ hostelId: hostel._id, current: true }), 2);

  // Everyone trading at once still leaves each person in exactly one room, the one their record names.
  await Promise.all([trade(a, b), trade(a, c), trade(d, b), trade(d, c)]);
  for (const p of [a, b, c, d]) {
    const rooms = await h.models.Room.find({ occupants: p._id });
    assert.equal(rooms.length, 1);
    assert.equal(String((await h.models.User.findById(p._id)).roomId), String(rooms[0]._id));
  }
});

test('current residents can be brought in, and nobody is matched with unknown answers', async () => {
  const hostel = await h.makeHostel();
  const warden = await h.makeWarden(hostel);
  const room = await h.makeRoom(hostel, { number: '101' });
  const { results } = (await warden.post('/api/warden/residents/import').send({ rows: [
    { name: 'Asha', email: 'asha@test.in', room: '101' }, { name: 'Bad', email: 'nope' }, { name: 'Lost', email: 'lost@test.in', room: '999' },
  ] })).body;
  assert.equal(results[0].room, '101');
  assert.ok(results[1].error && results[2].error);
  assert.equal(await h.models.User.exists({ email: 'lost@test.in' }), null);
  assert.equal((await assign(warden, await h.makeResident(hostel), room)).status, 409, 'her dealbreakers are unknown');

  const agent = h.request.agent(h.app);
  const session = await agent.post('/api/auth/login').send({ email: 'asha@test.in', password: results[0].password });
  assert.equal(session.body.user.mustChangePassword, true);
  assert.equal((await agent.get('/api/resident')).status, 403);
  await agent.post('/api/auth/password').send({ current: results[0].password, next: 'my-own-password' });
  assert.equal((await agent.put('/api/resident/profile').send(answers)).status, 200);
  assert.equal((await assign(warden, await h.makeResident(hostel), room)).status, 200);
});

test('a bed promised to an approved student is not offered again', async () => {
  const hostel = await h.makeHostel();
  await h.makeRoom(hostel, { capacity: 1 });
  await h.makeResident(hostel);
  const { results } = (await h.request(h.app).post('/api/public/eligibility').send({ gender: 'male', category: 'General', distanceKm: 50 })).body;
  assert.deepEqual(results.find((r) => r.slug === hostel.slug).problems, ['No beds left']);
});

test('only lasting peace and real trouble count as evidence', () => {
  const ago = (days) => new Date(Date.now() - days * 864e5);
  const rows = trainingRows([
    { outcome: 'active', startedAt: ago(1), ratingA: 5 }, // too early to say
    { outcome: 'active', startedAt: ago(90) }, // quiet and unrated, still counts
    { outcome: 'active', startedAt: ago(200), endedAt: ago(190) }, // left after ten days
    { outcome: 'active', startedAt: ago(3), ratingB: 1 },
    { outcome: 'swap_requested', startedAt: ago(3) },
  ]);
  assert.deepEqual(rows.map((r) => r.conflict), [false, true, true]);
});
