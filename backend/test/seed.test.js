const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const h = require('./helpers');
const { seedIfEmpty } = require('../src/seed');

before(h.setup);
after(h.teardown);

test('demo data that was cut off halfway is made again, and finished data is left alone', async () => {
  await mongoose.connection.collection('seeding').insertOne({});
  await h.models.Hostel.create({ slug: 'sandipini', name: 'Half made', type: 'boys' });
  await seedIfEmpty();
  assert.equal(await h.models.Hostel.countDocuments(), 8);
  assert.equal(await h.models.Hostel.exists({ name: 'Half made' }), null);
  await h.models.Hostel.updateOne({ slug: 'sandipini' }, { name: 'Edited by the owner' });
  await seedIfEmpty();
  assert.ok(await h.models.Hostel.exists({ name: 'Edited by the owner' }));
  await assert.rejects(h.models.Hostel.create({ slug: 'sandipini', name: 'Twin', type: 'boys' }), /E11000/, 'unique indexes survive');
});
