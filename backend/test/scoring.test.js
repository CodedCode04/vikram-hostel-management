const test = require('node:test');
const assert = require('node:assert/strict');
const scoring = require('../src/lib/scoring');
const parity = require('../../ai-service/tests/parity.json');

test('the built-in scorer gives the same answers as the Python engine', () => {
  for (const c of parity.cases) {
    assert.equal(scoring.dealbreakerFree(c.a, c.b), c.allowed);
    const got = scoring.scoreFromDistances(scoring.pairDistances(c.a, c.b), parity.weights);
    assert.ok(Math.abs(got - c.score) < 1e-6);
  }
});
