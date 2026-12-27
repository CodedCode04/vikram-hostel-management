const config = require('./src/config');
const app = require('./src/app');
const { connect } = require('./src/db');

async function start() {
  await connect();
  if (!config.mongoUri) await require('./src/seed').seedIfEmpty();
  app.listen(config.port, () => console.log(`API ready on http://localhost:${config.port}`));
}

start().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
