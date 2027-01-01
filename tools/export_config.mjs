// Writes the shared settings and wards as JSON for the Python backend. Run by npm run build.
import { writeFileSync } from "node:fs";
import { CONFIG } from "../shared/core/config.js";
import { AGENTS } from "../shared/core/agents.js";
import { PEOPLE } from "../shared/core/engine.js";
import { WARDS } from "../shared/core/wards.js";
writeFileSync(new URL("../backend/app/shared.json", import.meta.url), JSON.stringify({ config: CONFIG, agents: AGENTS, people: PEOPLE, wards: WARDS }));
