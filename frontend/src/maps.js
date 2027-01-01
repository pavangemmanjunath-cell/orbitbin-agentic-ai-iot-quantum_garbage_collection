// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// Free map services. Nominatim finds an address, OSRM draws the road. Both belong to the
// OpenStreetMap world, need no key, and allow light use only: one request for each user action.
// For a busy service, run your own copy and change these two addresses.
const FIND = "https://nominatim.openstreetmap.org/search";
const ROAD = "https://router.project-osrm.org/route/v1/driving";
const BOX = "77.30,13.24,77.92,12.68";

export async function findPlace(text) {
  const u = `${FIND}?${new URLSearchParams({ q: text, format: "jsonv2", limit: 5, countrycodes: "in", viewbox: BOX, bounded: 1 })}`;
  const r = await fetch(u, { signal: AbortSignal.timeout(9000) });
  if (!r.ok) throw new Error(`The address search answered ${r.status}.`);
  return (await r.json()).map((x) => ({ lat: Number(x.lat), lon: Number(x.lon), name: x.display_name }));
}

// The road from a to b as [lat, lon] points. A straight line when the service does not answer.
const roads = new Map();
export function findRoad(a, b) {
  const key = `${a};${b}`;
  if (!roads.has(key)) roads.set(key, fetch(`${ROAD}/${a[1]},${a[0]};${b[1]},${b[0]}?overview=full&geometries=geojson`, { signal: AbortSignal.timeout(9000) })
    .then((r) => r.json()).then((j) => ({ path: j.routes[0].geometry.coordinates.map(([x, y]) => [y, x]), real: true })).catch(() => ({ path: [a, b], real: false })));
  return roads.get(key);
}

// The point that lies at a share (0 to 1) of the way.
export function along(path, share) {
  const step = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
  let left = step.reduce((a, b) => a + b, 0) * Math.max(0, Math.min(1, share));
  for (let i = 0; i < step.length; i++) { if (left <= step[i] && step[i]) { const k = left / step[i]; return [path[i][0] + (path[i + 1][0] - path[i][0]) * k, path[i][1] + (path[i + 1][1] - path[i][1]) * k]; } left -= step[i]; }
  return path.at(-1);
}
