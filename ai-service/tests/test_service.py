import json
import math
import random
from pathlib import Path

import networkx as nx
import pytest
from fastapi.testclient import TestClient

from app import allocator, engine, learning, nlp
from app.main import KEY, OutcomeRow, Person, Room, app

client = TestClient(app)
H = {"X-Internal-API-Key": KEY}
W = engine.DEFAULT_WEIGHTS
SPORTS = ["cricket", "badminton", "football", "chess", "music", "gym"]


def person(id, sleep=0.5, shift=0.5, hours=0.5, clean=0.5, sports=(), noise=0.5, room=0, **hard):
    return Person(id=id, roomType=room, hardConstraints=hard, softProfile=dict(
        sleepScore=sleep, shiftScore=shift, workHoursNorm=hours, cleanlinessNorm=clean,
        sports=list(sports), noiseScore=noise))


def crowd(n, seed, room=0):
    r = random.Random(seed)
    return [person(f"p{i}", r.choice([0, .5, 1]), r.choice([0, .5, 1]), r.randint(0, 10) / 10,
                   r.randint(0, 4) / 4, r.sample(SPORTS, r.randint(0, 3)), r.choice([0, .5, 1]), room=room,
                   smokes=r.random() < .15, acceptsSmoker=r.random() < .4,
                   drinks=r.random() < .15, acceptsDrinker=r.random() < .5) for i in range(n)]


def test_early_bird_all_zero_vector_scores_100_with_itself():
    a, b = person("a", 0, 0, 0, 0), person("b", 0, 0, 0, 0)
    assert engine.rank_candidates(a, [b], W)[0]["score"] == 100


def test_dealbreakers_are_asymmetric():
    smoker = person("s", smokes=True, acceptsSmoker=True)
    tolerant, strict = person("t", acceptsSmoker=True), person("n")
    assert [m["userId"] for m in engine.rank_candidates(smoker, [tolerant, strict], W)] == ["t"]
    assert engine.rank_candidates(strict, [smoker], W) == []


def test_room_score_is_the_weakest_link():
    me = person("me", 0, 0, .5, 1)
    twin, opposite = person("x", 0, 0, .5, 1), person("y", 1, 1, .5, 0)
    middling = person("z", .5, 0, .5, 1)
    ranked = engine.rank_rooms(me, [Room(id="mixed", capacity=3, occupants=[twin, opposite]),
                                    Room(id="steady", capacity=3, occupants=[middling]),
                                    Room(id="full", capacity=1, occupants=[twin])], W)
    assert [r["roomId"] for r in ranked] == ["steady", "mixed"]
    assert ranked[1]["score"] == min(p["score"] for p in ranked[1]["pairs"])


def test_no_hobbies_is_not_a_shared_hobby():
    a, b = person("a", 0, 1, 0, 1), person("b", 1, 0, 1, 0)
    match = engine.rank_candidates(a, [b], W)[0]
    assert "sports" not in match["distances"]
    assert engine.GOOD["sports"] not in match["tags"]


@pytest.mark.parametrize("bio,noise", [
    ("quiet person, want a silent room", 0),
    ("Preparing for GATE. I study quietly till 2 AM with a desk lamp.", 0),
    ("Friends drop by a lot and there is usually music on.", 1),
    ("Party every weekend, the more people the better.", 1),
    ("I am from Indore and study chemistry.", None),
    ("Vegetarian, I cook on Sundays.", None),
])
def test_bio_reading(bio, noise):
    if nlp._load() is None:
        pytest.skip("bio model unavailable")
    assert nlp.read_noise(bio) == {"noise": noise}


def test_matrix_agrees_with_pairwise():
    people = crowd(40, 1)
    m, ok = engine.score_matrix(people, W)
    for i in range(40):
        for j in range(40):
            if i != j:
                want = engine.score_from_distances(engine.pair_distances(people[i], people[j]), W)
                assert m[i, j] == pytest.approx(want)
                assert ok[i, j] == engine.dealbreaker_free(people[i], people[j])


def test_parity_fixture_shared_with_node():
    data = json.loads((Path(__file__).parent / "parity.json").read_text())
    for case in data["cases"]:
        a, b = Person(**case["a"]), Person(**case["b"])
        assert engine.dealbreaker_free(a, b) == case["allowed"]
        assert engine.score_from_distances(engine.pair_distances(a, b), data["weights"]) == pytest.approx(case["score"], abs=1e-6)


