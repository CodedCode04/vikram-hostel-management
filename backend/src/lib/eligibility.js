/** Every reason a person cannot take a place in a hostel. An empty list means they qualify. */
function eligibilityProblems(hostel, { gender, category, distanceKm }, openBeds) {
  const problems = [];
  const wanted = { boys: 'male', girls: 'female' }[hostel.type];
  if (wanted && gender !== wanted) problems.push(`Open to ${hostel.type} only`);
  if (hostel.status !== 'active') problems.push('Closed for maintenance');
  if (hostel.reservedFor && category !== hostel.reservedFor) problems.push(`Reserved for ${hostel.reservedFor} students`);
  if (!(distanceKm > hostel.minDistanceKm)) problems.push(`Home must be more than ${hostel.minDistanceKm} km from campus`);
  if (openBeds <= 0) problems.push('No beds left');
  return problems;
}

module.exports = { eligibilityProblems };
