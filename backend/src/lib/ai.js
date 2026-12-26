const config = require('../config');
const scoring = require('./scoring');
const { HttpError } = require('./http');

async function call(path, body, timeout) {
  if (!config.aiUrl) throw new Error('AI_SERVICE_URL is not set');
  const res = await fetch(`${config.aiUrl}/api/v1${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Internal-API-Key': config.aiKey },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) throw new Error(`AI service ${path} answered ${res.status}`);
  return res.json();
}

async function withFallback(path, body, key, fallback) {
  try {
    return { result: (await call(path, body, 5000))[key], engine: 'ai' };
  } catch (err) {
    console.warn(`${err.message}; using the built-in scorer`);
    return { result: fallback(), engine: 'built-in' };
  }
}

async function strict(path, body, timeout) {
  try {
    return await call(path, body, timeout);
  } catch (err) {
    console.error(err.message);
    throw new HttpError(503, 'The matching service is not reachable right now. Try again in a minute.');
  }
}

/** What the engine needs about a person, and nothing that identifies them beyond an id. */
const toPerson = (u) => ({
  id: String(u._id),
  roomType: u.roomType || 0,
  hardConstraints: {
    smokes: Boolean(u.hardConstraints?.smokes),
    acceptsSmoker: Boolean(u.hardConstraints?.acceptsSmoker),
    drinks: Boolean(u.hardConstraints?.drinks),
    acceptsDrinker: Boolean(u.hardConstraints?.acceptsDrinker),
  },
  softProfile: {
    sleepScore: u.softProfile?.sleepScore ?? 0.5,
    shiftScore: u.softProfile?.shiftScore ?? 0.5,
    workHoursNorm: u.softProfile?.workHoursNorm ?? 0.5,
    cleanlinessNorm: u.softProfile?.cleanlinessNorm ?? 0.5,
    noiseScore: u.softProfile?.noiseScore ?? 0.5,
    sports: u.softProfile?.sports || [],
  },
});

/** What a bio suggests about noise: 0 quiet, 1 lively, null unclear or unavailable. Only ever a suggestion. */
async function readBio(text) {
  try {
    return (await call('/read-bio', { text }, 6000)).noise;
  } catch (err) {
    console.warn(`${err.message}; no suggestion from the bio`);
    return null;
  }
}

module.exports = {
  toPerson,
  readBio,
  match: (target, candidates, weights) => withFallback('/match', { target, candidates, weights }, 'matches',
    () => scoring.rankCandidates(target, candidates, weights)),
  rankRooms: (target, rooms, weights) => withFallback('/rooms/rank', { target, rooms, weights }, 'rooms',
    () => scoring.rankRooms(target, rooms, weights)),
  allocate: (body) => strict('/allocate', body, 25000),
  personas: (people) => strict('/personas', { people }, 15000),
  train: (rows, weights) => strict('/train', { rows, weights }, 20000),
};
