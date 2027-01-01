// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
import { useState } from "react";
import { CONFIG } from "core/config.js";
import { offer, quote } from "site/facts.js";
import { LINKS } from "site/links.js";
import { Header, installable, mount, useWorld } from "../parts.jsx";

function Offer() {
  const v = useWorld();
  const [a, set] = useState({ region: "east", bags: 2 });
  const f = offer(v);
  const q = quote(v, { region: a.region, bags: Math.max(1, Math.min(24, Math.round(a.bags) || 1)) });
  return <section className="cols wide"><div><h1>Collected at the minute you choose</h1><p>GreenLane Haul is a private company that the city approved for on-demand pickups. We follow the same picture check and the same bag colours as the city trucks.</p>
    <div className="card"><p className={f.approvedByCity ? "good" : "bad"}><b>{f.approvedByCity ? "Approved by the city" : "Approval paused by the city. No new bookings."}</b></p><table><tbody>{[["Regions", f.regions.join(", ")], ["Hours", f.hours], ["Price", f.price], ["Not taken", f.notTaken.join(", ")]].map(([k, x]) => <tr key={k}><td>{k}</td><td>{x}</td></tr>)}</tbody></table></div></div>
    <div className="card stack"><h2>What would it cost?</h2><label>Region<select value={a.region} onChange={(e) => set({ ...a, region: e.target.value })}>{Object.entries(CONFIG.regions).map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}</select></label><label>Number of bags<input type="number" min="1" max="24" value={a.bags} inputMode="numeric" onChange={(e) => set({ ...a, bags: e.target.value })} /></label><div aria-live="polite">{q.ok ? <><p className="big">{q.price}</p><a className="button main" href={q.bookAt}>Book in the OrbitBin app</a></> : <p className="bad">{q.reason}</p>}</div></div></section>;
}
mount(<><Header here="GreenLane Haul" links={LINKS} /><main><Offer /></main></>, "#hero");
installable();
