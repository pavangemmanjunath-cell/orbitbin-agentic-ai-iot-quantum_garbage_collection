# Security model

How OrbitBin protects visitors, their AI keys and their data, and where the limits are. To
report a problem, see [SECURITY.md](../SECURITY.md).

## What is protected

| Asset | Who owns it | Where it may go |
| --- | --- | --- |
| The visitor's AI key | The visitor | Only to the AI provider the visitor chose |
| The key passphrase | The visitor | Nowhere. It is never stored or sent |
| Chat text and page data the agents read | The visitor | To the visitor's AI provider. A partner site gets only the short request text, after the visitor agrees |
| Bookings, wallet, home point (demo) | The visitor | Stay in the visitor's browser (static sites) or on the OrbitBin server (server version) |
| Site owner's secrets | The author | None exist on the public sites: there is no server key, no AI key and no token on Vercel |

## The visitor's AI key

The public sites never pay for a model call and never hold a key. Each visitor brings their own.

### "Your AI key" panel (added by OrbitBin)

Code: [`shared/keycrypto.js`](../shared/keycrypto.js) and [`shared/keyvault.js`](../shared/keyvault.js).
Tests: [`tests/keycrypto.test.mjs`](../tests/keycrypto.test.mjs).

1. **Saving.** The visitor picks a provider, a model and pastes the key, then chooses a
   passphrase of at least 8 characters. The browser's Web Crypto API stretches the passphrase
   with **PBKDF2-SHA-256, 600,000 rounds**, with a new random 16-byte salt, into an
   **AES-GCM 256-bit** key that cannot be exported. The provider, address, model and key are
   encrypted together with a new random 12-byte IV. The site's origin is bound in as
   authenticated data, so the saved text does not open on another site, and any change to it
   is detected. Only the encrypted text is saved, in this browser's `localStorage`.
2. **Unlocking.** With the passphrase, the browser decrypts the setup and puts it in the
   runtime's own per-tab slot (`sessionStorage`, `runtime/byok.js`). It is gone when the tab is
   closed or the visitor presses **Lock**. Other tabs and other sites cannot read it. After five
   wrong passphrases, the panel waits 30 seconds.
3. **Sending.** The runtime sends the key only as `Authorization: Bearer …` to the chosen
   provider. **Test key** sends one tiny request to the same provider with
   `credentials: "omit"` and no referrer. Error messages are shown with the key removed.
4. **Only safe addresses.** A key is sent only to an `https://` address, or to `http://` on the
   visitor's own computer (for a local model). Addresses with a user name, password, query or
   fragment are refused.
5. **Plain copies.** The runtime's own "AI model settings" panel, required by the challenge and
   kept unchanged, saves keys **unencrypted** in `localStorage`. The OrbitBin panel detects such
   copies, warns, and offers **Delete unencrypted copies**.

**Checked on 1 January 2027.** `tools/test_agents.mjs` saved a real Anthropic key through the
panel on all three live sites, ran every agent, then read `localStorage` and `document.cookie`:
the plain key was in neither. The saved record was AES-GCM-256 with PBKDF2-SHA-256, 600,000
rounds.

### What this does not protect against

Be honest about the limits, as the challenge's spec is:

- **Script on the page.** While a key is unlocked, any script running on the same page could
  read it from the tab's session storage or from memory. OrbitBin loads no third-party script,
  and the Content-Security-Policy allows scripts only from the site itself (`script-src 'self'`).
- **A weak passphrase.** Anyone with a copy of the browser's storage can try to guess the
  passphrase offline. 600,000 PBKDF2 rounds slow this down but do not stop a weak passphrase.
- **A compromised computer or browser extension** can read what the visitor types.
- **Provider logs.** The chosen provider receives the chat and the page data the agents read,
  under its own terms.

So: use a key with a **spending limit**, and delete it at the provider when finished.

## The websites

The three sites are static files on Vercel. [`tools/deploy_vercel.mjs`](../tools/deploy_vercel.mjs)
writes each site's `vercel.json` with these headers:

