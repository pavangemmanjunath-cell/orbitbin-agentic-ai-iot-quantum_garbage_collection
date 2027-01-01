// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// Builds the three sites into dist/. Usage:
//   npm run build                                     addresses from deploy.json
//   node tools/build.mjs --base https://me.github.io/orbitbin      all three under one address
//   node tools/build.mjs --city URL --energy URL --hauler URL      three separate addresses
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1].replace(/\/+$/, "") : null; };
const saved = existsSync(join(root, "deploy.json")) ? JSON.parse(readFileSync(join(root, "deploy.json"), "utf8")) : {};
const base = arg("base");
const url = base ? { city: base, energy: `${base}/energy`, hauler: `${base}/hauler` } : { city: arg("city") || saved.city, energy: arg("energy") || saved.energy, hauler: arg("hauler") || saved.hauler };
for (const [k, u] of Object.entries(url)) new URL(u || `missing address for ${k}`);

// The React apps. The engine, the store and each site's own files stay separate modules, because
// the assistant's actions must share them with the page.
const { build } = await import(new URL("../frontend/node_modules/esbuild/lib/main.js", import.meta.url)).catch(() => { console.error("Run this once: npm ci --prefix frontend"); process.exit(1); });
const PAGES = { city: ["home", "resident", "crew", "control", "street", "simulations"], energy: ["energy"], hauler: ["hauler"] };
const apart = { name: "apart", setup(b) { b.onResolve({ filter: /^(core|ui|site)\// }, (a) => ({ path: `./${a.path.replace(/^site\//, "")}`, external: true })); } };
const bundle = (site, to) => build({
  entryPoints: Object.fromEntries([...PAGES[site].map((p) => [p, join(root, `frontend/src/pages/${p}.jsx`)]), ...(site === "city" ? [["plan.worker", join(root, "frontend/src/plan.worker.js")]] : [])]),
  outdir: join(to, "js"), bundle: true, splitting: true, format: "esm", jsx: "automatic", minify: true, target: "es2022", legalComments: "linked", chunkNames: "part-[hash]", plugins: [apart], define: { "process.env.NODE_ENV": '"production"' }, logLevel: "warning",
});
execFileSync(process.execPath, [join(root, "tools/export_config.mjs")]);

const out = arg("out") || join(root, "dist");
const NET = { city: "orbitbin", energy: "yards_and_energy", hauler: "greenlane_haul" };
const same = new URL(url.energy).origin === new URL(url.city).origin;
const tool = (u, n) => [...new URL(u).pathname.split("/").filter(Boolean), n].join("_").replace(/[^A-Za-z0-9_-]/g, "_");
const words = { "%ENERGY_TOOL%": tool(url.energy, NET.energy), "%HAULER_TOOL%": tool(url.hauler, NET.hauler), "%CITY%": url.city, "%ENERGY%": url.energy, "%HAULER%": url.hauler, "%ENERGY_ORIGIN%": new URL(url.energy).origin, "%HAULER_ORIGIN%": new URL(url.hauler).origin };
const TEXT = new Set([".js", ".json", ".html", ".hocon", ".webmanifest"]);
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const pwa = (name, short, start) => JSON.stringify({ name, short_name: short, start_url: start, scope: "./", display: "standalone", background_color: "#eceef8", theme_color: "#1c2046", icons: [{ src: "icon-192.png", sizes: "192x192", type: "image/png" }, { src: "icon-512.png", sizes: "512x512", type: "image/png" }, { src: "icon.svg", sizes: "any", type: "image/svg+xml" }] }, null, 2);

rmSync(out, { recursive: true, force: true });
for (const site of ["city", "energy", "hauler"]) {
  const to = site === "city" ? out : join(out, site);
  mkdirSync(to, { recursive: true });
  cpSync(join(root, "sites", site), to, { recursive: true });
  cpSync(join(root, "shared/core"), join(to, "js/core"), { recursive: true });
  cpSync(join(root, "shared/ui"), join(to, "js/ui"), { recursive: true });
  cpSync(join(root, "shared/fonts"), join(to, "fonts"), { recursive: true });
  cpSync(join(root, "shared/site.js"), join(to, "site.js"));
  for (const f of ["keycrypto.js", "keyvault.js"]) cpSync(join(root, "shared", f), join(to, f));
  cpSync(join(root, "shared/icons"), to, { recursive: true });
  cpSync(join(root, "vendor/agentify/runtime"), join(to, "runtime"), { recursive: true });
  await bundle(site, to);
  cpSync(join(root, "frontend/node_modules/leaflet/dist/leaflet.css"), join(to, "js/ui/leaflet.css"));
  for (const f of walk(to)) {
    if (f.includes("/runtime/") || (site === "city" && /\/(energy|hauler)\//.test(f.slice(out.length))) || !TEXT.has(extname(f))) continue;
    const before = readFileSync(f, "utf8");
    let after = before;
    for (const [k, v] of Object.entries(words)) after = after.replaceAll(k, v);
    if (after !== before) writeFileSync(f, after);
  }
  const mf = join(to, "agent-manifest.json");
  const m = JSON.parse(readFileSync(mf, "utf8"));
  m.allowed_peers = [...new Set(m.allowed_peers)];
  writeFileSync(mf, JSON.stringify(m, null, 2));
  execFileSync(process.execPath, [join(root, "vendor/agentify/scripts/build_network.mjs"), `${NET[site]}.hocon`, "--manifest", "agent-manifest.json"], { cwd: to, stdio: "inherit" });
  if (site === "city") for (const [file, name, short, start] of [["resident", "OrbitBin: book a pickup", "OrbitBin", "resident.html"], ["crew", "OrbitBin crew phone", "Crew", "crew.html"], ["control", "OrbitBin control room", "Control", "control.html"], ["street", "OrbitBin street spots", "Street", "street.html"], ["app", "OrbitBin", "OrbitBin", "./"]]) writeFileSync(join(to, `${file}.webmanifest`), pwa(name, short, start));
  else writeFileSync(join(to, "app.webmanifest"), pwa(site === "energy" ? "Yards and energy" : "GreenLane Haul", site === "energy" ? "Energy" : "GreenLane", "./"));
  // Offline: network first, so a new version is never hidden behind an old copy.
  writeFileSync(join(to, "sw.js"), `const C = "orbitbin-1";\nself.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));\nself.addEventListener("fetch", (e) => {\n  const u = new URL(e.request.url);\n  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/")) return;\n  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(C).then((c) => c.put(e.request, copy))); } return r; }).catch(async () => (await caches.match(e.request)) || Response.error()));\n});\n`);
  const open = ["agent-manifest.json", `${NET[site]}.network.json`, "links.json", "agent-mcp.json"].map((f) => `/${f}\n  Access-Control-Allow-Origin: *`);
  writeFileSync(join(to, "_headers"), `${open.join("\n")}\n/runtime/sandbox-worker.js\n  Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'\n`);
}
// Hosts read only the top _headers file, so it also names the files of the two sites below it.
const top = ["energy", "hauler"].map((d) => readFileSync(join(out, d, "_headers"), "utf8").replace(/^\//gm, `/${d}/`)).join("");
writeFileSync(join(out, "_headers"), readFileSync(join(out, "_headers"), "utf8") + top);
writeFileSync(join(out, ".nojekyll"), "");
// The browser extension, pointed at the same address. Load this folder in chrome://extensions.
// The extension's source is optional: the public repository leaves it out.
const ext = `${out}-extension`;
if (existsSync(join(root, "extension"))) {
  rmSync(ext, { recursive: true, force: true });
  cpSync(join(root, "extension"), ext, { recursive: true });
  cpSync(join(root, "shared/icons"), ext, { recursive: true });
  writeFileSync(join(ext, "background.js"), readFileSync(join(ext, "background.js"), "utf8").replaceAll("%CITY%", url.city));
}
console.log(`\nBuilt ${out}\n  city    ${url.city}\n  energy  ${url.energy}\n  hauler  ${url.hauler}${same ? "\n  The sites share one origin, so no consent card is shown between them." : ""}`);
