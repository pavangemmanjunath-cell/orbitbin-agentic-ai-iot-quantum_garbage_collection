# Reproducibility guide

Every command here was run on 1 January 2027 on the environment below, unless it says otherwise.

## Supported environment

| | Tested | Notes |
| --- | --- | --- |
| Operating system | Windows 11 | The CI workflow runs the tests on Ubuntu (`ubuntu-latest`) |
| Node.js | 24.20.0 | 22 or newer is required (`package.json` → `engines`) |
| npm | 11.19.0 | |
| Python | 3.13.5 | 3.11 or newer; only for the server version and the Python tests |
| Browser | Google Chrome (current) | Needed for the live agent test and the conformance checker |
| Hardware | An ordinary laptop | No GPU. The models run at the visitor's AI provider |

## Installation

```sh
git clone <this repository>
cd orbitbin
npm ci --prefix frontend                       # page libraries, pinned in frontend/package-lock.json
pip install -r backend/requirements-dev.txt    # only for the Python tests or the server
```

On Windows, `start-orbitbin.bat` does the first step for you.

## Dependencies

- Page libraries: `frontend/package.json` and its lock file (React, three.js,
  react-three-fiber, Leaflet, esbuild).
- Server: `backend/requirements.txt` (FastAPI, uvicorn). Tests add pytest and httpx.
- Staff agents: `neuro_san/requirements.txt` (neuro-san 0.7.32).
- The agent runtime and build tools are vendored in `vendor/agentify/`, identical to
  `skills/agentify-website/` in the challenge repository as downloaded on 31 December 2026.

## Data

No dataset is downloaded. The city waste figures are constants in `shared/core/config.js`,
cited in [REFERENCES.md](REFERENCES.md). Ward borders are in `shared/core/wards.js`
(KGIS through DataMeet, CC BY-SA 2.5 India). The sample pictures in `sites/city/img/` were
rendered with Blender by the author; the Blender scripts are not part of this repository.

## Configuration

| File | What it sets |
| --- | --- |
| `deploy.json` | Addresses for a local build (default `http://localhost:8080`) |
| `deploy.vercel.json` | The three public addresses and Vercel project names |
| `shared/core/config.js` | Regions, yards, plants, providers, prices, rounds, street spots |
| `sites/*/agent-manifest.json` | Default model router, partner sites, website actions |
| `sites/*/*.hocon` | The agent networks |

## Random seeds

- The rules engine is deterministic for a given list of actions.
- The parity test (`backend/tests/test_parity.py`) uses seeds 0 to 39.
- The route planner uses `CONFIG.planner.seed`. `compare_routes` seeds its random households
  with `households × 31`, so the same question gives the same stops.
- Language model answers are **not** deterministic.

## Reproduce the core example (about 5 minutes)

On Windows, double-click `start-orbitbin.bat`. It installs the page libraries once, builds the
three sites for `http://localhost:8080`, installs the server libraries, and starts the Python
server, which serves the front end and the back end together:

| Address | What |
| --- | --- |
| http://localhost:8080/ | City site |
| http://localhost:8080/energy/ | Yards and energy site |
| http://localhost:8080/hauler/ | GreenLane site |
| http://localhost:8080/api/docs | Server API |
| http://localhost:8080/mcp | MCP endpoint (POST) |

`start-orbitbin.bat static` starts the front end alone. Set `PORT` for another port.

On other systems:

```sh
npm ci --prefix frontend
pip install -r backend/requirements.txt
node tools/build.mjs                              # addresses from deploy.json
python -m uvicorn backend.app.main:app --port 8080  # back end + front end
# or, front end alone:
node vendor/agentify/scripts/serve_site.mjs dist --port 8080
```

Expected: the home page with the 3D scene, "Ask OrbitBin", and the "Your AI key" panel. The
first server start prints a password for each demo account, once.

## Reproduce the tests

```sh
node --test tests/*.test.mjs                                  # 20 unit tests: engine, agent kit, key encryption
python -m pytest -q backend/tests                             # 4 tests: API, JS/Python parity on 2,800 random steps
node --test --test-concurrency=1 tests/integration/*.test.mjs # 27 integration tests (needs Chrome and Python)
```

Or `npm test` and `npm run test:integration`.

The integration tests need no real key and no internet: a stand-in AI provider
(`tests/integration/mock-model.mjs`) answers in the OpenAI format and picks the tool that
fits the question. They check:

- **Three sites on three addresses** (`sites.test.mjs`), served with the same headers as on
  Vercel: every page loads with the Content-Security-Policy; the public agent files carry
  CORS `*`; the bridges can be framed by partners only; the challenge's `build_network --check`
  and `check_partner` pass for every pair; nothing secret is published. In Chrome: the key is
  saved only encrypted, refused with a wrong passphrase, unlocked for the tab; **all 7 agents
  of the city answer, including `energy_desk` and `greenlane_desk` on their own addresses**,
  and the stand-in provider was asked to call all 12 expected tools; an irreversible action runs
  nothing when declined and once when confirmed; the partner sites' own agents answer; the key
  went only to the provider; no CSP violation; Lock forgets the key.
