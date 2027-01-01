# OrbitBin

**Three agent websites that work together on household garbage collection.** When the mobile
network fails, trucks, pickup robots and drones keep their link to a person by satellite. A
city site, a yards-and-energy site and a private hauler site each run their own agent network
in the visitor's browser, and call each other by URL, with the visitor's consent.

Made for the [Open Agentic Web Challenge](https://github.com/cognizant-ai-labs/agentic-web).

> **A demonstration, and largely AI-generated.** No real truck comes and no real money moves.
> The providers, yards and plants are made up; the city waste figures are published ones.
> Much of the code and text was generated with AI tools under the author's direction. It is
> provided without warranty or liability. Read [DISCLAIMER.md](DISCLAIMER.md).

| The crew member decides | The yard | The pickup at the gate |
| --- | --- | --- |
| ![A crew member decides](sites/city/img/story-human.jpg) | ![The yard](sites/city/img/story-yard.jpg) | ![The pickup](sites/city/img/story-pickup.jpg) |

## Live demo

| Site | Address | Agents |
| --- | --- | --- |
| City | https://orbitbin-alpha.vercel.app | `front_desk`, `booking_agent`, `field_agent`, `region_agent`, `street_agent` |
| Yards and energy | https://orbitbin-energy.vercel.app | `energy_desk` |
| GreenLane Haul (private hauler) | https://orbitbin-greenlane.vercel.app | `greenlane_desk` |

The buttons work without an AI key. To talk to the agents, open **Your AI key** on a home page,
paste your own key (Anthropic, OpenAI, OpenRouter, Otari or any OpenAI-compatible provider)
and choose a passphrase. The key is encrypted in your browser and goes only to your provider.
Press **Check every agent** to test every agent of the site with your key.

## Start it on your computer

Windows: double-click **`start-orbitbin.bat`**. It installs what is needed, builds the three
sites and starts the back end and the front end together at http://localhost:8080
(yards at `/energy/`, GreenLane at `/hauler/`, API at `/api/docs`). `start-orbitbin.bat static`
starts the front end alone. You need Node.js 22+ and Python 3.11+.

Other systems:

```sh
npm ci --prefix frontend
pip install -r backend/requirements.txt
npm run build
npm start            # back end + front end; or: npm run serve (front end alone)
```

The first server start prints a password for each demo account, once.

## What it shows

- **Agent websites that call each other.** The city's `front_desk` asks the yards site and the
  GreenLane site by URL; each answers from its own data on its own address. The visitor sees a
  consent card first. Partners receive the request text only.
- **Rules first, models second.** Machine agents run the service without any language model.
  Talking agents can only call the site's checked actions. Booking, cancelling and reporting
  wait for the visitor's confirmation.
- **A person in the loop.** When a robot is unsure, a crew member decides, and the resident is
  told why.
- **Links that fall back.** Mobile tower, then satellite, then waiting on the machine
  (simulated).
- **A quantum-inspired route planner** on ordinary computers (no quantum speed-up claimed).
- **An encrypted "bring your own key" panel**: AES-GCM-256, PBKDF2-SHA-256 with 600,000 rounds,
  bound to the site, unlocked only for the tab.

## Tested

| Check | Result (1 January 2027) |
| --- | --- |
| Unit tests (`npm test`) | 20 JavaScript + 4 Python passed |
| Integration tests, no real key (`npm run test:integration`): three sites on three addresses, and the server with the sites, in Chrome | 27 passed |
| Real model (Anthropic `claude-haiku-5-5`), `start-orbitbin.bat` locally | 11 of 11 agent checks |
| Real model, the three live sites | 11 of 11 agent checks, including both partner calls from the city |
| The challenge's conformance checker, three live sites | PASS |

Details, commands and earlier failed runs: [documentation/REPRODUCIBILITY.md](documentation/REPRODUCIBILITY.md).

## Documentation

| | |
| --- | --- |
| [Architecture](documentation/ARCHITECTURE.md) | Agents, sites, server, data |
| [Open Agentic Web](documentation/AGENTIC_WEB.md) | How OrbitBin uses the challenge's spec, Neuro SAN, Otari, MCP; what is not done (NANDA, A2A) |
| [Security model](documentation/SECURITY_MODEL.md) | The key panel, headers, consent, what is not protected |
| [Methodology](documentation/METHODOLOGY.md) | Design rules, frameworks, route planner, tests |
| [Use cases](documentation/USE_CASES.md) | What to try, and questions for the assistant |
| [Reproducibility](documentation/REPRODUCIBILITY.md) | Environment, commands, recorded results |
| [Limitations](documentation/LIMITATIONS.md) | What it does not do |
| [Novelty](documentation/NOVELTY.md) · [Research impact](documentation/RESEARCH_IMPACT.md) | What is new, and what is not claimed |
| [Run and publish](documentation/DEPLOY.md) · [Release guide](documentation/RELEASE_GUIDE.md) | Local, Vercel, Docker |
| [References](documentation/REFERENCES.md) | Sources of the problem, figures and methods |

## Folders

| Folder | What is in it |
| --- | --- |
| `sites/` | The three agent sites: networks (`*.hocon`), manifests, website actions, bridges |
| `frontend/` | The pages: React, three.js, Leaflet |
| `shared/` | The engine, agent kit, route planner, picture check, store, key panel |
| `backend/` | The Python server (FastAPI, SQLite, MCP) and the Python engine |
| `neuro_san/` | The staff agent network for neuro-san-studio |
| `vendor/agentify/` | The challenge's runtime and build tools, unchanged (Apache-2.0) |
| `tools/` | Build, Vercel deploy, real-model agent test |
| `tests/` | Unit and integration tests |
| `documentation/` | The documents above |

## Contributing, support, security

[CONTRIBUTING.md](CONTRIBUTING.md) · [SUPPORT.md](SUPPORT.md) ·
[SECURITY.md](SECURITY.md) (report vulnerabilities privately) ·
[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) · [CHANGELOG.md](CHANGELOG.md) ·
[ROADMAP.md](ROADMAP.md) · [Release notes](RELEASE_NOTES.md)

## Citation

See [CITATION.cff](CITATION.cff). No DOI has been minted.

## Author and licence

Pavan Manjunath ([ORCID 0000-0002-2694-8807](https://orcid.org/0000-0002-2694-8807)). See
[AUTHORS.md](AUTHORS.md).

Copyright (c) 2027 Pavan Manjunath. **All rights reserved**; viewing, and running the project
to evaluate it, are allowed. Parts by others keep their own licences. See [LICENSE](LICENSE)
and [DISCLAIMER.md](DISCLAIMER.md).
