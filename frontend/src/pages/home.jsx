// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// The home page: the 3D morning, the link picture, the story and the questions.
import { useEffect, useRef, useState } from "react";
import { CONFIG } from "core/config.js";
import { route } from "core/engine.js";
import { LINKS } from "site/links.js";
import { store } from "ui/store.js";
import { Header, installable, mount, rs, Toggle, useWorld } from "../parts.jsx";
import { CHAPTERS, startScene } from "../three/scene.js";

const A = LINKS.apps;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
function Stage() {
  const canvas = useRef(null);
  const scene = useRef(null);
  const [s, set] = useState({ c: 0, play: false, on: true });
  useEffect(() => {
    // The assistant comes first: the 3D starts when the page has loaded and is idle.
    const go = () => (globalThis.requestIdleCallback || setTimeout)(() => startScene(canvas.current, (t, play) => { const c = CHAPTERS.findLastIndex((x) => t >= x.at); set((o) => (o.c === c && o.play === play ? o : { ...o, c, play })); })
      .then((x) => { scene.current = x; globalThis.orbitScene = x; if (!calm && !x.slowMachine) x.play(); }).catch((e) => { console.warn("3D is not available", e); set({ c: 3, play: false, on: false }); }), { timeout: 1500 });
    if (document.readyState === "complete") go(); else addEventListener("load", go, { once: true });
  }, []);
  return <><div className="stagebox" style={s.on ? undefined : { minHeight: 420 }}>{s.on && <canvas ref={canvas} role="img" aria-label="3D story: a truck and a robot collect bags while the resident is at work" />}<div className="caption"><p>{CHAPTERS[s.c].text}</p></div></div>
    {s.on && <div className="chapters"><button id="play" className="small" onClick={() => (s.play ? scene.current?.pause() : scene.current?.play())}>{s.play ? "Pause" : "Play the morning"}</button><div className="chapters">{CHAPTERS.map((c, i) => <button key={c.name} className="small" aria-current={i === s.c || undefined} onClick={() => scene.current?.go(c.at + (calm ? 3 : 0.01))}>{c.name}</button>)}</div></div>}</>;
}
const Hero = () => <><Header here="Home" links={LINKS} /><section className="hero"><div className="lead"><div><p className="tagline">OrbitBin: satellite as a service</p><h1>You leave at five. The bin truck comes at six.</h1></div><div><p>OrbitBin collects sorted household waste when nobody is home. Robots check it by picture, and a person decides when they are unsure.</p><div className="row"><a className="button main" href={A["Book a pickup"]}>Book a pickup</a><a className="button" href="#ask">Ask the assistant</a></div></div></div><Stage /></section></>;

// One line under the assistant, so the page and the assistant visibly share one world.
function Live() {
  const v = useWorld();
  const p = v.pickups[0];
  return v.who?.role === "resident" ? <p id="live"><b>{v.who.name}</b>: wallet {rs(v.wallet.balance)}. {p ? `Latest pickup in ${p.ward}: ${p.status}.` : "No pickup booked yet."} <a href={A["Book a pickup"]}>Open the app</a></p> : <p id="live"><a href={A["Book a pickup"]}>Sign in as a resident</a> to let the assistant book for you.</p>;
}

