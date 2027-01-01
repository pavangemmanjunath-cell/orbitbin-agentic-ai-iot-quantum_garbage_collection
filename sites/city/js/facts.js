// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// Public facts about the service. The page's assistant and other agent sites read the same ones.
import { CONFIG } from "./core/config.js";
import { clock, regionReport } from "./core/engine.js";

const rs = (n) => `₹${n}`;
export function serviceFacts(w, base) {
  const o = CONFIG.onDemand;
  return {
    notice: "Demo. No real truck comes and no real money moves. This is not an official city service.",
    bagColours: Object.values(CONFIG.streams).map((s) => `${s.bag}: ${s.label} (${s.hint})`),
    freeRounds: { times: CONFIG.rounds.map(clock), price: "free", by: "City Collection Service" },
    payOnDemand: { hours: `${clock(o.from)} to ${clock(o.to)}`, arrives: `about ${o.travelMin} minutes after the chosen time`, includedBags: o.includedBags, extraBag: rs(o.extraBag) },
    providers: w.providers.map((p) => ({ id: p.id, name: p.name, kind: p.kind, approvedByCity: p.approved, onDemandPrice: rs(p.price), regions: p.regions.map((r) => CONFIG.regions[r].label) })),
    weBuy: Object.values(CONFIG.sell).map((s) => `${s.label}: ${rs(s.pay)}, after a person counts it`),
    events: { kinds: Object.values(CONFIG.events.kinds).map((k) => k.label), price: `${rs(CONFIG.events.base)} for crew and truck, ${rs(CONFIG.events.bin)} for a bag in the bins, ${rs(CONFIG.events.street)} for a bag swept from the ground, ${rs(CONFIG.events.flowers)} for a bag of flowers`, bill: "A person counts the bags after the event. The bill follows the count." },
    check: "By picture, never by weight. A person decides when the picture and the booking differ, for special care waste, and before money is paid.",
    cannotDo: "Weigh waste, pay out cash, collect building rubble or furniture, or drive into places outside the 243 wards.",
    links: { bookingApp: new URL("resident.html", base).href, crewPhone: new URL("crew.html", base).href, controlRoom: new URL("control.html", base).href, yardsAndEnergy: "%ENERGY%/", greenlaneHaul: "%HAULER%/", bezenReader: "https://bezen-reader.netlify.app/" },
  };
}
export const regionFacts = (w, region) => ({ ...regionReport(w, region), note: "Estimate: published city totals of 16 August 2025 (Deccan Herald), spread evenly over the wards. Yards and plants are demo models." });
