# Changelog

All notable changes. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.1.0] - 2027-01-01

### Added

- Three separate public sites on Vercel (city, yards and energy, GreenLane Haul) that call each
  other by URL, with consent cards; `tools/deploy_vercel.mjs` builds, adds security headers,
  scans for secrets and deploys them.
- "Your AI key" panel: the visitor's key is encrypted in the browser (PBKDF2-SHA-256 with
  600,000 rounds, AES-GCM-256, bound to the site), unlocked only for the tab, with a **Test
  key** button and **Check every agent**, which asks one question per agent.
- Provider presets: Anthropic, OpenAI, OpenRouter, Otari and any OpenAI-compatible address.
- `tools/test_agents.mjs`: real-model check of every agent of every site, locally or live,
  with a key file kept outside the project.
- Integration tests (`npm run test:integration`): three sites on three addresses with the
  production headers, and the Python server with the sites, driven in Chrome with a stand-in
  AI provider.
- The Python server now sends the same Content-Security-Policy and security headers as the
  public sites, and can serve a build from another folder (`ORBITBIN_DIST`).
- `start-orbitbin.bat` starts the back end and the front end together (`static` for the front
  end alone); `test-agents.bat`, `deploy-vercel.bat`.
- Documentation in `documentation/`, `DISCLAIMER.md`, `CITATION.cff`, `SECURITY.md`,
  `CONTRIBUTING.md`, `SUPPORT.md`, issue forms, CI with a secret scan, Dependabot.

### Changed

- `front_desk` hands route-planner questions to `field_agent`; `field_agent` and
  `street_agent` describe what only they can answer.
- The GitHub Pages workflow runs only when started by hand.

### Fixed

- The Python parity test read Node's output in the Windows code page and failed on `°`.

## [1.0.0]

The first complete version of the demo: city, yards and GreenLane sites on one address, the
machine agents, crew phone, control room, street spots, simulations, the Python server and the
Neuro SAN staff network.
