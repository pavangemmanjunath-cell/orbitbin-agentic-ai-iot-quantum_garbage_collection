// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// Integration tests: the three sites built for three separate addresses, served with the same
// headers as on Vercel, checked over HTTP, with the challenge's own tools, and in a real Chrome
// with a stand-in AI provider. No real key and no network access to an AI provider are needed.
//
//   node --test --test-concurrency=1 tests/integration/
//
// The browser part needs Chrome (or set CHROME_PATH). Without it, those tests are skipped.
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { findChrome, launchChrome, sleep } from "../../tools/cdp.mjs";
import { SITES, vercelConfig } from "../../tools/vercel_config.mjs";
import { MOCK_MODEL, startMockModel } from "./mock-model.mjs";
import { serveSite } from "./static-server.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const out = mkdtempSync(join(tmpdir(), "orbitbin-it-"));
const FOLDER = { city: out, energy: join(out, "energy"), hauler: join(out, "hauler") };
const NETWORK = { city: "orbitbin", energy: "yards_and_energy", hauler: "greenlane_haul" };
const PAGES = { city: ["/", "/resident.html", "/crew.html", "/control.html", "/street.html", "/simulations.html"], energy: ["/"], hauler: ["/"] };
const PUBLIC = (site) => ["/agent-manifest.json", `/${NETWORK[site]}.network.json`, "/links.json", "/agent-mcp.json", "/.well-known/nsdeploy.json", "/.well-known/nsdeploy-agent.json"];
// A made-up key: it only has to look like one, and must never reach anything but the stand-in provider.
const FAKE_KEY = `sk-test-integration-${Date.now().toString(36)}`;
const PASS = "integration-passphrase-42";
const servers = {};
const configs = {};
const urls = {};
let model;

before(async () => {
  model = await startMockModel();
  for (const site of SITES) {
    configs[site] = { headers: [] };
    servers[site] = await serveSite(FOLDER[site], configs[site], { skip: site === "city" ? ["energy", "hauler"] : [] });
    urls[site] = servers[site].url;
  }
  execFileSync(process.execPath, [join(root, "tools/build.mjs"), "--city", urls.city, "--energy", urls.energy, "--hauler", urls.hauler, "--out", out], { stdio: "pipe" });
  for (const site of SITES) configs[site].headers = vercelConfig(site, urls).headers;
}, { timeout: 240000 });

after(async () => {
  for (const s of Object.values(servers)) await s.close();
  await model?.close();
  rmSync(out, { recursive: true, force: true });
  rmSync(`${out}-extension`, { recursive: true, force: true });
});

const get = (site, path, init) => fetch(`${urls[site]}${path}`, init);

