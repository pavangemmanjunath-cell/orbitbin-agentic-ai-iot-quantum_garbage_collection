// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// The resident app: book a pickup or an event, follow the truck, and use the wallet.
import { useEffect, useRef, useState } from "react";
import { CONFIG } from "core/config.js";
import { bags, checkBooking, checkEvent, clock, dayOf, when } from "core/engine.js";
import { photoLocation, readLocation, wardAt } from "core/geo.js";
import { analyseImage } from "core/photo.js";
import { LINKS } from "site/links.js";
import { store } from "ui/store.js";
import { findPlace } from "../maps.js";
import { Chips, CityMap, Clock, Count, Gate, Header, installable, mount, notify, Photo, rs, run, S, Sold, Status, StreetMap, toast, useWorld } from "../parts.jsx";

const blank = () => ({ items: { wet: 1, dry: 1, sanitary: 0, special: 0 }, sell: { newspaper: 0, bottles: 0 }, photo: null, mode: "round", at: null, time: "", provider: "city", access: "gate", note: "" });
const asWorld = (v) => ({ now: v.now, wallets: { [v.who.id]: v.wallet }, providers: v.providers, pickups: v.pickups });
// "18:30" today, or tomorrow when it has passed.
const toMinutes = (v, text, days = 0) => { const [h, m] = text.split(":").map(Number); const t = (dayOf(v.now) - 1 + days) * 1440 + h * 60 + m; return days || t >= v.now ? t : t + 1440; };

