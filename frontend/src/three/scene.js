// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// The morning in 3D. The models were made with the author's Blender script (kept outside the public repository). Units are metres.
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const CHAPTERS = [
  { at: 0, name: "05:00 Gate", text: "Arjun leaves for work at five. No truck has come yet, so he puts his bags at the gate and books the free 06:00 round." },
  { at: 7, name: "06:00 Truck", text: "The truck reaches the point he set on the map. Nobody is at home, and nobody has to be." },
  { at: 14, name: "Picture check", text: "The robot looks at the bags. There are two blue bags. Arjun booked one." },
  { at: 21, name: "A person decides", text: "The machine stops and asks. The mobile tower is down, so the alert goes by satellite to Meena's phone. She taps Load it." },
  { at: 30, name: "Loading", text: "Each colour goes into its own closed compartment. Arjun gets a message about the extra bag." },
  { at: 43, name: "Yard watch", text: "A drone measures the old waste hill every day. It finds a hot spot and the control room sends a crew with soil." },
  { at: 52, name: "Energy", text: "Paper and bottles are recycled. Only dry waste that cannot be recycled is burned for power, behind filters." },
];
export const LENGTH = 61;
const ease = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
const part = (t, a, b) => ease((t - a) / (b - a));
const v3 = (x, y, z) => new T.Vector3(x, y, z);

