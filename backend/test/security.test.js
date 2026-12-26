const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

test.before(h.setup);
test.after(h.teardown);

test('registration cannot create an admin', async () => {
  const res = await h.request(h.app).post('/api/auth/register')
    .send({ name: 'Mallory', email: 'm@test.in', password: 'long-enough', gender: 'male', role: 'super_admin' });
  assert.equal(res.status, 201);
  assert.equal(res.body.user.role, 'resident');
  assert.match(res.headers['set-cookie'][0], /HttpOnly/);
  const again = await h.request(h.app).post('/api/auth/register').send({ name: 'X', email: 'M@test.in', password: 'long-enough', gender: 'male' });
  assert.equal(again.status, 409);
});

test('wrong passwords and injected operators are refused', async () => {
  const u = await h.makeUser();
  assert.equal((await h.request(h.app).post('/api/auth/login').send({ email: u.email, password: 'nope' })).status, 401);
  assert.equal((await h.request(h.app).post('/api/auth/login').send({ email: { $gt: '' }, password: { $gt: '' } })).status, 400);
});

test('changing the password signs out other devices', async () => {
  const u = await h.makeUser();
  const [phone, laptop] = [await h.login(u), await h.login(u)];
  assert.equal((await laptop.post('/api/auth/password').send({ current: 'correct-horse', next: 'a-better-one' })).status, 200);
  assert.equal((await phone.get('/api/auth/me')).body.user, null);
  assert.ok((await laptop.get('/api/auth/me')).body.user);
});

test('roles are enforced', async () => {
  const hostel = await h.makeHostel();
  const resident = await h.login(await h.makeResident(hostel));
  const warden = await h.login(await h.makeUser({ role: 'warden', hostelId: hostel._id }));
  assert.equal((await resident.get('/api/warden/rooms')).status, 403);
  assert.equal((await warden.get('/api/admin/hostels')).status, 403);
  assert.equal((await h.request(h.app).get('/api/warden/rooms')).status, 401);
});

test('a warden can never reach another hostel, even by naming it', async () => {
  const [mine, theirs] = [await h.makeHostel(), await h.makeHostel()];
  const warden = await h.login(await h.makeUser({ role: 'warden', hostelId: mine._id }));
  const [stranger, room, myResident] = [await h.makeResident(theirs), await h.makeRoom(theirs), await h.makeResident(mine)];
  await h.makeRoom(mine, { number: 'MINE' });
  const q = `?hostelId=${theirs._id}`;

  const rooms = (await warden.get(`/api/warden/rooms${q}`)).body.rooms;
  assert.deepEqual(rooms.map((r) => r.number), ['MINE']);
  assert.equal((await warden.get(`/api/warden/residents/${stranger._id}${q}`)).status, 404);
  assert.equal((await warden.patch(`/api/warden/rooms/${room._id}${q}`).send({ status: 'maintenance' })).status, 404);
  assert.equal((await warden.post(`/api/warden/residents/${stranger._id}/vacate`)).status, 404);
  assert.equal((await warden.post('/api/warden/assign').send({ userId: String(myResident._id), roomId: String(room._id) })).status, 404);
  assert.equal((await warden.post('/api/warden/assign').send({ userId: String(stranger._id), roomId: String(room._id) })).status, 404);
  const swap = await h.models.SwapRequest.create({ hostelId: theirs._id, userId: stranger._id, reason: 'room' });
  assert.equal((await warden.patch(`/api/warden/swaps/${swap._id}`).send({ approve: false })).status, 404);
  const file = await h.models.Upload.create({ hostelId: theirs._id, ownerId: stranger._id, mime: 'image/png', data: Buffer.from('x') });
  assert.equal((await warden.get(`/api/warden/uploads/${file._id}`)).status, 404);
});

test('writes from another website are refused', async () => {
  const agent = await h.login(await h.makeUser());
  const res = await agent.post('/api/auth/logout').set('Origin', 'https://evil.example').send({});
  assert.equal(res.status, 403);
});

