// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// The phone of the human in the loop. Machines stop here; a person decides.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CONFIG } from "core/config.js";
import { clock, eventBill, when } from "core/engine.js";
import { analyseImage } from "core/photo.js";
import { LINKS } from "site/links.js";
import { edge } from "../edge.js";
import { Chips, Clock, Count, Gate, Header, installable, mount, notify, Photo, rs, S, Sold, Status, toast, Toggle, useWorld } from "../parts.jsx";

const MESSAGES = {
  load: ["Collected. Thank you.", "We found more bags than you booked and took them too. Please book them next time.", "We counted your paper and bottles. The money is in your wallet."],
  leave: ["A bag is in the wrong colour. Please sort it and book again.", "The bag is open or leaking. Please tie it in a new bag.", "This waste needs a special service. Please do not put it at the gate."],
};
const extra = (p) => Object.keys(S).some((k) => (p.photo?.found[k] || 0) > p.items[k]);
const go = async (type, payload, text) => { const r = await edge.act(type, payload); toast(r.kept ? "Kept on this phone. It is sent when the network is back." : r.ok ? text : r.reason); };
const Way = ({ p }) => <a href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`} target="_blank" rel="noopener">Directions</a>;

function Job({ p }) {
  const [items, setItems] = useState(() => Object.fromEntries(Object.keys(S).map((k) => [k, Math.max(p.items[k], p.photo?.found[k] || 0)])));
  const [sell, setSell] = useState(p.sell);
  const [good, setGood] = useState(MESSAGES.load[extra(p) ? 1 : Object.values(p.sell).some(Boolean) ? 2 : 0]);
  const [bad, setBad] = useState(MESSAGES.leave[0]);
  const Pick = ({ list, value, set, label }) => <label>{label}<select value={value} onChange={(e) => set(e.target.value)}>{list.map((m) => <option key={m}>{m}</option>)}</select></label>;
  return <div className="card stack"><div><h1>Your decision</h1><p>{p.ward}, {when(p.at)}. <Way p={p} /></p></div><Photo photo={p.photo} /><ul className="reasons">{p.review.reasons.map((r) => <li key={r}>{r}.</li>)}</ul>{p.note && <p>Note from the resident: {p.note}</p>}<p>Booked: <Chips items={p.items} /> <Sold sell={p.sell} /></p>
    <div><h3>What you count</h3>{Object.entries(S).map(([k, s]) => <Count key={k} color={s.color} label={`${s.label} (${s.bag})`} value={items[k]} max={12} set={(n) => setItems({ ...items, [k]: n })} />)}{Object.entries(CONFIG.sell).filter(([k]) => p.sell[k]).map(([k, s]) => <Count key={k} label={s.label} value={sell[k]} max={20} set={(n) => setSell({ ...sell, [k]: n })} />)}</div>
    <div><h3>Load it</h3>{Pick({ list: MESSAGES.load, value: good, set: setGood, label: "Message to the resident" })}<button className="main full" id="load" onClick={() => go("decide", { id: p.id, choice: "load", items, sell, message: good }, "The machine is loading it.")}>Load it</button></div>
    <div><h3>Or leave it</h3>{Pick({ list: MESSAGES.leave, value: bad, set: setBad, label: "Tell the resident why" })}<button className="danger full" id="leave" onClick={() => go("decide", { id: p.id, choice: "leave", items, sell, message: bad }, "The bag stays. The resident was told.")}>Leave it at the gate</button></div></div>;
}

function EventCount({ e }) {
  const [c, set] = useState({ bins: 0, street: 0, flowers: 0 });
  const [pics, setPics] = useState([]);
  const B = CONFIG.events;
  const shoot = async (x) => { const b = x.target.files[0]; x.target.value = ""; if (!b) return; try { const a = await analyseImage(b); setPics([a, ...pics].slice(0, 4)); set({ ...c, street: c.street + a.boxes.length }); toast(`This phone counted ${a.boxes.length} coloured bag(s). Please correct the number if it is wrong.`); } catch { toast("This picture could not be opened."); } };
  return <div className="card stack"><div><h1>Count after the event</h1><p><b>{e.name}</b>, {e.ward}. {e.guests} guests, ended {clock(e.end)}. <Way p={e} /></p></div>
    <label className="button">Take a picture of the bags<input type="file" accept="image/*" capture="environment" hidden onChange={shoot} /></label>{pics.length > 0 && <div className="pics">{pics.map((p, i) => <Photo key={i} photo={p} />)}</div>}
    <div>{[["bins", "Bags in the bins", B.bin], ["street", "Bags swept from the ground", B.street], ["flowers", "Bags of flowers", B.flowers]].map(([k, l, price]) => <Count key={k} label={l} note={rs(price)} color={k === "flowers" ? "#1f9d55" : "#7a6256"} value={c[k]} max={2000} set={(n) => set({ ...c, [k]: n })} />)}<div className="row gap">{[["bins", 10], ["street", 10], ["flowers", 10]].map(([k, n]) => <button key={k} className="small" onClick={() => set({ ...c, [k]: c[k] + n })}>+{n} {k === "bins" ? "in bins" : k === "street" ? "swept" : "flowers"}</button>)}</div></div>
    <p>Bill: <b>{rs(eventBill(c))}</b> <span className="mute">(estimate {rs(e.quote)})</span></p><button className="main full" id="bill" onClick={() => go("countEvent", { id: e.id, ...c }, "The bill was sent to the organiser.")}>Send the count and the bill</button></div>;
}

function App() {
  const v = useWorld();
  useSyncExternalStore(edge.subscribe, edge.get);
  const kept = new Set(edge.list.map((m) => m.payload.id));
  const jobs = v.pickups.filter((p) => p.review && !p.review.by && !kept.has(p.id));
  const counts = v.events.filter((e) => e.status === "waiting for the count" && !kept.has(e.id));
  const n = jobs.length + counts.length;
  const before = useRef(n);
  useEffect(() => { document.title = n ? `(${n}) Crew phone` : "Crew phone, OrbitBin"; if (n > before.current) { toast("A new task needs you."); notify("A machine needs your decision."); if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(200); } before.current = n; }, [n]);
  return <div className="phone"><Clock />
    <div className="card edge"><Toggle on={!edge.offline} set={(on) => edge.setOff(!on)} sub="This phone works as an edge device: it checks pictures itself and sends only the counts.">Network {edge.offline ? "off" : "on"}</Toggle>{edge.list.length > 0 && <p className="warn">{edge.list.length} decision(s) kept on this phone.</p>}{v.held > 0 && <p className="warn">{v.held} message(s) from the machines wait for a link.</p>}</div>
    {jobs[0] ? <Job key={jobs[0].id} p={jobs[0]} /> : counts[0] ? <EventCount key={counts[0].id} e={counts[0]} /> : <div className="card"><h1>Nothing to decide</h1><p>The robot and the drone call you when a picture does not match the booking, or when money or special waste is involved. Events come here when they end.</p></div>}
    <div id="all">{v.pickups.length > 0 && <h2>Pickups</h2>}{v.pickups.filter((x) => x !== jobs[0]).slice(0, 12).map((x) => <article key={x.id} className="ticket"><div className="row between"><h3>{x.ward}</h3><Status of={x.status} /></div><p>{when(x.at)} <Chips items={x.items} /> <Sold sell={x.sell} /></p>{x.review?.by && <p className="fine">{x.review.by} chose: {x.review.choice === "load" ? "load it" : "leave it"}.</p>}</article>)}</div></div>;
}
mount(<><Header here="Crew phone" links={LINKS} /><main><Gate role="operator" title="Crew sign-in"><App /></Gate></main></>);
installable();
