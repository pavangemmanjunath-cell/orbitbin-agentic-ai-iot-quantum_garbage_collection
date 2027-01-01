// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// One day at a street corner, seen by a street camera. 14 people miss the truck.
// Without a notice they leave their bags here. After a notice, part of them book a pickup instead.
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { isSlow, pack } from "./scene.js";

const COMES = [5.1, 5.5, 5.9, 6.3, 6.8, 7.3, 20.5, 21, 21.4, 21.8, 22.1, 22.5, 22.9, 23.2];
const ROUNDS = [6, 13, 20, 23.6];            // the last one is an on-demand pickup
const CLEAN = 9;                             // the city cleans the corner
const WALK = 0.45;
const COLOURS = ["#1f9d55", "#2563eb", "#4a4a55", "#4a4a55", "#2563eb", "#1f9d55", "#4a4a55"];
const ease = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const books = (i, act) => Math.floor((i + 1) * act + 1e-9) > Math.floor(i * act + 1e-9);

// The state at hour h, as plain numbers. The picture and the counters both use it.
export function dayAt(h, notice, act) {
  const out = { street: [], gate: [], walking: [], collected: 0, left: 0 };
  COMES.forEach((at, i) => {
    if (h < at - WALK) return;
    if (notice && books(i, act)) {
      const truck = ROUNDS.find((r) => r > at) ?? 24;
      if (h >= truck) out.collected++; else if (h >= at - WALK / 2) out.gate.push(i);
      if (h < at) out.walking.push([i, 1 - Math.abs((h - at + WALK / 2) / (WALK / 2)), false]);
      return;
    }
    if (h >= at) { out.left++; if (!(at < CLEAN && h >= CLEAN)) out.street.push(i); }
    if (h < at + WALK) out.walking.push([i, 1 - Math.abs(h - at) / WALK, h < at]);
  });
  return out;
}

