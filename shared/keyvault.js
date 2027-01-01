// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// "Your AI key": a panel where visitors keep their own AI key encrypted in this browser,
// use it in this tab, and check that every agent of this site answers with it.
//
// How the key is kept:
// - Saved: only encrypted (keycrypto.js), in this browser's localStorage. Never on a server.
// - In use: after the visitor unlocks it, the key sits in this tab's session storage, the
//   runtime's own per-tab slot (runtime/byok.js). Closing the tab or pressing Lock forgets it.
// - Sent: only to the provider the visitor chose, by the runtime or by "Test key".
// The runtime's own "AI model settings" panel still works, but it saves keys unencrypted.
// This panel warns about such copies and can delete them.
import { PROVIDERS, checkPassphrase, open, redact, safeRouter, seal, testKey } from "./keycrypto.js";
import { deleteByokProfile, loadByokStore, loadTabByokSetup, saveTabByokSetup } from "./runtime/byok.js";

const STORE = "orbitbin-keyvault-v1";
const TURN_LIMIT_MS = 150000;
let failures = 0;
let waitUntil = 0;

const h = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k != null) el.append(k);
  return el;
};
const field = (label, input, hint) => h("label", {}, label, input, hint ? h("small", { className: "fine" }, hint) : null);
const readSealed = () => { try { return JSON.parse(localStorage.getItem(STORE) || "null"); } catch { return null; } };
const plainCopies = () => loadByokStore().profiles.filter((p) => p.key);

/**
 * Add the panel above the assistant.
 * :param opts.engine: The runtime engine, or null when the assistant could not load.
 * :param opts.trace: The runtime's trace bus.
 * :param opts.checks: [{agent, ask}] one question for each agent of this site.
 */