test('a whole campus on one address can sign in; guessing one account cannot go on', async () => {
  process.env.TEST_RATE_LIMIT = '1';
  try {
    const people = await Promise.all(Array.from({ length: 25 }, () => h.makeUser()));
    const enter = (email, password) => h.request(h.app).post('/api/auth/login').send({ email, password });
    for (const p of people) assert.equal((await enter(p.email, 'correct-horse')).status, 200);
    const target = people[0];
    const codes = [];
    for (let i = 0; i < 12; i += 1) codes.push((await enter(target.email, `guess-${i}`)).status);
    assert.deepEqual(codes.slice(-2), [429, 429]);
    assert.equal((await enter(people[1].email, 'correct-horse')).status, 200, 'their neighbours are unaffected');
  } finally { delete process.env.TEST_RATE_LIMIT; }
});

test('a forgotten password is replaced at the office, by the right office', async () => {
  const [mine, theirs] = [await h.makeHostel(), await h.makeHostel()];
  const student = await h.makeResident(mine);
  const old = await h.login(student);
  assert.equal((await (await h.makeWarden(theirs)).post(`/api/warden/residents/${student._id}/reset-password`)).status, 404);
  const { password } = (await (await h.makeWarden(mine)).post(`/api/warden/residents/${student._id}/reset-password`)).body;
  assert.equal((await old.get('/api/auth/me')).body.user, null);
  assert.equal((await h.request(h.app).post('/api/auth/login').send({ email: student.email, password })).body.user.mustChangePassword, true);

  const chief = await h.login(await h.makeUser({ role: 'super_admin' }));
  const otherChief = await h.makeUser({ role: 'super_admin' });
  assert.equal((await chief.post('/api/admin/accounts/reset').send({ email: student.email })).status, 200);
  assert.equal((await chief.post('/api/admin/accounts/reset').send({ email: otherChief.email })).status, 404);
});

test('hostel details can be edited, and unknown fields are refused rather than ignored', async () => {
  const hostel = await h.makeHostel();
  const chief = await h.login(await h.makeUser({ role: 'super_admin' }));
  const patch = (body) => chief.patch(`/api/admin/hostels/${hostel._id}`).send(body);
  assert.equal((await patch({ annualFee: 12000, wardenPhone: '0734 1', facilities: ['Library'] })).status, 200);
  const saved = await h.models.Hostel.findById(hostel._id);
  assert.deepEqual([saved.fees.annual, saved.fees.deposit, saved.warden.phone, saved.facilities[0]], [12000, 5000, '0734 1', 'Library']);
  assert.equal((await patch({ fees: { annual: 1 } })).status, 400);

  const { password } = (await chief.post(`/api/admin/hostels/${hostel._id}/wardens`).send({ name: 'New', email: 'new.warden@test.in' })).body;
  assert.ok(password);
  const warden = await h.models.User.findOne({ email: 'new.warden@test.in' });
  assert.equal((await chief.delete(`/api/admin/wardens/${warden._id}`)).status, 200);
  assert.equal((await chief.delete(`/api/admin/wardens/${hostel._id}`)).status, 404);
});

test('empty rooms can be renamed or removed, occupied ones cannot be removed', async () => {
  const hostel = await h.makeHostel();
  const warden = await h.makeWarden(hostel);
  const [a, b] = [await h.makeRoom(hostel), await h.makeRoom(hostel)];
  await h.house(a, await h.makeResident(hostel));
  assert.equal((await warden.patch(`/api/warden/rooms/${b._id}`).send({ number: a.number })).status, 409);
  assert.equal((await warden.patch(`/api/warden/rooms/${b._id}`).send({ number: 'B-1', floor: 2, capacity: 3 })).status, 200);
  assert.equal((await warden.delete(`/api/warden/rooms/${a._id}`)).status, 409);
  assert.equal((await warden.delete(`/api/warden/rooms/${b._id}`)).status, 200);
});
