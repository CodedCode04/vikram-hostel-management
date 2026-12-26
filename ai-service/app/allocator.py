"""Whole-intake room allocation.

Filling multi-seat rooms by compatibility is a clustering problem (NP-hard from three seats up), so
this seeds a solution with rounds of optimal assignment (Hungarian algorithm, scipy), then improves it
with moves and swaps until nothing helps or the time budget runs out. The answer is never worse than
the baselines it is reported against, because both baselines are starting points.
"""
from __future__ import annotations

import math
import time

import numpy as np
from scipy.optimize import linear_sum_assignment

from .engine import explain, pair_distances, score_matrix

UNPLACED = -1000.0
PARTNER_BONUS = 400.0  # outweighs any compatibility gain, but never worth leaving someone without a bed


class _State:
    def __init__(self, residents, rooms, weights, partners):
        self.residents, self.rooms = residents, rooms
        self.n = len(residents)
        existing = [o for r in rooms for o in r.occupants]
        self.people = residents + existing
        scores, allowed = score_matrix(self.people, weights)
        self.raw = scores
        index = {p.id: i for i, p in enumerate(residents)}
        self.partners = [(index[a], index[b]) for a, b in partners if a in index and b in index]
        self.partner = {}
        for a, b in self.partners:
            self.partner[a], self.partner[b] = b, a
        self.scores, self.ok = scores.tolist(), allowed.tolist()
        self.np_ok = allowed
        self.fixed, k = [], self.n
        for r in rooms:
            self.fixed.append(list(range(k, k + len(r.occupants))))
            k += len(r.occupants)
        self.cap = [r.capacity for r in rooms]
        self.type_ok = [[p.roomType in (0, r.capacity) for r in rooms] for p in residents]
        self.reset()

    def reset(self):
        self.members = [list(f) for f in self.fixed]
        self.where = [-1] * self.n

    def value(self, room, group):
        """Sum over occupants of half their average score plus half their weakest link."""
        k = len(group)
        if k < 2:
            return 100.0 * k if self.cap[room] == 1 else 0.0
        total = 0.0
        for i in group:
            row, low, acc = self.scores[i], 1e9, 0.0
            for j in group:
                if j != i:
                    s = row[j]
                    acc += s
                    if s < low:
                        low = s
            total += 0.5 * acc / (k - 1) + 0.5 * low
            if self.partner.get(i) in group:
                total += PARTNER_BONUS / 2
        return total

    def fits(self, i, room, group):
        ok = self.ok[i]
        return self.type_ok[i][room] and all(ok[j] for j in group)

    def place(self, i, room):
        self.members[room].append(i)
        self.where[i] = room

    def objective(self):
        rooms = {r for r in self.where if r >= 0}
        base = sum(self.value(r, self.fixed[r]) for r in rooms)
        return (sum(self.value(r, self.members[r]) for r in rooms) - base
                + UNPLACED * sum(w < 0 for w in self.where))

    # --- starting points -------------------------------------------------

    def first_come(self):
        """What happens on paper: next person, first bed that breaks nobody's dealbreaker."""
        self.reset()
        for i in range(self.n):
            for r in range(len(self.rooms)):
                if len(self.members[r]) < self.cap[r] and self.fits(i, r, self.members[r]):
                    self.place(i, r)
                    break

    def greedy(self):
        """One by one: take the best started room, or open one and pull in the best people still waiting."""
        self.reset()
        for i in range(self.n):
            if self.where[i] >= 0:
                continue
            best, at, empty = -1e9, -1, -1
            for r, m in enumerate(self.members):
                if len(m) >= self.cap[r] or not self.fits(i, r, m):
                    continue
                if not m:
                    empty = r if empty < 0 else empty
                else:
                    gain = self.value(r, m + [i]) - self.value(r, m)
                    if gain > best:
                        best, at = gain, r
            if at >= 0:
                self.place(i, at)
            elif empty >= 0:
                self.place(i, empty)
                m = self.members[empty]
                while len(m) < self.cap[empty]:
                    waiting = [j for j in range(self.n) if self.where[j] < 0 and self.fits(j, empty, m)]
                    if not waiting:
                        break
                    self.place(max(waiting, key=lambda j: self.value(empty, m + [j])), empty)

    def assignment_rounds(self):
        """Seed empty rooms with the hardest people to match, then solve optimal rounds of one per room."""
        self.reset()
        left = set(range(self.n))
        ease = self.np_ok[: self.n].sum(1) * 1000 + self.raw[: self.n].mean(1)
        while left:
            started = [r for r, m in enumerate(self.members) if m and len(m) < self.cap[r]]
            empty = [r for r, m in enumerate(self.members) if not m]
            need = len(left) - sum(self.cap[r] - len(self.members[r]) for r in started)
            progress = False
            if need > 0 and empty:
                mean_cap = sum(self.cap[r] for r in empty) / len(empty)
                quota, seeded = math.ceil(need / mean_cap), set()
                for i in sorted(left, key=lambda x: ease[x]):
                    if quota <= 0:
                        break
                    if self.partner.get(i) in seeded:
                        continue
                    room = next((r for r in empty if self.type_ok[i][r]), None)
                    if room is None:
                        continue
                    self.place(i, room)
                    empty.remove(room)
                    seeded.add(i)
                    quota -= 1
                    progress = True
                left -= seeded
            started = [r for r, m in enumerate(self.members) if m and len(m) < self.cap[r]]
            people = sorted(left)
            if people and started:
                benefit = np.full((len(people), len(started)), -1e6)
                for a, i in enumerate(people):
                    for b, r in enumerate(started):
                        m = self.members[r]
                        if self.fits(i, r, m):
                            benefit[a, b] = self.value(r, m + [i]) - self.value(r, m)
                for a, b in zip(*linear_sum_assignment(benefit, maximize=True)):
                    if benefit[a, b] > -1e5:
                        self.place(people[a], started[b])
                        left.discard(people[a])
                        progress = True
            if not progress:
                # Nobody fits a started room; open one more if there is one.
                opened = False
                for i in sorted(left):
                    room = next((r for r in empty if self.type_ok[i][r]), None)
                    if room is not None:
                        self.place(i, room)
                        left.discard(i)
                        opened = True
                        break
                if not opened:
                    break

    # --- improvement -----------------------------------------------------

    def improve(self, deadline):
        eps = 1e-6
        changed = True
        while changed and time.monotonic() < deadline:
            changed = False
            for i in range(self.n):
                if time.monotonic() > deadline:
                    return
                a = self.where[i]
                rest_a = [x for x in self.members[a] if x != i] if a >= 0 else []
                leave = self.value(a, rest_a) - self.value(a, self.members[a]) if a >= 0 else -UNPLACED
                best, action = eps, None
                for r in range(len(self.rooms)):
                    m = self.members[r]
                    if r != a and len(m) < self.cap[r] and self.fits(i, r, m):
                        gain = leave + self.value(r, m + [i]) - self.value(r, m)
                        if gain > best:
                            best, action = gain, ("move", r)
                for j in range(self.n):
                    b = self.where[j]
                    if j == i or b < 0 or b == a or not self.type_ok[i][b]:
                        continue
                    if a >= 0 and not self.type_ok[j][a]:
                        continue
                    rest_b = [x for x in self.members[b] if x != j]
                    if not self.fits(i, b, rest_b) or (a >= 0 and not self.fits(j, a, rest_a)):
                        continue
                    gain = self.value(b, rest_b + [i]) - self.value(b, self.members[b])
                    if a >= 0:
                        gain += self.value(a, rest_a + [j]) - self.value(a, self.members[a])
                    if gain > best:
                        best, action = gain, ("swap", j)
                if a < 0:
                    chain = self._make_room(i)
                    if chain and chain[0] > best:
                        _, j, c = chain
                        b = self.where[j]
                        self.members[b].remove(j)
                        self.place(j, c)
                        self.place(i, b)
                        changed = True
                        continue
                if action:
                    self._apply(i, a, action)
                    changed = True

    def _make_room(self, i):
        """House someone with nowhere to go by moving one person on to a free bed elsewhere."""
        free = [r for r, m in enumerate(self.members) if len(m) < self.cap[r]]
        best = None
        for j in range(self.n):
            b = self.where[j]
            if j == i or b < 0 or not self.type_ok[i][b]:
                continue
            rest = [x for x in self.members[b] if x != j]
            if not self.fits(i, b, rest):
                continue
            here = self.value(b, rest + [i]) - self.value(b, self.members[b]) - UNPLACED
            for c in free:
                m = self.members[c]
                if c != b and self.fits(j, c, m):
                    gain = here + self.value(c, m + [j]) - self.value(c, m)
                    if best is None or gain > best[0]:
                        best = (gain, j, c)
        return best

    def _apply(self, i, a, action):
        kind, x = action
        if a >= 0:
            self.members[a].remove(i)
        if kind == "move":
            self.place(i, x)
            return
        b = self.where[x]
        self.members[b].remove(x)
        self.place(i, b)
        if a >= 0:
            self.place(x, a)
        else:
            self.where[x] = -1

    # --- reporting -------------------------------------------------------

    def weakest(self, i):
        others = [j for j in self.members[self.where[i]] if j != i]
        return min((self.raw[i, j] for j in others), default=None)

    def metrics(self):
        placed = [i for i in range(self.n) if self.where[i] >= 0]
        scores = [s for s in (self.weakest(i) for i in placed) if s is not None]
        return {
            "placed": len(placed),
            "unplaced": self.n - len(placed),
            "average": round(float(np.mean(scores)), 1) if scores else None,
            "lowest": round(float(min(scores)), 1) if scores else None,
            "below60": int(sum(s < 60 for s in scores)),
        }

    def reason(self, i):
        typed = [r for r in range(len(self.rooms)) if self.type_ok[i][r]]
        if not any(len(self.fixed[r]) < self.cap[r] for r in typed):
            want = self.residents[i].roomType
            return f"No free bed in a {want}-seater room" if want else "No free beds"
        if any(len(self.members[r]) < self.cap[r] for r in typed):
            return "Every free bed breaks a smoking or drinking dealbreaker"
        return "All suitable beds were filled"


