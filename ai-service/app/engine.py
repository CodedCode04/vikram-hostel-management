"""Pairwise compatibility: dealbreakers first, then weighted Manhattan distance.

backend/src/lib/scoring.js mirrors `pair_distances` and `score_from_distances` so the API can
still rank people when this service is down. tests/parity.json pins both to the same answers.
"""
from __future__ import annotations

import numpy as np

DEFAULT_WEIGHTS = {
    "sleep": 0.30,
    "workShift": 0.25,
    "workHours": 0.15,
    "cleanliness": 0.20,
    "noise": 0.20,
    "sports": 0.10,
}
NUMERIC = {
    "sleep": "sleepScore",
    "workShift": "shiftScore",
    "workHours": "workHoursNorm",
    "cleanliness": "cleanlinessNorm",
    "noise": "noiseScore",
}
GOOD = {
    "sleep": "Similar sleep schedule",
    "workShift": "Same study or work shift",
    "workHours": "Similar daily hours",
    "cleanliness": "Same standard of tidiness",
    "noise": "Same idea of a quiet room",
    "sports": "Shared sports and hobbies",
}
BAD = {
    "sleep": "Different sleep schedules",
    "workShift": "Different study or work shifts",
    "workHours": "Very different daily hours",
    "cleanliness": "Different standards of tidiness",
    "noise": "One wants quiet, the other company",
    "sports": "Few shared hobbies",
}


def jaccard_distance(a, b) -> float | None:
    """None when neither lists a hobby: having nothing in common is not a shared interest."""
    a, b = set(a), set(b)
    if not a and not b:
        return None
    return 1.0 - len(a & b) / len(a | b)


def dealbreaker_free(a, b) -> bool:
    """Both directions: my habit against your tolerance, and yours against mine."""
    x, y = a.hardConstraints, b.hardConstraints
    return not (
        (x.smokes and not y.acceptsSmoker)
        or (y.smokes and not x.acceptsSmoker)
        or (x.drinks and not y.acceptsDrinker)
        or (y.drinks and not x.acceptsDrinker)
    )


def pair_distances(a, b) -> dict[str, float]:
    p, q = a.softProfile, b.softProfile
    out = {k: abs(getattr(p, f) - getattr(q, f)) for k, f in NUMERIC.items()}
    sports = jaccard_distance(p.sports, q.sports)
    if sports is not None:
        out["sports"] = sports
    return out


def score_from_distances(distances: dict[str, float], weights: dict[str, float]) -> float:
    total = sum(weights.get(k, 0.0) for k in distances)
    if total <= 0:
        return 0.0
    return (1.0 - sum(weights.get(k, 0.0) * d for k, d in distances.items()) / total) * 100.0


def explain(distances: dict[str, float]) -> dict[str, list[str]]:
    ranked = sorted(distances.items(), key=lambda kv: kv[1])
    return {
        "tags": [GOOD[k] for k, d in ranked[:2] if d <= 0.25],
        "cautions": [BAD[k] for k, d in ranked[::-1][:2] if d >= 0.5],
    }


def rank_candidates(target, candidates, weights):
    out = []
    for c in candidates:
        if c.id == target.id or not dealbreaker_free(target, c):
            continue
        d = pair_distances(target, c)
        out.append({
            "userId": c.id,
            "score": round(score_from_distances(d, weights)),
            "distances": {k: round(v, 4) for k, v in d.items()},
            **explain(d),
        })
    out.sort(key=lambda r: (-r["score"], r["userId"]))
    return out


def rank_rooms(target, rooms, weights):
    """Weakest link decides: 95% with one roommate and 20% with another is a 20% room."""
    out = []
    for room in rooms:
        if len(room.occupants) >= room.capacity:
            continue
        if any(not dealbreaker_free(target, m) for m in room.occupants):
            continue
        pairs = []
        for m in room.occupants:
            d = pair_distances(target, m)
            pairs.append({"userId": m.id, "score": round(score_from_distances(d, weights)), **explain(d)})
        pairs.sort(key=lambda p: (p["score"], p["userId"]))
        out.append({
            "roomId": room.id,
            "score": pairs[0]["score"] if pairs else None,
            "average": round(sum(p["score"] for p in pairs) / len(pairs)) if pairs else None,
            "pairs": pairs,
        })
    out.sort(key=lambda r: (r["score"] is None, -(r["score"] or 0), -(r["average"] or 0), r["roomId"]))
    return out


def score_matrix(people, weights) -> tuple[np.ndarray, np.ndarray]:
    """(scores 0-100, allowed) for every pair, vectorised so a 300-person intake stays instant."""
    n = len(people)
    w = {k: max(0.0, float(weights.get(k, 0.0))) for k in DEFAULT_WEIGHTS}
    num, den = np.zeros((n, n)), np.zeros((n, n))
    for key, field in NUMERIC.items():
        v = np.array([getattr(p.softProfile, field) for p in people], dtype=float)
        num += w[key] * np.abs(v[:, None] - v[None, :])
        den += w[key]

    vocab = {s: i for i, s in enumerate(sorted({s for p in people for s in p.softProfile.sports}))}
    tags = np.zeros((n, max(1, len(vocab))))
    for i, p in enumerate(people):
        for s in p.softProfile.sports:
            tags[i, vocab[s]] = 1
    inter = tags @ tags.T
    union = tags.sum(1)[:, None] + tags.sum(1)[None, :] - inter
    num += w["sports"] * np.where(union > 0, 1 - inter / np.maximum(union, 1), 0.0)
    den += w["sports"] * (union > 0)

    scores = np.where(den > 0, (1 - num / np.where(den > 0, den, 1)) * 100, 0.0)

    def flag(name):
        return np.array([getattr(p.hardConstraints, name) for p in people], dtype=bool)

    clash = (flag("smokes")[:, None] & ~flag("acceptsSmoker")[None, :]) | (
        flag("drinks")[:, None] & ~flag("acceptsDrinker")[None, :]
    )
    return scores, ~(clash | clash.T)
