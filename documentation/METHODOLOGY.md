# Methodology

How OrbitBin is designed, which methods it uses, and how they were checked. Claims about
results are limited to what the tests and recorded runs in [REPRODUCIBILITY.md](REPRODUCIBILITY.md)
show.

## 1. Design rule: rules first, models second

Trucks, cameras, links and people change every minute. Language models are slow and can be
wrong. So:

1. **The fast loop is plain code.** The machine agents run on the OrbitBin Agent Kit
   (`shared/core/kit.js`, `backend/app/kit.py`) without any language model. A bag is collected
   even when no AI key is connected.
2. **Talking agents read, then ask.** Each tool call reads the state again, so an answer is as
   recent as the question. Changes go through website actions.
3. **One checked function changes the world.** `act()` applies the same checks to a button, a
   talking agent and a server call.
4. **A person decides** when a machine is unsure, and whenever money or blame is involved.
   Irreversible website actions need the visitor's confirmation in a dialog the model cannot
   skip.

The kit knows nothing about waste. `tests/kit.test.mjs` uses it for water tankers, in 15 lines
of agents.

## 2. Why these agent frameworks

| Layer | Framework | Reason |
| --- | --- | --- |
| Visitors on the websites | Open Agentic Web runtime (browser Neuro SAN) | Required by the challenge; the network is a reviewable data file (HOCON); runs in the visitor's browser with the visitor's key; sites compose by URL |
| City staff on a server | neuro-san | Same HOCON format, so a network can move between browser and server; AAOSA hand-over between many small agents; `sly_data` keeps the signed-in session away from the model, so a model cannot approve its own proposal |
| Machines | OrbitBin Agent Kit | Deterministic, testable, works offline, no model |

This is the author's own judgement for this project, from each project's public documents, not
a benchmark. LangGraph would be a better fit if the main work were one long process with many
waiting points; in OrbitBin, the waiting points live in the kit.

## 3. Agent networks

Each site's network is a HOCON file (`sites/*/*.hocon`). `front_desk` answers or hands over to
a specialist agent; specialists call website actions (`website_*`) or partner networks by URL.
The challenge's build tool (`build_network.mjs`) turns each file into the published
`*.network.json` and checks that every agent can be reached, that no placeholder is left and
that the manifest matches.

Agent descriptions are written so the front desk can route by them. Three changes were made
after real-model tests, each recorded in [REPRODUCIBILITY.md](REPRODUCIBILITY.md): the front
desk was told which questions only `field_agent` can answer; `field_agent`'s description names
the route planner; the street-spot check question names the whole city.

## 4. The quantum-inspired route planner

`shared/core/quantum.js` and `backend/app/quantum.py` plan the order of stops with
**path-integral annealing** (also called simulated quantum annealing), following Martoňák, Santoro and Tosatti (2004):
four copies (replicas) of a route change side by side, and a coupling between neighbouring
copies grows until they agree. Every region is planned at the same time: one Web Worker each
in the browser, one process each on the server.

It runs on ordinary computers. **It is not a quantum computer, and no quantum speed-up is
claimed.**

An earlier run by the author, 6 random cases each, average kilometres (straight-line distance
× 1.3):

| Stops | Ordinary annealing, one copy | Four separate copies | Four linked copies |
| --- | --- | --- | --- |
| 60 | 139.9 | 135.4 | **134.1** |
| 120 | 199.7 | 196.8 | **196.3** |

Four linked copies beat one copy by 2 to 4%, and are about equal to four separate copies. With
the same total number of changes for every method, the linked copies win at 60 stops and lose
at 120. **No script in this repository reproduces this table yet**, so treat it as "to be
validated" (see [ROADMAP.md](../ROADMAP.md)). The live `compare_routes` action prints the three
methods' kilometres for any practice round.

## 5. The picture check

`shared/core/photo.js` looks for large patches of strong green, blue, red or yellow, and
splits patches that touch. It is colour analysis, not a trained model. It counts coloured bags
only, and was tested on five rendered pictures, not on real street photos. It can only stop a
pickup: every doubt goes to a person.

## 6. Two engines, one behaviour

The rules exist twice: in JavaScript for the browser and in Python for the server.
`backend/tests/test_parity.py` runs 2,800 random steps (seeds 0 to 39) through both and
compares the full state after every step.

## 7. Bring your own key, encrypted

Visitors bring their own AI key. The "Your AI key" panel encrypts it in the browser with
PBKDF2-SHA-256 (600,000 rounds) and AES-GCM-256, bound to the site's origin, and unlocks it
only for the current tab. Details and limits: [SECURITY_MODEL.md](SECURITY_MODEL.md).

## 8. Testing approach

| Level | What | Where |
| --- | --- | --- |
| Unit | Engine, agent kit, key encryption | `tests/*.test.mjs` |
| Server | API, sign-in, JS/Python parity | `backend/tests/` |
| Integration, no real key | Three sites on three addresses, and the server with the sites, driven in Chrome with a stand-in AI provider; every agent, every cross-site call, consent cards, confirmations, CSP, key handling | `tests/integration/` |
| Real model | Every agent of every site, local or live, with the tester's own key | `tools/test_agents.mjs` |
| Challenge conformance | The judges' checker on the live sites | `conformance/check_site.mjs` in the challenge repository |

The stand-in provider makes the integration tests repeatable. It cannot show how well a real
model routes questions; only the real-model runs show that, and they are single runs, not a
statistical evaluation.
