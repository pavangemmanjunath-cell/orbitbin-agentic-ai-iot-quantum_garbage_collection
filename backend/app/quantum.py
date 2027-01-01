# OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
"""Quantum-inspired route planner (path-integral annealing). It runs on an ordinary computer.

The same method as shared/core/quantum.js, where the idea is explained. Regions are planned in
parallel, one process each.
"""
import math
from concurrent.futures import ProcessPoolExecutor

from .shared import CONFIG


def random(seed):
    a = seed & 0xFFFFFFFF

    def draw():
        nonlocal a
        a = (a + 0x6D2B79F5) & 0xFFFFFFFF
        t = ((a ^ (a >> 15)) * (a | 1)) & 0xFFFFFFFF
        t ^= (t + ((t ^ (t >> 7)) * (t | 61) & 0xFFFFFFFF)) & 0xFFFFFFFF
        return (t ^ (t >> 14)) / 4294967296
    return draw


def distances(points):
    return [[math.sqrt(((a[1] - b[1]) * 108.4) ** 2 + ((a[0] - b[0]) * 110.6) ** 2) * 1.3 for b in points] for a in points]


def cost(tour, d, room):
    km, over, load = 0.0, 0, 0
    for i, a in enumerate(tour):
        km += d[a][tour[i + 1 if i + 1 < len(tour) else 0]]
        if a == 0:
            over += max(0, load - room)
            load = 0
        else:
            load += 1
    over += max(0, load - room)
    return km, over, km + over * 25


def nearest(d, trucks, room):
    left, tour = list(range(1, len(d))), []
    for t in range(trucks):
        tour.append(0)
        at = 0
        for _ in range(min(room, math.ceil(len(left) / (trucks - t)))):
            if not left:
                break
            at = min(left, key=lambda j: d[at][j])
            tour.append(at)
            left.remove(at)
    return tour + left


def _change(tour, rnd):
    m = len(tour)
    i, j = 1 + int(rnd() * (m - 1)), 1 + int(rnd() * (m - 1))
    out = tour[:]
    if rnd() < 0.5:
        a, b = min(i, j), max(i, j)
        out[a:b + 1] = out[a:b + 1][::-1]
    else:
        out.insert(j, out.pop(i))
    return out


def _edges(tour):
    return {(a, b) if a < b else (b, a) for a, b in zip(tour, tour[1:] + tour[:1])}


def anneal(points, trucks, room, replicas, moves, seed, coupling):
    n, d = len(points), distances(points)
    start = nearest(d, trucks, room)
    if n < 3:
        return start, *cost(start, d, room)
    rnd = random(seed)
    plans = [start[:] for _ in range(replicas)]
    costs = [cost(p, d, room)[2] for p in plans]
    marks = [_edges(p) for p in plans]
    best, best_cost, scale = start, costs[0], costs[0] / n
    rounds = max(1, moves // replicas)
    for r in range(rounds):
        s = r / rounds
        heat = scale * 0.5 * (1 - s) ** 2 + scale * 0.002
        pull = coupling * scale * 0.05 * s * s
        for k in range(replicas):
            new = _change(plans[k], rnd)
            c = cost(new, d, room)[2]
            gain, e = c - costs[k], None
            if replicas > 1 and pull > 0 and gain < heat * 12 + pull * 8:
                e, up, down = _edges(new), marks[(k + 1) % replicas], marks[(k + replicas - 1) % replicas]
                gain -= pull * (len(e & up) + len(e & down) - len(marks[k] & up) - len(marks[k] & down))
            if gain <= 0 or rnd() < math.exp(-gain / heat):
                plans[k], costs[k] = new, c
                if replicas > 1:
                    marks[k] = e or _edges(new)
                if c < best_cost:
                    best, best_cost = new, c
    return best, *cost(best, d, room)


def plan_region(depot, stops):
    o = CONFIG["planner"]
    points = [depot, *([s["lat"], s["lon"]] for s in stops)]
    trucks = math.ceil(len(stops) / o["room"])
    first = nearest(distances(points), trucks, o["room"])
    flat = anneal(points, trucks, o["room"], 1, o["movesPerStop"] * len(stops), o["seed"], 0)
    tour, km, _, _ = anneal(points, trucks, o["room"], o["copies"], o["movesPerStop"] * len(stops) * o["copies"], o["seed"], o["pull"])
    routes = []
    for x in tour:
        if x == 0:
            routes.append([])
        else:
            routes[-1].append(x - 1)
    return {"routes": [r for r in routes if r], "km": {"nearest": cost(first, distances(points), o["room"])[0], "annealing": flat[1], "quantum": km}}


_pool = None


def plan_all(stops_by_region):
    """Plan every region at the same time. Small jobs stay in this process."""
    global _pool
    jobs = {r: s for r, s in stops_by_region.items() if s}
    depots = [CONFIG["regions"][r]["depot"] for r in jobs]
    if sum(len(s) for s in jobs.values()) < 30:
        done = map(plan_region, depots, jobs.values())
    else:
        _pool = _pool or ProcessPoolExecutor()
        done = _pool.map(plan_region, depots, jobs.values())
    return {r: {"stops": s, **x} for (r, s), x in zip(jobs.items(), done)}
