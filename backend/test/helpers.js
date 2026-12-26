process.env.NODE_ENV = 'test';
process.env.AI_SERVICE_URL = process.env.TEST_AI_URL || 'http://127.0.0.1:9'; // nothing listens here: exercises the fallback
const { MongoMemoryServer } = require('mongodb-memory-server-core');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const request = require('supertest');

let server;
async function setup() {
  server = await MongoMemoryServer.create();
  await mongoose.connect(server.getUri());
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}
async function teardown() {
  await mongoose.disconnect();
  await server.stop();
}
const app = require('../src/app');
const models = require('../src/models');

const hash = bcrypt.hashSync('correct-horse', 4);
let n = 0;
const makeHostel = (extra) => models.Hostel.create({ slug: `h${n += 1}`, name: `Hostel ${n}`, type: 'boys', fees: { annual: 9600, deposit: 5000 }, ...extra });
const makeUser = (extra) => models.User.create({ name: `Person ${n += 1}`, email: `p${n}@test.in`, passwordHash: hash, gender: 'male', ...extra });
const makeResident = (hostel, { hard = {}, soft = {}, ...extra } = {}) => makeUser({
  hostelId: hostel._id, status: 'seeking_room', profileCompletedAt: new Date(),
  hardConstraints: { smokes: false, acceptsSmoker: false, drinks: false, acceptsDrinker: false, ...hard },
  softProfile: { sleepScore: 0.5, shiftScore: 0.5, workHoursNorm: 0.5, cleanlinessNorm: 0.5, noiseScore: 0.5, sports: [], ...soft }, ...extra,
});
const makeRoom = (hostel, extra) => models.Room.create({ hostelId: hostel._id, number: `R${n += 1}`, capacity: 2, gender: 'male', ...extra });
/** Put people straight into a room, without going through the API. */
async function house(room, ...people) {
  await models.Room.updateOne({ _id: room._id }, { occupants: people.map((p) => p._id) });
  await models.User.updateMany({ _id: { $in: people.map((p) => p._id) } }, { roomId: room._id, status: 'allocated' });
}
const makeWarden = (hostel) => makeUser({ role: 'warden', hostelId: hostel._id }).then(login);
async function login(user) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email: user.email, password: 'correct-horse' });
  if (res.status !== 200) throw new Error(`login failed: ${res.text}`);
  return agent;
}

module.exports = { setup, teardown, app, request, models, makeHostel, makeUser, makeResident, makeRoom, makeWarden, house, login };
