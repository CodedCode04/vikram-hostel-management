const { Invoice } = require('../models');
const { fail, found } = require('./http');

const keyOf = (title) => title.trim().toLowerCase().replace(/\s+/g, ' ');

/** Adds bills, skipping anyone who already has one with the same key. The unique index decides, so double clicks are safe. */
async function addBills(bills) {
  if (!bills.length) return 0;
  try {
    return (await Invoice.insertMany(bills, { ordered: false })).length;
  } catch (err) {
    if (err.code !== 11000) throw err;
    return err.result?.insertedCount ?? 0;
  }
}

// What each action may start from. Anything else has already been dealt with.
const FROM = { paid: ['due', 'submitted'], due: ['submitted', 'paid'], cancelled: ['due', 'submitted'], refunded: ['paid'] };

async function changeBill(filter, { action, note, paymentRef }, byId) {
  const set = { status: action, note };
  if (action === 'paid') set.paidAt = new Date();
  if (action === 'paid' && paymentRef) set.paymentRef = paymentRef;
  const done = await Invoice.updateOne(
    { ...filter, status: { $in: FROM[action] } },
    {
      $set: set,
      $push: { history: { byId, action, note } },
      // A cancelled bill frees its name, so a corrected one can be sent.
      ...(action === 'cancelled' && { $unset: { billKey: 1 } }),
      ...(action === 'due' && { $unset: { paidAt: 1 } }),
    },
  );
  if (!done.matchedCount) {
    const bill = found(await Invoice.findOne(filter).lean(), 'That bill');
    fail(409, `This bill is already ${{ submitted: 'waiting to be checked', due: 'unpaid' }[bill.status] || bill.status}. Refresh and look again.`);
  }
}

module.exports = { addBills, changeBill, keyOf };
