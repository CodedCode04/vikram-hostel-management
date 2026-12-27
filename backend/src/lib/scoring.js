// Mirrors ai-service/app/engine.py so rankings keep working when that service is unreachable.
// Both are tested against ai-service/tests/parity.json.
const NUMERIC = {
  sleep: 'sleepScore', workShift: 'shiftScore', workHours: 'workHoursNorm', cleanliness: 'cleanlinessNorm', noise: 'noiseScore',
};
const GOOD = {
  sleep: 'Similar sleep schedule', workShift: 'Same study or work shift', workHours: 'Similar daily hours',
  cleanliness: 'Same standard of tidiness', noise: 'Same idea of a quiet room', sports: 'Shared sports and hobbies',
};
const BAD = {
  sleep: 'Different sleep schedules', workShift: 'Different study or work shifts', workHours: 'Very different daily hours',
  cleanliness: 'Different standards of tidiness', noise: 'One wants quiet, the other company', sports: 'Few shared hobbies',
};

function jaccardDistance(a = [], b = []) {
  const A = new Set(a);
  const B = new Set(b);
  if (!A.size && !B.size) return null; // nothing in common is not a shared interest
  const shared = [...A].filter((x) => B.has(x)).length;
  return 1 - shared / (A.size + B.size - shared);
}

function dealbreakerFree(a, b) {
  const x = a.hardConstraints || {};
  const y = b.hardConstraints || {};
  return !((x.smokes && !y.acceptsSmoker) || (y.smokes && !x.acceptsSmoker)
    || (x.drinks && !y.acceptsDrinker) || (y.drinks && !x.acceptsDrinker));
}

function pairDistances(a, b) {
  const p = a.softProfile;
  const q = b.softProfile;
  const out = {};
  for (const [key, field] of Object.entries(NUMERIC)) out[key] = Math.abs(p[field] - q[field]);
  const sports = jaccardDistance(p.sports, q.sports);
  if (sports !== null) out.sports = sports;
  return out;
}

function scoreFromDistances(distances, weights) {
  let sum = 0; let total = 0;
  for (const [k, d] of Object.entries(distances)) {
    sum += (weights[k] || 0) * d;
    total += weights[k] || 0;
  }
  return total > 0 ? (1 - sum / total) * 100 : 0;
}

function explain(distances) {
  const ranked = Object.entries(distances).sort((x, y) => x[1] - y[1]);
  return {
    tags: ranked.slice(0, 2).filter(([, d]) => d <= 0.25).map(([k]) => GOOD[k]),
    cautions: [...ranked].reverse().slice(0, 2).filter(([, d]) => d >= 0.5).map(([k]) => BAD[k]),
  };
}

function comparePair(a, b, weights) {
  const distances = pairDistances(a, b);
  return { score: Math.round(scoreFromDistances(distances, weights)), distances, ...explain(distances) };
}

function rankCandidates(target, candidates, weights) {
  return candidates
    .filter((c) => c.id !== target.id && dealbreakerFree(target, c))
    .map((c) => ({ userId: c.id, ...comparePair(target, c, weights) }))
    .sort((x, y) => y.score - x.score);
}

function rankRooms(target, rooms, weights) {
  return rooms
    .filter((r) => r.occupants.length < r.capacity && r.occupants.every((o) => dealbreakerFree(target, o)))
    .map((r) => {
      const pairs = r.occupants
        .map((o) => ({ userId: o.id, ...comparePair(target, o, weights) }))
        .sort((x, y) => x.score - y.score);
      return {
        roomId: r.id,
        score: pairs.length ? pairs[0].score : null,
        average: pairs.length ? Math.round(pairs.reduce((s, p) => s + p.score, 0) / pairs.length) : null,
        pairs,
      };
    })
    .sort((x, y) => (y.score ?? -1) - (x.score ?? -1) || (y.average ?? 0) - (x.average ?? 0));
}

/** Chance (0-1) that this pair ends in a transfer or complaint, once a hostel has a trained model. */
function conflictRisk(distances, model) {
  if (!model) return null;
  let z = model.intercept;
  for (const [k, c] of Object.entries(model.coefficients)) z += c * (distances[k] || 0);
  return 1 / (1 + Math.exp(-z));
}

module.exports = {
  dealbreakerFree, pairDistances, scoreFromDistances, comparePair, rankCandidates, rankRooms, conflictRisk,
};
