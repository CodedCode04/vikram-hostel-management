"""Personas (unsupervised) and conflict prediction (supervised)."""
from __future__ import annotations

import numpy as np
from sklearn.cluster import KMeans
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score, silhouette_score
from sklearn.model_selection import RepeatedStratifiedKFold

from .engine import DEFAULT_WEIGHTS

TRAITS = ["sleep", "workShift", "workHours", "cleanliness", "noise", "sports"]
MIN_ROWS, MIN_PER_CLASS = 60, 12


def _persona_name(c) -> str:
    sleep, shift, hours, clean, _noise, active = c
    when = "Early-rising" if sleep < 0.34 else "Late-night" if sleep > 0.66 else "Steady"
    if active > 0.5:
        who = "sportspeople"
    elif hours > 0.58:
        who = "scholars"
    elif clean > 0.68:
        who = "neatniks"
    elif shift > 0.66:
        who = "night-shifters"
    else:
        who = "easygoers"
    return f"{when} {who}"


def personas(people, seed=7):
    x = np.array([[p.softProfile.sleepScore, p.softProfile.shiftScore, p.softProfile.workHoursNorm,
                   p.softProfile.cleanlinessNorm, p.softProfile.noiseScore, min(len(p.softProfile.sports), 4) / 4] for p in people])
    distinct = len(np.unique(x, axis=0)) if len(x) else 0
    if len(x) < 12 or distinct < 4:
        return {"personas": [], "reason": "At least 12 completed lifestyle profiles are needed."}
    best = None
    for k in range(3, min(6, distinct - 1) + 1):
        labels = KMeans(k, n_init=5, random_state=seed).fit_predict(x)
        if len(set(labels)) < 2:
            continue
        s = silhouette_score(x, labels)
        if best is None or s > best[0]:
            best = (s, labels)
    if best is None:
        return {"personas": [], "reason": "These profiles are too alike to group."}
    sil, labels = best
    out, used = [], {}
    for c in sorted(set(labels), key=lambda c: -np.sum(labels == c)):
        centre = x[labels == c].mean(0)
        name = _persona_name(centre)
        used[name] = used.get(name, 0) + 1
        if used[name] > 1:
            name += f" (group {used[name]})"
        out.append({"name": name, "count": int(np.sum(labels == c)),
                    "traits": {t: round(float(v), 3) for t, v in zip(TRAITS, centre)},
                    "members": [people[i].id for i in np.flatnonzero(labels == c)]})
    return {"personas": out, "silhouette": round(float(sil), 3)}


def train_conflict_model(rows, current_weights, seed=7):
    """Learn which differences actually end in a transfer or complaint.

    Suggested weights are the positive coefficients, shrunk towards the current weights while data is
    thin. Those exact weights, not the model behind them, are what gets tested: refitted on each
    training part and compared with the current weights on the part held out.
    """
    y = np.array([int(r.conflict) for r in rows])
    pos, neg = int(y.sum()), int(len(y) - y.sum())
    if len(y) < MIN_ROWS or min(pos, neg) < MIN_PER_CLASS:
        return {"trained": False, "rows": len(y), "conflicts": pos,
                "reason": f"Needs at least {MIN_ROWS} recorded pairs with {MIN_PER_CLASS} of each outcome. "
                          f"So far: {neg} settled, {pos} in conflict."}
    x = np.array([[r.featureDeltas.get(t, 0.0) for t in TRAITS] for r in rows], dtype=float)
    w0 = np.array([max(0.0, current_weights.get(t, DEFAULT_WEIGHTS[t])) for t in TRAITS])
    w0 = w0 / w0.sum() if w0.sum() > 0 else np.full(len(TRAITS), 1 / len(TRAITS))

    def learn(a, b):
        model = LogisticRegression(max_iter=1000).fit(a, b)
        coef = np.clip(model.coef_[0], 0, None)
        if coef.sum() == 0:
            return model, None
        trust = len(b) / (len(b) + 100)
        return model, trust * coef / coef.sum() + (1 - trust) * w0

    model, weights = learn(x, y)
    if weights is None:
        return {"trained": False, "rows": len(y), "conflicts": pos,
                "reason": "No lifestyle difference predicts conflict in this data yet."}
    learned, current = [], []
    for tr, te in RepeatedStratifiedKFold(n_splits=5, n_repeats=6, random_state=seed).split(x, y):
        w = learn(x[tr], y[tr])[1]
        learned.append(roc_auc_score(y[te], x[te] @ (w0 if w is None else w)))
        current.append(roc_auc_score(y[te], x[te] @ w0))
    gain = np.array(learned) - np.array(current)
    clear = gain.mean() > 0.02 and (gain > 0).mean() >= 0.75
    return {
        "trained": True, "rows": len(y), "conflicts": pos,
        "aucLearned": round(float(np.mean(learned)), 3), "aucCurrent": round(float(np.mean(current)), 3),
        "recommended": bool(clear and np.mean(learned) > 0.55),
        "weights": {t: round(float(v), 3) for t, v in zip(TRAITS, weights)},
        "model": {"intercept": round(float(model.intercept_[0]), 4),
                  "coefficients": {t: round(float(v), 4) for t, v in zip(TRAITS, model.coef_[0])}},
    }
