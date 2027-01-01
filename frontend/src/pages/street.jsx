// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// Street spots: the camera simulation, and the live map with notices and reports.
import { useEffect, useRef, useState } from "react";
import { CONFIG } from "core/config.js";
import { clock } from "core/engine.js";
import { LINKS } from "site/links.js";
import { online, store } from "ui/store.js";
import { CityMap, Clock, Header, installable, mount, run, toast, useWorld } from "../parts.jsx";
import { dayAt, startCorner } from "../three/corner.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
function Corner() {
  const canvas = useRef(null);
  const sim = useRef(null);
  const [s, set] = useState({ h: 4.5, play: false, notice: false, act: 0.5, view: "camera", on: true });
  useEffect(() => { startCorner(canvas.current, (x) => set((o) => ({ ...o, h: x.h, play: x.play }))).then((x) => { sim.current = x; globalThis.cornerScene = x; }).catch((e) => { console.warn("3D is not available", e); set((o) => ({ ...o, on: false })); }); }, []);
  const change = (x) => { set((o) => ({ ...o, ...x })); sim.current?.set(x); };
  const notice = (on) => { change({ notice: on, h: 4.5 }); if (!calm) sim.current?.play(); };
  const d = dayAt(s.h, s.notice, s.act);
  const end = dayAt(24, s.notice, s.act);
  const say = s.h < 5 ? "It is early. The corner is clean." : s.h < 9 ? "People on early shifts leave before the truck comes." : s.h < 10 ? "The city crew cleans the corner." : s.h < 20 ? "The corner looks fine all day." : s.h < 23.9 ? "People come home late. The truck has gone." : s.notice ? `End of the day: ${end.left} bags were left here today and ${14 - end.left} were handed over.` : "End of the day: all 14 bags were left here. Now send a notice and play the day again.";
  return <div className="camera"><div><div className="lens">{s.on && <canvas ref={canvas} role="img" aria-label="3D street corner where people leave waste bags" />}<time>{clock(Math.min(1439, Math.round(s.h * 60)))}</time>{s.on && <div id="views">{["camera", "street"].map((x) => <button key={x} className="small" data-view={x} aria-pressed={s.view === x} onClick={() => change({ view: x, turn: 0 })}>{x === "camera" ? "Camera" : "Street"}</button>)}</div>}</div>
    <div className="timebar">{s.on && <button id="run" className="main" onClick={() => (s.play ? sim.current?.pause() : sim.current?.play())}>{s.play ? "Pause" : "Play the day"}</button>}<input type="range" min="4.5" max="24" step="0.05" value={s.h} aria-label="Time of day" onChange={(e) => { sim.current?.pause(); change({ h: Number(e.target.value) }); }} /></div></div>
    <div className="card stack"><div className="row pair"><div><p className="big" id="n-street">{d.street.length}</p><p className="mute">bags on the corner</p></div><div><p className="big good" id="n-hand">{d.collected + d.gate.length}</p><p className="mute">handed over</p></div></div>
      <p id="say" aria-live="polite">{say}</p><label className="toggle"><input type="checkbox" id="notice" checked={s.notice} onChange={(e) => notice(e.target.checked)} /><span><b>Send a notice to this area</b></span></label>
      {s.notice && <div className="bubble">Missed the truck? Book the free round, or pay on demand and choose your own time. You do not have to be at home.</div>}
      <label>People who book after the notice <output>{Math.round(s.act * 100)}%</output><input type="range" min="0" max="90" step="10" value={Math.round(s.act * 100)} onChange={(e) => change({ act: Number(e.target.value) / 100 })} /></label><p className="fine">This share is a guess. A real test in one ward would show the true number.</p></div></div>;
}

function Hours({ hours }) {
  const top = Math.max(1, ...hours);
  return <svg className="hours" viewBox="0 0 480 120" role="img" aria-label="Bags left in each hour of the day">{hours.map((n, h) => <g key={h}><title>{`${String(h).padStart(2, "0")}:00, ${n} bags`}</title><rect x={h * 20 + 2} y="0" width="16" height="96" fill="transparent" /><rect x={h * 20 + 2} y={96 - (n / top) * 88} width="16" height={(n / top) * 88 + (n ? 0 : 2)} rx="3" fill={n ? "#3f51c7" : "#dfe3f4"} /></g>)}{[0, 6, 12, 18].map((h) => <text key={h} x={h * 20 + 2} y="115">{String(h).padStart(2, "0")}:00</text>)}</svg>;
}

