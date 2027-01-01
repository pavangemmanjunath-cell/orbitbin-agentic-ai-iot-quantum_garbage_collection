// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// The parts every page uses.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import L from "leaflet";
import { CONFIG } from "core/config.js";
import { PEOPLE, when } from "core/engine.js";
import { WARDS } from "core/wards.js";
import { online, store } from "ui/store.js";
import { along, findRoad } from "./maps.js";

export const rs = (n) => `₹${n.toLocaleString("en-IN")}`;
export const S = CONFIG.streams;
export const useWorld = () => useSyncExternalStore((f) => { store.listeners.add(f); return () => store.listeners.delete(f); }, () => store.view);
// Draw a part only when the world has arrived (with a server this takes a moment).
function Ready({ children }) { return useWorld() ? children : <p className="mute">Loading…</p>; }
export const mount = (node, where = "#root") => createRoot(document.querySelector(where)).render(<Ready>{node}</Ready>);

// ---- small things --------------------------------------------------------------
let say = () => {};
export const toast = (text) => say(text);
function Toast() {
  const [t, set] = useState(null);
  useEffect(() => { let timer; say = (text) => { clearTimeout(timer); set({ text, on: true }); timer = setTimeout(() => set({ text, on: false }), 5000); }; }, []);
  return <div id="toast" role="status" className={t?.on ? "show" : ""}>{t?.text}</div>;
}
export async function run(type, payload, done) { const r = await store.act(type, payload); const text = r.ok ? done?.(r) : r.reason; if (text) toast(text); return r; }
export const Chips = ({ items }) => Object.keys(S).filter((k) => items?.[k]).map((k) => <span key={k} className="chip" style={{ "--c": S[k].color, color: k === "special" ? "#2b1d00" : undefined }}>{items[k]} {S[k].label.toLowerCase()}</span>);
export const Sold = ({ sell }) => Object.keys(CONFIG.sell).filter((k) => sell?.[k]).map((k) => <span key={k} className="chip sell">{sell[k]} × {CONFIG.sell[k].label.toLowerCase()}</span>);
export const Photo = ({ photo }) => photo?.picture
  ? <div className="photo"><img src={photo.picture} alt="Picture of the waste" />{photo.boxes.map((b, i) => <i key={i} style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%`, "--c": S[b.stream].color }} />)}</div>
  : <div className="photo none">No picture</div>;
const TONE = { collected: "good", "bill sent": "good", "waiting for a person": "warn", "waiting for the count": "warn", "left at the gate": "bad", cancelled: "off" };
export const Status = ({ of }) => <span className={`status ${TONE[of] || ""}`}>{of[0].toUpperCase() + of.slice(1)}</span>;
export function Count({ color = "#b9bfd9", label, note, hint, value, max, set }) {
  return <div className="count" style={{ "--c": color }}><i /><span><b>{label}{note && <> <small>{note}</small></>}</b>{hint && <small>{hint}</small>}</span>
    <span className="step"><button type="button" aria-label={`One less ${label}`} disabled={value <= 0} onClick={() => set(Math.max(0, value - 1))}>−</button><output>{value}</output><button type="button" aria-label={`One more ${label}`} disabled={value >= max} onClick={() => set(Math.min(max, value + 1))}>+</button></span></div>;
}
export const Bar = ({ value, color }) => <div className="bar" style={{ "--c": color }}><i style={{ width: `${Math.min(100, value)}%` }} /></div>;
export const Toggle = ({ on, set, sub, children }) => <label className="toggle"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} /><span>{children}{sub && <><br /><span className="fine">{sub}</span></>}</span></label>;

// ---- header, clock, sign-in ------------------------------------------------------
export function Header({ here, links }) {
  const v = useWorld();
  return <><header id="top"><a className="brand" href={links.home}><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 13h14l-1.600 14.200a2 2 0 0 1-2 1.800h-6.800a2 2 0 0 1-2-1.800z" fill="currentColor" /><path d="M4 12C7 5 15 1.500 22 4.500" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><circle cx="26" cy="7.500" r="2.600" fill="currentColor" /></svg>OrbitBin</a>
    <nav aria-label="Apps">{Object.entries(links.apps).map(([name, url]) => <a key={name} href={url} aria-current={name === here ? "page" : undefined}>{name}</a>)}</nav>
    <div id="me">{v.who && <><span>{v.who.name}</span><button className="small" onClick={() => store.signOut()}>Sign out</button></>}</div></header><Toast /></>;
}
let clockOn = null;
export function Clock() {
  const v = useWorld();
  const [on, set] = useState(Boolean(clockOn));
  if (v.realClock) return <div className="clock"><b>{when(v.now)}</b></div>;
  const flip = () => { clockOn = clockOn ? clearInterval(clockOn) : setInterval(() => store.act("tick", { minutes: 1 }), 500); set(Boolean(clockOn)); };
  return <div className="clock"><b>{when(v.now)}</b><button className="small" disabled={!v.who} aria-pressed={on} onClick={flip}>{on ? "Pause" : "Run clock"}</button><button className="small" disabled={!v.who || !v.next} onClick={() => store.act("tick", { minutes: v.next })}>Skip ahead</button></div>;
}
export function Gate({ role, title, children }) {
  const v = useWorld();
  const [fresh, setFresh] = useState(false);
  const [error, setError] = useState("");
  if (v.who?.role === role) return children;
  if (!online) return <div className="card login"><h1>{title}</h1><p>Demo sign-in. No password is asked and everything stays in this browser.</p>{PEOPLE.filter((p) => p.role === role).map((p) => <button key={p.id} className="main" onClick={() => store.signIn({ id: p.id })}>Continue as {p.name}</button>)}</div>;
  const send = async (e) => { e.preventDefault(); const r = await store.signIn({ ...Object.fromEntries(new FormData(e.target)), create: fresh }); setError(r.ok ? (store.view.who?.role === role ? "" : "This account belongs to another app.") : r.reason); };
  return <form className="card login" onSubmit={send}><h1>{title}</h1>{fresh && <label>Your name<input name="name" required maxLength={40} autoComplete="name" /></label>}<label>User name<input name="id" required maxLength={24} autoComplete="username" autoCapitalize="none" /></label><label>Password<input name="password" type="password" required minLength={8} autoComplete={fresh ? "new-password" : "current-password"} /></label><p className="error" role="alert">{error}</p><button className="main">{fresh ? "Create account" : "Sign in"}</button>{role === "resident" && <button type="button" className="link" onClick={() => { setFresh(!fresh); setError(""); }}>{fresh ? "I have an account" : "Create an account"}</button>}</form>;
}

// ---- city map: 243 wards, drawn here -----------------------------------------------
const [W0, N0] = [77.3, 13.24];
const KX = Math.cos((12.97 * Math.PI) / 180) * 1000;
const xy = (lat, lon) => [Math.round((lon - W0) * KX * 10) / 10, Math.round((N0 - lat) * 10000) / 10];
const SHAPES = WARDS.map((w) => [w.no, w.r, `M${w.ring.map(([lo, la]) => xy(la, lo).join(" ")).join("L")}Z`]);
const P = WARDS.flatMap((w) => w.ring.map(([lo, la]) => xy(la, lo)));
const range = (i) => { const a = P.map((p) => p[i]); return [Math.min(...a) - 10, Math.max(...a) + 10]; };
const [[X0, X1], [Y0, Y1]] = [range(0), range(1)];
// marks: {key, lat, lon, kind, r, label, pick}.  lines: {key, points: [[lat, lon]], color}
export function CityMap({ marks = [], lines = [], onTap, view = [X0, Y0, X1 - X0, Y1 - Y0], title = "Map of the wards of Bengaluru" }) {
  const wards = useMemo(() => SHAPES.map(([no, r, d]) => <path key={no} data-r={r} d={d} />), []);
  const tap = (e) => { if (!onTap) return; const svg = e.currentTarget; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); onTap({ lat: N0 - p.y / 1000, lon: W0 + p.x / KX }); };
  return <svg className="city" viewBox={view.join(" ")} role="img" aria-label={title} onClick={tap}><g className="wards">{wards}</g>
    {lines.map((l) => <polyline key={l.key} points={l.points.map(([a, b]) => xy(a, b).join(",")).join(" ")} fill="none" stroke={l.color} strokeWidth="2.500" strokeLinejoin="round" />)}
    {marks.map((m) => { const [x, y] = xy(m.lat, m.lon); return <g key={m.key} className={`mark ${m.kind}`} data-id={m.key} transform={`translate(${x} ${y})`} onClick={m.pick}><circle r={m.r || 7} />{m.label && <text x={(m.r || 7) + 4} y="5">{m.label}</text>}</g>; })}</svg>;
}

// ---- street map: OpenStreetMap with a pin, or a truck on its way -----------------------
const icon = (cls) => L.divIcon({ className: cls, iconSize: [26, 26], iconAnchor: [13, 24], html: cls === "truckmark" ? '<svg viewBox="0 0 32 24"><rect x="1" y="4" width="18" height="14" rx="2" fill="#1f9d55"/><path d="M20 8h6l5 5v5H20z" fill="#1c2046"/><circle cx="8" cy="20" r="3.500"/><circle cx="25" cy="20" r="3.500"/></svg>' : "" });
export function StreetMap({ pin, onPin, track, height = 240 }) {
  const box = useRef(null);
  const m = useRef({});
  const tell = useRef(onPin);
  tell.current = onPin;
  useEffect(() => {
    const map = L.map(box.current, { scrollWheelZoom: false }).setView([pin.lat, pin.lon], 17);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
    const mark = L.marker([pin.lat, pin.lon], { icon: icon("gatemark"), draggable: Boolean(onPin), alt: "Pickup point" }).addTo(map);
    if (onPin) { map.on("click", (e) => tell.current({ lat: e.latlng.lat, lon: e.latlng.lng })); mark.on("dragend", () => { const p = mark.getLatLng(); tell.current({ lat: p.lat, lon: p.lng }); }); }
    const see = new ResizeObserver(() => map.invalidateSize());
    see.observe(box.current);
    m.current = { map, mark };
    return () => { see.disconnect(); map.remove(); };
  }, []);
  useEffect(() => { const { map, mark } = m.current; mark.setLatLng([pin.lat, pin.lon]); if (!track) map.setView([pin.lat, pin.lon], Math.max(map.getZoom(), 16)); }, [pin.lat, pin.lon]);
  const [road, setRoad] = useState(null);
  const from = track?.from.join();
  useEffect(() => { let live = true; setRoad(null); if (from) findRoad(track.from, [pin.lat, pin.lon]).then((r) => live && setRoad(r)); return () => { live = false; }; }, [from, pin.lat, pin.lon]);
  useEffect(() => {
    if (!road) return undefined;
    const line = L.polyline(road.path, { color: "#3f51c7", weight: 5, opacity: 0.8, dashArray: road.real ? null : "2 10" }).addTo(m.current.map);
    const truck = L.marker(road.path[0], { icon: icon("truckmark"), alt: "Truck", zIndexOffset: 500 }).addTo(m.current.map);
    m.current.truck = truck;
    m.current.map.fitBounds(line.getBounds(), { padding: [26, 26] });
    return () => { line.remove(); truck.remove(); m.current.truck = null; };
  }, [road]);
  useEffect(() => { if (road && m.current.truck) m.current.truck.setLatLng(along(road.path, track.share)); }, [road, track?.share]);
  return <><div ref={box} className="street" style={{ height }} />{road && !road.real && <p className="fine">The road service did not answer, so this is a straight line.</p>}</>;
}

export const installable = () => { if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("./sw.js").catch(() => {}); };
// A message on the phone itself, when the person allowed it.
export function notify(text) { if (globalThis.Notification?.permission === "granted") navigator.serviceWorker?.getRegistration().then((r) => (r ? r.showNotification("OrbitBin", { body: text, icon: "icon-192.png", tag: text }) : new Notification("OrbitBin", { body: text }))).catch(() => {}); }
