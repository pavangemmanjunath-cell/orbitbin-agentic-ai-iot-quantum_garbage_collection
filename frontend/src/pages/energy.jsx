// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
import { useState } from "react";
import { CONFIG } from "core/config.js";
import { FACTORS, impact, TODAY } from "core/impact.js";
import { HEALTH } from "site/facts.js";
import { LINKS } from "site/links.js";
import { Bar, Header, installable, mount, useWorld } from "../parts.jsx";

const n = (x) => Math.round(x).toLocaleString("en-IN");
const PARTS = [["compost", "Composted", "#1f9d55"], ["recycle", "Recycled", "#2563eb"], ["burn", "Burned for power", "#d99a00"], ["yard", "To a yard", "#7a6256"]];
const Flow = ({ r, name }) => <div><div className="row between"><b>{name}</b><span>{n(r.co2e)} t CO₂e a day</span></div><div className="split">{PARTS.map(([k, l, c]) => <i key={k} style={{ flex: r[k], background: c }} title={`${l}: ${n(r[k])} t`} />)}</div></div>;
function Yards() {
  return <section><h1>Where the waste ends up</h1><p>Every bag that is not sorted adds to a hill like these. The yard agent watches height, heat and gas, and calls a crew before there is a fire.</p><div className="cols">{useWorld().yards.map((y) => <article key={y.id} className="card"><h3>{y.name}</h3><p className="big">{y.full}%</p><p className="mute">of its safe height</p><Bar value={y.full} color={y.full >= 85 ? "#b91c1c" : "#7a6256"} /><table className="gap"><tbody><tr><td>Height</td><td className="num">{y.height_m.toFixed(1)} m</td></tr><tr><td>Hottest point</td><td className="num">{Math.round(y.temp_c)} °C</td></tr><tr><td>Methane in the air</td><td className="num">{y.methane_pct.toFixed(1)}%</td></tr></tbody></table>{y.alerts.length ? y.alerts.map((a) => <p key={a} className="bad"><b>Alert:</b> {a}</p>) : <p className="good">No alert.</p>}</article>)}</div></section>;
}
function Sorting() {
  const [a, set] = useState({ wetPct: 95, dryPct: 90, burnTpd: 600 });
  const now = impact(TODAY);
  const r = impact(a);
  const saved = now.co2e - r.co2e;
  const slide = (k, l, unit, max, step) => <label>{l} <output>{Math.round(a[k])}{unit}</output><input type="range" min="0" max={max} step={step} value={a[k]} onChange={(e) => set({ ...a, [k]: Number(e.target.value) })} /></label>;
  return <section><h2>What sorting changes</h2><div className="cols wide"><div className="card stack" id="sliders">{slide("wetPct", "Food waste that is composted", "%", 100, 1)}{slide("dryPct", "Dry waste that is recycled or burned for power", "%", 100, 1)}{slide("burnTpd", "Dry waste burned for power, a day", " t", 1200, 50)}<button className="small" type="button" onClick={() => set(TODAY)}>Set to today</button></div>
    <div className="card stack" aria-live="polite"><p className="big">{n(Math.abs(saved))} t</p><p>{saved > 0.5 ? "less" : saved < -0.5 ? "more, not less," : "change in"} CO₂e a day than today. {r.yard < now.yard && `${n(now.yard - r.yard)} t a day stay out of the yards.`}</p><Flow r={now} name="Today" /><Flow r={r} name="With your numbers" /><p className="row legend">{PARTS.map(([k, l, c]) => <span key={k}><i style={{ background: c }} />{l} {n(r[k])} t</span>)}</p><p>Power: {n(r.mwh)} MWh a day, enough for about {n(r.homes)} homes.</p></div></div></section>;
}
const c = CONFIG.climate;
const SUMS = [["Food waste in a yard", FACTORS.wetYard], ["Food waste as compost", FACTORS.compost], ["Dry waste in a yard", FACTORS.dryYard], ["Dry waste burned: smoke from plastic", FACTORS.burnStack], ["Dry waste burned: grid power replaced", -FACTORS.burnSaved]];
const SRC = [["City waste figures, Deccan Herald, August 2025", "https://www.deccanherald.com/india/karnataka/bengaluru/poor-ranking-govt-strips-bswml-of-garbage-collection-3683325"], ["Health near waste sites, review by Vinti and others, 2021", "https://pmc.ncbi.nlm.nih.gov/articles/PMC8072713/"], ["Living near waste sites in South Africa, cohort study", "https://pmc.ncbi.nlm.nih.gov/articles/PMC7302423/"], ["Grid CO₂ database, Central Electricity Authority", "https://cea.nic.in/wp-content/uploads/2021/03/User_Guide_Version_20.0.pdf"], ["Waste guidelines, IPCC 2006", "https://www.ipcc-nggip.iges.or.jp/public/2006gl/vol5.html"]];
const More = () => <section className="cols"><div className="card"><h2>The sums</h2><table><thead><tr><th>One tonne of waste</th><th className="num">t CO₂e</th></tr></thead><tbody>{SUMS.map(([l, x]) => <tr key={l}><td>{l}</td><td className="num">{x < 0 ? "−" : ""}{Math.abs(x).toFixed(2)}</td></tr>)}</tbody></table><p className="fine gap">Burning a tonne gives {c.mwhPerTonne} MWh, as at the Bidadi plant (11.5 MW from 600 t a day). Grid power: {c.gridTco2PerMwh} t CO₂ per MWh (CEA, version 20, 2023-24).</p></div><div className="card"><h2>People who live nearby</h2>{HEALTH.map((t) => <p key={t}>{t}</p>)}</div><div className="card"><h2>Sources</h2><ul className="src">{SRC.map(([t, u]) => <li key={u}><a href={u}>{t}</a></li>)}</ul></div></section>;
mount(<><Header here="Yards and energy" links={LINKS} /><main><Yards /><Sorting /></main></>, "#hero");
mount(<More />, "#rest");
installable();
