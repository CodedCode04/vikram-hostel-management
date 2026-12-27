/* ADMIN_PASSWORD=... npm run create-admin -- person@example.com "Their Name" */
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const config = require('../src/config');
const { connect } = require('../src/db');
const { User } = require('../src/models');
const { z, register } = require('../src/schemas');

(async () => {
  if (!config.mongoUri) throw new Error('Set MONGODB_URI first.');
  const [email, name] = process.argv.slice(2);
  const data = z.object({ email: register.shape.email, name: register.shape.name, password: register.shape.password })
    .parse({ email, name, password: process.env.ADMIN_PASSWORD });
  await connect();
  if (await User.exists({ email: data.email })) throw new Error('That email already has an account.');
  await User.create({ email: data.email, name: data.name, passwordHash: await bcrypt.hash(data.password, 10), role: 'super_admin', status: 'inactive' });
  console.log(`${data.email} can now sign in as super admin.`);
})().catch((err) => { console.error(err.issues?.[0]?.message || err.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
