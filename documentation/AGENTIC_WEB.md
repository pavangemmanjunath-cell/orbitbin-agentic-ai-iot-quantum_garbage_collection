# OrbitBin and the open agentic web

This page maps OrbitBin to the tools and standards of the
[Open Agentic Web Challenge](https://github.com/cognizant-ai-labs/agentic-web): what each one
is, how OrbitBin uses it, and what is not done yet. For why these frameworks were chosen, see
[METHODOLOGY.md](METHODOLOGY.md).

| Technology | Role in the challenge | Used by OrbitBin | Where |
| --- | --- | --- | --- |
| [Agentic Web repository and MVP spec](https://github.com/cognizant-ai-labs/agentic-web) | Reference runtime, build tools, conformance checker, spec | **Yes, required** | `vendor/agentify/`, `sites/*/` |
| [Neuro SAN](https://github.com/cognizant-ai-lab/neuro-san-studio) | Multi-agent framework; its HOCON format is the network format | **Yes** | `sites/*/*.hocon`, `neuro_san/` |
| [Otari](https://otari.ai) (Mozilla.ai) | Open-source LLM router | **Yes, as the default router** | `llm_router` in `sites/*/agent-manifest.json` |
| Any OpenAI-compatible provider | Bring your own key | **Yes** | "Your AI key" panel, runtime settings |
| MCP | Tools and data for agents | **Partly**: read-only MCP endpoint on the Python server | `backend/app/main.py` (`POST /mcp`) |
| [NANDA Index](https://nandaindex.org/) | Agent registry, discovery, verification | **Not yet** | see "Not done yet" |
| A2A Agent Card | Optional discovery for A2A clients | **Not yet** | see "Not done yet" |
| WebMCP | Future work in the spec (§7) | No | |

## 1. The Agentic Web repository and the MVP specification

The challenge asks for a public website with four things (spec
[MVP Profile 0.3](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md)).
OrbitBin has three such sites, and each has all four:

| Requirement | OrbitBin city site (same on the other two) |
| --- | --- |
| A public `.json` file that describes the agent network | `orbitbin.network.json`, described by `agent-manifest.json`, both served with `Access-Control-Allow-Origin: *` (§3.3) |
| A `runtime` that runs the network in the browser | `runtime/`, the challenge's runtime copied **unchanged** from `skills/agentify-website/runtime/` (§3.1) |
| An interface to talk to the agents | The "Ask OrbitBin" chat on each home page |
| An interface to choose the LLM and key | "Your AI key" (encrypted, added by OrbitBin) and the runtime's own "AI model settings" (§4) |
| The network can act on the website, and call and be called by other sites | 13 website actions on the city site; cross-site calls between the three sites and to BEZEN Reader (§3.2) |

**Tenet one: one network format (§2).** Each network is written in HOCON, the Neuro SAN
format, in `sites/*/*.hocon`. The build (`vendor/agentify/scripts/build_network.mjs`) turns it
into the published `*.network.json`, checks that every agent can be reached, that no
placeholder is left, and that the manifest matches the network.

**Tenet two: browser execution and site composition (§3).** The networks run in the visitor's
browser. No OrbitBin server is needed for the public sites: they are static files on Vercel.
When the city's `front_desk` needs the yards or the private hauler, it calls the other site's
network by URL, such as `https://orbitbin-energy.vercel.app/yards_and_energy`. The runtime
loads that network, shows the visitor a **consent card** with the request text, and runs it in
the same browser. The partner site reads its own public data through its
`bridge/action-bridge.html`, in a hidden frame on its own address. `allowed_peers` and
`peer_policy: closed` in the manifest limit calls to the listed sites.

**Tenet three: pluggable inference (§4).** The visitor chooses the provider, model and key. The
site pays for no model call. The key goes only to the chosen provider, never to OrbitBin, a
partner site, a URL or a trace. The judges' checker confirms this (`P6 page.key`).

**Security and privacy (§5).** Irreversible actions (booking, cancelling, reporting a pile)
wait for the visitor's confirmation in a dialog that the model cannot skip. Partners receive
only the request text, never the chat, names, places or wallet data. Private context
(`sly_data`) does not cross sites. See [SECURITY_MODEL.md](SECURITY_MODEL.md).

**Conformance (§6).** Checked with the judges' script, `conformance/check_site.mjs`, on
1 January 2027: **Result: PASS** on all three live sites. The run had no Otari key, so it
skipped the one real model request (`P2` is INFO). Real-model runs were done separately with
`tools/test_agents.mjs` (see [REPRODUCIBILITY.md](REPRODUCIBILITY.md)).

## 2. Neuro SAN

OrbitBin uses Neuro SAN in two places:

1. **Browser agents (visitors).** The three `.hocon` networks use Neuro SAN's agent format:
   `front_desk` with its helpers, `commondefs` for shared instruction text, and `tools` lists
   that name local agents, `website_*` actions and partner network URLs. The challenge runtime
   runs them in the browser.
2. **Staff agents (server).** `neuro_san/registries/orbitbin_city_ops.hocon` is a network for
   city staff in the layout of neuro-san-studio: `city_desk` with six agents (`pickup_agent`,
   `street_agent`, `route_agent`, `event_agent`, `case_agent`, `yard_agent`) and three coded
   tools (`live_state`, `plan_routes`, `propose_action`) in `neuro_san/coded_tools/orbitbin/`.
   It uses AAOSA for hand-over and `sly_data` for the signed-in session, so the model cannot
   approve its own proposal. It was run inside neuro-san-studio with a scripted stand-in
   model, not with a real model (see [METHODOLOGY.md](METHODOLOGY.md)).

`PYTHONPATH=. python test_network.py` in `neuro_san/` loads the network and tests the tools
without a key.

## 3. Otari

`llm_router.base_url` and `llm_router.byok_router` in each manifest point to hosted Otari,
`https://api.otari.ai/api/v1`, with the model `alibaba/qwen3.8-flash` in the networks, as the
challenge examples do. Hackathon registrants can get Otari credits. A visitor with an Otari key
can use it in "Your AI key" (provider "Otari") or with **Connect with Otari** in the runtime's
settings. Visitors with other keys choose another provider. Their choice overrides the
default, for this site and for the partner networks it calls.

Tested with a real model: Anthropic `claude-haiku-5-5` and `claude-haiku-4-5` (see
[REPRODUCIBILITY.md](REPRODUCIBILITY.md)). OrbitBin has **not** been run against a real Otari
key, because none was available when it was tested.

## 4. Providers the visitor can choose

The encrypted key panel offers these. Each takes an OpenAI-style `/chat/completions` call from
the browser:

| Provider | Address | Default model in the panel | Tested with a real key |
| --- | --- | --- | --- |
| Anthropic (Claude) | `https://api.anthropic.com/v1` | `claude-haiku-5-5` | Yes, 1 January 2027 |
| OpenAI | `https://api.openai.com/v1` | `gpt-4.1-mini` | Not yet |
| OpenRouter | `https://openrouter.ai/api/v1` | `anthropic/claude-haiku-5.5` | Not yet |
| Otari | `https://api.otari.ai/api/v1` | `alibaba/qwen3.8-flash` | Not yet |
| Other OpenAI-compatible | any `https://` address, or `http://localhost` for a local model | chosen by the visitor | Not yet |

Anthropic accepts browser calls only with the header
`anthropic-dangerous-direct-browser-access: true`, which the runtime sends. Some Anthropic
organisations turn browser calls off. Then use OpenRouter instead. The browser console shows
a harmless CORS error for `https://api.anthropic.com/v1/models`, because the runtime tries to
read the model list and Anthropic does not allow that from a browser.

## 5. MCP

The Python server (started by `start-orbitbin.bat`) has a read-only MCP endpoint, `POST /mcp`,
with four tools: `list_providers`, `region_waste`, `yard_status` and `street_spots`. The public
static sites do not run the server, so their manifests say `agent_mcp.available: false`, as the
spec asks for a static bundle. `tests/integration/server.test.mjs` calls `tools/list` and
`tools/call` on it.

## 6. Three sites that talk to each other

```mermaid
flowchart LR
  V[Visitor's browser<br/>own AI key] --> C
  subgraph C[orbitbin-alpha.vercel.app: city]
    FD[front_desk] --> BA[booking_agent]
    FD --> FA[field_agent]
    FD --> RA[region_agent]
    FD --> SA[street_agent]
  end
  FD -- consent card --> E[orbitbin-energy.vercel.app<br/>energy_desk]
  FD -- consent card --> G[orbitbin-greenlane.vercel.app<br/>greenlane_desk]
  FD -- consent card --> B[bezen-reader.netlify.app<br/>BEZEN Reader, another team]
  E -. public facts through bridge .-> E
  G -. public facts through bridge .-> G
  V --> P[(AI provider chosen<br/>by the visitor)]
```

Any other agent site can call OrbitBin's networks in the same way, by listing for example
`https://orbitbin-alpha.vercel.app/orbitbin` in an agent's `tools` and the origin in its
`allowed_peers`. Each site shares only public, read-only facts through its bridge
(`sites/*/bridge/bridge-actions.js`). Nothing about a person is shared.

The same three networks also work when one server serves all three sites on one address
(`/`, `/energy/`, `/hauler/`). The partner tools are then named after their path, such as
`energy_yards_and_energy`, and no consent card is needed because the origin is the same.

How this is tested, without a real key: `tests/integration/sites.test.mjs` serves the three
sites on three separate local addresses with the Vercel headers, and drives Chrome with a
stand-in AI provider through every agent, both cross-site calls and the bridges.
`tests/integration/server.test.mjs` does the same with the Python server. With a real key,
`tools/test_agents.mjs --live` checks the public sites (see [REPRODUCIBILITY.md](REPRODUCIBILITY.md)).

Check what another site sees with the challenge's tool:

```sh
node vendor/agentify/scripts/check_partner.mjs https://orbitbin-energy.vercel.app/yards_and_energy
```

## 7. Not done yet

These are open, and listed so nobody assumes otherwise:

- **NANDA Index.** OrbitBin is not registered in the NANDA Index. Registering the three
  manifests would let other agents find and verify them. This needs the owner's account. It
  is in [ROADMAP.md](../ROADMAP.md).
- **Listing in the challenge's directory.** Not yet added to `docs/agentic_websites.md` of the
  challenge repository (a pull request by the owner).
- **A2A Agent Card** at `/.well-known/agent-card.json`: not published.
- **WebMCP:** not supported by the runtime yet (spec §7).
- **Trust and identity between agents:** the sites rely on HTTPS origins and `allowed_peers`.
  There is no signed identity yet.

## Challenge resources

- Repository, spec and conformance checker: https://github.com/cognizant-ai-labs/agentic-web
- Technical support: [Issues](https://github.com/cognizant-ai-labs/agentic-web/issues) and
  [Discussions](https://github.com/cognizant-ai-labs/agentic-web/discussions)
- Neuro SAN Studio: https://github.com/cognizant-ai-lab/neuro-san-studio
- Otari: https://otari.ai
- NANDA Index: https://nandaindex.org/
