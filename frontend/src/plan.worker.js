// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// Plans one region. The page starts one worker for each region, so they run at the same time.
import { compare, routes } from "core/quantum.js";
onmessage = ({ data: { points, options } }) => { const t = performance.now(); const r = compare(points, options); postMessage({ ...r, routes: routes(r.tour), ms: performance.now() - t }); };
