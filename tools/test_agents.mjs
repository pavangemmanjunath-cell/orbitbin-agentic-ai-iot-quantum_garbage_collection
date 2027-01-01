// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// Checks every agent with a real AI model, in a real Chrome, the way a visitor would:
// it saves the key encrypted in "Your AI key", unlocks it, presses "Check every agent" on
// each site, and then makes sure the plain key is in neither localStorage nor a cookie.
//
//   node tools/test_agents.mjs --url http://localhost:8080/ --key-file C:\private\claude.env
//   ORBITBIN_TEST_KEY=... node tools/test_agents.mjs --url https://orbitbin.vercel.app/
//
// Options: --provider anthropic|openai|openrouter|otari   --model NAME   --sites city,energy,hauler
//          --headed (show the window)   --chrome PATH
// The key file may hold the bare key, or a line KEY=value (AI_KEY, ANTHROPIC_API_KEY, ...).
// It must be outside this project folder, so it can never be committed or published.
// The key is typed into a throw-away Chrome profile that is deleted at the end, and it is
// never printed: every line this script prints has the key taken out.
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { findChrome, launchChrome, sleep } from "./cdp.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name, fallback = null) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const url = new URL(arg("url", "http://localhost:8080/"));
const provider = arg("provider", "anthropic");
const model = arg("model", { anthropic: "claude-haiku-5-5", openai: "gpt-4.1-mini", openrouter: "anthropic/claude-haiku-5.5", otari: "alibaba/qwen3.8-flash" }[provider]);
const sites = arg("sites", "city,energy,hauler").split(",").map((s) => s.trim()).filter(Boolean);
const PATHS = { city: "", energy: "energy/", hauler: "hauler/" };
// With --live, each site is on its own address, from deploy.vercel.json.
const live = process.argv.includes("--live") ? JSON.parse(readFileSync(join(root, "deploy.vercel.json"), "utf8")) : null;