function Place({ pin, setPin }) {
  const [text, setText] = useState("");
  const [found, setFound] = useState(null);
  const ward = wardAt(pin.lat, pin.lon);
  const go = async (e) => {
    e.preventDefault();
    const p = readLocation(text);
    if (p) { setFound(null); return setPin(p); }
    if (text.trim().length < 3) return toast("Type a street, an area, or latitude and longitude.");
    setFound("wait");
    try { const list = await findPlace(text); setFound(list); if (list.length === 1) setPin(list[0]); } catch { setFound(null); toast("The address search does not answer now. Tap the map, or type latitude and longitude."); }
  };
  const here = () => navigator.geolocation?.getCurrentPosition((g) => setPin({ lat: g.coords.latitude, lon: g.coords.longitude }), () => toast("Location is not available. Tap the map instead."), { enableHighAccuracy: true, timeout: 10000 });
  return <section className="card stack"><h2>Where is it?</h2>
    <form className="find" onSubmit={go}><label>Street, area, map link, or latitude and longitude<input id="coords" value={text} onChange={(e) => setText(e.target.value)} placeholder="27th Main Road, HSR Layout" autoComplete="off" enterKeyHint="search" /></label><button className="main">Find</button></form>
    {found === "wait" && <p className="mute">Searching…</p>}
    {Array.isArray(found) && (found.length ? <div>{found.map((f) => <button key={f.name} type="button" className="result" onClick={() => { setPin(f); setFound(null); }}>{f.name}</button>)}<p className="fine">Search by Nominatim, © OpenStreetMap</p></div> : <p>Nothing found in the service area.</p>)}
    <StreetMap pin={pin} onPin={setPin} />
    <p className="fine">Tap your exact gate, or drag the pin.</p>
    <p id="ward">{ward ? <><b>{ward.name}</b>, {CONFIG.regions[ward.r].label} region. <span className="mute">{pin.lat.toFixed(5)}, {pin.lon.toFixed(5)}</span></> : <span className="bad">This point is outside the service area.</span>}</p>
    <div className="row"><button type="button" className="small" onClick={here}>Use my location</button><a className="button small" target="_blank" rel="noopener" href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${pin.lat},${pin.lon}`}>See the street in Google</a></div>
    <details><summary>Show the whole city</summary><CityMap onTap={setPin} marks={[{ key: "pin", ...pin, kind: "here" }]} /></details></section>;
}

async function look(blob, sample, setPin) {
  try {
    const a = await analyseImage(blob);
    const gps = sample ? null : photoLocation(await blob.arrayBuffer());
    if (gps && wardAt(gps.lat, gps.lon) && setPin) { setPin(gps); toast("The pin was moved to where the photo was taken."); }
    return { ...a, gps, picture: sample || a.picture };
  } catch { toast("This file could not be opened as a picture. Try a JPG or PNG."); return null; }
}
const SAMPLES = { match: "One green and one blue bag", extra: "One green and three blue bags", wrong: "One green and one red bag", one: "One green bag", sell: "Newspaper bundles and a bag of bottles" };

function Providers({ v, ward, value, set, demand }) {
  return v.providers.filter((p) => ward && p.regions.includes(ward.r)).map((p) => <label key={p.id} className="pick"><input type="radio" name="provider" checked={value === p.id} disabled={!p.approved} onChange={() => set(p.id)} /><span><b>{p.name}</b><br /><span className="fine">{p.kind === "government" ? "Government" : "Private company"}, {p.approved ? "approved by the city" : "approval paused"}</span></span>{demand && rs(p.price)}</label>);
}

function Pickup({ v, pin, setPin, first, want }) {
  const [f, setF] = useState(() => ({ ...blank(), mode: first || "round" }));
  const whenBox = useRef(null);
  useEffect(() => { if (want) { setF((x) => ({ ...x, mode: want.mode })); whenBox.current.scrollIntoView({ behavior: "smooth" }); } }, [want]);
  const up = (x) => setF((old) => ({ ...old, ...x }));
  const ward = wardAt(pin.lat, pin.lon);
  const offer = v.providers.filter((p) => ward && p.regions.includes(ward.r) && p.approved);
  const provider = offer.some((p) => p.id === f.provider) ? f.provider : offer[0]?.id || "city";
  const at = f.mode === "round" ? (v.times.includes(f.at) ? f.at : v.times[0]) : f.time ? toMinutes(v, f.time) : v.now;
  const req = { ...pin, items: f.items, sell: f.sell, mode: f.mode, provider, at, access: f.access, note: f.note, photo: f.photo };
  const c = checkBooking(asWorld(v), v.who.id, req);
  const found = f.photo?.found;
  const off = found && Object.keys(S).some((k) => found[k] !== f.items[k]);
  const book = async () => { const r = await run("book", req, (x) => `Booked. The truck comes at ${clock(Math.max(x.at, v.now + CONFIG.onDemand.travelMin))}.`); if (r.ok) { setF(blank()); document.querySelector("#mine").scrollIntoView({ behavior: "smooth", block: "nearest" }); } };
  return <div className="stack">
    <section className="card"><h2>What is it?</h2>{Object.entries(S).map(([k, s]) => <Count key={k} color={s.color} label={s.label} note={`${s.bag} bag`} hint={s.hint} value={f.items[k]} max={6} set={(n) => up({ items: { ...f.items, [k]: n } })} />)}
      <h3 className="gap">Something to sell?</h3>{Object.entries(CONFIG.sell).map(([k, s]) => <Count key={k} label={s.label} note={`you get ${rs(s.pay)}`} hint={s.hint} value={f.sell[k]} max={20} set={(n) => up({ sell: { ...f.sell, [k]: n } })} />)}</section>
    <Place pin={pin} setPin={setPin} />
    <section className="card stack"><h2>Show it in a picture</h2>
      {f.photo && <div id="seen"><Photo photo={f.photo} /><p>{bags(found) ? <>In the picture: <Chips items={found} /></> : "No coloured bags found in the picture."}</p>{off ? bags(found) ? <><p className="warn"><b>This differs from your booking.</b></p><button type="button" onClick={() => up({ items: Object.fromEntries(Object.keys(S).map((k) => [k, Math.min(6, found[k])])) })}>Change my booking to match</button></> : <p className="fine">A person will check it.</p> : <p className="good"><b>Matches your booking.</b></p>}</div>}
      <label className="button">Take or choose a photo<input id="file" type="file" accept="image/*" hidden onChange={async (e) => { const b = e.target.files[0]; e.target.value = ""; if (b) up({ photo: await look(b, null, setPin) }); }} /></label>
      <div><p className="fine">No bags here? Try a sample picture.</p><div className="samples">{Object.entries(SAMPLES).map(([k, alt]) => <button key={k} type="button" data-sample={k} onClick={async () => { const src = `img/sample-${k}.jpg`; up({ photo: await look(await (await fetch(src)).blob(), src) }); }}><img src={`img/sample-${k}.jpg`} alt={alt} /></button>)}</div></div></section>
    <section className="card stack" ref={whenBox}><h2>When?</h2><div>
      <label className="pick"><input type="radio" name="mode" value="round" checked={f.mode === "round"} onChange={() => up({ mode: "round" })} /><span><b>Free city round</b><br /><span className="fine">Three times a day</span></span>Free</label>
      <label className="pick"><input type="radio" name="mode" value="demand" checked={f.mode === "demand"} onChange={() => up({ mode: "demand" })} /><span><b>Pay on demand</b><br /><span className="fine">You choose the time, 05:00 to 23:00</span></span>from {rs(Math.min(...CONFIG.providers.map((p) => p.price)))}</label></div>
      {f.mode === "round" ? <div className="row">{v.times.map((t) => <label key={t} className="pick tight"><input type="radio" name="at" checked={t === at} onChange={() => up({ at: t })} /><span>{dayOf(t) === dayOf(v.now) ? "Today" : "Tomorrow"} {clock(t)}</span></label>)}</div>
        : <><label>Time, or leave empty for now<input id="time" type="time" min="05:00" max="23:00" value={f.time} onChange={(e) => up({ time: e.target.value })} /></label><div><Providers v={v} ward={ward} value={provider} set={(x) => up({ provider: x })} demand /></div></>}
      <label className="toggle"><input type="checkbox" checked={f.access === "stairs"} onChange={(e) => up({ access: e.target.checked ? "stairs" : "gate" })} /><span>It is upstairs, with no lift</span></label>
      <label>Note for the crew<input maxLength={140} value={f.note} onChange={(e) => up({ note: e.target.value })} /></label>
      <div id="sum">{c.ok ? <><p><b>{c.when}</b>, {c.ward}. {c.price ? `Fee ${rs(c.price)}.` : "Free."}{c.credit ? ` You can earn up to ${rs(c.credit)}.` : ""}</p><button className="main" id="book" onClick={book}>{c.price ? `Book and pay ${rs(c.price)}` : "Book this pickup"}</button>{c.price > 0 && <p className="fine">Taken from your wallet after the pickup.</p>}</> : <><p className="bad" role="status">{c.reason}</p><button className="main" disabled>Book</button></>}</div></section></div>;
}

function EventForm({ v, pin, setPin }) {
  const K = CONFIG.events.kinds;
  const [f, setF] = useState({ kind: "procession", name: "", guests: 300, day: 0, from: "18:00", to: "21:00", provider: "city" });
  const up = (x) => setF((old) => ({ ...old, ...x }));
  const ward = wardAt(pin.lat, pin.lon);
  const start = f.from ? toMinutes(v, f.from, f.day) : NaN;
  const end0 = f.to ? toMinutes(v, f.to, f.day) : NaN;
  const req = { ...pin, kind: f.kind, name: f.name.trim(), guests: f.guests, start, end: end0 <= start ? end0 + 1440 : end0, provider: f.provider };
  const c = checkEvent(asWorld(v), v.who.id, req);
  const e = CONFIG.events;
  return <div className="stack"><section className="card stack"><h2>What event is it?</h2><div>{Object.entries(K).map(([k, x]) => <label key={k} className="pick"><input type="radio" name="kind" checked={f.kind === k} onChange={() => up({ kind: k })} /><span><b>{x.label}</b><br /><span className="fine">{x.hint}</span></span></label>)}</div>
      <label>Name of the event<input id="evname" maxLength={60} value={f.name} onChange={(x) => up({ name: x.target.value })} placeholder="Meera and Rohan's wedding" /></label>
      <label>Guests <output>{f.guests}</output><input type="range" min="50" max="3000" step="50" value={f.guests} onChange={(x) => up({ guests: Number(x.target.value) })} /></label></section>
    <Place pin={pin} setPin={setPin} />
    <section className="card stack"><h2>When does it end?</h2><div className="three"><label>Day<select value={f.day} onChange={(x) => up({ day: Number(x.target.value) })}>{[0, 1, 2, 3, 4, 5, 6].map((d) => <option key={d} value={d}>{d === 0 ? "Today" : d === 1 ? "Tomorrow" : `Day ${dayOf(v.now) + d}`}</option>)}</select></label><label>Starts<input type="time" value={f.from} onChange={(x) => up({ from: x.target.value })} /></label><label>Ends<input type="time" value={f.to} onChange={(x) => up({ to: x.target.value })} /></label></div>
      <div><Providers v={v} ward={ward} value={f.provider} set={(x) => up({ provider: x })} /></div>
      {c.ok ? <><table><tbody><tr><td>Crew and truck</td><td className="num">{rs(e.base)}</td></tr><tr><td>{c.estimate.bins} bags in the bins, {rs(e.bin)} each</td><td className="num">{rs(c.estimate.bins * e.bin)}</td></tr><tr><td>{c.estimate.street} bags swept from the ground, {rs(e.street)} each</td><td className="num">{rs(c.estimate.street * e.street)}</td></tr><tr><td>{c.estimate.flowers} bags of flowers for compost, {rs(e.flowers)} each</td><td className="num">{rs(c.estimate.flowers * e.flowers)}</td></tr><tr><th>Estimate</th><th className="num">{rs(c.quote)}</th></tr></tbody></table><p>A crew member counts the bags after the event. You pay for that count. What lands in the bins costs less than what lies on the ground.</p><button className="main" id="bookevent" onClick={() => run("bookEvent", req, (x) => `Booked. The crew comes when the event ends, near ${x.ward}.`)}>Book the clean-up</button></> : <p className="bad" role="status">{c.reason}</p>}</section></div>;
}

// Like a food order: where the truck is, when it comes, and a message on the phone.
function Track({ p, v }) {
  const coming = p.status === "on the way";
  const share = coming ? (v.now - p.leftAt) / (p.eta - p.leftAt) : 1;
  return <div className="track"><p className="big">{coming ? `${p.eta - v.now} min` : "Here"}</p><p>{coming ? <>The truck comes at <b>{clock(p.eta)}</b>{p.at > p.leftAt && p.eta <= p.at + 1 ? ", on time" : ""}.</> : "The truck is at your gate."}</p><StreetMap pin={p} track={{ from: CONFIG.regions[p.region].depot, share }} height={260} /></div>;
}
function Ticket({ p, v }) {
  const live = ["on the way", "at the gate", "being checked", "waiting for a person", "being loaded"].includes(p.status);
  return <article className="ticket"><div className="row between"><h3>{when(p.at)}</h3><Status of={p.status} /></div><p><Chips items={p.items} /> <Sold sell={p.sell} /></p>{live && <Track p={p} v={v} />}
    {p.notices.slice(-4).map((n, i) => <p key={i} className="note"><span className="fine">{clock(n.at)}</span> {n.text}</p>)}{p.status === "waiting for a person" && <p className="warn">{p.review.reasons.join(". ")}.</p>}{p.went && <p className="fine">Went to {p.went.join(" and ")}.</p>}
    {p.status === "booked" && <div className="row"><button className="small danger" onClick={() => run("cancel", { id: p.id }, () => "Pickup cancelled.")}>Cancel</button>{!p.photo && <label className="button small">Add a picture<input type="file" accept="image/*" hidden onChange={async (e) => { const b = e.target.files[0]; const photo = b && await look(b); if (photo) run("photo", { id: p.id, photo }, () => "Picture added."); }} /></label>}</div>}</article>;
}
const EventTicket = ({ e }) => <article className="ticket"><div className="row between"><h3>{e.name}</h3><Status of={e.status} /></div><p>{when(e.start)} to {clock(e.end)}, {e.ward}. {e.guests} guests.</p>{e.bill != null ? <p className="note">{e.by} counted {e.count.bins} bags in the bins, {e.count.street} from the ground and {e.count.flowers} of flowers. <b>Bill: {rs(e.bill)}</b> (estimate {rs(e.quote)}).</p> : <p className="fine">Estimate {rs(e.quote)}</p>}{e.status === "booked" && <button className="small danger" onClick={() => run("cancelEvent", { id: e.id }, () => "Event cancelled.")}>Cancel</button>}</article>;

function App() {
  const v = useWorld();
  const [tab, setTab] = useState(location.hash === "#event" ? "event" : "pickup");
  const [pin, setPin] = useState(v.home || { lat: 12.9716, lon: 77.5946 });
  const [want, setWant] = useState(null);
  const [allowed, setAllowed] = useState(globalThis.Notification?.permission);
  const told = useRef(null);
  useEffect(() => {
    const text = new URLSearchParams(location.hash.slice(1)).get("place");
    if (!text) return;
    history.replaceState(null, "", location.pathname);
    const p = readLocation(text);
    if (p) setPin(p); else toast("There is no exact position in that link. Tap your gate on the map.");
  }, []);
  useEffect(() => {
    const all = v.pickups.flatMap((p) => p.notices.map((n) => [p.id + n.at + n.text, n.text]));
    if (told.current) for (const [k, text] of all) if (!told.current.has(k)) { toast(text); notify(text); }
    told.current = new Set(all.map(([k]) => k));
  }, [v]);
  return <><div className="row between head"><h1>{tab === "event" ? "Clean up after an event" : "Book a pickup"}</h1><Clock /></div>
    <div className="tabs" role="tablist"><button role="tab" aria-selected={tab === "pickup"} onClick={() => setTab("pickup")}>Household pickup</button><button role="tab" aria-selected={tab === "event"} onClick={() => setTab("event")}>Wedding or event</button></div>
    <div id="area">{v.areaNotices.map((t) => <div key={t} className="area"><p>{t}</p><div className="row"><button className="main small" onClick={() => { setTab("pickup"); setWant({ mode: "round" }); }}>Book the free round</button><button className="small" onClick={() => { setTab("pickup"); setWant({ mode: "demand" }); }}>Pay and choose a time</button></div></div>)}</div>
    <div className="cols wide">{tab === "event" ? <EventForm v={v} pin={pin} setPin={setPin} /> : <Pickup v={v} pin={pin} setPin={setPin} want={want} />}
      <div className="stack side"><section className="card"><h2>My pickups</h2><div id="mine">{v.pickups.length ? v.pickups.map((p) => <Ticket key={p.id} p={p} v={v} />) : <p className="mute">No pickups yet.</p>}</div>{allowed === "default" && <button className="small gap" onClick={async () => setAllowed(await Notification.requestPermission())}>Send messages to this phone</button>}</section>
        {v.events.length > 0 && <section className="card"><h2>My events</h2>{v.events.map((e) => <EventTicket key={e.id} e={e} />)}</section>}
        <section className="card" id="wallet"><h2>Wallet</h2><p className="big">{rs(v.wallet.balance)}</p><p className="mute">Use it for your next pickup.</p><button className="small" onClick={() => store.act("topup", { amount: 50 })}>Add ₹50 (demo)</button>{v.wallet.ledger.length > 0 && <table className="gap"><tbody>{v.wallet.ledger.slice(0, 8).map((l, i) => <tr key={i}><td>{l.text}<br /><span className="fine">{when(l.at)}</span></td><td className={`num ${l.amount > 0 ? "good" : ""}`}>{l.amount > 0 ? "+" : "−"}{rs(Math.abs(l.amount))}</td></tr>)}</tbody></table>}</section>
        <p className="fine">Questions? <a href="./#ask">Ask the assistant.</a></p></div></div></>;
}
const Page = () => { const v = useWorld(); return <><Header here="Book a pickup" links={LINKS} /><main><Gate role="resident" title="Sign in to book a pickup"><App key={v.who?.id} /></Gate></main></>; };
mount(<Page />);
installable();
