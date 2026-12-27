const crypto = require('crypto');
const bcrypt = require('bcryptjs');

// No 0/O or 1/l/I: these get read aloud over a counter.
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const temporaryPassword = () => Array.from({ length: 10 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');

/** Fields for an account whose password someone else hands over: it has to be replaced at first sign-in. */
async function handover() {
  const password = temporaryPassword();
  return { password, fields: { passwordHash: await bcrypt.hash(password, 10), mustChangePassword: true } };
}

/** Replaces a password and signs the account out everywhere. Returns the temporary password, once. */
async function resetPassword(user) {
  const { password, fields } = await handover();
  await user.updateOne({ $set: fields, $inc: { tokenVersion: 1 } });
  return password;
}

module.exports = { handover, resetPassword };