export function mountKeyVault({ engine = null, trace = null, checks = [] } = {}) {
  const app = document.querySelector("#agent-app");
  if (!app || document.querySelector("#keyvault")) return;
  const secure = typeof crypto !== "undefined" && !!crypto.subtle && window.isSecureContext;
  const active = loadTabByokSetup();
  const activeKey = !!(engine?.byokKey && engine.byokKey !== "demo");

  const panel = h("details", { id: "keyvault", className: "keyvault" });
  panel.open = !activeKey;
  panel.append(h("summary", {}, h("b", {}, "🔐 Your AI key"), h("span", { className: "fine", id: "kv-summary" }, "")));

  const provider = h("select", { id: "kv-provider" }, Object.entries(PROVIDERS).map(([id, p]) => h("option", { value: id, textContent: p.label })));
  const models = h("datalist", { id: "kv-models" });
  const model = h("input", { id: "kv-model", autocomplete: "off", spellcheck: false });
  model.setAttribute("list", "kv-models");
  const router = h("input", { id: "kv-router", autocomplete: "off", spellcheck: false, placeholder: "https://…/v1" });
  const key = h("input", { id: "kv-key", type: "password", autocomplete: "new-password", spellcheck: false });
  const pass = h("input", { id: "kv-pass", type: "password", autocomplete: "new-password" });
  const status = h("p", { id: "kv-status", className: "kv-status", role: "status" });
  const say = (text, tone = "") => { status.textContent = text; status.className = `kv-status ${tone}`; };
  const fill = () => {
    const p = PROVIDERS[provider.value];
    router.value = p.router;
    router.readOnly = provider.value !== "custom";
    model.value = p.model;
    key.placeholder = p.keyHint;
    models.replaceChildren(...p.models.map((m) => h("option", { value: m })));
  };
  provider.addEventListener("change", fill);
  fill();

  const saveBtn = h("button", { type: "button", className: "main small", id: "kv-save", textContent: "Encrypt and save" });
  const testBtn = h("button", { type: "button", className: "small", id: "kv-test", textContent: "Test key" });
  const newForm = h("form", { className: "kv-form", id: "kv-new" },
    h("p", { className: "fine" }, "Paste a key from your own AI provider. It is encrypted with your passphrase in this browser and sent only to that provider. Use a key with a spending limit."),
    h("div", { className: "kv-grid" },
      field("Provider", provider), field("Model", model), field("Provider address", router, "Filled in for you. Only https is allowed."),
      field("API key", key), field("Passphrase", pass, "At least 8 characters. It is never stored, so remember it.")),
    models, h("div", { className: "row" }, saveBtn, testBtn));
  newForm.addEventListener("submit", (e) => e.preventDefault());

  const unlockPass = h("input", { id: "kv-unlock-pass", type: "password", autocomplete: "current-password", placeholder: "Your passphrase" });
  const unlockBtn = h("button", { type: "button", className: "main small", id: "kv-unlock", textContent: "Unlock and use" });
  const lockBtn = h("button", { type: "button", className: "small", id: "kv-lock", textContent: "Lock" });
  const forgetBtn = h("button", { type: "button", className: "small danger", id: "kv-forget", textContent: "Delete saved key" });
  const savedLine = h("p", { id: "kv-saved" });
  const savedForm = h("form", { className: "kv-form", id: "kv-saved-form" }, savedLine, h("div", { className: "find" }, field("Passphrase", unlockPass), unlockBtn), h("div", { className: "row" }, lockBtn, forgetBtn));
  savedForm.addEventListener("submit", (e) => { e.preventDefault(); unlockBtn.click(); });

  const plainBox = h("p", { className: "kv-warn", id: "kv-plain", hidden: true });
  const plainBtn = h("button", { type: "button", className: "small danger", id: "kv-plain-delete", textContent: "Delete unencrypted copies" });

  const checkBtn = h("button", { type: "button", className: "main small", id: "kv-check", textContent: "Check every agent" });
  const agentCount = new Set(checks.map((c) => c.agent)).size;
  const checkTable = h("table", { id: "kv-results", className: "kv-results" });
  const checkBox = h("div", { className: "kv-check" },
    h("h3", {}, "Check every agent with your key"),
    h("p", { className: "fine" }, `Asks ${checks.length} short questions in the chat below, covering ${agentCount} agent${agentCount > 1 ? "s" : ""}, and shows which agents answered. It uses your key: about ${checks.length * 4} model calls.`),
    checkBtn, checkTable);

  panel.append(plainBox, savedForm, newForm, status, checkBox);
  app.before(panel);

  // Show what is saved and what is in use now.
  const refresh = () => {
    const sealed = readSealed();
    savedForm.hidden = !sealed;
    if (sealed) savedLine.textContent = `Saved, encrypted: ${PROVIDERS[sealed.provider]?.label || "provider"} · ${sealed.model || "model"} · ${new Date(sealed.savedAt).toLocaleDateString()}. Unlock it to use it in this tab.`;
    lockBtn.hidden = !activeKey;
    const p = Object.entries(PROVIDERS).find(([, v]) => v.router && active.router && active.router.startsWith(v.router));
    const summary = panel.querySelector("#kv-summary");
    summary.textContent = activeKey ? ` In use in this tab: ${p ? p[1].label : new URL(active.router || engine?.top?.llm?.baseUrl || location.href).host} · ${engine?.modelOverride || "site model"}` : sealed ? " Saved and locked" : " Not set";
    const copies = plainCopies();
    plainBox.hidden = !copies.length;
    if (copies.length) plainBox.replaceChildren(`${copies.length} key${copies.length > 1 ? "s are" : " is"} also saved unencrypted by "AI model settings" below. `, plainBtn);
    checkBtn.disabled = !engine || !activeKey || !checks.length;
    checkBtn.title = checkBtn.disabled ? "Unlock a key first, or add one in AI model settings." : "";
  };
  refresh();
  if (!secure) say("This page is not on https, so the browser cannot encrypt here. Open the https address.", "bad");

  saveBtn.addEventListener("click", async () => {
    const setup = { provider: provider.value, router: safeRouter(router.value), model: model.value.trim(), key: key.value.trim() };
    if (!setup.router) return say("The provider address must start with https://.", "bad");
    if (!setup.model) return say("Enter a model name.", "bad");
    if (!setup.key) return say("Paste your API key first.", "bad");
    if (/\s/.test(setup.key)) return say("The key has a space in it. Copy it again.", "bad");
    const problem = checkPassphrase(pass.value);
    if (problem) return say(problem, "bad");
    if (readSealed() && !confirm("Replace the key that is saved now?")) return;
    saveBtn.disabled = true;
    say("Encrypting…");
    try {
      localStorage.setItem(STORE, JSON.stringify(await seal(setup, pass.value, location.origin)));
      key.value = "";
      pass.value = "";
      say("Saved, encrypted. Now unlock it with your passphrase to use it.", "good");
      refresh();
      unlockPass.focus();
    } catch (error) {
      say(redact(error.message, setup.key), "bad");
    } finally {
      saveBtn.disabled = false;
    }
  });

  testBtn.addEventListener("click", async () => {
    const k = key.value.trim();
    if (!k) return say("Paste the key to test it. A saved key is tested with Check every agent after you unlock it.", "bad");
    testBtn.disabled = true;
    say("Sending one short request to the provider…");
    const r = await testKey({ key: k, router: router.value, model: model.value.trim() });
    say(r.message, r.ok ? "good" : "bad");
    testBtn.disabled = false;
  });

  unlockBtn.addEventListener("click", async () => {
    if (Date.now() < waitUntil) return say("Too many wrong passphrases. Wait half a minute.", "bad");
    unlockBtn.disabled = true;
    say("Unlocking…");
    try {
      const setup = await open(readSealed(), unlockPass.value, location.origin);
      unlockPass.value = "";
      failures = 0;
      // The runtime's per-tab slot. Boot reads it after the reload.
      saveTabByokSetup({ key: setup.key, router: setup.router, model: setup.model });
      say("Unlocked. Reloading the assistant…", "good");
      location.reload();
    } catch (error) {
      failures += 1;
      if (failures >= 5) { waitUntil = Date.now() + 30000; failures = 0; }
      say(error.message, "bad");
      unlockBtn.disabled = false;
    }
  });

  lockBtn.addEventListener("click", () => {
    saveTabByokSetup(null);
    say("Locked. Reloading…");
    location.reload();
  });

  forgetBtn.addEventListener("click", () => {
    if (!confirm("Delete the encrypted key from this browser? You can add it again later.")) return;
    localStorage.removeItem(STORE);
    saveTabByokSetup(null);
    location.reload();
  });

  plainBtn.addEventListener("click", () => {
    for (const p of plainCopies()) deleteByokProfile(p.id);
    say("Deleted the unencrypted copies.", "good");
    refresh();
  });

  checkBtn.addEventListener("click", async () => {
    checkBtn.disabled = true;
    const rows = checks.map((c) => ({ ...c, result: "waiting", detail: "" }));
    const draw = () => checkTable.replaceChildren(
      h("thead", {}, h("tr", {}, h("th", { textContent: "Agent" }), h("th", { textContent: "Question" }), h("th", { textContent: "Result" }))),
      h("tbody", {}, rows.map((r) => {
        const tr = h("tr", {}, h("td", {}, h("code", { textContent: r.agent })), h("td", { textContent: r.ask }), h("td", { className: r.result === "passed" ? "good" : r.result === "failed" ? "bad" : "mute", textContent: r.detail ? `${r.result}: ${r.detail}` : r.result }));
        tr.dataset.agent = r.agent;
        tr.dataset.result = r.result;
        return tr;
      })));
    draw();
    for (const r of rows) {
      r.result = "running";
      draw();
      const out = await askOne(engine, trace, r);
      Object.assign(r, out);
      draw();
    }
    const passed = rows.filter((r) => r.result === "passed").length;
    say(`${passed} of ${rows.length} agents answered with your key.`, passed === rows.length ? "good" : "bad");
    checkTable.dataset.done = "true";
    window.__orbitbinAgentCheck = rows.map(({ agent, result, detail, agents, seconds, answer }) => ({ agent, result, detail, agents, seconds, answer }));
    checkBtn.disabled = false;
  });
}