describe("published files", () => {
  test("every page of every site loads, with the security headers", async () => {
    for (const site of SITES) {
      for (const page of PAGES[site]) {
        const r = await get(site, page);
        assert.equal(r.status, 200, `${site} ${page}`);
        assert.match(r.headers.get("content-type"), /text\/html/);
        const csp = r.headers.get("content-security-policy");
        assert.match(csp, /script-src 'self'(;|$)/, `${site} ${page}: no third-party or inline script`);
        assert.match(csp, /frame-ancestors 'none'/, `${site} ${page}: pages may not be framed`);
        assert.equal(r.headers.get("x-content-type-options"), "nosniff");
        assert.equal(r.headers.get("access-control-allow-origin"), null, `${site} ${page}: pages get no CORS header`);
      }
    }
  });

  test("the public agent files are open to other sites, as the spec asks (§3.3)", async () => {
    for (const site of SITES) {
      for (const path of PUBLIC(site)) {
        const r = await get(site, path);
        assert.equal(r.status, 200, `${site} ${path}`);
        assert.equal(r.headers.get("access-control-allow-origin"), "*", `${site} ${path}`);
        JSON.parse(await r.text());
      }
    }
  });

  test("the bridge can be framed by partners, the sandbox worker is locked down", async () => {
    for (const site of SITES) {
      const bridge = await get(site, "/bridge/action-bridge.html");
      assert.equal(bridge.status, 200);
      assert.doesNotMatch(bridge.headers.get("content-security-policy"), /frame-ancestors/);
      const worker = await get(site, "/runtime/sandbox-worker.js");
      assert.equal(worker.headers.get("content-security-policy"), "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'");
    }
  });

  test("each site lets its partners' frames in, and no others", async () => {
    const csp = (await get("city", "/")).headers.get("content-security-policy");
    const frames = csp.split("; ").find((d) => d.startsWith("frame-src"));
    assert.ok(frames.includes(urls.energy) && frames.includes(urls.hauler));
    assert.ok(!frames.includes(urls.city), "its own address is 'self'");
  });

  test("the manifests name each other, and the city's front desk calls both partners", async () => {
    const city = await (await get("city", "/agent-manifest.json")).json();
    assert.ok(city.allowed_peers.includes(urls.energy) && city.allowed_peers.includes(urls.hauler));
    assert.equal(city.peer_policy.mode, "closed");
    const net = await (await get("city", "/orbitbin.network.json")).json();
    const desk = net.tools.find((t) => t.name === "front_desk");
    assert.ok(desk.tools.includes(`${urls.energy}/yards_and_energy`));
    assert.ok(desk.tools.includes(`${urls.hauler}/greenlane_haul`));
    for (const agent of ["front_desk", "booking_agent", "field_agent", "region_agent", "street_agent"]) assert.ok(net.tools.some((t) => t.name === agent), agent);
    for (const site of ["energy", "hauler"]) {
      const m = await (await get(site, "/agent-manifest.json")).json();
      assert.ok(m.llm_router.base_url.startsWith("https://"), "the default router is https");
      assert.equal(m.peer_policy.mode, "closed");
    }
  });

  test("the build check of the challenge passes for every site", () => {
    for (const site of SITES) {
      execFileSync(process.execPath, [join(root, "vendor/agentify/scripts/build_network.mjs"), `${NETWORK[site]}.hocon`, "--manifest", "agent-manifest.json", "--check"], { cwd: FOLDER[site], stdio: "pipe" });
    }
  });

  test("the challenge's partner check passes for each pair of sites", { timeout: 120000 }, async () => {
    // Asynchronous: the sites are served by this same process.
    const check = async (network, origin) => (await promisify(execFile)(process.execPath, [join(root, "vendor/agentify/scripts/check_partner.mjs"), network, ...(origin ? ["--origin", origin] : [])], { encoding: "utf8" })).stdout;
    assert.match(await check(`${urls.energy}/yards_and_energy`, urls.city), /OK: .* can be called from/);
    assert.match(await check(`${urls.hauler}/greenlane_haul`, urls.city), /OK: .* can be called from/);
    assert.match(await check(`${urls.city}/orbitbin`), /OK: .* can be called from other sites/);
  });

  test("nothing secret is published, and hidden files are not served", async () => {
    const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
    const secret = /sk-ant-[A-Za-z0-9_-]{10,}|sk-or-v1-[A-Za-z0-9]{10,}|sk-proj-[A-Za-z0-9_-]{10,}|otk_v1_[A-Za-z0-9_]{10,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----/;
    for (const f of walk(out)) {
      assert.doesNotMatch(f, /[\\/]\.env/, f);
      if (statSync(f).size < 5e6) assert.doesNotMatch(readFileSync(f, "latin1"), secret, f);
    }
    for (const path of ["/.env", "/.vercel/project.json", "/../package.json", "/energy/index.html"]) assert.equal((await get("city", path)).status, 404, path);
  });
});

describe("in the browser, with a stand-in AI provider", { skip: !findChrome() && "Chrome not found" }, () => {
  let cdp;
  let close;
  const problems = [];
  const sent = [];

  before(async () => {
    ({ cdp, close } = await launchChrome());
    cdp.on((msg) => {
      if (msg.method === "Log.entryAdded" && /Content Security Policy|Refused to/i.test(msg.params.entry.text)) problems.push(msg.params.entry.text);
      if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") problems.push(msg.params.args.map((a) => a.value ?? a.description).join(" "));
      if (msg.method === "Network.requestWillBeSent") sent.push({ url: msg.params.request.url, headers: JSON.stringify(msg.params.request.headers), body: msg.params.request.postData || "" });
    });
    await cdp.send("Network.enable");
  }, { timeout: 60000 });
  after(async () => { await close?.(); });

  const ready = "!!document.querySelector('#keyvault') && !!window.__nsweb";
  const keyActive = "!!window.__nsweb && !!window.__nsweb.engine.byokKey && !document.querySelector('#kv-check').disabled";
  const status = () => cdp.eval("document.querySelector('#kv-status').textContent");

  async function saveAndUnlock(site) {
    await cdp.open(`${urls[site]}/`, ready);
    await cdp.eval(`(() => { const s = document.querySelector('#kv-provider'); s.value = 'custom'; s.dispatchEvent(new Event('change')); document.querySelector('#kv-router').value = ${JSON.stringify(model.url)}; document.querySelector('#kv-model').value = ${JSON.stringify(MOCK_MODEL)}; return true; })()`);
    await cdp.type("#kv-key", FAKE_KEY);
    await cdp.type("#kv-pass", PASS);
    await cdp.click("#kv-save");
    await cdp.until("/Saved, encrypted/.test(document.querySelector('#kv-status').textContent)", 30000, "save");
    await cdp.type("#kv-unlock-pass", PASS);
    await cdp.click("#kv-unlock");
    await sleep(800);
    await cdp.until(keyActive, 30000, "unlock");
  }

  /** Ask in the chat; answer consent cards and the page's dialog as told; wait for the turn. */
  async function ask(text, { dialog = null } = {}) {
    const before = await cdp.eval("window.__nsweb.trace.events.length");
    await cdp.eval(`(() => { const i = document.querySelector('#ns-input'); i.value = ${JSON.stringify(text)}; document.querySelector('#ns-send').click(); return true; })()`);
    const press = dialog ? `document.querySelectorAll('dialog.assistant-review[open] button').forEach((b) => { if (${dialog === "confirm" ? "!b.classList.contains('assistant-decline')" : "b.classList.contains('assistant-decline')"}) b.click(); })` : "0";
    await cdp.until(`(document.querySelectorAll('.ns-consent-actions button[data-d="allow"]').forEach((b) => b.click()), ${press}, window.__nsweb.trace.events.slice(${before}).some((e) => e.kind === 'run' && e.phase === 'end'))`, 60000, `the answer to "${text}"`);
    return cdp.eval(`window.__nsweb.trace.events.slice(${before}).filter((e) => e.phase === 'end' || (e.phase === 'start' && e.kind === 'agent')).map((e) => ({ kind: e.kind, phase: e.phase, agent: e.agent, tool: e.tool, status: e.status, result: (e.resultPreview || e.answerPreview || '').slice(0, 300), error: e.error }))`);
  }

  test("a key is saved only encrypted, refused with the wrong passphrase, and unlocked for the tab", { timeout: 120000 }, async () => {
    await cdp.open(`${urls.city}/`, ready);
    assert.equal(await cdp.eval("document.querySelector('#kv-check').disabled"), true, "no agent check without a key");
    await cdp.eval(`(() => { const s = document.querySelector('#kv-provider'); s.value = 'custom'; s.dispatchEvent(new Event('change')); document.querySelector('#kv-router').value = 'http://api.example.com/v1'; document.querySelector('#kv-model').value = 'x'; return true; })()`);
    await cdp.type("#kv-key", FAKE_KEY);
    await cdp.type("#kv-pass", PASS);
    await cdp.click("#kv-save");
    assert.match(await status(), /must start with https/, "a plain-http provider is refused");
    await cdp.eval(`document.querySelector('#kv-router').value = ${JSON.stringify(model.url)}; document.querySelector('#kv-model').value = ${JSON.stringify(MOCK_MODEL)}; true`);
    await cdp.type("#kv-pass", "short");
    await cdp.click("#kv-save");
    assert.match(await status(), /at least 8 characters/);
    await cdp.click("#kv-test");
    await cdp.until("/accepted|said|Could not/.test(document.querySelector('#kv-status').textContent)", 20000, "Test key");
    assert.match(await status(), /accepted the key/);
    await cdp.type("#kv-pass", PASS);
    await cdp.click("#kv-save");
    await cdp.until("/Saved, encrypted/.test(document.querySelector('#kv-status').textContent)", 30000, "save");
    const stored = await cdp.eval("JSON.stringify({ ...localStorage }) + document.cookie");
    assert.ok(!stored.includes(FAKE_KEY), "the plain key is not in localStorage or cookies");
    assert.match(stored, /AES-GCM-256/);
    assert.equal(await cdp.eval("document.querySelector('#kv-key').value + document.querySelector('#kv-pass').value"), "", "the fields are cleared");
    await cdp.type("#kv-unlock-pass", "wrong passphrase");
    await cdp.click("#kv-unlock");
    await cdp.until("/Wrong passphrase/.test(document.querySelector('#kv-status').textContent)", 30000, "refusal");
    await cdp.type("#kv-unlock-pass", PASS);
    await cdp.click("#kv-unlock");
    await sleep(800);
    await cdp.until(keyActive, 30000, "unlock");
    assert.equal(await cdp.eval("window.__nsweb.engine.byokKey"), FAKE_KEY);
    assert.equal(await cdp.eval("window.__nsweb.engine.top.llm.baseUrl"), model.url);
    assert.ok(!(await cdp.eval("JSON.stringify({ ...localStorage }) + document.cookie")).includes(FAKE_KEY), "still not stored in plain text after unlock");
  });

  test("every agent of the city answers, including both partner sites on their own addresses", { timeout: 300000 }, async () => {
    const from = model.requests.length;
    await cdp.click("#kv-check");
    await cdp.until(`(document.querySelectorAll('.ns-consent-actions button[data-d="allow"]').forEach((b) => b.click()), document.querySelector('#kv-results')?.dataset.done === 'true')`, 240000, "Check every agent");
    const rows = await cdp.eval("window.__orbitbinAgentCheck");
    assert.deepEqual(rows.map((r) => r.agent), ["front_desk", "booking_agent", "field_agent", "region_agent", "street_agent", "energy_desk", "greenlane_desk"]);
    for (const r of rows) assert.equal(r.result, "passed", `${r.agent}: ${r.detail}`);
    const calls = model.requests.slice(from).filter((r) => r.answer.tool).map((r) => r.answer.tool);
    for (const tool of ["booking_agent", "website_check_pickup", "field_agent", "website_compare_routes", "region_agent", "website_get_region", "street_agent", "website_get_street_spots", "yards_and_energy", "website_get_yards", "greenlane_haul", "website_get_quote"]) {
      assert.ok(calls.includes(tool), `the stand-in model called ${tool}`);
    }
    // The partners' own code ran on their own addresses, through their bridge pages.
    for (const site of ["energy", "hauler"]) {
      assert.ok(servers[site].log.some((e) => e.path.startsWith("/bridge/action-bridge.html") && e.headers.referer?.startsWith(urls.city)), `the city framed the ${site} bridge`);
    }
    const quote = rows.find((r) => r.agent === "greenlane_desk").answer;
    assert.match(quote, /₹\d+/, "GreenLane's own price came back to the city");
  });

  test("an irreversible action waits for the visitor: declined runs nothing, confirmed runs once", { timeout: 120000 }, async () => {
    const declined = await ask("Report a pile of 3 bags at 12.9716, 77.5946", { dialog: "decline" });
    const d = declined.find((e) => e.kind === "tool" && e.tool === "website_report_pile");
    assert.ok(d, "the action was called");
    assert.match(d.result, /cancelled|declined/i);
    const confirmed = await ask("Report a pile of 3 bags at 12.9716, 77.5946", { dialog: "confirm" });
    const c = confirmed.find((e) => e.kind === "tool" && e.tool === "website_report_pile");
    assert.match(c.result, /succeeded/i);
    assert.doesNotMatch(c.result, /"ok":\s*false/);
  });

  test("the partner sites' own agents answer on their own addresses", { timeout: 240000 }, async () => {
    for (const site of ["energy", "hauler"]) {
      await saveAndUnlock(site);
      await cdp.click("#kv-check");
      await cdp.until("document.querySelector('#kv-results')?.dataset.done === 'true'", 120000, `${site} check`);
      for (const r of await cdp.eval("window.__orbitbinAgentCheck")) assert.equal(r.result, "passed", `${site} ${r.agent}: ${r.detail}`);
    }
  });

  test("the key went only to the chosen provider, never to a site or a URL", () => {
    assert.ok(model.requests.length > 20);
    for (const r of model.requests) {
      assert.equal(r.auth, `Bearer ${FAKE_KEY}`);
      assert.equal(r.model, MOCK_MODEL);
    }
    const modelHost = new URL(model.url).host;
    const carriers = sent.filter((s) => (s.url + s.headers + s.body).includes(FAKE_KEY));
    assert.ok(carriers.length > 0);
    for (const s of carriers) assert.equal(new URL(s.url).host, modelHost, `the key was sent to ${s.url}`);
    for (const site of SITES) {
      for (const entry of servers[site].log) assert.ok(!JSON.stringify(entry).includes(FAKE_KEY), `${site} received the key at ${entry.path}`);
    }
  });

  test("the pages work under the deployed Content-Security-Policy", () => {
    const csp = problems.filter((p) => /Content Security Policy|Refused to/i.test(p));
    assert.deepEqual(csp, []);
  });

  test("Lock forgets the key, and plain copies from the basic settings can be deleted", { timeout: 60000 }, async () => {
    await cdp.open(`${urls.city}/`, ready);
    await cdp.until(keyActive, 20000, "the key in this tab");
    await cdp.click("#kv-lock");
    await sleep(800);
    await cdp.until(`${ready} && document.querySelector('#kv-check').disabled`, 20000, "lock");
    assert.ok(!(await cdp.eval("JSON.stringify({ ...sessionStorage })")).includes(FAKE_KEY), "the tab no longer holds the key");
    await cdp.eval(`localStorage.setItem('nsweb-byok-profiles-v1', JSON.stringify({ version: 1, selectedId: 'p1', updatedAt: new Date().toISOString(), profiles: [{ id: 'p1', name: 'plain', key: ${JSON.stringify(FAKE_KEY)}, model: 'm', router: ${JSON.stringify(model.url)} }] })); location.reload(); true`);
    await sleep(800);
    await cdp.until(`${ready} && !document.querySelector('#kv-plain').hidden`, 20000, "the plain-copy warning");
    await cdp.click("#kv-plain-delete");
    assert.ok(!(await cdp.eval("localStorage.getItem('nsweb-byok-profiles-v1') || ''")).includes(FAKE_KEY));
  });
});
