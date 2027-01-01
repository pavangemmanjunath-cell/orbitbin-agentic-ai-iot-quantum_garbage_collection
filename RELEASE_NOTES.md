# OrbitBin 1.1.0 — release notes

Released 1 January 2027 · for the Open Agentic Web Challenge

## Please read first

> **This is AI-generated code.** Large parts of the code, tests and documentation were
> generated with AI tools (including Anthropic's Claude), following the author's ideas,
> instructions and design. The author directed, reviewed and tested the work, but it can still
> contain mistakes or security weaknesses.
>
> **No responsibility, no liability.** OrbitBin is a demonstration, provided "as is", without
> warranty of any kind. The author accepts no responsibility and no liability for any use of
> the software, the websites or the AI answers, including costs charged by an AI provider for
> your own key, and any loss or misuse of that key. Use a key with a low spending limit.
>
> **Copyright.** The OrbitBin name, concept, design and this work are copyright (c) 2027 Pavan
> Manjunath. All rights reserved. Viewing, and running the project to evaluate it, are allowed;
> copying, changing or republishing it needs written permission. Parts by others keep their own
> licences.
>
> Full text: [DISCLAIMER.md](DISCLAIMER.md) and [LICENSE](LICENSE).

## Live demo

- City: https://orbitbin-alpha.vercel.app
- Yards and energy: https://orbitbin-energy.vercel.app
- GreenLane Haul: https://orbitbin-greenlane.vercel.app

## What is new

- **Three agent websites on three addresses that call each other.** The city's front desk
  asks the yards site and the private hauler's site by URL. Each answers from its own data on
  its own address, after the visitor agrees on a consent card.
- **Your own AI key, encrypted.** Paste a key from Anthropic, OpenAI, OpenRouter, Otari or any
  OpenAI-compatible provider. It is encrypted in your browser (AES-GCM-256, PBKDF2-SHA-256 with
  600,000 rounds, bound to the site), unlocked only for the tab, and sent only to your
  provider. **Test key** checks it; **Check every agent** asks one question per agent.
- **Back end and front end with one click.** `start-orbitbin.bat` builds the sites and starts
  the Python server, which serves the three sites, the API and a read-only MCP endpoint at
  http://localhost:8080. `start-orbitbin.bat static` starts the front end alone.
- **Integration tests without a real key**, in Chrome with a stand-in AI provider: the three
  sites on three addresses with the production headers, and the server with the sites.
- **Security headers** on the public sites and the server: a strict Content-Security-Policy,
  no framing except the partner bridge, CORS only on the public agent files.
- **Documentation** in `documentation/`: architecture, the agentic-web mapping, security
  model, methodology, reproducibility, limitations.

## Test results (1 January 2027)

| Check | Result |
| --- | --- |
| Unit tests | 20 JavaScript + 4 Python passed |
| Integration tests (no real key) | 27 passed |
| Real model, Anthropic `claude-haiku-5-5`, `start-orbitbin.bat` | 11 of 11 agent checks |
| Real model, the three live sites | 11 of 11, including both partner calls from the city |
| Challenge conformance checker, three live sites | PASS |

These are single runs, not a statistical evaluation. Earlier runs had failures, which are
recorded with their fixes in
[documentation/REPRODUCIBILITY.md](documentation/REPRODUCIBILITY.md).

## Known limitations

- A demonstration: no real vehicles, links or payments; providers, yards and prices are made
  up.
- Agent answers depend on the model and can be wrong. A cross-site call can take over 10
  seconds, and once timed out in a live run.
- Tested with a real key only with Anthropic. Not yet: OpenAI, OpenRouter, Otari, local models.
- The route planner is quantum-inspired on ordinary computers; no quantum speed-up is claimed,
  and its comparison table has no reproduction script yet.
- Not yet registered in the NANDA Index; no A2A Agent Card.

See [documentation/LIMITATIONS.md](documentation/LIMITATIONS.md).

## Upgrade notes

- `start-orbitbin.bat` now starts the server by default. Use `start-orbitbin.bat static` for
  the old behaviour.
- Keys saved in the runtime's own "AI model settings" are stored in plain text by the runtime.
  The new panel warns about them and can delete them.
