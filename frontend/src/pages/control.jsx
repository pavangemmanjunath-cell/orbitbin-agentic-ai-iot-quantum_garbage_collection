// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// The control room: every pickup, every message between agents, the planner and the switches.
import { useState } from "react";
import { CONFIG } from "core/config.js";
import { AGENTS, clock, regionReport, when } from "core/engine.js";
import { random } from "core/quantum.js";
import { WARDS } from "core/wards.js";
import { LINKS } from "site/links.js";
import { online, store } from "ui/store.js";
import { Bar, CityMap, Clock, Gate, Header, installable, mount, rs, run, Status, Toggle, useWorld } from "../parts.jsx";

const ms = (n) => (n >= 1000 ? `${Math.round(n / 1000)} s` : `${n} ms`);
const COLORS = ["#3f51c7", "#c2410c", "#157a41", "#a21caf", "#0e7490"];
const R = Object.keys(CONFIG.regions);

// Practice with many households. Every region has its own worker, so all five plan at once.
function Lab() {
  const [n, setN] = useState(40);
  const [got, setGot] = useState(null);
  const [busy, setBusy] = useState(false);
  const plan = async () => {
    setBusy(true);
    const o = CONFIG.planner;
    const t = performance.now();
    const all = await Promise.all(R.map((id, k) => new Promise((done) => {
      const rnd = random(n * 31 + k);
      const own = WARDS.filter((w) => w.r === id);
      const points = [CONFIG.regions[id].depot, ...Array.from({ length: n }, () => { const c = own[Math.floor(rnd() * own.length)].c; return [c[0] + (rnd() - 0.5) * 0.012, c[1] + (rnd() - 0.5) * 0.012]; })];
      const w = new Worker(new URL("./plan.worker.js", import.meta.url), { type: "module" });
      w.onmessage = ({ data }) => { w.terminate(); done({ id, points, ...data }); };
      w.postMessage({ points, options: { trucks: Math.ceil(n / o.room), room: o.room, replicas: o.copies, coupling: o.pull, moves: o.movesPerStop * n * o.copies, seed: o.seed } });
    })));
    setGot({ all, wall: performance.now() - t, sum: all.reduce((a, r) => a + r.ms, 0) });
    setBusy(false);
  };
  const km = (k) => got.all.reduce((a, r) => a + r[k], 0);
  const lines = got ? got.all.flatMap((r, i) => r.routes.map((t, j) => ({ key: `${r.id}${j}`, color: COLORS[i], points: [0, ...t, 0].map((x) => r.points[x]) }))) : [];
  return <div className="cols wide"><div><CityMap lines={lines} title="Planned truck routes" marks={R.map((id) => ({ key: id, lat: CONFIG.regions[id].depot[0], lon: CONFIG.regions[id].depot[1], kind: "job", r: 5 }))} /></div>
    <div className="stack"><label>Households in each region <output>{n}</output><input type="range" min="10" max="120" step="10" value={n} onChange={(e) => setN(Number(e.target.value))} /></label><button className="main" id="lab" disabled={busy} onClick={plan}>{busy ? "Five planners are working…" : "Plan five regions at once"}</button>
      {got && <div id="labresult">{[["nearest", "Always the nearest stop", "#a8b0d0"], ["annealing", "Ordinary annealing, one copy", "#7c88c9"], ["quantum", "Quantum-inspired, four linked copies", "#1c2046"]].map(([k, l, c]) => <div key={k} className="method"><div className="row between"><span>{l}</span><b>{km(k).toFixed(1)} km</b></div><Bar value={(km(k) / km("nearest")) * 100} color={c} /></div>)}<p className="gap">The trucks drive <b>{(100 - (km("quantum") / km("nearest")) * 100).toFixed(0)}% less</b> than with the simple rule. {got.all.length} planners took {(got.wall / 1000).toFixed(1)} s together, and {(got.sum / 1000).toFixed(1)} s of work was done.</p></div>}
      <p className="fine">The method is path-integral annealing. It copies an idea from quantum physics and runs on an ordinary computer. It does more work than the one-copy method, in parallel, and in our tests it was about as good as four separate copies. It is not a quantum computer.</p></div></div>;
}

