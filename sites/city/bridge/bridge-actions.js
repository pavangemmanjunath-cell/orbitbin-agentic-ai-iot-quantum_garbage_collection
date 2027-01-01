// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// Public facts that any other agent site may read. Nothing about a person is here.
import { CONFIG } from "../js/core/config.js";
import { newWorld } from "../js/core/engine.js";
import { regionFacts, serviceFacts } from "../js/facts.js";

const share = (name, description, inputSchema, execute) => ({ name, description, inputSchema, execute, effect: "read", availability: "bridge", callerOrigins: ["*"] });
export function registerActions(actions) {
  actions.register(share("get_service", "Read how OrbitBin works: bag colours, rounds, prices, providers and links.", { type: "object", properties: {}, additionalProperties: false }, () => serviceFacts(newWorld(), new URL("../", import.meta.url))));
  actions.register(share("get_region", "Read one region's waste figures and where its waste goes.", { type: "object", additionalProperties: false, required: ["region"], properties: { region: { type: "string", enum: Object.keys(CONFIG.regions), description: "Region of the city." } } }, ({ region }) => regionFacts(newWorld(), region)));
}