function readKey() {
  if (process.env.ORBITBIN_TEST_KEY) return process.env.ORBITBIN_TEST_KEY.trim();
  const file = arg("key-file");
  if (!file) fail("Give --key-file PATH (outside this folder) or set ORBITBIN_TEST_KEY.");
  const full = resolve(file);
  if (!relative(root, full).startsWith("..")) fail("The key file is inside the project folder. Move it outside, so it can never be committed or published.");
  const text = readFileSync(full, "utf8");
  const line = text.split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith("#"));
  const value = (text.match(/^\s*(?:AI_KEY|ANTHROPIC_API_KEY|OPENAI_API_KEY|OPENROUTER_API_KEY|OTARI_API_KEY|API_KEY)\s*=\s*(.+)$/m)?.[1] || line || "").trim().replace(/^["']|["']$/g, "");
  if (!value) fail("No key found in the key file.");
  return value;
}
function fail(message) { console.error(`ERROR: ${message}`); process.exit(2); }

const KEY = readKey();
const PASS = `t-${randomBytes(12).toString("base64url")}`;
const clean = (text) => String(text ?? "").split(KEY).join("[key]").split(PASS).join("[passphrase]");
const log = (...parts) => console.log(clean(parts.join(" ")));

const chromePath = findChrome(arg("chrome") || "") || fail("Chrome not found. Give --chrome PATH.");
const { cdp, close } = await launchChrome({ chrome: chromePath, headed: process.argv.includes("--headed") });

let code = 1;
try {
  const problems = [];
  cdp.on((msg) => {
    if (msg.method === "Runtime.exceptionThrown") problems.push(clean(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text));
    if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") problems.push(clean(`${msg.params.entry.text} ${msg.params.entry.url || ""}`));
  });

  log(`Checking ${sites.join(", ")} at ${live ? "the live addresses" : url.href} with ${provider} / ${model}.`);
  const all = [];
  for (const site of sites) {
    const page = live ? `${live[site].url}/` : new URL(PATHS[site] ?? `${site}/`, url).href;
    log(`\n== ${site}: ${page}`);
    await cdp.send("Page.navigate", { url: page });
    await cdp.until("!!document.querySelector('#keyvault') && !!window.__nsweb", 60000, "the assistant and the key panel");
    const ready = "!!document.querySelector('#kv-check') && !document.querySelector('#kv-check').disabled";
    if (!(await cdp.eval(ready))) {
      if (!(await cdp.eval("!document.querySelector('#kv-saved-form').hidden"))) {
        await cdp.eval(`(() => { const s = document.querySelector('#kv-provider'); s.value = ${JSON.stringify(provider)}; s.dispatchEvent(new Event('change')); document.querySelector('#kv-model').value = ${JSON.stringify(model)}; return true; })()`);
        await cdp.type("#kv-key", KEY);
        await cdp.click("#kv-test");
        await cdp.until("/accepted|said|Could not/.test(document.querySelector('#kv-status').textContent)", 60000, "Test key");
        log("Test key:", await cdp.eval("document.querySelector('#kv-status').textContent"));
        await cdp.type("#kv-pass", PASS);
        await cdp.click("#kv-save");
        await cdp.until("/Saved, encrypted/.test(document.querySelector('#kv-status').textContent)", 60000, "Encrypt and save");
        log("Saved the key encrypted.");
      }
      await cdp.type("#kv-unlock-pass", PASS);
      await cdp.click("#kv-unlock");
      await sleep(1500);
      await cdp.until(`!!window.__nsweb && ${ready}`, 60000, "the unlocked key");
      log("Unlocked the key for this tab.");
    }
    await cdp.click("#kv-check");
    // On separate addresses the runtime asks before contacting a partner site. Press Allow, as a visitor would.
    const allow = "document.querySelectorAll('.ns-consent-actions button[data-d=\"allow\"]').forEach((b) => b.click())";
    await cdp.until(`(${allow}, document.querySelector('#kv-results')?.dataset.done === 'true')`, 20 * 150000, "Check every agent");
    const rows = await cdp.eval("window.__orbitbinAgentCheck");
    if (rows.some((r) => r.result !== "passed")) {
      const tail = await cdp.eval("[...document.querySelectorAll('#ns-msgs .ns-msg')].slice(-4).map((m) => m.className + ': ' + m.textContent.replace(/\\s+/g, ' ').slice(0, 200))");
      log(`  Last chat messages:\n    ${tail.join("\n    ")}`);
      const trail = await cdp.eval("window.__nsweb.trace.events.filter((e) => e.phase !== 'update').slice(-14).map((e) => [e.phase, e.kind, e.agent || e.tool || e.peerOrigin || '', e.status || '', e.decision || '', (e.error || '').slice(0, 120)].join(' '))");
      log(`  Last trace events:\n    ${trail.join("\n    ")}`);
    }
    for (const r of rows) {
      log(`${r.result === "passed" ? "PASS" : "FAIL"}  ${site.padEnd(6)}  ${r.agent.padEnd(15)}  ${r.detail}`);
      if (r.result !== "passed" || process.argv.includes("--answers")) log(`        answer: ${String(r.answer || "").replace(/\s+/g, " ").slice(0, 240)}`);
      all.push({ site, ...r });
    }
  }

  // The plain key must not be kept anywhere a page script or a server could read it later.
  const stored = await cdp.eval("JSON.stringify({ local: { ...localStorage }, cookie: document.cookie })");
  const leaked = stored.includes(KEY);
  log(`\nPlain key in localStorage or cookies: ${leaked ? "YES (problem)" : "no"}`);
  const vault = JSON.parse(stored).local["orbitbin-keyvault-v1"];
  log(`Encrypted key saved: ${vault ? `${JSON.parse(vault).cipher}, ${JSON.parse(vault).kdf}, ${JSON.parse(vault).rounds} rounds` : "none"}`);
  const uniqueProblems = [...new Set(problems)].filter((p) => !/agent-manifest\.json|\/v1\/models|ERR_FAILED/.test(p));
  if (uniqueProblems.length) log(`Browser errors (${uniqueProblems.length}):\n  ${uniqueProblems.slice(0, 12).join("\n  ")}`);
  const passed = all.filter((r) => r.result === "passed").length;
  log(`\nResult: ${passed} of ${all.length} agent checks passed${leaked ? ", but the key leaked" : ""}.`);
  code = passed === all.length && !leaked ? 0 : 1;
} catch (error) {
  log(`ERROR: ${error.message}`);
} finally {
  await close();
}
process.exit(code);