@pytest.mark.parametrize("seed", [1, 2, 3])
def test_allocation_is_legal_and_beats_greedy(seed):
    people, old = crowd(70, seed), crowd(20, seed + 50)
    for i, p in enumerate(old):
        p.id = f"old{i}"
    rooms = [Room(id=f"h{i}", capacity=3, occupants=[old[i]]) for i in range(20)]
    rooms += [Room(id=f"e{i}", capacity=2 + i % 3) for i in range(20)]
    out = allocator.allocate(people, rooms, W, time_budget=2)
    by = {p.id: p for p in people + old}
    seen = []
    for r in out["rooms"]:
        room = next(x for x in rooms if x.id == r["roomId"])
        group = [by[o.id] for o in room.occupants] + [by[i] for i in r["added"]]
        seen += r["added"]
        assert len(group) <= room.capacity
        assert all(engine.dealbreaker_free(a, b) for a in group for b in group if a is not b)
    assert len(seen) == len(set(seen)) and len(seen) + len(out["unplaced"]) == 70
    m = out["metrics"]
    assert m["optimised"]["placed"] >= max(m["greedy"]["placed"], m["firstCome"]["placed"])
    assert m["optimised"]["average"] > m["firstCome"]["average"]


def test_a_completely_full_hostel_still_houses_as_many_as_first_come():
    people = crowd(120, 5)
    m = allocator.allocate(people, [Room(id=f"r{i}", capacity=3) for i in range(40)], W, time_budget=4)["metrics"]
    assert m["optimised"]["placed"] >= m["firstCome"]["placed"]
    assert m["optimised"]["average"] > m["firstCome"]["average"]


def test_double_rooms_land_near_the_true_optimum():
    """For two-seaters the exact answer is computable (blossom matching), so measure the gap."""
    people = crowd(60, 9)
    m, ok = engine.score_matrix(people, W)
    g = nx.Graph()
    g.add_weighted_edges_from((i, j, m[i, j]) for i in range(60) for j in range(i) if ok[i, j])
    best = sum(m[a, b] for a, b in nx.max_weight_matching(g, maxcardinality=True))
    out = allocator.allocate(people, [Room(id=f"r{i}", capacity=2) for i in range(30)], W, time_budget=3)
    got = sum(p["score"] for r in out["rooms"] for p in r["pairs"])
    assert out["metrics"]["optimised"]["unplaced"] == 0
    assert got >= 0.97 * best


def test_partners_stay_together_and_room_type_is_respected():
    people = crowd(30, 4)
    for p in people:
        p.hardConstraints.smokes = p.hardConstraints.drinks = False
    people[0].roomType = 3
    rooms = [Room(id=f"d{i}", capacity=2) for i in range(14)] + [Room(id="t", capacity=3)]
    out = allocator.allocate(people, rooms, W, [("p5", "p20")], 1)
    assert out["metrics"]["partnersKept"] == 1
    assert next(r["roomId"] for r in out["rooms"] if "p0" in r["added"]) == "t"


def test_unplaced_people_get_a_reason():
    out = allocator.allocate([person("a", room=1)], [Room(id="r", capacity=2)], W, time_budget=.2)
    assert out["unplaced"] == [{"userId": "a", "reason": "No free bed in a 1-seater room"}]


def test_personas_partition_everyone():
    people = crowd(80, 3)
    out = learning.personas(people)
    assert sorted(i for p in out["personas"] for i in p["members"]) == sorted(p.id for p in people)
    assert len({p["name"] for p in out["personas"]}) == len(out["personas"])
    assert learning.personas(people[:5])["personas"] == []


def test_model_recovers_the_trait_that_causes_conflict():
    r = random.Random(5)
    rows = []
    for _ in range(400):
        d = {t: r.random() for t in learning.TRAITS}
        rows.append(OutcomeRow(featureDeltas=d, conflict=r.random() < 1 / (1 + math.exp(3 - 6 * d["cleanliness"]))))
    out = learning.train_conflict_model(rows, W)
    assert out["trained"] and out["recommended"]
    assert max(out["weights"], key=out["weights"].get) == "cleanliness"
    assert sum(out["weights"].values()) == pytest.approx(1, abs=.01)
    assert learning.train_conflict_model(rows[:20], W)["trained"] is False


def test_noise_is_not_recommended():
    r = random.Random(8)
    rows = [OutcomeRow(featureDeltas={t: r.random() for t in learning.TRAITS}, conflict=r.random() < .3)
            for _ in range(300)]
    assert not learning.train_conflict_model(rows, W).get("recommended")


def test_right_weights_are_left_alone():
    """Outcomes that follow the current weights exactly: any "improvement" is luck."""
    total, offers = sum(W.values()), 0
    for seed in range(12):
        r = random.Random(seed)
        rows = []
        for _ in range(200):
            d = {t: r.random() for t in learning.TRAITS}
            z = 6 * sum(W[t] / total * d[t] for t in d) - 3.8
            rows.append(OutcomeRow(featureDeltas=d, conflict=r.random() < 1 / (1 + math.exp(-z))))
        offers += bool(learning.train_conflict_model(rows, W).get("recommended"))
    assert offers == 0


def test_key_is_required():
    assert client.post("/api/v1/personas", json={"people": []}).status_code == 401
    assert client.post("/api/v1/personas", json={"people": []}, headers=H).status_code == 200
    assert client.get("/health").json() == {"status": "ok"}
