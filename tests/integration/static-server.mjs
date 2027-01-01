// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// Serves one built site with the same headers Vercel sends (tools/vercel_config.mjs), so the
// tests check the Content-Security-Policy and CORS rules of the real deployment. It logs every
// request, so the tests can check that no key ever reaches a site.
import { readFile, stat } from "node:fs/promises";
import http from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { headersFor } from "../../tools/vercel_config.mjs";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".woff2": "font/woff2", ".hocon": "text/plain; charset=utf-8", ".txt": "text/plain; charset=utf-8" };

/**
 * :param folder: The built site.
 * :param config: Its vercel.json object.
 * :param skip: Top folders not to serve (the city build holds the other two sites).
 * :return: {url, log, close}
 */
export async function serveSite(folder, config, { port = 0, skip = [] } = {}) {
  const log = [];
  const server = http.createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    log.push({ method: req.method, path, url: req.url, headers: { ...req.headers } });
    let file = normalize(join(folder, path));
    const top = path.split("/")[1];
    if (!file.startsWith(normalize(folder)) || skip.includes(top) || path.split("/").some((p) => p.startsWith(".") && p !== ".well-known")) {
      res.writeHead(404); res.end("Not found"); return;
    }
    try {
      if ((await stat(file)).isDirectory()) file = join(file, "index.html");
      const body = await readFile(file);
      res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", ...headersFor(config, path) });
      res.end(req.method === "HEAD" ? undefined : body);
    } catch {
      res.writeHead(404); res.end("Not found");
    }
  });
  await new Promise((ok) => server.listen(port, "127.0.0.1", ok));
  return { url: `http://127.0.0.1:${server.address().port}`, log, close: () => new Promise((ok) => { server.closeAllConnections?.(); server.close(ok); }) };
}
export { sep };
