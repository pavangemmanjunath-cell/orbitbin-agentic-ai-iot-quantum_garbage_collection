// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// Integration tests of the back end and the front end together, as start-orbitbin.bat runs them:
// the Python server (FastAPI, uvicorn) serves the three built sites on one address plus /api and
// /mcp. Checked over HTTP, then in a real Chrome with a stand-in AI provider.
//
//   node --test --test-concurrency=1 tests/integration/*.test.mjs
//
// Needs Python with backend/requirements.txt installed. The browser part needs Chrome.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { findChrome, launchChrome, sleep } from "../../tools/cdp.mjs";
import { MOCK_MODEL, startMockModel } from "./mock-model.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const work = mkdtempSync(join(tmpdir(), "orbitbin-srv-"));
const out = join(work, "dist");
const PYTHON = process.env.PYTHON || (process.platform === "win32" ? "python" : "python3");
const FAKE_KEY = `sk-test-server-${Date.now().toString(36)}`;
const PASS = "integration-passphrase-42";
const hasPython = (() => { try { execFileSync(PYTHON, ["-c", "import fastapi, uvicorn"], { stdio: "pipe" }); return true; } catch { return false; } })();

let server;
let base;
let model;
let output = "";
const passwords = {};

const freePort = () => new Promise((ok) => { const s = createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });

