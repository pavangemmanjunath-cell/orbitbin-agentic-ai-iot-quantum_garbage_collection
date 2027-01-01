// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CONFIG } from "../shared/core/config.js";
import { act, checkBooking, newWorld, PEOPLE, route, untilNext, viewFor } from "../shared/core/engine.js";
import { photoLocation, readLocation } from "../shared/core/geo.js";
import { analysePixels } from "../shared/core/photo.js";
import { impact, TODAY } from "../shared/core/impact.js";

const [arjun, , meena, control] = PEOPLE;
const PIN = { lat: 12.9116, lon: 77.6389 };
const photo = (found, more) => ({ found: { wet: 0, dry: 0, sanitary: 0, special: 0, ...found }, light: 0.5, picture: null, ...more });
const run = (w) => { for (let i = 0; i < 40 && untilNext(w); i++) act(w, control, "tick", { minutes: untilNext(w) }); };
const good = { ...PIN, items: { wet: 1, dry: 1 }, mode: "demand", photo: photo({ wet: 1, dry: 1 }) };

test("a matching picture is collected with no person", () => {
  const w = newWorld();
  const b = act(w, arjun, "book", good);
  assert.equal(b.ok, true);
  assert.equal(b.when, "Day 1, 05:00");
  act(w, control, "tick", { minutes: 15 });
  assert.equal(w.pickups[0].eta, 5 * 60);
  run(w);
  const p = w.pickups[0];
  assert.equal(p.status, "collected");
  assert.equal(p.review, null);
  assert.equal(w.wallets.arjun.balance, 100 - 35);
  assert.deepEqual(p.went, ["South Compost Works", "South Energy Plant"]);
});

test("extra bags wait for a person, who loads them and the resident is told", () => {
  const w = newWorld();
  act(w, arjun, "book", { ...good, photo: photo({ wet: 1, dry: 4 }) });
  run(w);
  const p = w.pickups[0];
  assert.equal(p.status, "waiting for a person");
  assert.match(p.review.reasons[0], /4 blue dry bags in the picture, 1 booked/);
  assert.equal(act(w, arjun, "decide", { id: p.id, choice: "load" }).ok, false);
  assert.equal(act(w, meena, "decide", { id: p.id, choice: "load", items: { dry: 4 }, message: "You had three extra bags." }).ok, true);
  run(w);
  assert.equal(p.status, "collected");
  assert.equal(p.paid.fee, 35 + 2 * 8);
  assert.ok(p.notices.some((n) => n.text.includes("three extra")));
});

test("sold paper pays for the next pickup, only after a person counts it", () => {
  const w = newWorld();
  act(w, arjun, "book", { ...PIN, items: {}, sell: { newspaper: 5 }, mode: "round", photo: photo({}) });
  run(w);
  assert.equal(w.wallets.arjun.balance, 100);
  act(w, meena, "decide", { id: w.pickups[0].id, choice: "load", sell: { newspaper: 4 } });
  run(w);
  assert.equal(w.wallets.arjun.balance, 148);
});

test("a bag can be left, but never without a reason", () => {
  const w = newWorld();
  act(w, arjun, "book", { ...good, photo: photo({ wet: 1, sanitary: 1 }) });
  run(w);
  const { id } = w.pickups[0];
  assert.equal(act(w, meena, "decide", { id, choice: "leave" }).ok, false);
  act(w, meena, "decide", { id, choice: "leave", message: "Please put the red bag apart." });
  run(w);
  assert.equal(w.pickups[0].status, "left at the gate");
  assert.equal(w.wallets.arjun.balance, 100);
});

test("satellite carries the alert when the tower is down, and with no link the message waits", () => {
  const w = newWorld();
  act(w, control, "links", { tower: false });
  act(w, arjun, "book", { ...good, photo: photo({ dry: 2 }) });
  run(w);
  assert.deepEqual(w.bus.find((m) => m.type === "REVIEW").via, ["hub", "satbroad"]);
  const off = newWorld();
  act(off, arjun, "book", { ...good, photo: photo({ dry: 2 }) });
  act(off, control, "tick", { minutes: 25 });
  act(off, control, "links", { tower: false, satellite: false });
  act(off, control, "tick", { minutes: 120 });
  assert.equal(off.pickups[0].review, null);
  act(off, control, "links", { satellite: true });
  assert.ok(off.bus.some((m) => m.late));
  run(off);
  assert.ok(off.pickups[0].review);
});

