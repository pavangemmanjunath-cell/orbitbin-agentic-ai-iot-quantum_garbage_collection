// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// The picker's phone is an edge device. It checks pictures itself, keeps decisions when there is
// no network, and sends them later in the same order.
import { store } from "ui/store.js";

const KEY = "orbitbin.outbox";
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
const write = (x) => { try { localStorage.setItem(KEY, JSON.stringify(x)); } catch { /* private window */ } };
export const edge = {
  list: read(), off: false, listeners: new Set(),
  subscribe: (f) => { edge.listeners.add(f); return () => edge.listeners.delete(f); },
  get: () => `${edge.list.length}|${edge.off}|${navigator.onLine}`,
  tell() { write(edge.list); for (const f of edge.listeners) f(); },
  get offline() { return edge.off || !navigator.onLine; },
  async act(type, payload) {
    if (edge.offline) { edge.list = [...edge.list, { type, payload }]; edge.tell(); return { ok: true, kept: true }; }
    return store.act(type, payload);
  },
  setOff(x) { edge.off = x; edge.tell(); if (!x) edge.flush(); },
  async flush() {
    while (edge.list.length && !edge.offline) {
      const [m, ...rest] = edge.list;
      try { await store.act(m.type, m.payload); } catch { return; }
      edge.list = rest;
      edge.tell();
    }
  },
};
globalThis.addEventListener?.("online", () => edge.flush());
globalThis.addEventListener?.("offline", () => edge.tell());
