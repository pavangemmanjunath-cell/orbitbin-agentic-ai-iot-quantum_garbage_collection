// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
import { whatIf, WHATIF, yards } from "./js/facts.js";
import { store } from "./js/ui/store.js";

export function registerActions(actions) {
  actions.register({ name: "get_yards", effect: "read", description: "Read every yard's height, heat, methane and alerts, and the compost works and energy plants.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, execute: () => yards(store.view) });
  actions.register({ name: "what_if", effect: "read", description: "Work out tonnes, CO2e, electricity and homes for a whole city day when sorting changes, compared with today. Use it for every question about CO2 or power.", inputSchema: WHATIF, execute: whatIf });
}
