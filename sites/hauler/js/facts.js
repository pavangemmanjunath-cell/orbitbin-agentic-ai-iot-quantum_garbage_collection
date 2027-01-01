// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// One private company's offer. It follows the same city rules as everyone else.
import { CONFIG } from "./core/config.js";
import { clock } from "./core/engine.js";

const me = CONFIG.providers.find((p) => p.id === "greenlane");
const o = CONFIG.onDemand;
export const offer = (w) => ({
  notice: "A made-up company in a demo. Bookings are made in the OrbitBin app.", name: me.name, approvedByCity: w.providers.find((p) => p.id === me.id).approved,
  regions: me.regions.map((r) => CONFIG.regions[r].label), hours: `${clock(o.from)} to ${clock(o.to)}`, arrives: `about ${o.travelMin} minutes after the chosen time`,
  price: `₹${me.price} with up to ${o.includedBags} bags, ₹${o.extraBag} for each extra bag`, notTaken: ["building rubble", "furniture", "open chemical containers"], booking: "%CITY%/resident.html",
});
export const QUOTE = { type: "object", additionalProperties: false, required: ["region", "bags"], properties: { region: { type: "string", enum: Object.keys(CONFIG.regions), description: "Region of the city." }, bags: { type: "integer", minimum: 1, maximum: 24, description: "Number of bags." } } };
export function quote(w, { region, bags }) {
  const { approvedByCity } = offer(w);
  if (!approvedByCity) return { ok: false, reason: "The city has paused our approval, so we take no new bookings." };
  if (!me.regions.includes(region)) return { ok: false, reason: `We do not collect in ${CONFIG.regions[region].label}. We serve ${me.regions.map((r) => CONFIG.regions[r].label).join(", ")}.` };
  return { ok: true, region: CONFIG.regions[region].label, bags, price: `₹${me.price + Math.max(0, bags - o.includedBags) * o.extraBag}`, bookAt: "%CITY%/resident.html" };
}
