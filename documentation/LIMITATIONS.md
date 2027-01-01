# Limitations

OrbitBin is a demonstration. This page lists what it does not do, so nobody assumes otherwise.

## Not real

- No real truck, robot, drone or satellite is controlled. Links, positions and failures are
  simulated.
- No real money moves. The wallet is a number.
- The providers, yards, plants, prices, street spots, events and number plates are made up.
  The city waste figures are published ones ([REFERENCES.md](REFERENCES.md)).
- It is not an official service of any city, company or government body.

## Agents and models

- Answers come from a language model the visitor chooses. They can be wrong, and the front
  desk sometimes asks back instead of handing a question over.
- Real-model checks were run by the author only, with one provider (Anthropic), as single
  runs. They are not a statistical evaluation. Not yet tested with a real key: OpenAI,
  OpenRouter, Otari, local models.
- A turn that calls a partner site can take over 10 seconds. Once, in a live run, a
  city-to-GreenLane call got no answer within 150 seconds; a rerun passed.
- The Neuro SAN staff network was run with a scripted stand-in model only.

## Methods

- The route planner is quantum-inspired and runs on ordinary computers. No quantum speed-up is
  claimed. Its comparison table is from an earlier run and has no reproduction script yet.
- The picture check is colour analysis, not a trained model, and was tested on rendered
  pictures only.
- The share of residents who book after a street notice (default 50%) is a guess; the page
  lets you change it.
- Climate figures use default factors, not measurements.

## Security

- The encrypted key is only as strong as the visitor's passphrase. Someone with the browser's
  stored data can try passphrases offline, slowed by 600,000 PBKDF2 rounds.
- A page script on the same origin (for example through a browser extension or a future bug)
  could read the key while it is unlocked in the tab.
- The runtime's own "AI model settings" still offer plain storage; the panel warns about plain
  copies and can delete them.
- The sites rely on HTTPS origins and `allowed_peers`; there is no signed identity between
  agents yet.
- The server version has basic protections (scrypt passwords, `HttpOnly` `SameSite=Strict`
  cookies, JSON-only requests, a login rate limit) but was not audited.

## Open standards not yet used

NANDA Index registration, an A2A Agent Card, WebMCP (future work in the challenge spec) and
listing in the challenge's directory. See [ROADMAP.md](../ROADMAP.md).

## Repository

The Blender scenes, the story film, the Chrome extension and the author's working notes are
kept outside this public repository.
