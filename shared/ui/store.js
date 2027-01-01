// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// One live copy of the world for a page. On a static host it lives in this browser and every
// open tab shares it. With the server, all phones and screens share the server's copy.
import { API } from "./server.js";
import { act, newWorld, PEOPLE, viewFor } from "../core/engine.js";

const KEY = "orbitbin.world.3";
const SESSION = "orbitbin.session";
const memory = {};
const disk = {
  get(k) { try { return localStorage.getItem(k) ?? memory[k] ?? null; } catch { return memory[k] ?? null; } },
  set(k, v) { memory[k] = v; try { localStorage.setItem(k, v); } catch { /* private window or full disk: this tab still works */ } },
};

class Store {
  static online = Boolean(API);
  listeners = new Set();
  view = null;
  error = "";

  constructor() {
    if (Store.online) {
      this.ready = this.pull();
      new EventSource(`${API}/events`).onmessage = () => this.pull();
    } else {
      this.channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("orbitbin");
      if (this.channel) this.channel.onmessage = () => this.refresh();
      globalThis.addEventListener?.("storage", () => this.refresh());
      this.refresh();
      this.ready = Promise.resolve();
    }
  }

  world() {
    try { const w = JSON.parse(disk.get(KEY)); if (w?.v === 3) return w; } catch { /* start again */ }
    const w = newWorld();
    disk.set(KEY, JSON.stringify(w));
    return w;
  }
  person() { return PEOPLE.find((p) => p.id === disk.get(SESSION)) || null; }
  refresh() { this.show(viewFor(this.world(), this.person())); }
  show(view) { this.view = view; for (const f of this.listeners) f(view); }
  on(f) { this.listeners.add(f); if (this.view) f(this.view); }

  async call(path, body) {
    const r = await fetch(API + path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
    return r.json();
  }
  async pull() {
    try { this.error = ""; this.show(await this.call("/state")); } catch { this.error = "No connection to the server."; if (this.view) this.show(this.view); }
  }

  async act(type, payload) {
    if (Store.online) {
      const r = await this.call("/act", { type, payload });
      await this.pull();
      return r;
    }
    const w = this.world();
    const r = act(w, this.person(), type, payload);
    if (r.ok) { disk.set(KEY, JSON.stringify(w)); this.channel?.postMessage(1); }
    this.refresh();
    return r;
  }

  async signIn(form) {
    if (Store.online) { const r = await this.call("/login", form); await this.pull(); return r; }
    disk.set(SESSION, form.id);
    this.refresh();
    return { ok: true };
  }
  async signOut() { if (Store.online) { await this.call("/logout", {}); await this.pull(); } else { disk.set(SESSION, ""); this.refresh(); } }
  // The home page starts with the demo resident, so the assistant can be tried at once.
  startAs(id) { if (!Store.online && disk.get(SESSION) === null) { disk.set(SESSION, id); this.refresh(); } }
  reset() { if (!Store.online) { disk.set(KEY, JSON.stringify(newWorld())); this.channel?.postMessage(1); this.refresh(); } }
}
export const store = new Store();
export const online = Store.online;
