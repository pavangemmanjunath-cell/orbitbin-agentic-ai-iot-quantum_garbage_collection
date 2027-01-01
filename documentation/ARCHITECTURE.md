# Architecture

OrbitBin is a demo of household garbage collection in which trucks, pickup robots and drones
keep their link to a person by satellite when the mobile network fails. It is built as three
agent websites that call each other, with an optional Python server.

## Three layers of agents

| Layer | What runs it | Job | Where |
| --- | --- | --- | --- |
| Machine agents | OrbitBin Agent Kit: plain rules, no language model | Move messages every minute, keep the rules, work when no AI key is connected | `shared/core/kit.js`, `shared/core/agents.js`; the same in Python in `backend/app/` |
| Talking agents | The Open Agentic Web runtime, in the visitor's browser, with the visitor's own AI key | Answer, act on the site after a confirmation, ask agents of other sites | `sites/*/*.hocon`, `vendor/agentify/runtime/` |
| Staff agents | neuro-san on a server | Answer city staff with live data across several agents | `neuro_san/` |

The fast loop must not wait for a language model, and a model must not be able to break a
rule. So every change, whether it comes from a button, a talking agent or the server, passes
through one checked function, `act()` in `shared/core/engine.js` (and `backend/app/engine.py`).
A talking agent can only call the actions a site offers, and those actions use the same rules
as the buttons.

## The three websites

| Site | Network | Agents | Public address |
| --- | --- | --- | --- |
| City | `orbitbin` | `front_desk`, `booking_agent`, `field_agent`, `region_agent`, `street_agent` | https://orbitbin-alpha.vercel.app |
| Yards and energy | `yards_and_energy` | `energy_desk` | https://orbitbin-energy.vercel.app |
| GreenLane Haul (a private hauler approved by the city) | `greenlane_haul` | `greenlane_desk` | https://orbitbin-greenlane.vercel.app |

```mermaid
flowchart LR
  V[Visitor's browser<br/>own AI key, encrypted] --> FD
  subgraph City site
    FD[front_desk] --> BA[booking_agent]
    FD --> FA[field_agent]
    FD --> RA[region_agent]
    FD --> SA[street_agent]
  end
  FD -- consent card --> E[Yards site<br/>energy_desk]
  FD -- consent card --> G[GreenLane site<br/>greenlane_desk]
  FD -- consent card --> B[BEZEN Reader<br/>another team's site]
  V --> P[(AI provider chosen<br/>by the visitor)]
```

`front_desk` calls the partner networks by URL. The runtime shows the visitor a consent card
with the request text, then runs the partner's network in the same browser. The partner reads
its own public data through `bridge/action-bridge.html`, loaded in a hidden frame on the
partner's own address. Partners receive the request text only, never names, places or wallet
data. See [AGENTIC_WEB.md](AGENTIC_WEB.md) for how this maps to the challenge specification.

## Website actions

The city site offers 13 actions to its agents (`sites/city/site-actions.js`): `get_service`,
`get_account`, `check_pickup`, `book_pickup`, `cancel_pickup`, `trace_pickup`, `skip_ahead`,
`get_region`, `get_street_spots`, `report_pile`, `check_event`, `book_event` and
`compare_routes`. Each is marked `read`, `write` or `irreversible`. The four irreversible ones
(`book_pickup`, `cancel_pickup`, `book_event`, `report_pile`) open a dialog that the visitor
must confirm; the model cannot skip it. The yards and GreenLane sites offer read-only actions.

## The machine agents and the links

| Agent | What it does | What it may not do |
| --- | --- | --- |
| Dispatch | Chooses robot, drone or a person on foot | Send a drone without approval, or within 8 km of an airport |
| Route optimiser | Plans the order of stops with the quantum-inspired planner | Leave out a stop |
| Truck | Drives to the pin, loads closed compartments | Mix the four kinds of waste |
| Pickup robot | Compares the bags with the booking, loads | Load when anything differs |
| Drone | Takes one light bag when flights are approved | Carry sanitary or special care waste |
| Street camera | Counts bags at known street spots by hour, opens a case when a vehicle dumps waste | Read faces, or show a number plate without an officer's logged reason |
| Human in the loop (crew phone) | Decides: load, or leave with a reason | Leave a bag without telling the resident |
| Wallet | Takes the fee, adds money for paper and bottles | Pay before a person has counted |
| Control room | Sees everything, approves providers and flights | |
| Yard monitor | Watches height, heat and methane | |

