// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// Public model figures that any other agent site may read.
import { newWorld } from "../js/core/engine.js";
import { whatIf, WHATIF, yards } from "../js/facts.js";

const open = { effect: "read", availability: "bridge", callerOrigins: ["*"] };
export function registerActions(actions) {
  actions.register({ ...open, name: "get_yards", description: "Read every yard's height, heat, methane and alerts, and the plants.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, execute: () => yards(newWorld()) });
  actions.register({ ...open, name: "what_if", description: "Work out tonnes, CO2e, electricity and homes for a city day when sorting changes, compared with today.", inputSchema: WHATIF, execute: whatIf });
}
