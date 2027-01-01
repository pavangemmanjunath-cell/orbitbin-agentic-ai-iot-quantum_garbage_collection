// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// A small Chrome DevTools Protocol client, with no dependencies: Node 22+ has WebSocket.
// Used by tools/test_agents.mjs and tests/integration/.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The first Chrome, Chromium or Edge found, or "". */
export function findChrome(given = "") {
  const options = [given, process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`, "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
  return options.find((p) => p && existsSync(p)) || "";
}

export class Cdp {
  constructor(ws) { this.ws = ws; this.id = 0; this.wait = new Map(); this.handlers = []; ws.onmessage = (m) => this.receive(JSON.parse(m.data)); }
  static async connect(wsUrl) { const ws = new WebSocket(wsUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); return new Cdp(ws); }
  receive(msg) {
    if (msg.id && this.wait.has(msg.id)) { const { ok, no } = this.wait.get(msg.id); this.wait.delete(msg.id); msg.error ? no(new Error(msg.error.message)) : ok(msg.result); return; }
    for (const h of this.handlers) h(msg);
  }
  send(method, params = {}) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params })); return new Promise((ok, no) => this.wait.set(id, { ok, no })); }
  on(handler) { this.handlers.push(handler); }
  async eval(expression) {
    const r = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
  /** Wait until the expression is truthy. Errors while the page reloads are ignored. */
  async until(expression, ms, what) {
    const stop = Date.now() + ms;
    while (Date.now() < stop) {
      try { if (await this.eval(expression)) return; } catch { /* the page is reloading */ }
      await sleep(250);
    }
    throw new Error(`Timed out waiting for ${what}`);
  }
  /** Type into a field as a user would, so the text never appears in an expression. */
  async type(selector, text) {
    await this.eval(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el.value = ""; el.focus(); return true; })()`);
    await this.send("Input.insertText", { text });
  }
  click(selector) { return this.eval(`(() => { document.querySelector(${JSON.stringify(selector)}).click(); return true; })()`); }
  async open(url, ready = "document.readyState === 'complete'", ms = 60000) {
    await this.send("Page.navigate", { url });
    await sleep(300);
    await this.until(ready, ms, `${url} to load`);
  }
}

/**
 * Start Chrome with a new, empty profile.
 * :return: {cdp, close}. close() stops Chrome and deletes the profile.
 */
export async function launchChrome({ chrome = findChrome(), headed = false } = {}) {
  if (!chrome) throw new Error("Chrome not found. Set CHROME_PATH.");
  const profile = mkdtempSync(join(tmpdir(), "orbitbin-chrome-"));
  const args = [headed ? "--new-window" : "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`,
    "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-sync", "--window-size=1280,1000"];
  if (process.env.CI) args.push("--no-sandbox");
  const proc = spawn(chrome, [...args, "about:blank"], { stdio: "ignore" });
  const portFile = join(profile, "DevToolsActivePort");
  for (let i = 0; i < 150 && !existsSync(portFile); i++) await sleep(100);
  const port = readFileSync(portFile, "utf8").split("\n")[0].trim();
  const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const cdp = await Cdp.connect(pages.find((p) => p.type === "page").webSocketDebuggerUrl);
  cdp.on((msg) => { if (msg.method === "Page.javascriptDialogOpening") cdp.send("Page.handleJavaScriptDialog", { accept: true }); });
  for (const m of ["Page.enable", "Runtime.enable", "Log.enable"]) await cdp.send(m);
  const close = async () => {
    try { cdp.ws.close(); } catch {}
    proc.kill();
    await sleep(800);
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch {}
  };
  return { cdp, close };
}