- **Back end and front end together** (`server.test.mjs`): the Python server serves all pages
  with security headers, tells the pages to use `/api`, keeps its own files and database
  private, signs in with per-account passwords (wrong ones and plain forms refused), shares one
  world between visitors, and answers MCP. In Chrome: the page reads the server's world, all 7
  city agents and the two partner sites' agents answer, the server never sees the AI key, and
  no CSP violation.

Results on 1 January 2027: **20 passed**, **4 passed**, **27 passed** (15 + 12). The Python
parity test takes 2 to 3 minutes; the integration tests about 1 minute.

## Reproduce the real-model agent check

This uses your own AI key and costs a little. Put the key in a text file **outside** the
project folder, as the bare key or as `AI_KEY=…`.

```sh
# the local sites (start them first, as above)
node tools/test_agents.mjs --url http://localhost:8080/ --key-file /path/outside/key.env
# the public sites in deploy.vercel.json
node tools/test_agents.mjs --live --key-file /path/outside/key.env
# another provider
node tools/test_agents.mjs --live --provider openrouter --model anthropic/claude-haiku-5.5 --key-file …
```

On Windows: `test-agents.bat` or `test-agents.bat live`.

What it does: opens a hidden Chrome with a new, empty profile, saves the key through
"Your AI key" (encrypted), unlocks it, presses **Check every agent** on each site (pressing
**Allow** on consent cards), prints which agents answered, checks that the plain key is in
neither `localStorage` nor cookies, and deletes the profile.

### Results recorded on 1 January 2027 (Anthropic, direct from the browser)

| Run | Model | Result |
| --- | --- | --- |
| Local, one address, before the fixes below | claude-haiku-4-5 | 10 of 11. `front_desk` did not hand the route-planner question to `field_agent` |
| Live, three addresses, after fix 1 | claude-haiku-4-5 | 8 of 11. `front_desk` answered or asked back instead of handing over, 3 times |
| Local, city, after fix 2 | claude-haiku-4-5 | 6 of 7. It asked "which region?" for the street question |
| Local, city, after fix 2 | claude-haiku-5-5 | **7 of 7** |
| Live, three addresses, after fix 3 | claude-haiku-5-5 | 10 of 11. The city → GreenLane call got no answer within 150 s |
| Live, city, same build | claude-haiku-5-5 | **7 of 7**, including both cross-site calls |
| Local, `start-orbitbin.bat` (back end + front end, one address), version 1.1.0 | claude-haiku-5-5 | **11 of 11** on all three sites |
| Live, three addresses, version 1.1.0 as released | claude-haiku-5-5 | **11 of 11** on all three sites, including both cross-site calls from the city |

Fixes: (1) `front_desk` told to ask `field_agent` for routes; (2) `field_agent`'s description
now names the route planner; (3) the street check question names the whole city, and the panel
defaults to `claude-haiku-5-5`. In every run, the plain key was in neither `localStorage` nor
cookies. These are single runs, not a statistical evaluation.

## Reproduce the conformance check

```sh
git clone https://github.com/cognizant-ai-labs/agentic-web
cd agentic-web
node conformance/check_site.mjs https://orbitbin-alpha.vercel.app/
node conformance/check_site.mjs https://orbitbin-energy.vercel.app/
node conformance/check_site.mjs https://orbitbin-greenlane.vercel.app/
```

Result on 1 January 2027: `Result: PASS` for all three, without a key (the real model request
was skipped). With `CONFORMANCE_OTARI_API_KEY` set, it also makes one real request to Otari.

## Reproduce the route planner comparison

`compare_routes` on the city site, or the route planner in the control room, prints kilometres
for the three methods. The table in [METHODOLOGY.md](METHODOLOGY.md) (6 random cases of 60 and
120 stops) came from an earlier run by the author. **No script in this repository reproduces
that table yet**, so treat it as "to be validated". See [ROADMAP.md](../ROADMAP.md).

## Known sources of non-determinism

- Language model answers, and whether the front desk hands a question over or asks back.
- Provider speed and rate limits. A turn that calls a partner site can take over 10 seconds.
- The demo clock in the browser version follows the visitor's actions.
- Public map services (Nominatim, OSRM, OpenStreetMap tiles) can be slow or refuse requests.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `Run this once: npm ci --prefix frontend` | Install the page libraries |
| The Python parity test fails with a garbled `°` on Windows | Fixed in 1.1.0: the test now reads Node's output as UTF-8 |
| "Wrong passphrase" | The passphrase is never stored. Delete the saved key and save it again |
| HTTP 401 from Anthropic mentioning CORS | Your Anthropic organisation refuses browser calls. Use OpenRouter |
| A CORS error for `api.anthropic.com/v1/models` in the console | Harmless. The runtime tries to read the model list |
| "This page is not on https" in the key panel | Web Crypto needs https or localhost |

## Reproducibility limitations

- Agent answers depend on the chosen provider and model, which change over time.
- The real-model checks were run by the author only, with one provider.
- The Neuro SAN staff network was run with a scripted stand-in model, not a real one.
