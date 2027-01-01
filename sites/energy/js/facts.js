// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// Facts of the energy desk, for the page, its assistant and other agent sites.
import { CONFIG } from "./core/config.js";
import { yardReport } from "./core/engine.js";
import { FACTORS, impact, TODAY } from "./core/impact.js";

const r1 = (n) => Math.round(n * 100) / 100;
export const yards = (w) => ({
  notice: "Demo yards and plants. Not measurements of a real site.",
  yards: yardReport(w).map((y) => ({ name: y.name, heightMetres: r1(y.height_m), percentOfSafeHeight: y.full, temperatureC: y.temp_c, methanePercent: y.methane_pct, alerts: y.alerts })),
  plants: CONFIG.plants.map((p) => ({ name: p.name, kind: p.kind, tonnesPerDay: p.tpd, state: p.planned ? "planned" : "running" })),
  burnRule: "Only dry waste that cannot be recycled, inside a closed plant with filters. Never open burning.",
});
export function whatIf(a) {
  const now = impact(TODAY);
  const then = impact({ wetPct: a.wet_sorted_percent, dryPct: a.dry_sorted_percent, burnTpd: a.burn_tonnes });
  return { today: now, changed: then, savedTonnesCo2ePerDay: now.co2e - then.co2e, lessToYardsTonnesPerDay: now.yard - then.yard, units: "tonnes a day; mwh is electricity a day; homes use 11 kWh a day", limits: "A model with standard IPCC defaults. Transport and recycling savings are left out.", factorsTonnesCo2ePerTonne: Object.fromEntries(Object.entries(FACTORS).map(([k, v]) => [k, r1(v)])) };
}
export const WHATIF = {
  type: "object", additionalProperties: false, required: ["wet_sorted_percent", "dry_sorted_percent", "burn_tonnes"],
  properties: {
    wet_sorted_percent: { type: "number", minimum: 0, maximum: 100, description: "Share of wet waste that is composted. Today it is 72." },
    dry_sorted_percent: { type: "number", minimum: 0, maximum: 100, description: "Share of dry waste that is recycled or burned for power. Today it is 62." },
    burn_tonnes: { type: "number", minimum: 0, maximum: 1200, description: "Dry tonnes a day sent to energy plants. Today it is 600." },
  },
};
export const HEALTH = [
  "People who live near waste sites report more breathing problems and poorer mental health, and some studies find worse birth outcomes. The evidence differs in strength.",
  "Some studies also find higher death rates near older incinerators. Filters, distance and public measurements matter.",
];