function Board() {
  const v = useWorld();
  const [chosen, setChosen] = useState("S7");
  const [region, setRegion] = useState("");
  const [pile, setPile] = useState(null);
  const [busy, setBusy] = useState(false);
  const list = v.spots.filter((s) => !region || s.region === region);
  const s = list.find((x) => x.id === chosen) || list[0] || v.spots[0];
  const control = v.who?.role === "control";
  const sum = (k) => v.spots.reduce((n, x) => n + x[k], 0);
  const marks = [...list].sort((a, b) => (a.id === s.id) - (b.id === s.id)).map((x) => ({ key: x.id, lat: x.lat, lon: x.lon, kind: `spot ${x.noticeOn ? "on" : ""} ${x.id === s.id ? "chosen" : ""}`, r: 5 + Math.sqrt(x.left) * 3.2, label: x.id === s.id ? x.ward : "", pick: pile ? undefined : () => setChosen(x.id) }));
  if (pile?.at) marks.push({ key: "pile", ...pile.at, kind: "here" });
  const day = async () => { setBusy(true); for (let i = 0; i < 24; i++) { await store.act("tick", { minutes: 60 }); await new Promise((r) => setTimeout(r, 90)); } setBusy(false); };
  const report = async () => { const r = await run("report", { ...pile.at, bags: pile.n }, (x) => `Thank you. The control room sees the pile near ${x.ward}.`); if (r.ok) { setRegion(""); setChosen(r.spot); setPile(null); } };
  return <section id="board"><div className="row between head"><h2>Street spots now</h2><Clock /></div>
    <div className="row between"><div className="row">{["", ...Object.keys(CONFIG.regions)].map((r) => <button key={r} className="small" aria-pressed={r === region} onClick={() => setRegion(r)}>{r ? CONFIG.regions[r].label : "All"}</button>)}</div><p id="sum"><b>{sum("left")}</b> bags on the street in {v.spots.length} places, <b>{sum("torn")}</b> torn by dogs. <b>{sum("handed")}</b> handed over after notices.</p></div>
    <div className="cols wide gap"><div className="stack"><div className="card"><div id="map"><CityMap marks={marks} onTap={pile ? (at) => setPile({ ...pile, at }) : undefined} /></div><p className="fine">A bigger circle means more bags. Green means a notice is active.</p></div>
        {pile ? <div className="card"><h3>Report a pile</h3><p>{pile.at ? "The point is set. Tap again to move it." : "Tap the place on the map."}</p><label>How many bags?<input id="many" type="number" min="1" max="50" value={pile.n} inputMode="numeric" onChange={(e) => setPile({ ...pile, n: Math.max(1, Math.min(50, Math.round(Number(e.target.value)) || 1)) })} /></label><div className="row gap"><button className="main" id="send" disabled={!pile.at} onClick={report}>Send the report</button><button onClick={() => setPile(null)}>Cancel</button></div></div> : <div><button id="report" onClick={() => (v.who ? setPile({ at: null, n: 3 }) : toast("Sign in first, in the booking app."))}>Report a pile</button></div>}</div>
      <div className="stack"><div className="card" id="spot"><h2>{s.ward}</h2><p className="mute">{CONFIG.regions[s.region].label} region. {s.camera ? `Camera counts bags. Busiest around ${s.peak}.` : "Reported by a resident. No camera."}</p>
          <div className="row pair"><div><p className="big">{s.left}</p><p className="mute">on the street now</p></div><div><p className="big bad">{s.torn}</p><p className="mute">torn by dogs</p></div><div><p className="big good">{s.handed}</p><p className="mute">handed over</p></div></div><Hours hours={s.hours} />
          {s.noticeOn && <p className="good"><b>Notice sent.</b> Residents within {CONFIG.street.noticeKm} km see how to book.</p>}
          {control ? <div className="row">{!s.noticeOn && <button className="main" id="sendnotice" onClick={() => run("notice", { spot: s.id }, (r) => `Residents near ${r.ward} were told how to book. Run one day to see what changes.`)}>Send a notice to this area</button>}<button id="clean" disabled={!s.left} onClick={() => run("clean", { spot: s.id }, (r) => `${r.bags} bags removed.`)}>Crew cleaned it</button></div> : <><p className="fine">Only the control desk can send a notice.</p>{online ? <a className="button small" href="control.html">Sign in as control desk</a> : <button className="small" id="ascontrol" onClick={() => store.signIn({ id: "control" })}>Act as the control desk</button>}</>}</div>
        <div className="card"><label>People who book after a notice <output>{Math.round(v.act * 100)}%</output><input type="range" min="0" max="90" step="10" disabled={!control} value={Math.round(v.act * 100)} onChange={(e) => store.act("share", { act: Number(e.target.value) / 100 })} /></label><button id="day" className="small gap" disabled={busy || !v.who || Boolean(v.realClock)} onClick={day}>{busy ? "Running…" : "Run one day"}</button></div></div></div>
    <div className="card gap"><h3>Places, worst first</h3><div className="scroll"><table><thead><tr><th>Place</th><th className="num">Street</th><th className="num">Torn</th><th className="num">Handed over</th><th>Busiest</th></tr></thead><tbody>{[...list].sort((a, b) => b.left - a.left).map((x) => <tr key={x.id}><td><button className="link plain" data-pick={x.id} onClick={() => setChosen(x.id)}>{x.ward}</button></td><td className="num">{x.left}</td><td className="num">{x.torn}</td><td className="num">{x.handed}</td><td>{x.peak}</td></tr>)}</tbody></table></div><p className="fine">Demo places and counts, not real reports about these wards.</p></div></section>;
}
const Facts = () => <section className="cols"><div className="card"><h3>What happens in the city today</h3><p>In early 2026 Bengaluru listed 768 such places. Almost all are cleaned every day, and people still leave bags there.</p><p>Residents name irregular truck times as one reason.</p><p className="fine"><a href="https://newsfirstprime.com/bengaluru/768-garbage-blackspots-identified-bengaluru-races-against-time-to-clean-up-ahead-of-swachh-sarvekshan-2026-11165670">NewsFirst Prime, 2026</a>, <a href="https://thesouthfirst.com/karnataka/bengalurus-garbage-dumping-festival-exposes-deeper-flaws-in-citys-waste-management">South First, 2025</a></p></div>
  <div className="card"><h3>What the camera may do</h3><p>It counts bags and notes the hour. There is no face recognition.</p><p>A notice goes to everyone in the area. When a vehicle leaves garbage, an officer checks the case in the <a href="control.html#cases">control room</a>.</p></div>
  <div className="card"><h3>What people can do</h3><p>Book the free round, or pay for a time that fits. Paper and bottles bring money for the next pickup.</p><a className="button main" href="resident.html">Book a pickup</a></div></section>;
mount(<><Header here="Street spots" links={LINKS} /><main><section><h1>Where bags end up on the street</h1><p>People miss the truck because they start early or come home late. Play one day at a corner. Then send a notice and play it again.</p><Corner /></section><Board /><Facts /></main></>);
installable();
