// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// Every use case as a film made in Blender, played live with react-three-fiber.
// The author's Blender script (simulate.py, kept outside the public repository) models and animates the scenes and writes models/sim-*.glb with their cameras.
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { LINKS } from "site/links.js";
import { Header, installable, mount } from "../parts.jsx";
import { CASES } from "../three/cases.js";
import { isSlow } from "../three/scene.js";

const MOOD = { day: ["#a9c2ee", "#e8ecf8", 1.5, 2.3, "#fff0da"], dawn: ["#7c86c8", "#f0c4b0", 1.5, 1.5, "#ffd0b0"], night: ["#232a5c", "#4a4d80", 1.25, 0.5, "#aab6ff"] };
function Film({ id, clock, mood }) {
  const g = useLoader(GLTFLoader, new URL(`../models/sim-${id}.glb`, import.meta.url).href);
  const { camera, size, invalidate } = useThree();
  const mixer = useMemo(() => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = !o.material.transparent; o.receiveShadow = true; o.frustumCulled = false; } });
    const m = new T.AnimationMixer(g.scene);
    for (const a of g.animations) m.clipAction(a).play();
    return m;
  }, [g]);
  useEffect(() => { clock.current.draw = invalidate; invalidate(); return () => { clock.current.draw = null; }; }, [g]);
  const from = g.cameras[0];
  useFrame(({ gl, scene }) => {
    mixer.setTime(clock.current.t);
    from.updateWorldMatrix(true, false);
    from.matrixWorld.decompose(camera.position, camera.quaternion, camera.scale);
    const wide = size.width / size.height;
    const half = Math.tan((from.fov * Math.PI) / 360);
    camera.fov = wide >= from.aspect ? from.fov : (Math.atan(half * Math.min(1.9, from.aspect / wide)) * 360) / Math.PI;
    camera.updateProjectionMatrix();
    gl.render(scene, camera);
  }, 1);
  const [top, , hemi, sun, warm] = MOOD[mood];
  return <><color attach="background" args={[top]} /><hemisphereLight args={["#dfe5ff", "#8a7480", hemi]} /><directionalLight position={[-10, 17, 15]} intensity={sun} color={warm} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006}><orthographicCamera attach="shadow-camera" args={[-20, 20, 20, -20, 1, 70]} /></directionalLight>{mood === "night" && <pointLight position={[1.5, 4.5, 4.5]} intensity={60} distance={18} decay={1.4} color="#ffcf95" />}<primitive object={g.scene} /></>;
}

function Player({ c }) {
  const clock = useRef({ t: 0, draw: null });
  const [ui, set] = useState({ t: 0, play: false });
  const [dead, setDead] = useState(false);
  const live = useRef(false);
  const show = (t) => { clock.current.t = t; clock.current.draw?.(); set((o) => ({ ...o, t })); };
  const stop = () => { live.current = false; set((o) => ({ ...o, play: false })); };
  const play = () => {
    if (clock.current.t > c.seconds - 0.2) clock.current.t = 0;
    live.current = true;
    set((o) => ({ ...o, play: true }));
    let last = performance.now();
    const step = (now) => { if (!live.current) return; const t = Math.min(c.seconds - 0.02, clock.current.t + Math.min(0.1, (now - last) / 1000)); last = now; show(t); if (t >= c.seconds - 0.05) stop(); else requestAnimationFrame(step); };
    requestAnimationFrame(step);
  };
  useEffect(() => { globalThis.simulation = { go: (t) => { stop(); show(t); } }; return () => { live.current = false; }; }, []);
  const line = c.lines.findLast(([at]) => ui.t >= at)[1];
  return <div><div className="stagebox film">{dead ? <p className="mute">3D is not available on this device. {c.lines.map((l) => l[1]).join(" ")}</p> : <Canvas shadows="percentage" frameloop="demand" dpr={[1, 2]} onCreated={({ gl }) => { if (isSlow(gl)) gl.setPixelRatio(1); }} fallback={null} onError={() => setDead(true)} aria-label={`Animation: ${c.title}`}><Suspense fallback={null}><Film id={c.id} mood={c.mood} clock={clock} /></Suspense></Canvas>}<div className="caption"><p>{line}</p></div></div>
    <div className="timebar"><button className="main" id="play" onClick={ui.play ? stop : play}>{ui.play ? "Pause" : "Play"}</button><input type="range" min="0" max={c.seconds - 0.02} step="0.02" value={ui.t} aria-label="Time in the animation" onChange={(e) => { stop(); show(Number(e.target.value)); }} /></div></div>;
}

function App() {
  const pick = () => Math.max(0, CASES.findIndex((c) => `#${c.id}` === location.hash));
  const [i, setI] = useState(pick);
  useEffect(() => { const f = () => setI(pick()); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  const c = CASES[i];
  return <><h1>Simulations</h1><p>Seven cases, from a missed truck to a wedding procession. Each scene was modelled and animated in Blender.</p>
    <div className="tabs" role="tablist">{CASES.map((x, k) => <button key={x.id} role="tab" aria-selected={k === i} onClick={() => { history.replaceState(null, "", `#${x.id}`); setI(k); }}>{x.title}</button>)}</div>
    <div className="cols wide"><Player key={c.id} c={c} /><div className="card stack"><h2>{c.title}</h2><p>{c.problem}</p><div><h3>What the agents do</h3><ol className="steps">{c.agents.map(([who, what]) => <li key={what}><b>{who}:</b> {what}</li>)}</ol></div><p className="fine">{c.limit}</p><a className="button" href={c.link[1]}>{c.link[0]}</a></div></div></>;
}
mount(<><Header here="Simulations" links={LINKS} /><main><App /></main></>);
installable();
