// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// Quantum-inspired route planner: path-integral annealing, also called simulated quantum annealing.
// It runs on an ordinary computer. It copies one idea from quantum annealing: several copies of the
// plan ("replicas") are changed side by side, and a coupling, strong at the end and weak at the
// start, pulls neighbouring copies together. Early on, a copy can leave a bad plan because its
// neighbours still hold other ones. No quantum computer is used and no quantum speed-up is claimed.
//
// Plan: every truck starts and ends at the depot, and each stop is visited once. The order is one
// list in which 0 marks the depot between two trucks.

// The same random numbers in JavaScript and Python (mulberry32), so both give the same plan.
export function random(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Kilometres on a flat map, times 1.3 for real streets. points[0] is the depot.
export function distances(points) {
  const n = points.length;
  const d = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const y = (points[i][0] - points[j][0]) * 110.6; const x = (points[i][1] - points[j][1]) * 108.4; d[i * n + j] = Math.sqrt(x * x + y * y) * 1.3; }
  return d;
}

// Length of the plan, plus a penalty for a truck with too many stops.
export function cost(tour, d, n, room) {
  let km = 0;
  let over = 0;
  let load = 0;
  for (let i = 0; i < tour.length; i++) {
    const a = tour[i];
    km += d[a * n + tour[(i + 1) % tour.length]];
    if (a === 0) { over += Math.max(0, load - room); load = 0; } else load++;
  }
  over += Math.max(0, load - room);
  return { km, over, total: km + over * 25 };
}

// Simple start: always drive to the nearest stop that is left.
export function nearest(points, trucks, room) {
  const n = points.length;
  const d = distances(points);
  const left = new Set(Array.from({ length: n - 1 }, (_, i) => i + 1));
  const tour = [];
  for (let t = 0; t < trucks; t++) {
    tour.push(0);
    let at = 0;
    const take = Math.min(room, Math.ceil(left.size / (trucks - t)));
    for (let k = 0; k < take; k++) { let best = -1; for (const j of left) if (best < 0 || d[at * n + j] < d[at * n + best]) best = j; if (best < 0) break; tour.push(best); left.delete(best); at = best; }
  }
  for (const j of left) tour.push(j);
  return tour;
}

// Two kinds of change: turn a part of the order round, or move one stop.
function change(tour, rnd) {
  const m = tour.length;
  const i = 1 + Math.floor(rnd() * (m - 1));
  const j = 1 + Math.floor(rnd() * (m - 1));
  const out = tour.slice();
  if (rnd() < 0.5) { for (let a = Math.min(i, j), b = Math.max(i, j); a < b; a++, b--) { const x = out[a]; out[a] = out[b]; out[b] = x; } } else { const [x] = out.splice(i, 1); out.splice(j, 0, x); }
  return out;
}
const edges = (tour, n) => { const s = new Set(); for (let i = 0; i < tour.length; i++) { const a = tour[i]; const b = tour[(i + 1) % tour.length]; s.add(a < b ? a * n + b : b * n + a); } return s; };
const shared = (a, b) => { let k = 0; for (const e of a) if (b.has(e)) k++; return k; };

// replicas = 1 and coupling = 0 is ordinary simulated annealing, used for comparison.
export function anneal(points, { trucks = 2, room = 30, replicas = 8, moves = 40000, seed = 7, coupling = 1 } = {}) {
  const n = points.length;
  const d = distances(points);
  const start = nearest(points, trucks, room);
  if (n < 3) return { tour: start, ...cost(start, d, n, room) };
  const rnd = random(seed);
  const plans = Array.from({ length: replicas }, () => start.slice());
  const costs = plans.map((t) => cost(t, d, n, room).total);
  const marks = plans.map((t) => edges(t, n));
  let best = start;
  let bestCost = costs[0];
  const scale = costs[0] / n;
  const rounds = Math.max(1, Math.floor(moves / replicas));
  for (let r = 0; r < rounds; r++) {
    const s = r / rounds;
    const heat = scale * 0.5 * (1 - s) ** 2 + scale * 0.002;
    const pull = coupling * scale * 0.05 * s * s;                       // the field fades, so the copies come together
    for (let k = 0; k < replicas; k++) {
      const next = change(plans[k], rnd);
      const c = cost(next, d, n, room).total;
      let gain = c - costs[k];
      let e = null;
      // Far too bad to be taken, whatever the neighbours say: skip the slow part.
      if (replicas > 1 && pull > 0 && gain < heat * 12 + pull * 8) {
        e = edges(next, n);
        const up = marks[(k + 1) % replicas];
        const down = marks[(k + replicas - 1) % replicas];
        gain -= pull * (shared(e, up) + shared(e, down) - shared(marks[k], up) - shared(marks[k], down));
      }
      if (gain <= 0 || rnd() < Math.exp(-gain / heat)) {
        plans[k] = next; costs[k] = c; marks[k] = replicas > 1 ? e || edges(next, n) : marks[k];
        if (c < bestCost) { bestCost = c; best = next; }
      }
    }
  }
  return { tour: best, ...cost(best, d, n, room) };
}

// Split the order into one list of stops for each truck.
export function routes(tour) {
  const out = [];
  for (const x of tour) if (x === 0) out.push([]); else out.at(-1).push(x);
  return out.filter((r) => r.length);
}

// The methods on the same job. Plain annealing makes as many changes as one copy does:
// the copies can run side by side, so both take about the same time on enough processors.
export function compare(points, o) {
  const d = distances(points);
  const first = nearest(points, o.trucks, o.room);
  const flat = anneal(points, { ...o, moves: Math.floor(o.moves / o.replicas), replicas: 1, coupling: 0 });
  const quantum = anneal(points, o);
  return { nearest: cost(first, d, points.length, o.room).km, annealing: flat.km, quantum: quantum.km, over: quantum.over, tour: quantum.tour };
}
