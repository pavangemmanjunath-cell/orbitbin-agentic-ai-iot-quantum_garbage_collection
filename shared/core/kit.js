// OrbitBin Agent Kit. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// The part that knows nothing about waste. Any field service can use it: parcels, water
// tankers, street lights. A message has a sender, a receiver, a type and a due time.
// Machines in the field need a link; without one their messages wait, and nothing is lost.

// links: { name: {label, ms, kbps, maxKb?} }.  paths: { device: [link or "via:otherDevice", ...] } in order of choice.
export function findRoute(device, kb, net, links, paths) {
  for (const step of paths[device]) {
    const [link, via] = step.split(">");
    if (!(link.startsWith("sat") ? net.satellite : net[link])) continue;
    if (links[link].maxKb && kb > links[link].maxKb) continue;
    const next = via ? findRoute(via, kb, net, links, paths) : null;
    if (next && !next.path.length) continue;
    const path = next ? [link, ...next.path] : [link];
    return { path, ms: Math.round(path.reduce((n, q) => n + links[q].ms, 0) + (kb * 8000) / Math.min(...path.map((q) => links[q].kbps))) };
  }
  return { path: [], ms: null };
}

export function makeBus({ handlers, field, desk, links, paths, find, kb = () => 0.2, keep = 120 }) {
  const crosses = (m) => (field.includes(m.from) && desk.includes(m.to)) || (field.includes(m.to) && desk.includes(m.from));
  const route = (m, w) => findRoute(field.includes(m.from) ? m.from : m.to, kb(m), w.net, links, paths);
  const send = (w, from, to, type, job, text, data = null, extra = {}, due = w.now) => { w.queue.push({ n: w.next++, due, from, to, type, job, text, data, ...extra }); };
  // Deliver everything that is due. Each agent answers with new messages.
  function deliver(w) {
    for (let guard = 0; guard < 500; guard++) {
      w.queue.sort((a, b) => a.due - b.due || a.n - b.n);
      const i = w.queue.findIndex((m) => m.due <= w.now && !(crosses(m) && !route(m, w).path.length));
      if (i < 0) return;
      const [m] = w.queue.splice(i, 1);
      const way = crosses(m) ? route(m, w) : null;
      w.bus.unshift({ at: w.now, from: m.from, to: m.to, type: m.type, text: m.text, job: m.job, via: way?.path || [], ms: way?.ms ?? null, late: Boolean(way && w.now > m.due) });
      w.bus.length = Math.min(w.bus.length, keep);
      handlers[m.to]?.(m, w, {
        job: (x) => find(w, x.job),
        post: (from, to, type, id, text, data, extra) => send(w, from, to, type, id, text, data, extra),
        later: (min, from, to, type, id, text, data) => send(w, from, to, type, id, text, data, {}, w.now + min),
      });
    }
  }
  return { send, deliver };
}
