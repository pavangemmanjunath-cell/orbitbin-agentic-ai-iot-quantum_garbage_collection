// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
import { offer, QUOTE, quote } from "./js/facts.js";
import { store } from "./js/ui/store.js";

export function registerActions(actions) {
  actions.register({ name: "get_offer", effect: "read", description: "Read GreenLane's approval, regions, hours, prices, what it does not take and where to book.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, execute: () => offer(store.view) });
  actions.register({ name: "get_quote", effect: "read", description: "Work out the price for a region and a number of bags.", inputSchema: QUOTE, execute: (a) => quote(store.view, a) });
}