test("bad bookings change nothing", () => {
  const w = newWorld();
  for (const bad of [{ lat: 1, lon: 1 }, { items: {} }, { items: { wet: 99 } }, { items: { wet: 0.5 } }, { provider: "cleancart" }, { provider: "nobody" }, { at: 3 }]) {
    assert.equal(act(w, arjun, "book", { ...good, ...bad }).ok, false, JSON.stringify(bad));
  }
  assert.equal(act(w, meena, "book", good).ok, false);
  act(w, control, "provider", { id: "greenlane", approved: false });
  assert.match(checkBooking(w, "arjun", { ...good, provider: "greenlane" }).reason, /not approved/);
  assert.equal(w.pickups.length, 0);
  assert.equal(act(w, arjun, "book", good).ok, true);
  assert.equal(act(w, arjun, "book", good).ok, true);
  assert.match(act(w, arjun, "book", good).reason, /free wallet balance is/);
});

test("a notice moves bags from the street to a booking, and only nearby residents see it", () => {
  const w = newWorld();
  act(w, control, "tick", { minutes: 1440 });
  const s = w.spots.find((x) => x.ward === "Agara");
  assert.ok(s.left > 0 && s.handed === 0);
  assert.ok(w.bus.some((m) => m.from === "camera" && m.type === "SPOT"));
  assert.equal(act(w, arjun, "notice", { spot: s.id }).ok, false);
  act(w, control, "notice", { spot: s.id });
  assert.equal(viewFor(w, arjun).areaNotices.length, 1);
  assert.equal(viewFor(w, PEOPLE[1]).areaNotices.length, 0);
  assert.equal(viewFor(w, null).areaNotices.length, 0);
  act(w, control, "clean", { spot: s.id });
  act(w, control, "tick", { minutes: 1440 });
  assert.equal(s.left + s.handed, s.perDay);
  assert.ok(Math.abs(s.handed - s.perDay / 2) <= 1);
  const before = w.spots.length;
  assert.equal(act(w, arjun, "report", { lat: s.lat, lon: s.lon, bags: 2 }).spot, s.id);
  assert.equal(act(w, arjun, "report", { ...PIN, lat: PIN.lat + 0.02, bags: 3 }).ok, true);
  assert.equal(w.spots.length, before + 1);
  assert.equal(act(w, arjun, "report", { lat: 1, lon: 1, bags: 3 }).ok, false);
});

test("night dogs, vehicles and plates", () => {
  const w = newWorld();
  act(w, control, "tick", { minutes: 1440 });
  assert.ok(w.bus.some((m) => m.type === "DOGS") && w.spots.some((s) => s.torn > 0));
  const first = w.cases.at(-1);
  assert.equal(viewFor(w, control).cases.at(-1).plate, null);
  assert.equal(viewFor(w, arjun).cases.length, 0);
  assert.equal(act(w, control, "judge", { id: first.id, choice: "warn" }).ok, false);
  assert.equal(act(w, control, "plate", { id: first.id, reason: "" }).ok, false);
  assert.equal(act(w, control, "plate", { id: first.id, reason: "Letter to the owner" }).ok, true);
  assert.equal(act(w, control, "judge", { id: first.id, choice: "fine" }).ok, false);
  assert.equal(act(w, control, "judge", { id: first.id, choice: "warn" }).ok, true);
  for (let i = 0; i < 4; i++) act(w, control, "tick", { minutes: 1440 });
  const again = w.cases.find((c) => c.plate === first.plate && c.before);
  act(w, control, "plate", { id: again.id, reason: "Second case" });
  assert.equal(act(w, control, "judge", { id: again.id, choice: "fine" }).ok, true);
  assert.equal(again.amount, 5000);
});