def allocate(residents, rooms, weights, partners=(), time_budget=4.0):
    started = time.monotonic()
    st = _State(residents, rooms, weights, partners)
    st.first_come()
    baseline = st.metrics()
    starts = [([list(m) for m in st.members], list(st.where))]

    st.greedy()
    greedy = st.metrics()
    starts.append(([list(m) for m in st.members], list(st.where)))
    st.assignment_rounds()
    starts.append(([list(m) for m in st.members], list(st.where)))

    best = None
    for k, (members, where) in enumerate(starts, 1):
        st.members, st.where = members, where
        st.improve(started + time_budget * k / len(starts))
        result = (st.objective(), [list(m) for m in st.members], list(st.where))
        if best is None or result[0] > best[0]:
            best = result
    _, st.members, st.where = best

    out = []
    for r, room in enumerate(rooms):
        added = [i for i in st.members[r] if i < st.n]
        if not added:
            continue
        group, pairs = st.members[r], []
        for x in range(len(group)):
            for y in range(x + 1, len(group)):
                a, b = st.people[group[x]], st.people[group[y]]
                pairs.append({"a": a.id, "b": b.id, "score": round(float(st.raw[group[x], group[y]])),
                              **explain(pair_distances(a, b))})
        out.append({
            "roomId": room.id,
            "added": [st.people[i].id for i in added],
            "score": min((p["score"] for p in pairs), default=None),
            "pairs": pairs,
        })
    return {
        "rooms": out,
        "unplaced": [{"userId": residents[i].id, "reason": st.reason(i)} for i in range(st.n) if st.where[i] < 0],
        "metrics": {
            "optimised": st.metrics(),
            "greedy": greedy,
            "firstCome": baseline,
            "partnersRequested": len(st.partners),
            "partnersKept": sum(st.where[a] >= 0 and st.where[a] == st.where[b] for a, b in st.partners),
            "milliseconds": round((time.monotonic() - started) * 1000),
        },
    }
