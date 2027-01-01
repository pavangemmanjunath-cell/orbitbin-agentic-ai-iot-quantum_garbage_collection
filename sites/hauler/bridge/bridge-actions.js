// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
import { newWorld } from "../js/core/engine.js";
import { offer, QUOTE, quote } from "../js/facts.js";

const open = { effect: "read", availability: "bridge", callerOrigins: ["*"] };
export function registerActions(actions) {
  actions.register({ ...open, name: "get_offer", description: "Read GreenLane's regions, hours, prices and what it does not take.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, execute: () => offer(newWorld()) });
  actions.register({ ...open, name: "get_quote", description: "Work out the price for a region and a number of bags.", inputSchema: QUOTE, execute: (a) => quote(newWorld(), a) });
}