`route()` in `shared/core/agents.js` tries the links in order and skips broken ones: a truck
uses the mobile tower, then satellite broadband, then satellite IoT; a robot or drone uses the
truck's Wi-Fi, the crew phone nearby, the mobile tower, then satellite IoT (1 KB at most).
With no link, a message waits on the machine and is sent, marked late, when a link is back.
The satellite, drone and robot links are simulated.

## A pickup, step by step

```mermaid
sequenceDiagram
  participant R as Resident app
  participant D as Dispatch
  participant T as Truck
  participant B as Robot
  participant H as Crew phone
  participant W as Wallet
  R->>D: BOOK (point, bags, picture)
  D->>T: ROUTE
  T->>B: COLLECT
  alt the picture matches
    B->>T: LOAD
  else anything differs
    B->>H: REVIEW (reasons, picture)
    H->>B: Load it, or leave it
  end
  T->>W: SETTLE
  W->>R: Collected, fee, money added
```

## Two ways to run: front end alone, or with the back end

| | Front end alone (public sites, `start-orbitbin.bat static`) | Back end and front end (`start-orbitbin.bat`) |
| --- | --- | --- |
| Served by | Any static host (Vercel) | `backend/app/main.py` (FastAPI, uvicorn), which also serves the built sites |
| The demo world | In the browser; all tabs of one browser share it | SQLite on the server; all visitors share it |
| Rules | `shared/core/engine.js` | `backend/app/engine.py`; a test runs 2,800 random steps through both and compares them |
| Sign-in | One tap, demo only | User name and password, scrypt hash, `HttpOnly` `SameSite=Strict` cookie |
| Live updates | BroadcastChannel | Server-sent events (`/api/events`) |
| MCP | Not available (`agent_mcp.available: false`) | `POST /mcp`, read-only: `list_providers`, `region_waste`, `yard_status`, `street_spots` |
| Talking agents | In the browser, with the visitor's key | The same: the server never sees the AI key |

The server tells the pages that it is there by serving `js/ui/server.js` with
`API = "/api"`. The API is described at `/api/docs`.

## The staff network (neuro-san)

`neuro_san/registries/orbitbin_city_ops.hocon` is a network for city staff in the layout of
neuro-san-studio: `city_desk` with six agents (`pickup_agent`, `street_agent`, `route_agent`,
`event_agent`, `case_agent`, `yard_agent`) and three coded tools (`live_state`, `plan_routes`,
`propose_action`). It uses AAOSA for hand-over, and `sly_data` for the signed-in session, so a
model cannot approve its own proposal. `neuro_san/test_network.py` loads it and tests the tools
without a key. It was run inside neuro-san-studio with a scripted stand-in model only.

## Folders

| Folder | What is in it |
| --- | --- |
| `frontend/` | The pages: React, three.js with react-three-fiber, Leaflet; bundled by esbuild |
| `shared/core/` | The engine in JavaScript: agent kit, machine agents, rules, picture check, route planner |
| `shared/ui/` | The shared store and style |
| `shared/keycrypto.js`, `shared/keyvault.js` | The encrypted "Your AI key" panel |
| `sites/city/`, `sites/energy/`, `sites/hauler/` | The three agent sites: networks, manifests, actions, bridges |
| `backend/` | The Python server and the Python copy of the engine |
| `neuro_san/` | The staff network for neuro-san-studio |
| `vendor/agentify/` | The challenge's runtime and build tools, unchanged |
| `tools/` | Build, Vercel deploy, real-model agent test, browser automation |
| `tests/` | Unit tests; `tests/integration/` for the three sites and the server together |