describe("the back end and the front end together", { skip: !hasPython && "Python with fastapi and uvicorn not found" }, () => {
  before(async () => {
    model = await startMockModel();
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    execFileSync(process.execPath, [join(root, "tools/build.mjs"), "--base", base, "--out", out], { stdio: "pipe" });
    server = spawn(PYTHON, ["-m", "uvicorn", "backend.app.main:app", "--host", "127.0.0.1", "--port", String(port)], {
      cwd: root, env: { ...process.env, ORBITBIN_DIST: out, DATA: join(work, "test.db"), PYTHONUNBUFFERED: "1" }, stdio: ["ignore", "pipe", "pipe"],
    });
    const read = (d) => { output += d.toString(); };
    server.stdout.on("data", read);
    server.stderr.on("data", read);
    for (let i = 0; i < 120 && !/Uvicorn running|Application startup complete/.test(output); i++) await sleep(250);
    assert.match(output, /Application startup complete/, `the server started:\n${output}`);
    for (const [, id, password] of output.matchAll(/user (\w+)\s+password (\S+)/g)) passwords[id] = password;
  }, { timeout: 240000 });

  after(async () => {
    server?.kill();
    await model?.close();
    await sleep(500);
    rmSync(work, { recursive: true, force: true });
    rmSync(`${out}-extension`, { recursive: true, force: true });
  });

  const json = (path, body, cookie) => fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body) });

  describe("over HTTP", () => {
    test("the server serves every page of the three sites, with the security headers", async () => {
      for (const page of ["/", "/resident.html", "/crew.html", "/control.html", "/street.html", "/simulations.html", "/energy/", "/hauler/"]) {
        const r = await fetch(base + page);
        assert.equal(r.status, 200, page);
        assert.match(r.headers.get("content-security-policy"), /script-src 'self';.*frame-ancestors 'none'/, page);
        assert.equal(r.headers.get("x-content-type-options"), "nosniff");
      }
      assert.doesNotMatch((await fetch(`${base}/energy/bridge/action-bridge.html`)).headers.get("content-security-policy"), /frame-ancestors/, "the bridge can be framed");
    });

    test("the pages learn that they talk to the server", async () => {
      for (const path of ["/js/ui/server.js", "/energy/js/ui/server.js", "/hauler/js/ui/server.js"]) {
        assert.match(await (await fetch(base + path)).text(), /API = "\/api"/, path);
      }
    });

    test("the public agent files are open to other sites", async () => {
      for (const path of ["/agent-manifest.json", "/orbitbin.network.json", "/energy/agent-manifest.json", "/hauler/greenlane_haul.network.json"]) {
        const r = await fetch(base + path);
        assert.equal(r.status, 200, path);
        assert.equal(r.headers.get("access-control-allow-origin"), "*", path);
      }
    });

    test("the server keeps its files and the database to itself", async () => {
      for (const path of ["/../backend/app/main.py", "/%2e%2e/backend/app/main.py", "/test.db", "/.env"]) {
        assert.equal((await fetch(base + path)).status, 404, path);
      }
    });

    test("sign-in: each demo account got its own password, wrong ones are refused", async () => {
      assert.deepEqual(Object.keys(passwords).sort(), ["arjun", "control", "lakshmi", "meena"]);
      assert.equal((await json("/api/login", { id: "arjun", password: "not the password" })).status, 401);
      assert.equal((await fetch(`${base}/api/login`, { method: "POST", body: "id=arjun" })).status, 415, "a plain form from another site is refused");
      const r = await json("/api/login", { id: "arjun", password: passwords.arjun });
      assert.equal(r.status, 200);
      assert.match(r.headers.get("set-cookie"), /HttpOnly/i);
      assert.match(r.headers.get("set-cookie"), /SameSite=strict/i);
    });

    test("the shared world: a change by the control room is seen by every visitor", async () => {
      assert.equal((await json("/api/act", { type: "tick", payload: { minutes: 1 } })).status, 401, "no change without sign-in");
      const cookie = (await json("/api/login", { id: "control", password: passwords.control })).headers.get("set-cookie").split(";")[0];
      const before = (await (await fetch(`${base}/api/state`)).json()).now;
      const r = await json("/api/act", { type: "tick", payload: { minutes: 30 } }, cookie);
      assert.equal(r.status, 200);
      assert.equal((await (await fetch(`${base}/api/state`)).json()).now, before + 30, "every visitor sees the new time");
    });

    test("other programs can read the city over MCP", async () => {
      const list = await (await json("/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" })).json();
      assert.ok(list.result.tools.length >= 3);
      const name = list.result.tools[0].name;
      const call = await (await json("/mcp", { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name, arguments: {} } })).json();
      assert.ok(call.result.content[0].text.length > 2, name);
      const pre = await fetch(`${base}/mcp`, { method: "OPTIONS" });
      assert.equal(pre.headers.get("access-control-allow-origin"), "*");
    });
  });

  describe("in the browser, with a stand-in AI provider", { skip: !findChrome() && "Chrome not found" }, () => {
    let cdp;
    let close;
    const problems = [];
    const sent = [];
    const ready = "!!document.querySelector('#keyvault') && !!window.__nsweb";
    const keyActive = "!!window.__nsweb && !!window.__nsweb.engine.byokKey && !document.querySelector('#kv-check').disabled";

    before(async () => {
      ({ cdp, close } = await launchChrome());
      cdp.on((msg) => {
        if (msg.method === "Log.entryAdded" && /Content Security Policy|Refused to/i.test(msg.params.entry.text)) problems.push(msg.params.entry.text);
        if (msg.method === "Network.requestWillBeSent") sent.push({ url: msg.params.request.url, headers: JSON.stringify(msg.params.request.headers), body: msg.params.request.postData || "" });
      });
      await cdp.send("Network.enable");
    }, { timeout: 60000 });
    after(async () => { await close?.(); });

    async function saveAndUnlock(path) {
      await cdp.open(base + path, ready);
      // The three sites share this address, so the tab may already hold the key unlocked on another page.
      if (await cdp.eval(keyActive)) return;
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

    async function checkAll(path, expected) {
      await saveAndUnlock(path);
      await cdp.click("#kv-check");
      await cdp.until(`(document.querySelectorAll('.ns-consent-actions button[data-d="allow"]').forEach((b) => b.click()), document.querySelector('#kv-results')?.dataset.done === 'true')`, 240000, `check ${path}`);
      const rows = await cdp.eval("window.__orbitbinAgentCheck");
      if (expected) assert.deepEqual(rows.map((r) => r.agent), expected);
      for (const r of rows) assert.equal(r.result, "passed", `${path} ${r.agent}: ${r.detail}`);
      return rows;
    }

    test("the city page runs on the server's shared world", { timeout: 60000 }, async () => {
      await cdp.open(`${base}/`, ready);
      await cdp.until("document.body.innerText.length > 200", 20000, "the page");
      assert.match(output, /GET \/api\/state/, "the page read the world from the server");
      assert.match(output, /GET \/api\/events/, "the page listens for changes");
    });

    test("every agent of the city answers, including both partner sites", { timeout: 300000 }, async () => {
      const rows = await checkAll("/", ["front_desk", "booking_agent", "field_agent", "region_agent", "street_agent", "energy_desk", "greenlane_desk"]);
      assert.match(rows.find((r) => r.agent === "greenlane_desk").answer, /₹\d+/, "GreenLane's own price came back");
    });

    test("the yards and GreenLane sites' own agents answer", { timeout: 300000 }, async () => {
      await checkAll("/energy/");
      await checkAll("/hauler/");
    });

    test("the key went only to the stand-in provider, never to the server", () => {
      const modelHost = new URL(model.url).host;
      for (const s of sent.filter((x) => (x.url + x.headers + x.body).includes(FAKE_KEY))) assert.equal(new URL(s.url).host, modelHost, s.url);
      for (const r of model.requests) assert.equal(r.auth, `Bearer ${FAKE_KEY}`);
      assert.ok(!output.includes(FAKE_KEY), "the server never saw the key");
    });

    test("the pages work under the server's Content-Security-Policy", () => {
      assert.deepEqual(problems, []);
    });
  });
});
