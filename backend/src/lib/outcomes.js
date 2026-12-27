/** How long a pair must share a room before "no trouble so far" says anything. */
const SETTLED_DAYS = 60;

/**
 * Turns pairs of roommates into evidence. Trouble counts whenever it happens. Peace only counts after
 * two months together, whether or not anyone gave a rating, so a cheerful first day proves nothing
 * and a quiet year is not thrown away.
 */
function trainingRows(logs, now = Date.now()) {
  const rows = [];
  for (const log of logs) {
    const conflict = log.outcome !== 'active' || Math.min(log.ratingA ?? 5, log.ratingB ?? 5) <= 2;
    const days = ((log.endedAt || now) - log.startedAt) / 864e5;
    if (conflict || days >= SETTLED_DAYS) rows.push({ featureDeltas: log.featureDeltas, conflict, demo: Boolean(log.demo) });
  }
  return rows;
}

module.exports = { trainingRows, SETTLED_DAYS };