export async function startCorner(canvas, onTime) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true });
  const slow = isSlow(gl);
  gl.setPixelRatio(slow ? 1 : Math.min(devicePixelRatio, 2));
  gl.shadowMap.enabled = !slow;
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(44, 2, 0.1, 300);
  const sky = new T.Color();
  scene.background = sky;
  const hemi = new T.HemisphereLight("#c5ceff", "#8a7078", 1);
  const sun = new T.DirectionalLight("#fff0da", 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, far: 60 });
  const lamp = new T.PointLight("#ffcf95", 0, 16, 1.4);
  lamp.position.set(2, 4.4, 4);
  scene.add(hemi, sun, lamp);
  const load = new GLTFLoader();
  const names = ["truck", "house", "tree", "bag", "commuter", "cctv"];
  const lib = Object.fromEntries(await Promise.all(names.map(async (n) => [n, pack((await load.loadAsync(new URL(`../models/${n}.glb`, import.meta.url).href)).scene)])));
  const put = (n, x, y, z, turn = 0) => { const o = lib[n].clone(); o.position.set(x, y, z); o.rotation.y = turn; scene.add(o); return o; };
  const paint = (o, colour) => { o.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.color.set(colour); } }); return o; };
  const slab = (w, h, d, x, y, z, color) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color, roughness: 0.95 })); m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); };
  slab(90, 0.1, 6, 0, -0.05, 6.2, "#5d6178"); slab(90, 0.16, 1.7, 0, 0.02, 2.45, "#bab7c2"); slab(90, 0.1, 9, 0, 0, -2.8, "#a79fa4"); slab(90, 0.14, 40, 0, 0, 29.2, "#a79fa4");
  slab(4.6, 0.05, 5, 1.2, 0.08, -0.7, "#8f8580");                       // an empty plot beside the houses
  const walls = ["#c9a0a8", "#9fb0cf", "#d8b28c", "#b3a4cc", "#c7bfa6"];
  for (let i = -6; i <= 6; i++) {
    if (i === 0) continue;
    const h = put("house", i * 4.7 + 1.2, 0, 0);
    h.traverse((m) => { if (m.isMesh && m.material.name.includes("d9a58c")) { m.material = m.material.clone(); m.material.color.set(walls[(i + 10) % 5]); } });
  }
  put("tree", -0.2, 0, -2, 1); put("tree", 9, 0, 2.5, 2);
  const truck = put("truck", -60, 0, 5);
  // People are plain grey shapes: the camera must not recognise anybody.
  const people = COMES.map(() => paint(put("commuter", 0, 0.1, 0), "#9aa0b8"));
  const edges = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(0.62, 0.72, 0.62)), new T.LineBasicMaterial({ color: "#ffd84a" }));
  const spot = COMES.map((_, i) => new T.Vector3(0.1 + (i * 0.618 % 1) * 2.6, 0.1, 1.5 + (i * 0.37 % 1) * 1.35));
  const gate = COMES.map((_, i) => new T.Vector3([-3.1, 6.3, -7.8, 11, -12.5, 5.5, -4][i % 7] + (i > 6 ? 0.55 : 0), 0.1, 2.35));
  const bags = COMES.map((_, i) => { const b = paint(put("bag", 0, 0, 0, i), COLOURS[i % 7]); const e = edges.clone(); e.position.y = 0.34; e.rotation.y = -i; b.add(e); return { b, e }; });
  const views = { camera: [new T.Vector3(6, 4.7, 7.6), new T.Vector3(0.8, 0.5, 2.2)], street: [new T.Vector3(-5.5, 1.8, 9.5), new T.Vector3(1.4, 1, 2)] };
  const pole = put("cctv", 7.9, 0.1, 3.1, Math.PI * 0.95);

  const s = { h: 4.5, notice: false, act: 0.5, view: "camera", play: false, turn: 0 };
  const night = new T.Color("#232a5c");
  const day = new T.Color("#a9c2ee");
  function draw() {
    const d = dayAt(s.h, s.notice, s.act);
    const sunUp = ease((s.h - 5) / 2) * (1 - ease((s.h - 18) / 2));
    sky.copy(night).lerp(day, sunUp);
    hemi.intensity = 1.1 + sunUp * 1.2; sun.intensity = sunUp * 2; lamp.intensity = (1 - sunUp) * 45;
    sun.position.set((12 - s.h) * 3, 12, 14);
    bags.forEach(({ b, e }, i) => {
      const onStreet = d.street.includes(i);
      b.visible = onStreet || d.gate.includes(i);
      b.position.copy(onStreet ? spot[i] : gate[i]);
      e.visible = onStreet && s.view === "camera";
    });
    people.forEach((p, i) => {
      const w = d.walking.find((x) => x[0] === i);
      p.visible = Boolean(w);
      if (!w) return;
      const from = gate[i].clone().setZ(1.2);
      const to = s.notice && books(i, s.act) ? gate[i].clone().setZ(2.1) : spot[i].clone().add(new T.Vector3(gate[i].x < 0 ? -0.5 : 0.5, 0, 0.25));
      p.position.copy(from).lerp(to, ease(w[1]));
      p.position.y = 0.1 + Math.abs(Math.sin(w[1] * 20)) * 0.04;
      const out = s.h < COMES[i];
      const dir = to.sub(from).multiplyScalar(out ? 1 : -1);
      p.rotation.y = Math.atan2(-dir.z, dir.x);
      if (w[2]) { const c = bags[i]; c.b.visible = true; c.e.visible = false; c.b.position.copy(p.position).add(new T.Vector3(0.1, 0.45, 0.32)); }
    });
    const r = [...(s.notice ? ROUNDS : [6, 13, 20]), CLEAN].find((x) => Math.abs(s.h - x) < 0.5);
    truck.visible = r !== undefined;
    if (r !== undefined) { const k = (s.h - r + 0.5); truck.position.x = -30 + 32 * ease(k / 0.45) + 40 * ease((k - 0.6) / 0.4); for (const w of truck.children) if (w.name.startsWith("wheel_")) w.rotation.z = -truck.position.x / 0.4; }
    const [eye, aim] = views[s.view];
    cam.position.copy(eye).sub(aim).applyAxisAngle(new T.Vector3(0, 1, 0), s.turn).add(aim);
    if (cam.aspect < 1) cam.position.sub(aim).multiplyScalar(1.3).add(aim);
    cam.lookAt(aim);
    pole.visible = s.view === "street";
    gl.render(scene, cam);
    onTime(s, d);
  }
  let last = 0;
  let wait = false;
  const tick = (now) => {
    if (!s.play) return;
    const quiet = s.h < 4.6 || (s.h > 9.6 && s.h < 12.5) || (s.h > 13.6 && s.h < 19.5);
    s.h += Math.min(0.12, (now - last) / 1000) * (quiet ? 3 : 0.38);
    last = now;
    if (s.h >= 24) { s.h = 24; s.play = false; }
    draw();
    requestAnimationFrame(tick);
  };
  const fit = () => { const [w, h] = [canvas.clientWidth, canvas.clientHeight]; if (!w || !h) return; gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); draw(); };
  new ResizeObserver(fit).observe(canvas);
  let drag = null;
  canvas.addEventListener("pointerdown", (e) => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => { if (drag === null) return; s.turn = Math.max(-0.5, Math.min(0.5, s.turn - (e.clientX - drag) / 400)); drag = e.clientX; if (!s.play && !wait) { wait = true; requestAnimationFrame(() => { wait = false; draw(); }); } });
  canvas.addEventListener("pointerup", () => { drag = null; });
  fit();
  return {
    set(x) { Object.assign(s, x); draw(); },
    play() { if (s.h >= 24) s.h = 4.5; if (!s.play) { s.play = true; last = performance.now(); requestAnimationFrame(tick); } draw(); },
    pause() { s.play = false; draw(); },
  };
}
