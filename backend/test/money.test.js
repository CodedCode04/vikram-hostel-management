const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

test.before(h.setup);
test.after(h.teardown);

const bill = { title: 'Mess fee, January', amount: 2400, dueOn: '2027-01-10' };
async function scene(people = 1, extra) {
  const hostel = await h.makeHostel(extra);
  const residents = await Promise.all(Array.from({ length: people }, () => h.makeResident(hostel, { status: 'allocated' })));
  return { hostel, residents, warden: await h.makeWarden(hostel) };
}
const listed = async (warden, status, more = '') => (await warden.get(`/api/warden/invoices?status=${status}${more}`)).body;

test('sending the same bills twice, even at once, bills each student once', async () => {
  const { hostel, warden } = await scene(5);
  const codes = await Promise.all([1, 2, 3].map(() => warden.post('/api/warden/invoices').send(bill)));
  assert.equal(await h.models.Invoice.countDocuments({ hostelId: hostel._id }), 5);
  assert.equal(codes.reduce((n, r) => n + (r.body.count || 0), 0), 5);
  assert.equal((await warden.post('/api/warden/invoices').send({ ...bill, title: ' mess  FEE, january' })).status, 409);
  await h.makeResident(hostel, { status: 'allocated' });
  assert.deepEqual((await warden.post('/api/warden/invoices').send(bill)).body, { count: 1, skipped: 5 });
});

test('a wrong reference goes back to the student, who can send another', async () => {
  const { residents: [r], warden } = await scene();
  const student = await h.login(r);
  assert.equal((await warden.post('/api/warden/invoices').send({ ...bill, userId: String(r._id) })).status, 201);
  const mine = async () => (await student.get('/api/resident')).body.invoices[0];
  const id = (await mine())._id;
  const act = (body) => warden.patch(`/api/warden/invoices/${id}`).send(body);

  await student.post(`/api/resident/invoices/${id}/pay`).send({ paymentRef: 'WRNG' });
  assert.equal((await student.post(`/api/resident/invoices/${id}/pay`).send({ paymentRef: 'WRONG' })).status, 200, 'a typo can be corrected before it is checked');
  assert.equal((await act({ action: 'due' })).status, 400, 'a reason is needed');
  assert.equal((await act({ action: 'due', note: 'No such payment' })).status, 200);
  assert.deepEqual([(await mine()).status, (await mine()).note], ['due', 'No such payment']);
  await student.post(`/api/resident/invoices/${id}/pay`).send({ paymentRef: 'UTR1' });
  assert.equal((await act({ action: 'paid' })).status, 200);
  assert.equal((await act({ action: 'cancelled', note: 'x' })).status, 409, 'money received is refunded, not cancelled');
  assert.equal((await student.post(`/api/resident/invoices/${id}/pay`).send({ paymentRef: 'AGAIN' })).status, 404);
  assert.equal((await act({ action: 'refunded', note: 'Left early' })).status, 200);
  const { history } = await h.models.Invoice.findById(id);
  assert.deepEqual(history.map((x) => x.action), ['submitted', 'submitted', 'due', 'submitted', 'paid', 'refunded']);
});

test('a cancelled bill stops counting and can be sent again', async () => {
  const { warden } = await scene();
  await warden.post('/api/warden/invoices').send({ ...bill, amount: 24000 });
  const [wrong] = (await listed(warden, 'due')).invoices;
  await warden.patch(`/api/warden/invoices/${wrong.id}`).send({ action: 'cancelled', note: 'Wrong amount' });
  assert.equal((await warden.get('/api/warden/overview')).body.unpaid, 0);
  assert.equal((await warden.post('/api/warden/invoices').send(bill)).status, 201);
  assert.equal((await warden.get('/api/warden/overview')).body.unpaid, 2400);
});

test('a year of unpaid bills is all there, oldest first, and adds up', async () => {
  const { hostel, residents, warden } = await scene(150);
  await h.models.Invoice.insertMany(residents.flatMap((r) => Array.from({ length: 8 }, (_, m) => ({ hostelId: hostel._id, userId: r._id, title: `Month ${m}`, amount: 100, dueOn: new Date(2026, m, 5) }))));
  const first = await listed(warden, 'due');
  assert.equal(first.invoices[0].title, 'Month 0');
  assert.deepEqual(first.totals.due, { count: 1200, amount: 120000 });
  assert.equal((await warden.get('/api/warden/overview')).body.unpaid, 120000);
  assert.equal(first.pages, 24);
  assert.equal((await listed(warden, 'due', '&page=23')).invoices.at(-1).title, 'Month 7');
  assert.equal((await listed(warden, 'due', `&q=${encodeURIComponent(residents[0].name)}`)).invoices.every((i) => i.student.name.startsWith(residents[0].name)), true);
  assert.equal((await listed(warden, 'due', '&q=(')).matching, 0, 'odd characters are only text');
});

test('one hostel cannot touch the bills of another', async () => {
  const [a, b] = [await scene(), await scene()];
  await b.warden.post('/api/warden/invoices').send(bill);
  const [theirs] = (await listed(b.warden, 'due')).invoices;
  assert.equal((await a.warden.patch(`/api/warden/invoices/${theirs.id}`).send({ action: 'paid' })).status, 404);
  assert.equal((await a.warden.post('/api/warden/invoices').send({ ...bill, userId: String(b.residents[0]._id) })).status, 404);
});

test('checking out reports the money and closes what was open', async () => {
  const { hostel, residents, warden } = await scene(2);
  const [a, b] = residents;
  const base = { hostelId: hostel._id, userId: a._id, dueOn: new Date() };
  await h.models.Invoice.insertMany([{ ...base, title: 'Fee', amount: 300 }, { ...base, title: 'Deposit', amount: 5000, kind: 'deposit', status: 'paid' }]);
  await h.house(await h.makeRoom(hostel), a, b);
  const student = await h.login(a);
  await student.post('/api/resident/swaps').send({ reason: 'room', details: 'Damp' });
  const { left, failed } = (await warden.post('/api/warden/residents/checkout').send({ userIds: [String(a._id), String(b._id)] })).body;
  assert.deepEqual(left.map((x) => [x.owes, x.deposit]), [[300, 5000], [0, 0]]);
  assert.equal(failed.length, 0);
  assert.equal((await h.models.SwapRequest.findOne({ userId: a._id })).status, 'cancelled');
  assert.equal(await h.models.Room.countDocuments({ hostelId: hostel._id, 'occupants.0': { $exists: true } }), 0);
  assert.equal((await warden.post(`/api/warden/residents/${a._id}/vacate`)).status, 409, 'nobody leaves twice');
});
