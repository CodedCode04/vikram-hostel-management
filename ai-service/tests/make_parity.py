"""Regenerate the fixture both scorers are tested against: python -m tests.make_parity"""
import json
import random
from pathlib import Path

from app import engine
from app.main import Person

r = random.Random(42)
cases = []
for k in range(40):
    pair = [{"id": x, "roomType": 0,
             "hardConstraints": {f: r.random() < .4 for f in ("smokes", "acceptsSmoker", "drinks", "acceptsDrinker")},
             "softProfile": {"sleepScore": r.choice([0, .5, 1]), "shiftScore": r.choice([0, .5, 1]),
                             "workHoursNorm": r.randint(0, 10) / 10, "cleanlinessNorm": r.randint(0, 4) / 4,
                             "noiseScore": r.choice([0, .5, 1]),
                             "sports": r.sample(["cricket", "chess", "music", "gym"], r.randint(0, 3))}}
            for x in "ab"]
    a, b = (Person(**p) for p in pair)
    cases.append({"a": pair[0], "b": pair[1], "allowed": engine.dealbreaker_free(a, b),
                  "score": engine.score_from_distances(engine.pair_distances(a, b), engine.DEFAULT_WEIGHTS)})
Path(__file__).with_name("parity.json").write_text(json.dumps({"weights": engine.DEFAULT_WEIGHTS, "cases": cases}, indent=1))