const NODES = { satellite: [450, 62, "Satellite"], tower: [700, 150, "Mobile tower"], truck: [330, 250, "Truck"], drone: [90, 190, "Drone"], robot: [90, 330, "Pickup robot"], human: [700, 300, "Human in the loop", "phone is an edge device"], control: [450, 400, "Control room"], user: [700, 420, "Resident app"], yard: [150, 470, "Yard monitor"], plan: [300, 400, "Route optimiser"], energy: [345, 505, "Energy plant"], gov: [560, 505, "City and approved", "private providers"] };
const WIRES = [["robot", "truck"], ["drone", "truck"], ["truck", "tower"], ["robot", "tower", "M90 330C260 130 480 110 700 150"], ["truck", "satellite"], ["robot", "satellite", "M90 330C20 120 180 62 450 62"], ["robot", "human", "M90 330C260 350 480 345 700 300"], ["satellite", "human"], ["tower", "human"], ["human", "control"], ["control", "user"], ["yard", "control"], ["plan", "control"], ["plan", "truck"], ["energy", "control"], ["gov", "control"]];
function Links() {
  const [net, setNet] = useState({ hub: true, phone: true, tower: true, satellite: true });
  const r = route("robot", 0.4, net);
  const lit = new Set();
  let at = "robot";
  for (const s of r.path) { const to = s === "hub" ? "truck" : s === "phone" ? "human" : s === "tower" ? "tower" : "satellite"; lit.add(`${at}-${to}`); at = to; }
  if (at !== "human") lit.add(`${at}-human`);
  const off = (k) => (k === "tower" && !net.tower) || (k === "satellite" && !net.satellite);
  return <section><h2>Who the robot can reach</h2><p>Switch a link off and see how the question still finds the person.</p><div className="row">{[["hub", "Truck Wi-Fi"], ["phone", "Crew phone nearby"], ["tower", "Mobile tower"], ["satellite", "Satellite"]].map(([k, l]) => <Toggle key={k} on={net[k]} set={(x) => setNet({ ...net, [k]: x })}>{l}</Toggle>)}</div>
    <p role="status">{r.path[0] === "phone" ? <>The crew phone is near the robot, so the question arrives <b>directly</b>. The phone passes it on to the control room.</> : r.path.length ? <>The robot's question reaches the crew phone by <b>{r.path.map((p) => CONFIG.links[p].label).join(", then ")}</b> in about {r.ms >= 1000 ? `${Math.round(r.ms / 1000)} seconds` : `${r.ms} milliseconds`}.</> : <b className="warn">No link. The machine keeps the question and stands still until one comes back.</b>}</p>
    <div className="card scroll"><svg className="net" viewBox="0 0 800 545" role="img" aria-label="How the agents are connected">{WIRES.map(([a, b, d]) => <path key={a + b} className={`wire ${lit.has(`${a}-${b}`) || lit.has(`${b}-${a}`) ? "on" : ""}`} d={d || `M${NODES[a][0]} ${NODES[a][1]}L${NODES[b][0]} ${NODES[b][1]}`} />)}{Object.entries(NODES).map(([k, [x, y, a, b]]) => { const w = Math.max(a.length, (b || "").length) * 8.4 + 30; const h = b ? 56 : 40; return <g key={k} className={`${k === "human" ? "me" : ""} ${off(k) ? "off" : ""}`}><rect className="box" x={x - w / 2} y={y - h / 2} width={w} height={h} rx="11" /><text x={x} y={b ? y - 3 : y + 5}>{a}</text>{b && <text x={x} y={y + 17}>{b}</text>}</g>; })}</svg></div></section>;
}

const CASES = [["simulations.html#vehicle", "Garbage from a vehicle", "A camera opens a case. An officer checks it, and the first letter is an offer to help."], ["simulations.html#dogs", "Dogs tear the bags", "Bags that lie outside at night are torn open. The crew is called before the morning."], ["resident.html#event", "After a wedding procession", "Book the clean-up with the date. You pay for the bags a person counts."], ["control.html", "Quantum-inspired routes", "Five planners find shorter trips for all regions at the same time."]];
const STORY = [["story-gate", "05:00", "A man with a backpack walks past two waste bags at his gate before sunrise", ["Arjun works an early shift. The truck has never come before he leaves, and bags are not allowed on the street corner.", "Today he ties one green and one blue bag, takes a picture and books the free round."]], ["story-pickup", "06:00", "A truck, a pickup robot and a drone at the gate", ["The truck drives to the point he set. The robot goes to the gate. A drone may carry one light bag, once the authority approves the flights."]], ["story-human", "06:04", "A crew member looks at her phone next to the bags", ["The robot sees more blue bags than Arjun booked. It does not guess. Meena, from the crew, looks at the picture on her phone and taps Load it.", "Arjun reads on the bus why the extra bags were added."]], ["story-yard", "11:00", "A drone flies over a waste hill", ["At the old yard a drone measures height and heat. A hot spot can start a fire, so the yard agent calls a crew early."]], ["story-energy", "18:00", "A truck arrives at an energy plant with a tall stack", ["Arjun's food waste is turning into compost. His paper money pays for the next pickup. What nobody can recycle has become a little electricity."]]];
const QA = [["Do I have to be at home?", "No. You set the exact point, take a picture and leave. You get a message when the truck is on its way, when the bags are collected, and when something is wrong."], ["Why is there no scale?", "A gate has no scale and a bag can be wet. OrbitBin counts bags and bundles in a picture, and a person confirms the count before any money moves."], ["What if I put out more bags than I booked, or the wrong colour?", "The machine stops and sends the picture to a crew member. That person loads the bags or leaves them, and you are told why. Extra on-demand bags cost ₹8 each."], ["What does it cost?", "The city round is free, three times a day. Pay on demand lets you pick the time, from ₹35. Newspaper bundles and bottle bags put money in your wallet, which pays for your next pickup. All prices are demo prices."], ["What does an event pay?", "A base price, and then a price for each bag that a person counts. Bags in the bins cost less than bags swept from the ground. Flowers go to compost and cost the least."], ["Does the street camera watch people?", "No. It should count bags only, with no face recognition. When a vehicle leaves garbage, an officer must check the case, and each look at the number plate is written down."], ["Who is in charge?", "The city. It runs its own trucks and approves private companies. If the control room pauses an approval, that company takes no new bookings."], ["Is this a quantum computer?", "No. The route planner copies an idea from quantum physics and runs on ordinary computers. The control room shows how it compares with simpler methods."], ["Do the trucks really use satellites?", "Not yet. This is a simulation. In it, satellite is a service for the machines: it carries short alerts when the mobile network fails. In India, satellite internet and long drone flights still need official approval."], ["Does burning waste save CO₂?", "It replaces some coal power, but the plastic in the waste releases CO₂ too, so the gain is small. Composting food waste saves far more."], ["Is this the official city service?", "No. It is an independent idea. The providers, yards, vehicles and plants here are made up. The city waste figures are published ones, with sources on the energy site."]];
const Rest = () => <><Links />
  <section className="corner"><div><h2>And when people cannot wait for the truck?</h2><p>Bags end up on a street corner. The city cleans it, and by night it is full again. OrbitBin finds these places, sees at what hour it happens, and tells people nearby how to book.</p><a className="button main" href="street.html">Try the street simulation</a></div><img src="img/story-corner.jpg" width="1280" height="720" loading="lazy" alt="Waste bags on a street corner at night under a camera pole" /></section>
  <section><h2>More cases it handles</h2><div className="cases">{CASES.map(([url, t, d]) => <a key={t} className="card" href={url}><h3>{t}</h3><p>{d}</p></a>)}</div></section>
  <section><h2>Arjun's day</h2><div className="tale">{STORY.map(([img, time, alt, text]) => <article key={img}><img src={`img/${img}.jpg`} width="1280" height="720" loading="lazy" alt={alt} /><div><time>{time}</time>{text.map((t) => <p key={t}>{t}</p>)}</div></article>)}</div></section>
  <section className="qa"><h2>Questions and answers</h2>{QA.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</section></>;

store.startAs("arjun");
mount(<Hero />, "#hero");
mount(<Live />, "#liveline");
mount(<Rest />, "#rest");
installable();