test("an event is billed by the count, not the estimate", () => {
  const w = newWorld();
  const r = { ...PIN, kind: "procession", guests: 300, start: 18 * 60, end: 21 * 60, name: "Meera and Rohan" };
  const b = act(w, arjun, "bookEvent", r);
  assert.deepEqual(b.estimate, { bins: 6, street: 15, flowers: 12 });
  assert.equal(b.quote, 500 + 240 + 900 + 240);
  assert.equal(act(w, meena, "countEvent", { id: b.id, bins: 1, street: 1, flowers: 1 }).ok, false);
  act(w, control, "tick", { minutes: 1020 });
  assert.equal(w.events[0].status, "waiting for the count");
  assert.equal(act(w, meena, "countEvent", { id: b.id, bins: 5, street: 4, flowers: 10 }).bill, 500 + 200 + 240 + 200);
  for (const bad of [{ guests: 2 }, { kind: "x" }, { end: 1 }, { lat: 1 }, { provider: "cleancart" }]) assert.equal(act(w, arjun, "bookEvent", { ...r, start: w.now + 60, end: w.now + 120, ...bad }).ok, false);
});

test("the planner visits every stop once and never makes the trip longer", () => {
  const w = newWorld();
  act(w, control, "tick", { minutes: 1440 });
  const r = act(w, control, "plan", {});
  assert.ok(r.ok && r.km <= r.before);
  for (const { stops, routes, km } of Object.values(w.plan.regions)) { assert.deepEqual(routes.flat().sort((a, b) => a - b), stops.map((_, i) => i)); assert.ok(km.quantum <= km.nearest + 1e-9); }
});

test("the crew phone passes the robot's message on", () => {
  assert.deepEqual(route("robot", 0.4, { tower: true, hub: false, phone: true, satellite: false }).path, ["phone", "tower"]);
  assert.deepEqual(route("robot", 0.4, { tower: false, hub: false, phone: true, satellite: true }).path, ["phone", "satiot"]);
});

test("locations are read from text, links and photos", () => {
  const want = { lat: 12.9116, lon: 77.6389 };
  for (const t of ["12.9116, 77.6389", "https://www.google.com/maps/@12.9116,77.6389,17z", "https://maps.google.com/?q=12.9116,77.6389", "https://www.google.com/maps/place/X/@1.5,2.5,17z/data=!3d12.9116!4d77.6389"]) assert.deepEqual(readLocation(t), want, t);
  for (const t of ["HSR Layout", "95.5, 77.1", "100% sure", ""]) assert.equal(readLocation(t), null);
  assert.equal(photoLocation(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 9, 1, 2]).buffer), null);
});

test("the picture check counts separate coloured bags", () => {
  const [W, H] = [60, 40];
  const px = new Uint8ClampedArray(W * H * 4).fill(150);
  const paint = (x0, colour) => { for (let y = 10; y < 25; y++) for (let x = x0; x < x0 + 10; x++) px.set([...colour, 255], (y * W + x) * 4); };
  paint(5, [30, 80, 230]); paint(25, [30, 80, 230]); paint(45, [30, 160, 80]);
  const r = analysePixels(px, W, H);
  assert.deepEqual(r.found, { wet: 1, dry: 2, sanitary: 0, special: 0 });
  // Two round bags that touch are still two.
  px.fill(150);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x - 18) ** 2 + (y - 20) ** 2 < 90 || (x - 36) ** 2 + (y - 20) ** 2 < 90) px.set([30, 80, 230, 255], (y * W + x) * 4);
  assert.equal(analysePixels(px, W, H).found.dry, 2);
});

test("yards raise alerts and the climate sums hold", () => {
  const w = newWorld();
  act(w, control, "tick", { minutes: 1440 });
  assert.ok(w.bus.some((m) => m.type === "ALERT" && m.text.startsWith("South Yard: hot spot")));
  const now = impact(TODAY);
  assert.equal(now.compost + now.recycle + now.burn + now.yard, CONFIG.city.wet + CONFIG.city.dry);
  const better = impact({ wetPct: 95, dryPct: 90, burnTpd: 600 });
  assert.ok(better.co2e < now.co2e && better.yard < now.yard);
  console.log("today", now, "better", better);
});
