# Contributing

Thank you for your interest. OrbitBin is a competition entry with all rights reserved (see
[LICENSE](LICENSE)), so outside code contributions can be accepted only with the author's
written agreement. Bug reports, questions and ideas are welcome.

## Reporting

Use the issue forms: bug, feature or research question. For security problems, follow
[SECURITY.md](SECURITY.md) instead.

## Working on the code

```sh
npm ci --prefix frontend
pip install -r backend/requirements-dev.txt
npm run build
npm test                    # unit tests and Python tests
npm run test:integration    # three sites and the server in Chrome, with a stand-in AI provider
```

Keep these rules:

1. Every change to the world goes through `act()`, with the same checks for buttons, agents
   and the server. Change `shared/core/engine.js` and `backend/app/engine.py` together; the
   parity test compares them.
2. A person decides when a machine is unsure, and whenever money or blame is involved. New
   website actions that change anything are marked `irreversible` unless they can be undone.
3. The service must work with no AI key.
4. Partner sites receive only public facts. Never send names, places or wallet data across
   sites.
5. **No secrets in the repository.** Keep keys in a file outside the project folder. The CI
   scan and `tools/deploy_vercel.mjs` refuse known key patterns.
6. Write claims in documents only when a test or a recorded run supports them, and say when
   something is a guess.

## Pull requests

Fill in the pull request template, run both test commands, and describe what you checked in a
browser. Small, focused changes are easier to review.

By taking part you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