| Header | Value and reason |
| --- | --- |
| `Content-Security-Policy` (pages) | `default-src 'self'; script-src 'self'`: no third-party or inline script. `connect-src 'self' https: http://localhost:*`: the visitor may choose any https provider, or a model on their own computer. `frame-src` only the partner sites. `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'` |
| `Content-Security-Policy` (`/bridge/`) | The same, without `frame-ancestors`, because partner sites load the bridge in a hidden frame, as the spec requires |
| `Content-Security-Policy` (`/runtime/sandbox-worker.js`) | `default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'`, as the challenge requires |
| `Access-Control-Allow-Origin: *` | Only on the public agent files: `agent-manifest.json`, `*.network.json`, `links.json`, `agent-mcp.json`, `.well-known/` |
| `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy` | Standard hardening. Camera and location only for the site itself, for the pickup picture and the map |
| `Strict-Transport-Security` | Added by Vercel |

`.vercelignore` keeps `.env*`, `.vercel`, `*.pem` and `*.key` out of every upload. On the live
sites, `/.env`, `/.vercel/project.json` and `/_headers` return 404.

## What the agents may do

- **Irreversible actions ask first.** `book_pickup`, `book_event`, `cancel_pickup` and
  `report_pile` are marked `irreversible`. The runtime stops, and the page shows a dialog with
  the details. The model cannot mark an action differently or skip the dialog. The site's own
  rules check the call again before the dialog opens.
- **Partners ask first.** Before the city agent contacts another site, the visitor sees a
  consent card with the partner's address and the first 140 characters of the request.
  `peer_policy` is `closed`: only the sites in `allowed_peers` can be called.
- **Partners see little.** The instructions forbid names, emails, phone numbers and booking
  codes in partner requests. The runtime does not filter the text, which is why the visitor
  sees it on the card. `sly_data` does not cross sites.
- **Shared actions are read-only.** Each site's bridge shares only public facts, marked `read`.
  Nothing about a person is shared.
- **Tool results are data.** The instructions tell every agent to treat text in tool results
  as data, not as instructions.
- **A person decides.** The crew member, not an agent, decides on a doubtful pickup. The
  control room, not an agent, approves providers and drone flights.

## Secrets in the repository and in releases

- `.gitignore` excludes `.env` files, `*.pem`, `*.key`, key folders, `.deploy/` and `.vercel/`.
- `tools/deploy_vercel.mjs` scans every file before upload for patterns of Anthropic, OpenAI,
  OpenRouter, Otari, AWS, GitHub and Slack keys and private-key blocks. With `--key-file` it
  also refuses if the exact test key is in any file. On a hit, nothing is published.
- The CI workflow runs the same pattern scan on every push.
- `tools/test_agents.mjs` refuses a key file inside the project folder, never prints the key,
  and deletes its throw-away browser profile at the end.
- The author's test key was kept in a folder outside the project, was never committed, and is
  to be deleted at the provider after judging ends.

If a secret is ever committed, deleting it in a later commit does **not** remove it from Git
history. Revoke it at the provider first, then clean the history.

## The server version

`start-orbitbin.bat` (and Docker) run the Python server, which serves the three sites and the
API on one address:

- Passwords are stored as scrypt hashes; the demo accounts get random passwords, printed once
  in the server window. Sign-in is limited per address (HTTP 429 after repeated tries).
- The session cookie is `HttpOnly` and `SameSite=Strict`, and `Secure` when `HTTPS=1`.
- Requests that change anything must be JSON, so a plain form on another site cannot send them.
- Each resident sees only their own pickups. Crew and control room accounts are made only on
  the server. The MCP endpoint is read-only.
- Pages get the same Content-Security-Policy as on Vercel (`frame-ancestors 'none'` except on
  the bridge), plus `nosniff`, `Referrer-Policy` and `Permissions-Policy`.
- The server never sees the visitor's AI key: the agents still run in the browser and call the
  provider directly. `tests/integration/server.test.mjs` checks this.

Put it behind HTTPS and set `HTTPS=1` before others use it. The public Vercel sites do not use
this server.