export async function startScene(canvas, onTime) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true });
  gl.setPixelRatio(Math.min(devicePixelRatio, 2));
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(40, 2, 0.1, 400);
  const hemi = new T.HemisphereLight("#b9c4ff", "#8a6a78", 1.3);
  const sun = new T.DirectionalLight("#ffd0b0", 1.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, far: 80 });
  sun.shadow.bias = -0.0006;
  scene.add(hemi, sun, sun.target);

  const loader = new GLTFLoader();
  const names = ["truck", "robot", "drone", "satellite", "tower", "house", "tree", "bag", "person", "commuter", "yard", "plant"];
  const lib = Object.fromEntries(await Promise.all(names.map(async (n) => [n, pack((await loader.loadAsync(new URL(`../models/${n}.glb`, import.meta.url).href)).scene)])));
  const put = (name, x, y, z, turn = 0, scale = 1) => { const o = lib[name].clone(); o.position.set(x, y, z); o.rotation.y = turn; o.scale.multiplyScalar(scale); scene.add(o); return o; };
  const slab = (w, h, d, x, y, z, color) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color, roughness: 0.95 })); m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m; };

  // Street
  slab(90, 0.1, 6, 0, -0.05, 6.2, "#5d6178"); slab(90, 0.16, 1.7, 0, 0.02, 2.45, "#bab7c2"); slab(90, 0.1, 9, 0, 0, -2.8, "#a79fa4"); slab(90, 0.14, 40, 0, 0, 29.2, "#a79fa4");
  for (let i = -14; i < 15; i++) slab(1.2, 0.01, 0.1, i * 3, 0.006, 6.2, "#dcdde6");
  const walls = ["#c9a0a8", "#9fb0cf", "#d8b28c", "#b3a4cc", "#c7bfa6", "#d39a8a", "#9cb5b8"];
  for (let i = -7; i <= 7; i++) {
    const h = put("house", i * 4.7, 0, 0);
    h.traverse((m) => { if (m.isMesh && m.material.name.includes("d9a58c")) { m.material = m.material.clone(); m.material.color.set(walls[(i + 7) % 7]); } });
  }
  for (const x of [-21, -11.7, 7.05, 16.4]) put("tree", x, 0.05, 2.5, x, 0.85);
  put("tower", 11, 0, -9, 0, 1.4);
  const arjun = put("commuter", 1, 0.1, 2.9);
  const meena = put("person", -4.7, 0.1, 3.1, -0.2);
  const truck = put("truck", -40, 0, 5);
  const robot = put("robot", 0, 0, 0);
  const sat = put("satellite", -2.5, 9.3, 0.5, 0.8, 0.62);
  sat.rotation.z = 0.5;
  const colours = ["#1f9d55", "#2563eb", "#2563eb"];
  const home = [v3(-0.15, 0.1, 2.35), v3(-0.85, 0.1, 2.3), v3(-1.5, 0.1, 2.4)];
  const bagsAt = home.map((p, i) => { const b = put("bag", p.x, p.y, p.z, i * 2); b.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.color.set(colours[i]); } }); return b; });
  const wheels = all(truck, /^wheel_/);
  const lids = all(truck, /^lid_/);
  const rwheels = all(robot, /^rw_/);
  const arm = ["arm_1", "arm_2", "arm_3"].map((n) => robot.getObjectByName(n));
  const rest = arm.map((a) => a.rotation.z);

  // Scan cone, links and the tick above Meena
  const glow = (color, opacity) => new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: T.DoubleSide });
  const cone = new T.Mesh(new T.ConeGeometry(1.1, 2.2, 32, 1, true), glow("#9fe3ff", 0.3));
  scene.add(cone);
  const beam = () => { const m = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 1, 8), glow("#ffffff", 0.75)); const ball = new T.Mesh(new T.SphereGeometry(0.13, 16, 12), new T.MeshBasicMaterial({ color: "#ffffff" })); scene.add(m, ball); return (a, b, show, t) => { m.visible = ball.visible = show; if (!show) return; m.position.copy(a).lerp(b, 0.5); m.scale.y = a.distanceTo(b); m.quaternion.setFromUnitVectors(v3(0, 1, 0), b.clone().sub(a).normalize()); ball.position.copy(a).lerp(b, (t * 0.9) % 1); }; };
  const beams = [beam(), beam(), beam()];
  const cross = new T.Group();
  for (const a of [0.785, -0.785]) { const m = new T.Mesh(new T.BoxGeometry(1.7, 0.28, 0.1), new T.MeshBasicMaterial({ color: "#dc2626" })); m.rotation.z = a; cross.add(m); }
  cross.position.set(11, 13, -7.4); cross.scale.setScalar(1.3);
  scene.add(cross);

  // Yard and plant, far from the street
  const Y = 300;
  const P = 600;
  slab(260, 0.1, 260, Y, -0.06, 0, "#a79c8e"); slab(260, 0.1, 260, P, -0.06, 0, "#b3b6a6");
  put("yard", Y, 0, 0);
  const hot = new T.Mesh(new T.SphereGeometry(1, 24, 16), glow("#ff5a2a", 0.5));
  hot.position.set(Y + 2, 3.5, 7); hot.scale.setScalar(1.5);
  scene.add(hot);
  const flyer = put("drone", Y, 9, 4, 0, 1.6);
  const scan = new T.Mesh(new T.ConeGeometry(1.5, 4, 32, 1, true), glow("#9fe3ff", 0.28));
  scene.add(scan);
  put("plant", P, 0, 0);
  for (const [x, z] of [[-10, -6], [-14, -3], [18, -6]]) put("tree", P + x, 0, z, x, 1.5);
  const supply = put("truck", P - 30, 0, 7);
  const power = [0, 1, 2, 3].map(() => { const m = new T.Mesh(new T.SphereGeometry(0.16, 12, 8), new T.MeshBasicMaterial({ color: "#ffe08a" })); scene.add(m); return m; });
  const rotors = all(flyer, /^rotor_/);

  const SKY = [["#5a68b4", "#f0b6a4"], ["#8fa9e0", "#f6dcc4"], ["#7fa3e6", "#dfe8f6"]].map((c) => c.map((x) => new T.Color(x)));
  const sky = new T.Mesh(new T.SphereGeometry(190, 24, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { a: { value: new T.Color() }, b: { value: new T.Color() } }, vertexShader: "varying float h; void main(){ h=normalize(position).y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "uniform vec3 a,b; varying float h; void main(){ gl_FragColor=vec4(mix(b,a,smoothstep(0.,.5,h)),1.);\n#include <colorspace_fragment>\n}" }));
  scene.add(sky);

  // Camera: one slow move for each chapter. [from, to, look from, look to]
  const SHOTS = [
    [v3(-4.4, 1.5, 7.6), v3(-3.2, 1.6, 7), v3(0.4, 1.2, 2), v3(2.5, 1.2, 2)],
    [v3(-7, 2.3, 11.5), v3(-5.5, 2.5, 11), v3(-1, 1.6, 3), v3(0.6, 1.3, 3)],
    [v3(-3, 1.7, 7.2), v3(-2.6, 1.3, 5.9), v3(-0.5, 0.5, 2.4), v3(-0.6, 0.45, 2.4)],
    [v3(-9.5, 1.7, 15.5), v3(-9, 1.6, 14), v3(-0.6, 4.3, 0), v3(-1.2, 4.1, 0)],
    [v3(-5.2, 2.7, 9.8), v3(-4.2, 3, 9.6), v3(0, 1, 3), v3(0.8, 1, 3.4)],
    [v3(Y - 15, 5, 20), v3(Y - 9, 6.5, 19), v3(Y, 4, 0), v3(Y + 1, 4, 0)],
    [v3(P - 13, 3.4, 20), v3(P - 9, 4, 19), v3(P, 4.6, 0), v3(P + 1.5, 4.8, 0)],
  ];
  const STOP = 2.6;
  const eye = v3(0, 0, 0);

  function pose(t) {
    const c = CHAPTERS.findLastIndex((x) => t >= x.at);
    const end = CHAPTERS[c + 1]?.at ?? LENGTH;
    const k = ease((t - CHAPTERS[c].at) / (end - CHAPTERS[c].at));
    const s = SHOTS[c];
    eye.copy(s[2]).lerp(s[3], k);
    cam.position.copy(s[0]).lerp(s[1], k);
    if (cam.aspect < 1) cam.position.sub(eye).multiplyScalar(1.28).add(eye);
    cam.lookAt(eye);
    sky.position.copy(cam.position);
    const day = c >= 5 ? 2 : Math.min(1, t / 20);
    sky.material.uniforms.a.value.copy(SKY[Math.floor(day)][0]).lerp(SKY[Math.min(2, Math.floor(day) + 1)][0], day % 1);
    sky.material.uniforms.b.value.copy(SKY[Math.floor(day)][1]).lerp(SKY[Math.min(2, Math.floor(day) + 1)][1], day % 1);
    hemi.intensity = 1.5 + day * 0.5; sun.intensity = 1.3 + day * 0.8;
    const cx = c < 5 ? 0 : c === 5 ? Y : P;
    sun.target.position.set(cx, 0, 2); sun.position.set(cx - 12, 17, 18);

    arjun.position.x = 0.9 + Math.max(0, t - 0.8) * 1.25;
    arjun.position.y = 0.1 + Math.abs(Math.sin(t * 5)) * 0.03;
    arjun.visible = t < 12;
    const leave = part(t, 41, 46) * 40;
    truck.position.x = -38 + part(t, 7, 12.5) * (38 + STOP) + leave;
    for (const w of wheels) w.rotation.z = -truck.position.x / 0.4;

    // Robot: out of the truck, looks, waits, then carries three bags one after another.
    robot.visible = t >= 12.5 && t < 42.5;
    const dock = v3(-1.2, 0, 4.6);
    const look = v3(0.4, 0.1, 3.4);
    robot.position.copy(dock).lerp(look, part(t, 12.5, 15));
    let turn = Math.PI * 0.82;
    let reach = 0;
    bagsAt.forEach((b, i) => { b.visible = true; b.position.copy(home[i]); b.scale.setScalar(1); });
    for (const l of lids) l.rotation.x = 0;
    for (let i = 0; i < 3; i++) {
      const a = 30 + i * 3.8;
      if (t < a) continue;
      const near = v3(home[i].x + 0.75, 0.1, home[i].z + 0.55);
      const side = v3([0.9, 0, -0.1][i] + STOP * 0.7, 0, 3.55);
      const from = i ? v3([0, 0.9, 0][i] + STOP * 0.7, 0, 3.55) : look;
      robot.position.copy(from).lerp(near, part(t, a, a + 1.1)).lerp(side, part(t, a + 1.8, a + 2.9));
      turn = Math.PI * 0.82 - part(t, a + 1.8, a + 2.6) * 3.6 + part(t, a + 3.4, a + 3.8) * 3.6;
      reach = part(t, a + 0.9, a + 1.5) * (1 - part(t, a + 1.6, a + 2.1)) + part(t, a + 2.7, a + 3.1);
      const bin = v3(STOP + [0.47, -0.72, -0.72][i], 1.5, 5);
      const held = robot.position.clone().add(v3(Math.cos(turn) * 0.62, 0.42, -Math.sin(turn) * 0.62));
      const b = bagsAt[i];
      b.position.copy(home[i]).lerp(held, part(t, a + 1.35, a + 1.9));
      const drop = part(t, a + 2.9, a + 3.6);
      b.position.lerp(bin, drop); b.position.y += Math.sin(drop * Math.PI) * 1.2;
      if (drop >= 1) b.visible = false;
      lids[i ? 1 : 0].rotation.x = Math.max(lids[i ? 1 : 0].rotation.x, -1.15 * part(t, a + 2, a + 2.7) * (1 - part(t, a + 3.5, a + 3.8)));
    }
    if (t > 41.4) robot.position.lerp(dock, part(t, 41.4, 42.4));
    robot.rotation.y = turn;
    for (const w of rwheels) w.rotation.z = -(robot.position.x + robot.position.z) / 0.13;
    arm[0].rotation.z = rest[0] - reach * 1.1; arm[1].rotation.z = rest[1] + reach * 0.15; arm[2].rotation.z = rest[2] + reach * 0.4;

    const looking = t > 15 && t < 21;
    cone.visible = looking;
    if (looking) { const aim = v3(-0.8 + Math.sin(t * 2) * 0.5, 0.15, 2.35); const top = robot.position.clone().add(v3(-0.25, 0.95, -0.1)); cone.position.copy(top).lerp(aim, 0.5); cone.scale.y = top.distanceTo(aim) / 2.2; cone.quaternion.setFromUnitVectors(v3(0, 1, 0), top.clone().sub(aim).normalize()); }
    const talk = t > 21.5 && t < 30;
    const roof = v3(truck.position.x + 1.65, 2.1, 5);
    beams[0](robot.position.clone().setY(1.0), roof, talk, t);
    beams[1](roof, sat.position, talk && t > 22.5, t);
    beams[2](sat.position, v3(-4.35, 1.35, 3.0), talk && t > 23.5, t);
    cross.visible = t > 14 && t < 43;
    sat.position.x = -2.5 + Math.sin(t * 0.12) * 0.8;

    const fly = (t - 43) * 0.75;
    flyer.position.set(Y + Math.sin(fly) * 5.5, 9.4 + Math.sin(t * 2) * 0.12, 3.5 + Math.cos(fly) * 3.5);
    flyer.rotation.y = -fly;
    for (const r of rotors) r.rotation.y = t * 40;
    scan.position.copy(flyer.position).add(v3(0, -2.6, 0));
    hot.material.opacity = 0.35 + 0.25 * Math.sin(t * 4);
    supply.position.x = P - 30 + part(t, 51, 56.5) * 26;
    power.forEach((m, i) => { const q = ((t * 0.5 + i / 4) % 1); m.position.set(P + 4.9 + q * 8.1, 6 - Math.sin(q * 3.14) * 0.15 - q * 0.4, -0.9 - q * 2.1); });
  }

  let t = 0;
  let play = false;
  let before = 0;
  let seen = true;
  function fit() { const w = canvas.clientWidth; const h = canvas.clientHeight; gl.setSize(w, h, false); cam.aspect = w / h; cam.fov = cam.aspect < 1 ? 50 : 38; cam.updateProjectionMatrix(); draw(); }
  function draw() { pose(t); gl.render(scene, cam); onTime(t, play); }
  // Keep the page quick: first drop shadows and sharpness, then stop, when frames take too long.
  let slow = 0;
  let eased = false;
  function loop(now) {
    if (!play || !seen) return;
    slow = now - before > 90 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 6) {
      slow = 0;
      if (eased) { play = false; draw(); return; }
      eased = true;
      gl.shadowMap.enabled = false; sun.castShadow = false; gl.setPixelRatio(1); fit();
    }
    t += Math.max(0, Math.min(0.1, (now - before) / 1000));
    before = now;
    if (t >= LENGTH) { t = LENGTH - 0.01; play = false; }
    draw();
    if (play) requestAnimationFrame(loop);
  }
  const run = () => { before = performance.now(); requestAnimationFrame(loop); };
  new ResizeObserver(fit).observe(canvas);
  new IntersectionObserver(([e]) => { const was = seen; seen = e.isIntersecting; if (seen && !was && play) run(); }).observe(canvas);
  fit();
  return {
    slowMachine: isSlow(gl),
    play() { if (t >= LENGTH - 0.1) t = 0; if (!play) { play = true; run(); } onTime(t, play); },
    pause() { play = false; draw(); },
    go(x) { t = x; draw(); },
  };
}
export const all = (o, re) => { const out = []; o.traverse((x) => { if (!x.isMesh && re.test(x.name)) out.push(x); }); return out; };

// True when there is no graphics chip, so nothing should play by itself.
export function isSlow(gl) {
  const c = gl.getContext();
  const info = c.getExtension("WEBGL_debug_renderer_info");
  return /swiftshader|llvmpipe|software|basic render/i.test(info ? c.getParameter(info.UNMASKED_RENDERER_WEBGL) : "");
}

// Join the many small Blender parts into one mesh for each material and moving part.
export function pack(model) {
  const moving = /^(wheel_|rotor_|arm_\d|lid_|rw_)/;
  model.updateMatrixWorld(true);
  const groups = new Map();
  const out = new T.Group();
  const made = new Map([[model, out]]);
  const holder = (o) => {
    while (o !== model && !(moving.test(o.name) && !o.isMesh)) o = o.parent;
    if (made.has(o)) return [o, made.get(o)];
    const [po, pg] = holder(o.parent);
    const g = new T.Group();
    g.name = o.name;
    po.matrixWorld.clone().invert().multiply(o.matrixWorld).decompose(g.position, g.quaternion, g.scale);
    pg.add(g);
    made.set(o, g);
    return [o, g];
  };
  model.traverse((m) => {
    if (!m.isMesh) return;
    const [src, g] = holder(m.parent);
    const geo = m.geometry.clone().applyMatrix4(src.matrixWorld.clone().invert().multiply(m.matrixWorld));
    for (const n of Object.keys(geo.attributes)) if (n !== "position" && n !== "normal") geo.deleteAttribute(n);
    const key = g.uuid + m.material.name;
    if (!groups.has(key)) groups.set(key, { g, mat: m.material, list: [] });
    groups.get(key).list.push(geo);
  });
  for (const { g, mat, list } of groups.values()) { const m = new T.Mesh(mergeGeometries(list), mat); m.castShadow = !mat.transparent; m.receiveShadow = true; g.add(m); }
  return out;
}
