/*
 * npm run seed                 hostels and rooms (what a real deployment needs)
 * npm run seed -- --demo       the same, plus made-up residents; needs SEED_PASSWORD
 * npm run seed -- --reset ...  empties the database first
 */
const mongoose = require('mongoose');
const config = require('../src/config');
const { connect } = require('../src/db');
const { Hostel } = require('../src/models');
const { seedCatalogue, seedDemo } = require('../src/seed');

const has = (flag) => process.argv.includes(flag);

(async () => {
  if (!config.mongoUri) throw new Error('Set MONGODB_URI first. (npm run dev seeds its own local database.)');
  if (has('--demo') && !process.env.SEED_PASSWORD) throw new Error('Set SEED_PASSWORD: every demo account, including the admin, will use it.');
  await connect();
  if (has('--reset')) await mongoose.connection.dropDatabase();
  if (await Hostel.exists({})) throw new Error('This database already has hostels. Add --reset to delete everything and start again.');
  await (has('--demo') ? seedDemo(process.env.SEED_PASSWORD) : seedCatalogue());
  console.log('Done.');
})().catch((err) => { console.error(err.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
