// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// The world and the only ways to change it. The browser and the server run this same file.
import { CONFIG } from "./config.js";
import { AGENTS, BUS, bags, route, say, yardReport } from "./agents.js";
import { compare, routes } from "./quantum.js";
import { km, wardAt } from "./geo.js";
import { WARDS } from "./wards.js";

const DAY = 1440;
export const clock = (t) => `${String(Math.floor((t % DAY) / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
export const dayOf = (t) => Math.floor(t / DAY) + 1;
export const when = (t) => `Day ${dayOf(t)}, ${clock(t)}`;

export const PEOPLE = [
  { id: "arjun", name: "Arjun", role: "resident" },
  { id: "lakshmi", name: "Lakshmi", role: "resident" },
  { id: "meena", name: "Meena", role: "operator" },
  { id: "control", name: "Control desk", role: "control" },
];

export function newWorld() {
  return {
    v: 3, now: 4 * 60 + 30, next: 1,
    wallets: Object.fromEntries(PEOPLE.filter((p) => p.role === "resident").map((p) => [p.id, { balance: CONFIG.startBalance, ledger: [] }])),
    homes: { arjun: { lat: 12.9116, lon: 77.6389 }, lakshmi: { lat: 13.0035, lon: 77.5709 } },
    providers: structuredClone(CONFIG.providers), yards: structuredClone(CONFIG.yards),
    spots: CONFIG.spots.map(({ bags, habit, ...s }) => ({ ...s, perDay: bags, habit, camera: true, left: 0, handed: 0, owed: 0, hours: new Array(24).fill(0), noticeUntil: 0, told: false, torn: 0 })), act: CONFIG.street.act,
    cases: [], seen: {}, events: [], pickups: [], queue: [], bus: [], delivered: {}, keptFromYard: 0,
    net: { tower: true, hub: true, phone: true, satellite: true }, plan: null, dronesApproved: false,
  };
}

const { send, deliver } = BUS;

// ---- booking -----------------------------------------------------------
export function nextTimes(w) {
  const out = [];
  for (let d = 0; d < 2; d++) for (const r of CONFIG.rounds) {
    const t = Math.floor(w.now / DAY) * DAY + d * DAY + r;
    if (t > w.now + 5) out.push(t);
  }
  return out.slice(0, 4);
}

const whole = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;

// Checks a request without changing anything. The form, the assistant and the server all use it.
export function checkBooking(w, user, r) {
  const no = (reason) => ({ ok: false, reason });
  if (!w.wallets[user]) return no("Sign in as a resident first.");
  if (!Number.isFinite(r.lat) || !Number.isFinite(r.lon)) return no("Set the pickup point first.");
  const ward = wardAt(r.lat, r.lon);
  if (!ward) return no("This point is outside the service area.");
  const items = {};
  for (const s of Object.keys(CONFIG.streams)) { const n = r.items?.[s] ?? 0; if (!whole(n, 6)) return no("Use 0 to 6 bags of each kind."); items[s] = n; }
  const sell = {};
  for (const s of Object.keys(CONFIG.sell)) { const n = r.sell?.[s] ?? 0; if (!whole(n, 20)) return no("Use 0 to 20 bundles."); sell[s] = n; }
  if (!bags(items) && !Object.values(sell).some(Boolean)) return no("Add at least one bag, or something to sell.");
  const mode = r.mode === "demand" ? "demand" : "round";
  const provider = w.providers.find((p) => p.id === (mode === "round" ? "city" : r.provider || "city"));
  if (!provider?.approved) return no("This provider is not approved by the city right now.");
  if (!provider.regions.includes(ward.r)) return no(`${provider.name} does not serve the ${CONFIG.regions[ward.r].label} region.`);
  let at;
  let price = 0;
  if (mode === "round") {
    at = r.at ?? nextTimes(w)[0];
    if (!nextTimes(w).includes(at)) return no("Pick one of the next rounds.");
  } else {
    const o = CONFIG.onDemand;
    at = r.at ?? w.now;
    if (!Number.isInteger(at) || at < w.now || at > w.now + 2 * DAY) return no("Pick a time in the next two days.");
    if (at % DAY < o.from) at += o.from - (at % DAY);
    if (at % DAY > o.to) return no(`On-demand pickup runs from ${clock(o.from)} to ${clock(o.to)}.`);
    price = provider.price + Math.max(0, bags(items) - o.includedBags) * o.extraBag;
    const held = w.pickups.filter((p) => p.user === user && p.status !== "cancelled" && !p.doneAt).reduce((n, p) => n + p.price, 0);
    if (w.wallets[user].balance - held < price) return no(`This pickup costs \u20b9${price} and your free wallet balance is \u20b9${w.wallets[user].balance - held}. Top up, sell paper or bottles, or use a free round.`);
  }
  const credit = Object.entries(sell).reduce((n, [k, v]) => n + v * CONFIG.sell[k].pay, 0);
  return { ok: true, ward: ward.name, region: ward.r, items, sell, mode, provider: provider.id, providerName: provider.name, at, when: when(at), price, credit };
}

// ---- route planning ------------------------------------------------------
// Pickups, street spots and events that wait for a truck, by region.
export function openStops(w) {
  const out = Object.fromEntries(Object.keys(CONFIG.regions).map((r) => [r, []]));
  for (const p of w.pickups) if (p.status === "booked") out[p.region].push({ lat: p.lat, lon: p.lon, what: "pickup" });
  for (const s of w.spots) if (s.left) out[s.region].push({ lat: s.lat, lon: s.lon, what: "street" });
  for (const e of w.events) if (e.status === "waiting for the count") out[e.region].push({ lat: e.lat, lon: e.lon, what: "event" });
  return out;
}
export function planRegion(id, stops) {
  const o = CONFIG.planner;
  const r = compare([CONFIG.regions[id].depot, ...stops.map((s) => [s.lat, s.lon])], { trucks: Math.ceil(stops.length / o.room), room: o.room, replicas: o.copies, coupling: o.pull, moves: o.movesPerStop * stops.length * o.copies, seed: o.seed });
  return { routes: routes(r.tour).map((t) => t.map((i) => i - 1)), km: { nearest: r.nearest, annealing: r.annealing, quantum: r.quantum } };
}

// ---- events --------------------------------------------------------------
export const eventBill = ({ bins, street, flowers }) => { const e = CONFIG.events; return e.base + bins * e.bin + street * e.street + flowers * e.flowers; };
export function checkEvent(w, user, r) {
  const no = (reason) => ({ ok: false, reason });
  if (!w.wallets[user]) return no("Sign in as a resident first.");
  const kind = Object.hasOwn(CONFIG.events.kinds, r.kind) ? CONFIG.events.kinds[r.kind] : null;
  if (!kind) return no("Choose what kind of event it is.");
  const ward = Number.isFinite(r.lat) && Number.isFinite(r.lon) ? wardAt(r.lat, r.lon) : null;
  if (!ward) return no("Set a point inside the service area.");
  if (!whole(r.guests, 20000) || r.guests < 10) return no("Use 10 to 20,000 guests.");
  if (!Number.isInteger(r.start) || !Number.isInteger(r.end) || r.start < w.now || r.end <= r.start || r.end - r.start > DAY || r.start > w.now + 30 * DAY) return no("Choose a start in the next 30 days and an end after it, within one day.");
  const provider = w.providers.find((p) => p.id === (r.provider || "city"));
  if (!provider?.approved) return no("This provider is not approved by the city right now.");
  if (!provider.regions.includes(ward.r)) return no(`${provider.name} does not serve the ${CONFIG.regions[ward.r].label} region.`);
  const part = (x) => Math.ceil((r.guests * x) / 100);
  const estimate = { bins: part(kind.bins), street: part(kind.street), flowers: part(kind.flowers) };
  return { ok: true, kind: r.kind, name: String(r.name || kind.label).slice(0, 60), guests: r.guests, ward: ward.name, region: ward.r, start: r.start, end: r.end, when: `${when(r.start)} to ${clock(r.end)}`, provider: provider.id, providerName: provider.name, estimate, quote: eventBill(estimate) };
}

const ACTS = {
  book(w, who, r) {
    const c = checkBooking(w, who.id, r);
    if (!c.ok) return c;
    const photo = cleanPhoto(r.photo, r);
    const p = {
      id: `P${w.next++}`, user: who.id, lat: r.lat, lon: r.lon, ward: c.ward, region: c.region, note: String(r.note || "").slice(0, 140),
      access: r.access === "stairs" ? "stairs" : "gate", items: c.items, sell: c.sell, mode: c.mode, provider: c.provider, at: c.at, price: c.price,
      photo, status: "booked", leftAt: null, eta: null, arrivedAt: null, machine: null, review: null, final: null, notices: [], madeAt: w.now,
    };
    w.pickups.unshift(p);
    w.homes[who.id] = { lat: p.lat, lon: p.lon };
    send(w, "user", "dispatch", "BOOK", p.id, `${say(p.items)} at ${p.ward}, ${when(p.at)}.`, null, {}, Math.max(w.now, p.at - CONFIG.onDemand.travelMin));
    return { ok: true, id: p.id, ...c };
  },
  photo(w, who, { id, photo }) {
    const p = w.pickups.find((x) => x.id === id && x.user === who.id);
    if (!p) return { ok: false, reason: "No such pickup." };
    if (!["booked", "on the way"].includes(p.status)) return { ok: false, reason: "It is too late to change the picture." };
    const clean = cleanPhoto(photo, p);
    if (!clean) return { ok: false, reason: "This picture could not be read." };
    p.photo = clean;
    return { ok: true, id };
  },
  cancel(w, who, { id }) {
    const p = w.pickups.find((x) => x.id === id && x.user === who.id);
    if (!p) return { ok: false, reason: "No such pickup." };
    if (p.status !== "booked") return { ok: false, reason: "The truck has already started, so this pickup cannot be cancelled." };
    p.status = "cancelled";
    w.queue = w.queue.filter((m) => m.job !== id);
    return { ok: true, id };
  },
  // The human in the loop: load (with the counts they see) or leave, with a message to the resident.
  decide(w, who, { id, choice, items, sell, message }) {
    const p = w.pickups.find((x) => x.id === id);
    if (!p?.review || p.review.by) return { ok: false, reason: "This pickup is not waiting for a person." };
    if (!["load", "leave"].includes(choice)) return { ok: false, reason: "Choose load or leave." };
    const text = String(message || "").slice(0, 200);
    if (choice === "leave" && !text) return { ok: false, reason: "Tell the resident why the bag stays." };
    const counts = Object.fromEntries(Object.keys(CONFIG.streams).map((k) => [k, items?.[k] ?? p.items[k]]));
    const sold = Object.fromEntries(Object.keys(CONFIG.sell).map((k) => [k, sell?.[k] ?? p.sell[k]]));
    if (!Object.values(counts).every((n) => whole(n, 12)) || !Object.values(sold).every((n) => whole(n, 20))) return { ok: false, reason: "Use whole numbers for the counts." };
    Object.assign(p.review, { by: who.name, choice, at: w.now, message: text });
    p.status = choice === "load" ? "being loaded" : "being left";
    p.final = choice === "load" ? counts : {};
    p.sellFinal = choice === "load" ? sold : {};
    if (text) send(w, "human", "user", "NOTICE", id, text);
    const device = p.machine === "crew" ? "truck" : p.machine;
    const type = device === "truck" ? choice.toUpperCase() : `DO_${choice.toUpperCase()}`;
    send(w, "human", device, type, id, `${who.name}: ${choice === "load" ? "load it" : "leave it"}.`);
    deliver(w);
    return { ok: true, id, choice };
  },
  topup(w, who, { amount }) {
    if (!w.wallets[who.id] || !whole(amount, 500) || !amount) return { ok: false, reason: "Top up between \u20b91 and \u20b9500." };
    w.wallets[who.id].balance += amount;
    w.wallets[who.id].ledger.unshift({ at: w.now, amount, text: "Demo top-up, no real payment" });
    return { ok: true, balance: w.wallets[who.id].balance };
  },
  links(w, who, p) {
    for (const k of ["tower", "hub", "phone", "satellite"]) if (typeof p[k] === "boolean") w.net[k] = p[k];
    deliver(w);
    return { ok: true, net: w.net };
  },
  // The optimiser plans all open stops, one region after the other. Browsers can do the regions in parallel.
  plan(w) {
    const regions = {};
    for (const [id, stops] of Object.entries(openStops(w))) if (stops.length) regions[id] = { stops, ...planRegion(id, stops) };
    const n = Object.values(regions).reduce((k, r) => k + r.stops.length, 0);
    if (!n) return { ok: false, reason: "There are no open stops to plan." };
    w.plan = { at: w.now, regions };
    const sum = (k) => Object.values(regions).reduce((t, r) => t + r.km[k], 0);
    send(w, "dispatch", "optimiser", "STOPS", null, `${n} open stops in ${Object.keys(regions).length} regions.`);
    send(w, "optimiser", "truck", "PLAN", null, `New order for all trucks: ${sum("quantum").toFixed(1)} km instead of ${sum("nearest").toFixed(1)} km.`);
    deliver(w);
    return { ok: true, stops: n, km: Math.round(sum("quantum") * 10) / 10, before: Math.round(sum("nearest") * 10) / 10 };
  },
  drones(w, who, { approved }) { w.dronesApproved = approved === true; return { ok: true }; },
  provider(w, who, { id, approved }) {
    const p = w.providers.find((x) => x.id === id);
    if (!p) return { ok: false, reason: "No such provider." };
    p.approved = approved === true;
    return { ok: true };
  },
  cover(w, who, { yard }) {
    const y = w.yards.find((x) => x.id === yard);
    if (!y) return { ok: false, reason: "No such yard." };
    y.temp_c = Math.min(y.temp_c, 42);
    y.methane_pct = Math.min(y.methane_pct, 0.6);
    send(w, "control", "yard", "COVERED", null, `${y.name}: crew covered the hot spot and opened the gas wells.`);
    deliver(w);
    return { ok: true };
  },
  notice(w, who, { spot }) {
    const s = w.spots.find((x) => x.id === spot);
    if (!s) return { ok: false, reason: "No such street spot." };
    s.noticeUntil = w.now + CONFIG.street.noticeDays * DAY;
    send(w, "control", "user", "AREA_NOTICE", null, `To everyone within ${CONFIG.street.noticeKm} km: ${noticeText(w, s)}`);
    deliver(w);
    return { ok: true, ward: s.ward };
  },
  clean(w, who, { spot }) {
    const s = w.spots.find((x) => x.id === spot);
    if (!s) return { ok: false, reason: "No such street spot." };
    const bagsTaken = s.left;
    s.left = 0;
    s.torn = 0;
    s.told = false;
    send(w, "control", "dispatch", "CLEAN", null, `Crew takes ${bagsTaken} bag(s) from the street near ${s.ward}.`);
    deliver(w);
    return { ok: true, bags: bagsTaken };
  },
  // Opening a number plate is always written down, with a name and a reason.
  plate(w, who, { id, reason }) {
    const c = w.cases.find((x) => x.id === id);
    const why = String(reason || "").trim().slice(0, 100);
    if (!c) return { ok: false, reason: "No such case." };
    if (why.length < 4) return { ok: false, reason: "Write why you need the number plate." };
    c.open = true;
    c.log.push({ at: w.now, text: `${who.name} opened the plate: ${why}` });
    return { ok: true };
  },
  judge(w, who, { id, choice }) {
    const c = w.cases.find((x) => x.id === id);
    if (!c || c.status !== "waiting for an officer") return { ok: false, reason: "This case is closed or does not exist." };
    if (!["warn", "fine", "drop"].includes(choice)) return { ok: false, reason: "Choose warn, fine or drop." };
    if (choice !== "drop" && !c.open) return { ok: false, reason: "Open the number plate first, so the letter goes to the right owner." };
    if (choice === "fine" && !c.before) return { ok: false, reason: "A first case gets a warning with a pickup offer. A fine comes with the second case." };
    if (choice !== "drop") w.seen[c.plate] = (w.seen[c.plate] || 0) + 1;
    c.status = { warn: "warning sent", fine: "fine sent", drop: "dropped" }[choice];
    c.amount = choice === "fine" ? CONFIG.street.fine : 0;
    c.log.push({ at: w.now, text: `${who.name}: ${c.status}${choice === "fine" ? `, \u20b9${c.amount}, appeal within ${CONFIG.street.appealDays} days` : choice === "warn" ? ", with an offer to book a pickup" : ""}` });
    send(w, "control", "user", "CASE", null, `Case ${c.id}: ${c.status}.`);
    deliver(w);
    return { ok: true, status: c.status };
  },
  bookEvent(w, who, r) {
    const c = checkEvent(w, who.id, r);
    if (!c.ok) return c;
    const e = { id: `E${w.next++}`, user: who.id, kind: c.kind, name: c.name, guests: c.guests, lat: r.lat, lon: r.lon, ward: c.ward, region: c.region, start: c.start, end: c.end, provider: c.provider, estimate: c.estimate, quote: c.quote, status: "booked", count: null, bill: null, by: null };
    w.events.unshift(e);
    send(w, "user", "event", "START", null, `${e.name}, ${e.guests} guests, near ${e.ward}.`, { event: e.id }, {}, e.start);
    return { ...c, id: e.id };
  },
  cancelEvent(w, who, { id }) {
    const e = w.events.find((x) => x.id === id && x.user === who.id);
    if (!e) return { ok: false, reason: "No such event." };
    if (e.status !== "booked") return { ok: false, reason: "The event has started, so it cannot be cancelled." };
    e.status = "cancelled";
    w.queue = w.queue.filter((m) => m.data?.event !== id);
    return { ok: true, id };
  },
  // A person counts the bags. The bill follows the count, never a weight.
  countEvent(w, who, { id, bins, street, flowers }) {
    const e = w.events.find((x) => x.id === id);
    if (e?.status !== "waiting for the count") return { ok: false, reason: "This event is not waiting for a count." };
    if (![bins, street, flowers].every((n) => whole(n, 2000))) return { ok: false, reason: "Use whole numbers for the counts." };
    e.count = { bins, street, flowers };
    e.bill = eventBill(e.count);
    e.by = who.name;
    e.status = "bill sent";
    const plant = CONFIG.plants.find((p) => p.id === CONFIG.regions[e.region].compost);
    w.delivered[plant.id] = (w.delivered[plant.id] || 0) + flowers;
    send(w, "human", "event", "COUNTED", null, `${who.name} counted ${bins + street + flowers} bags after ${e.name}. Bill: \u20b9${e.bill}.`, { event: e.id });
    deliver(w);
    return { ok: true, bill: e.bill };
  },
  share(w, who, { act: part }) {
    if (!(part >= 0 && part <= 0.9)) return { ok: false, reason: "Use a share from 0 to 90%." };
    w.act = part;
    return { ok: true };
  },
  // Anyone signed in can report a pile. Nobody is named.
  report(w, who, { lat, lon, bags: n }) {
    const ward = Number.isFinite(lat) && Number.isFinite(lon) ? wardAt(lat, lon) : null;
    if (!ward) return { ok: false, reason: "This point is outside the service area." };
    if (!whole(n, 50) || !n) return { ok: false, reason: "Say how many bags, from 1 to 50." };
    let s = w.spots.find((x) => km([x.lat, x.lon], [lat, lon]) < 0.3);
    if (!s) {
      if (w.spots.length >= 60) return { ok: false, reason: "The list is full. Please tell the control room." };
      s = { id: `S${w.next++}`, ward: ward.name, region: ward.r, lat, lon, perDay: 0, habit: "none", camera: false, left: 0, handed: 0, owed: 0, hours: new Array(24).fill(0), noticeUntil: 0, told: true, torn: 0 };
      w.spots.push(s);
    }
    s.left += n;
    s.hours[Math.floor(w.now / 60) % 24] += n;
    send(w, "user", "control", "REPORT", null, `${n} bag(s) reported near ${s.ward}.`);
    deliver(w);
    return { ok: true, spot: s.id, ward: s.ward };
  },
  // Move the demo clock. Yards change once a day.
  tick(w, who, { minutes }) {
    const end = w.now + Math.max(0, Math.min(DAY, Math.round(minutes || 0)));
    while (w.now < end) {
      const due = w.queue.filter((m) => m.due > w.now).map((m) => m.due);
      const midnight = (Math.floor(w.now / DAY) + 1) * DAY;
      const hour = (Math.floor(w.now / 60) + 1) * 60;
      const to = Math.min(end, hour, ...due);
      w.now = to;
      if (to === hour) newHour(w);
      if (to === midnight) newDay(w);
      deliver(w);
    }
    return { ok: true, now: w.now };
  },
};

// Street cameras count bags, never people. After a notice, part of the bags are handed over instead.
function newHour(w) {
  const h = (Math.floor(w.now / 60) + 23) % 24;                              // the hour that just ended
  if (CONFIG.street.vehicles[dayOf(w.now) % CONFIG.street.vehicles.length].hour === h) vehicles(w);
  for (const s of w.spots) {
    s.owed += s.perDay * (CONFIG.street.habit[s.habit]?.[h] || 0);
    const n = Math.floor(s.owed + 1e-9);
    s.owed -= n;
    for (let i = 0; i < n; i++) {
      s.share = (s.share || 0) + (w.now <= s.noticeUntil ? w.act : 0);
      if (s.share >= 1) { s.share -= 1; s.handed++; } else { s.left++; s.hours[h]++; }
    }
    // Bags that lie there at night are torn open by street dogs, and the waste spreads.
    if (h === CONFIG.street.dogHour && s.left > s.torn) {
      const torn = Math.ceil((s.left - s.torn) * CONFIG.street.dogShare);
      s.torn += torn;
      send(w, "camera", "control", "DOGS", null, `Street dogs tore ${torn} bag(s) near ${s.ward}. Send a crew before the morning.`);
    }
    if (s.left >= CONFIG.street.alertAt && !s.told) {
      s.told = true;
      send(w, "camera", "control", "SPOT", null, `${s.left} bags are lying near ${s.ward}. Most come around ${peak(s)}.`);
    }
  }
}
// Some waste comes by vehicle. The camera opens a case; only an officer may look at the plate and decide.
function vehicles(w) {
  const v = CONFIG.street.vehicles[dayOf(w.now) % CONFIG.street.vehicles.length];
  const s = w.spots.find((x) => x.id === v.spot);
  s.left += v.bags;
  s.hours[v.hour] += v.bags;
  w.cases.unshift({ id: `V${w.next++}`, at: w.now, spot: s.id, ward: s.ward, bags: v.bags, vehicle: v.kind, from: CONFIG.regions[v.from].label, plate: v.plate, before: w.seen[v.plate] || 0, status: "waiting for an officer", log: [] });
  w.cases.length = Math.min(w.cases.length, 40);
  send(w, "camera", "control", "VEHICLE", null, `A ${v.kind} left ${v.bags} bags near ${s.ward}. It came from the ${CONFIG.regions[v.from].label} side.`);
}
export const peak = (s) => { const day = CONFIG.street.habit[s.habit]; if (!day) return "no fixed hour"; const h = Number(Object.keys(day).reduce((a, b) => (day[b] > day[a] ? b : a))); return `${String(h).padStart(2, "0")}:00`; };
export const noticeText = (w, s) => `Bags are being left on the street near ${s.ward}. Nobody has to wait for the truck: book the free round at ${clock(nextTimes(w)[0])}, or pay on demand and choose your own time.`;

// Tonnes each yard gets in one day, from the published city totals, spread evenly over the wards.
function newDay(w) {
  const { wet, wetProcessed, dry, dryProcessed } = CONFIG.city;
  const toYard = wet - wetProcessed + dry - dryProcessed;
  const share = { Y1: 0.45, Y2: 0.2, Y3: 0.35 };
  for (const y of w.yards) {
    y.height_m = Math.round((y.height_m + (toYard * share[y.id]) / (0.8 * y.area_ha * 10000)) * 1000) / 1000;
    y.temp_c = Math.round((y.temp_c + (y.temp_c > 50 ? 1.5 : 0.3)) * 10) / 10;
  }
  send(w, "satellite", "yard", "SURVEY", null, "Daily height and heat picture of every yard.");
}

function cleanPhoto(photo, r) {
  if (!photo?.found) return null;
  const n = (x) => Math.max(0, Math.min(20, Math.round(+x || 0)));
  const found = Object.fromEntries(Object.keys(CONFIG.streams).map((s) => [s, n(photo.found[s])]));
  const picture = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]{100,120000}$/.test(photo.picture) ? photo.picture : /^img\/sample-[a-z]+\.jpg$/.test(photo.picture) ? photo.picture : null;
  const g = photo.gps;
  const gps = g && Number.isFinite(g.lat) && Number.isFinite(g.lon) ? { lat: g.lat, lon: g.lon, metres: Math.round(km([g.lat, g.lon], [r.lat, r.lon]) * 1000) } : null;
  const boxes = (Array.isArray(photo.boxes) ? photo.boxes : []).slice(0, 20).filter((b) => b.stream in CONFIG.streams && [b.x, b.y, b.w, b.h].every((v) => v >= 0 && v <= 1)).map(({ stream, x, y, w, h }) => ({ stream, x, y, w, h }));
  return { found, light: Math.max(0, Math.min(1, +photo.light || 0)), picture, gps, boxes };
}

export const ROLES = {
  book: ["resident"], photo: ["resident"], cancel: ["resident"], topup: ["resident"], decide: ["operator"],
  links: ["control"], plan: ["control"], drones: ["control"], provider: ["control"], cover: ["control"], notice: ["control"], clean: ["control"], plate: ["control"], judge: ["control"], bookEvent: ["resident"], cancelEvent: ["resident"], countEvent: ["operator"], share: ["control"], report: ["resident", "operator", "control"], tick: ["control", "operator", "resident"],
};

export function act(w, who, type, payload = {}) {
  if (!Object.hasOwn(ACTS, type)) return { ok: false, reason: "Unknown action." };
  if (!who || !ROLES[type].includes(who.role)) return { ok: false, reason: `Only ${ROLES[type].join(" or ")} accounts can do this.` };
  return ACTS[type](w, who, payload);
}

// What one person may see. Residents see only their own pickups; visitors see none.
export function viewFor(w, who) {
  const all = who && who.role !== "resident";
  const mine = all ? w.pickups : w.pickups.filter((p) => who && p.user === who.id);
  const ids = new Set(mine.map((p) => p.id));
  return {
    v: w.v, now: w.now, who: who || null, net: w.net, dronesApproved: w.dronesApproved, providers: w.providers, yards: yardReport(w),
    wallet: (who && w.wallets[who.id]) || null, home: (who && w.homes[who.id]) || null, pickups: mine, times: nextTimes(w),
    bus: w.bus.filter((m) => all || ids.has(m.job)), held: w.queue.filter((m) => m.due <= w.now && (all || ids.has(m.job))).length,
    spots: w.spots.map((s) => ({ ...s, peak: peak(s), noticeOn: w.now <= s.noticeUntil })), act: w.act, plan: !who || who.role === "resident" ? null : w.plan,
    // The plate stays hidden until an officer opens it.
    cases: who?.role === "control" ? w.cases.map((c) => ({ ...c, plate: c.open ? c.plate : null })) : [], caseCount: w.cases.length,
    events: who ? w.events.filter((e) => all || e.user === who.id) : [],
    areaNotices: who && w.homes[who.id] ? w.spots.filter((s) => w.now <= s.noticeUntil && km([s.lat, s.lon], [w.homes[who.id].lat, w.homes[who.id].lon]) <= CONFIG.street.noticeKm).map((s) => noticeText(w, s)) : [],
    totals: { active: w.pickups.filter((p) => !p.doneAt && p.status !== "cancelled").length, done: w.pickups.filter((p) => p.status === "collected").length, keptFromYard: w.keptFromYard, delivered: w.delivered },
    next: untilNext(w),
  };
}

// One region's share of the published city totals, spread evenly over its wards. An estimate.
export function regionReport(w, id) {
  const r = CONFIG.regions[id];
  const wards = WARDS.filter((x) => x.r === id).length;
  const share = wards / WARDS.length;
  const t = (n) => Math.round(n * share);
  const { wet, wetProcessed, dry, dryProcessed } = CONFIG.city;
  const name = (k) => CONFIG.plants.find((p) => p.id === k).name;
  return {
    id, region: r.label, wards, wetTonnes: t(wet), dryTonnes: t(dry), processedTonnes: t(wetProcessed + dryProcessed), toYardTonnes: t(wet - wetProcessed + dry - dryProcessed),
    yard: CONFIG.yards.find((y) => y.id === r.yard).name, compost: name(r.compost), energy: name(r.energy),
    providers: w.providers.filter((p) => p.regions.includes(id)).map((p) => ({ name: p.name, kind: p.kind, approved: p.approved, price: p.price })),
  };
}

// Minutes until something next happens, so the demo can skip the waiting.
export function untilNext(w) {
  const due = w.queue.map((m) => m.due).filter((t) => t > w.now);
  return due.length ? Math.min(...due) - w.now : 0;
}
export { AGENTS, bags, say, route, yardReport };
