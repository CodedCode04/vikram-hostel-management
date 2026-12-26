const path = require('path');
const mongoose = require('mongoose');
const config = require('./config');

let connecting;

/** Without MONGODB_URI, development runs its own MongoDB and keeps the data in backend/.data. */
async function localUri() {
  const { MongoMemoryServer } = require('mongodb-memory-server-core');
  const dbPath = path.join(__dirname, '..', '.data');
  require('fs').mkdirSync(dbPath, { recursive: true });
  const server = await MongoMemoryServer.create({ instance: { dbPath, storageEngine: 'wiredTiger', port: 27027 } });
  const stop = () => server.stop({ doCleanup: false }).finally(() => process.exit(0));
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  return server.getUri('vikram_hostel');
}

function connect() {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  connecting ||= (async () => {
    if (!config.mongoUri && config.production) throw new Error('MONGODB_URI must be set in production');
    await mongoose.connect(config.mongoUri || await localUri(), { serverSelectionTimeoutMS: 8000 });
  })().finally(() => { connecting = null; });
  return connecting;
}

module.exports = { connect };