function Case({ c }) {
  const [why, setWhy] = useState("");
  const open = c.status === "waiting for an officer";
  return <article className="ticket"><div className="row between"><h3>{c.vehicle[0].toUpperCase() + c.vehicle.slice(1)}</h3><span className={`status ${open ? "warn" : ""}`}>{c.status[0].toUpperCase() + c.status.slice(1)}</span></div>
    <p>{c.bags} bags near {c.ward}, {when(c.at)}. Came from the {c.from} side. {c.before ? <b className="bad">Seen {c.before + 1} times.</b> : "First case."}</p>
    <p className="platebox">{c.plate ? <b className="plate">{c.plate}</b> : <span className="plate hidden">number hidden</span>}</p>
    {c.log.map((l, i) => <p key={i} className="fine">{when(l.at)}: {l.text}</p>)}
    {open && (c.plate ? <div className="row">{c.before ? <button className="danger small" onClick={() => run("judge", { id: c.id, choice: "fine" }, () => "The fine letter is ready, with the way to appeal.")}>Fine {rs(CONFIG.street.fine)}</button> : null}<button className="small" onClick={() => run("judge", { id: c.id, choice: "warn" }, () => "A warning goes out, with an offer to book a pickup.")}>Send a warning</button><button className="small" onClick={() => run("judge", { id: c.id, choice: "drop" }, () => "Case dropped.")}>Drop it</button></div>
      : <form className="find" onSubmit={(e) => { e.preventDefault(); run("plate", { id: c.id, reason: why }); }}><label>Why do you need the number?<input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Letter to the owner" maxLength={100} /></label><button className="small">Open</button></form>)}</article>;
}

function App() {
  const v = useWorld();
  const waiting = v.pickups.filter((p) => p.status === "waiting for a person").length + v.events.filter((e) => e.status === "waiting for the count").length;
  const marks = [...CONFIG.plants.map((p) => ({ key: p.id, ...p, label: p.name })), ...CONFIG.yards.map((y) => ({ key: y.id, lat: y.lat, lon: y.lon, kind: "yard", label: y.name })),
    ...v.events.filter((e) => e.status !== "cancelled").map((e) => ({ key: e.id, lat: e.lat, lon: e.lon, kind: "event", r: 7 })),
    ...v.pickups.slice(0, 40).map((p) => ({ key: p.id, lat: p.lat, lon: p.lon, kind: p.status === "waiting for a person" ? "wait" : p.doneAt ? "done" : "job", r: 6 }))];
  const plan = v.plan && Object.entries(v.plan.regions);
  const lines = plan ? plan.flatMap(([id, r]) => r.routes.map((t, j) => ({ key: id + j, color: COLORS[R.indexOf(id)], points: [CONFIG.regions[id].depot, ...t.map((i) => [r.stops[i].lat, r.stops[i].lon]), CONFIG.regions[id].depot] }))) : [];
  const worst = [...v.spots].sort((a, b) => b.left - a.left).slice(0, 4);
  return <><div className="row between head"><h1>Control room</h1><Clock /></div>
    <div className="nums">{[["Active pickups", v.totals.active], ["Waiting for a person", waiting], ["Collected", v.totals.done], ["Bags kept out of the yards", v.totals.keptFromYard]].map(([t, n]) => <div key={t}><p className="big">{n}</p><p className="mute">{t}</p></div>)}</div>
    <div className="cols wide"><div className="stack">
      <section className="card"><CityMap marks={marks} lines={lines} view={[30, 40, 600, 470]} /><div className="row gap"><button className="main" id="plan" onClick={() => run("plan", {}, (r) => `${r.stops} stops planned: ${r.km} km instead of ${r.before} km.`)}>Plan all open stops</button>{v.plan && <span className="mute">Planned {when(v.plan.at)}</span>}</div></section>
      <section className="card"><h2>Messages between agents</h2><ol id="bus" className="log">{v.bus.length ? v.bus.slice(0, 60).map((m, i) => <li key={`${m.at}${i}`}><b>{AGENTS[m.from]}</b> to <b>{AGENTS[m.to]}</b>: {m.text}<small>{clock(m.at)}{m.job ? `, ${m.job}` : ""}{m.via.length ? `, ${m.via.map((x) => CONFIG.links[x].label).join(", then ")}, ${ms(m.ms)}` : ""}{m.late ? ", sent late after the link came back" : ""}</small></li>) : <li className="mute">No messages yet. Book a pickup, then run the clock.</li>}</ol></section></div>
      <div className="stack">
        <section className="card" id="cases"><h2>Garbage from vehicles</h2>{v.cases.length ? v.cases.slice(0, 5).map((c) => <Case key={c.id} c={c} />) : <p className="mute">No cases. Run the clock for a day.</p>}<p className="fine">No face recognition. A person checks every case, and each look at a number plate is written down.</p></section>
        <section className="card"><h2>Street spots</h2>{worst.map((s) => <div key={s.id} className="row between spotrow"><span><b>{s.ward}</b><br /><span className="fine">{s.left} bags{s.torn ? `, ${s.torn} torn by dogs` : ""}, busiest around {s.peak}</span></span>{s.noticeOn ? <span className="good">Notice sent</span> : <button className="small" onClick={() => store.act("notice", { spot: s.id })}>Send notice</button>}</div>)}<p className="fine gap"><a href="street.html">Open the map and the simulation</a></p></section>
        {v.events.length > 0 && <section className="card"><h2>Events</h2>{v.events.slice(0, 5).map((e) => <div key={e.id} className="row between spotrow"><span><b>{e.name}</b><br /><span className="fine">{e.ward}, {e.guests} guests{e.bill != null ? `, bill ${rs(e.bill)}` : `, estimate ${rs(e.quote)}`}</span></span><Status of={e.status} /></div>)}</section>}
        <section className="card"><h2>Links</h2>{[["tower", "Mobile tower"], ["hub", "Truck Wi-Fi for robot and drone"], ["phone", "Crew phone passes messages on"], ["satellite", "Satellite"]].map(([k, l]) => <Toggle key={k} on={v.net[k]} set={(x) => store.act("links", { [k]: x })}>{l}</Toggle>)}{v.held > 0 && <p className="warn">{v.held} message(s) wait on the machines until a link is back.</p>}</section>
        <section className="card"><h2>Approvals</h2>{v.providers.map((p) => <Toggle key={p.id} on={p.approved} set={(x) => store.act("provider", { id: p.id, approved: x })} sub={`${p.kind === "government" ? "Government" : "Private company"}, ${rs(p.price)} on demand`}>{p.name}</Toggle>)}<Toggle on={v.dronesApproved} set={(x) => store.act("drones", { approved: x })} sub="Off until the aviation authority allows them">Drone flights approved</Toggle></section>
        <section className="card"><h2>Yards</h2><div className="stack">{v.yards.map((y) => <div key={y.id} className="yardrow"><div className="row between"><b>{y.name}</b><span>{y.full}% of safe height</span></div><Bar value={y.full} color={y.full >= 85 ? "#b91c1c" : "#7a6256"} />{y.alerts.map((a) => <p key={a} className="bad">{a[0].toUpperCase() + a.slice(1)}</p>)}{y.alerts.some((a) => !a.includes("height")) && <button className="small" onClick={() => store.act("cover", { yard: y.id })}>Crew reports it covered</button>}</div>)}</div></section>
        {!online && <button className="link" onClick={() => store.reset()}>Start the demo again</button>}</div></div>
    <section className="card regions"><h2>Quantum-inspired route planner</h2><Lab /></section>
    <section className="card regions"><h2>Waste by region</h2><div className="scroll"><table><thead><tr><th>Region</th><th className="num">Wet, t a day</th><th className="num">Dry, t a day</th><th className="num">Processed</th><th className="num">To a yard</th><th>Goes to</th></tr></thead><tbody>{R.map((id) => regionReport(v, id)).map((r) => <tr key={r.id}><td><b>{r.region}</b><br /><span className="fine">{r.wards} wards</span></td><td className="num">{r.wetTonnes}</td><td className="num">{r.dryTonnes}</td><td className="num">{r.processedTonnes}</td><td className="num">{r.toYardTonnes}</td><td>{r.compost}, {r.energy}, {r.yard}</td></tr>)}</tbody></table></div><p className="fine">Estimate: the published city totals of August 2025, spread evenly over the wards. Regions, yards and plants are demo models.</p></section></>;
}
mount(<><Header here="Control room" links={LINKS} /><main><Gate role="control" title="Control room sign-in"><App /></Gate></main></>);
installable();