/**
 * Ask one question in the chat, as a visitor would, and watch the trace for the agents
 * that ran. It passes when the turn ends without an error, the wanted agent ran, and the
 * answer is not empty.
 */
async function askOne(engine, trace, check) {
  const input = document.querySelector("#ns-input");
  const send = document.querySelector("#ns-send");
  const bar = document.querySelector(".ns-inputbar");
  await until(() => bar?.dataset.turnActive !== "true", TURN_LIMIT_MS);
  const ran = new Set();
  const errors = [];
  let runId = null;
  let finish;
  const done = new Promise((resolve) => { finish = resolve; });
  const listen = (event) => {
    const ev = event.detail;
    if (ev.kind === "run" && ev.phase === "start" && !runId) runId = ev.id;
    if (ev.kind === "agent" && ev.phase === "start" && ev.agent) ran.add(ev.agent);
    if (ev.phase === "end" && ev.status === "error" && ev.error) errors.push(ev.error);
    if (ev.kind === "run" && ev.id === runId && ev.phase === "end") finish(ev);
  };
  trace.addEventListener("event", listen);
  const started = performance.now();
  input.value = check.ask;
  send.click();
  const end = await Promise.race([done, new Promise((resolve) => setTimeout(resolve, TURN_LIMIT_MS, null))]);
  trace.removeEventListener("event", listen);
  await until(() => bar?.dataset.turnActive !== "true", 20000);
  const seconds = Math.round((performance.now() - started) / 100) / 10;
  const agents = [...ran];
  const key = engine?.byokKey || "";
  const answer = redact(String(end?.answerPreview || ""), key).slice(0, 300);
  if (!end) return { result: "failed", detail: "no answer within 150 s (a card or dialog may be waiting)", agents, seconds, answer };
  if (end.status === "error") return { result: "failed", detail: redact(end.error || errors[0] || "error", key).slice(0, 160), agents, seconds, answer };
  if (!ran.has(check.agent)) return { result: "failed", detail: `${check.agent} was not asked (ran: ${agents.join(", ") || "none"})`, agents, seconds, answer };
  if (!String(end.answerPreview || "").trim()) return { result: "failed", detail: "empty answer", agents, seconds, answer };
  return { result: "passed", detail: `${seconds} s, via ${agents.join(" → ")}`, agents, seconds, answer };
}

function until(test, ms) {
  return new Promise((resolve) => {
    const stop = Date.now() + ms;
    const tick = () => (test() || Date.now() > stop ? resolve() : setTimeout(tick, 150));
    tick();
  });
}
