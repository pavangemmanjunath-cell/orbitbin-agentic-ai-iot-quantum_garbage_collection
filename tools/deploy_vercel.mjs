// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// Publishes the three agent sites as three separate Vercel projects, so each has its own
// address and the agents call each other across sites, with the visitor's consent.
//
//   node tools/deploy_vercel.mjs                 build, secret scan, and show what would go out
//   node tools/deploy_vercel.mjs --deploy        the same, then publish to production
//   node tools/deploy_vercel.mjs --deploy --key-file C:\private\claude.env
//        also refuses to publish if that exact key appears in any published file
//
// Addresses and project names are in deploy.vercel.json. No key or token is ever written
// to the published folders: the Vercel CLI keeps its own login, and visitors bring their
// own AI key in the browser.
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SITES, vercelConfig } from "./vercel_config.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : null; };
const cfg = JSON.parse(readFileSync(join(root, "deploy.vercel.json"), "utf8"));
const work = join(root, ".deploy");
const built = join(work, "dist");

// 1. Build for the three public addresses.
execFileSync(process.execPath, [join(root, "tools/build.mjs"), "--city", cfg.city.url, "--energy", cfg.energy.url, "--hauler", cfg.hauler.url, "--out", built], { stdio: "inherit" });

// 2. One folder for each site. Each keeps its .vercel link folder between runs.
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
for (const site of SITES) {
  const to = join(work, site);
  mkdirSync(to, { recursive: true });
  for (const f of readdirSync(to)) if (f !== ".vercel") rmSync(join(to, f), { recursive: true, force: true });
  const from = site === "city" ? built : join(built, site);
  cpSync(from, to, { recursive: true, filter: (p) => !(site === "city" && /[\\/]dist[\\/](energy|hauler)([\\/]|$)/.test(p)) });
  rmSync(join(to, "_headers"), { force: true });
  writeFileSync(join(to, ".vercelignore"), ".env*\n.vercel\n*.pem\n*.key\n_headers\n");
  writeFileSync(join(to, "vercel.json"), JSON.stringify(vercelConfig(site, { city: cfg.city.url, energy: cfg.energy.url, hauler: cfg.hauler.url }), null, 2));
}

// 3. Secret scan: nothing that looks like a key, no env files, and never the test key itself.
const PATTERNS = [/sk-ant-[A-Za-z0-9_-]{10,}/, /sk-or-v1-[A-Za-z0-9]{10,}/, /sk-proj-[A-Za-z0-9_-]{10,}/, /\botk_v1_[A-Za-z0-9_]{10,}/, /AKIA[0-9A-Z]{16}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\bghp_[A-Za-z0-9]{30,}/, /\bxox[bap]-[A-Za-z0-9-]{10,}/];
let exact = "";
if (arg("key-file")) {
  const text = readFileSync(resolve(arg("key-file")), "utf8");
  exact = (text.match(/^\s*[A-Z_]*KEY\s*=\s*(.+)$/m)?.[1] || text.split(/\r?\n/).find((l) => l.trim()) || "").trim();
}
const hits = [];
for (const site of SITES) {
  for (const f of walk(join(work, site))) {
    if (f.includes(`${join(work, site, ".vercel")}`)) continue;
    const name = relative(work, f);
    if (/(^|[\\/])\.env/.test(name)) hits.push(`${name}: an env file`);
    if (statSync(f).size > 5_000_000) continue;
    const text = readFileSync(f, "latin1");
    for (const p of PATTERNS) if (p.test(text)) hits.push(`${name}: looks like a secret (${p.source.slice(0, 12)}…)`);
    if (exact && exact.length > 10 && text.includes(exact)) hits.push(`${name}: contains the test key`);
  }
}
if (hits.length) {
  console.error(`\nSECRET SCAN FAILED. Nothing was published.\n  ${hits.join("\n  ")}`);
  process.exit(1);
}
console.log(`\nSecret scan: clean (${SITES.map((s) => walk(join(work, s)).length).reduce((a, b) => a + b)} files${exact ? ", including the exact test key" : ""}).`);

// 4. Publish.
if (!process.argv.includes("--deploy")) {
  console.log(`Ready in ${work}. Run again with --deploy to publish.`);
  process.exit(0);
}
const vercel = (args, cwd) => {
  const r = process.platform === "win32" ? spawnSync("cmd.exe", ["/d", "/s", "/c", "vercel", ...args], { cwd, encoding: "utf8" }) : spawnSync("vercel", args, { cwd, encoding: "utf8" });
  if (r.status !== 0) { console.error(r.stdout, r.stderr); process.exit(1); }
  return `${r.stdout}\n${r.stderr}`;
};
for (const site of SITES) {
  const dir = join(work, site);
  if (!existsSync(join(dir, ".vercel", "project.json"))) vercel(["link", "--yes", "--project", cfg[site].project, "--scope", cfg.scope], dir);
  const out = vercel(["deploy", "--prod", "--yes", "--scope", cfg.scope], dir);
  const url = out.match(/https:\/\/[^\s]+\.vercel\.app/g)?.pop();
  console.log(`${site.padEnd(7)} ${cfg[site].url}   (deployment ${url || "done"})`);
}
