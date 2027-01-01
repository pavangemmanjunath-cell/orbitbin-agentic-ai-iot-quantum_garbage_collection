// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// Turns the assistant's simple arguments into the same request the booking form makes.
import { CONFIG } from "./core/config.js";
import { checkBooking, checkEvent, clock, nextTimes, say, when } from "./core/engine.js";
import { readLocation, wardAt } from "./core/geo.js";
import { store } from "./ui/store.js";

export const money = (n) => `₹${n}`;
export const words = (c) => [say(c.items) === "no bags" ? "" : say(c.items), ...Object.entries(c.sell).filter(([, n]) => n).map(([k, n]) => `${n} × ${CONFIG.sell[k].label.toLowerCase()}`)].filter(Boolean).join(", ");

export function toRequest(a) {
  const v = store.view;
  const where = a.place ? readLocation(a.place) : v.home;
  if (a.place && !where) return { ok: false, reason: "I need an exact point: latitude and longitude, or a map link. You can also tap your gate on the map in the booking app.", field: "place" };
  const mode = a.mode === "on_demand" ? "demand" : "round";
  const today = Math.floor(v.now / 1440) * 1440 + (a.day === "tomorrow" ? 1440 : 0);
  let at;
  if (a.time) {
    const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(a.time.trim());
    if (!m) return { ok: false, reason: "Write the time as HH:MM, such as 06:00.", field: "time" };
    at = today + Number(m[1]) * 60 + Number(m[2]);
    if (mode === "round" && !nextTimes(v).includes(at)) return { ok: false, reason: `Free rounds come at ${CONFIG.rounds.map(clock).join(", ")}. The next ones are ${nextTimes(v).map(when).join("; ")}. For another time, use pay on demand.`, field: "time" };
  } else if (a.day === "tomorrow") at = mode === "round" ? today + CONFIG.rounds[0] : today + CONFIG.onDemand.from;
  return { ...where, items: { wet: a.wet || 0, dry: a.dry || 0, sanitary: a.sanitary || 0, special: a.special || 0 }, sell: { newspaper: a.newspaper_bundles || 0, bottles: a.bottle_bags || 0 }, mode, provider: a.provider || "city", at, access: a.stairs ? "stairs" : "gate", note: "", photo: null };
}
export function checkRequest(a) {
  const v = store.view;
  if (v.who?.role !== "resident") return { ok: false, reason: "Sign in as a resident first, in the booking app." };
  const r = toRequest(a);
  if (r.ok === false) return r;
  const c = checkBooking({ now: v.now, wallets: { [v.who.id]: v.wallet }, providers: v.providers, pickups: v.pickups }, v.who.id, r);
  return c.ok ? { ...c, lat: r.lat, lon: r.lon } : c;
}
// Event details in simple words become the request that the event form makes.
export function toEvent(a) {
  const v = store.view;
  const where = a.place ? readLocation(a.place) : v.home;
  if (!where) return { ok: false, reason: "I need an exact point: latitude and longitude, or a map link." };
  const min = (t) => { const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(t).trim()); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
  const day = (Math.floor(v.now / 1440) + a.days_from_now) * 1440;
  const start = day + min(a.starts);
  let end = day + min(a.ends);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return { ok: false, reason: "Write the times as HH:MM, such as 18:00." };
  if (end <= start) end += 1440;
  return { ...where, kind: a.kind, name: a.name || "", guests: a.guests, start, end, provider: a.provider || "city" };
}
export function checkEventRequest(a) {
  const v = store.view;
  if (v.who?.role !== "resident") return { ok: false, reason: "Sign in as a resident first, in the booking app." };
  const r = toEvent(a);
  return r.ok === false ? r : checkEvent({ now: v.now, wallets: { [v.who.id]: v.wallet }, providers: v.providers }, v.who.id, r);
}
export function checkReport({ place }) {
  if (!store.view.who) return { ok: false, reason: "Sign in first, in the booking app." };
  const point = readLocation(place);
  if (!point) return { ok: false, reason: "I need an exact point: latitude and longitude, or a map link." };
  const ward = wardAt(point.lat, point.lon);
  return ward ? { ok: true, point, ward: ward.name } : { ok: false, reason: "This point is outside the service area." };
}
export function findCancel(id) {
  const p = store.view.pickups.find((x) => x.id === id);
  if (!p) return { ok: false, reason: "There is no such pickup in your account." };
  if (p.status !== "booked") return { ok: false, reason: `This pickup is already "${p.status}", so it cannot be cancelled.` };
  return { ok: true, id, when: when(p.at), ward: p.ward };
}
