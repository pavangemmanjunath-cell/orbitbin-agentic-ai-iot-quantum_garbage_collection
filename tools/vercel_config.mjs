// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// The HTTP headers of each published site, as a vercel.json. tools/deploy_vercel.mjs writes
// them, and tests/integration/ serves the built sites with the same headers.
export const SITES = ["city", "energy", "hauler"];

/**
 * :param site: "city", "energy" or "hauler".
 * :param urls: {city, energy, hauler}: the address of each site.
 * :return: The vercel.json object for that site.
 */
export function vercelConfig(site, urls) {
  const partners = SITES.filter((s) => s !== site).map((s) => new URL(urls[s]).origin);
  const frames = ["'self'", ...new Set(partners), "https://bezen-reader.netlify.app"].join(" ");
  const csp = (ancestors) => [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://tile.openstreetmap.org",
    // Visitors choose their own AI provider, so the chat may call any https address.
    // http is allowed only to the visitor's own computer, for a local model.
    "connect-src 'self' https: http://localhost:* http://127.0.0.1:*",
    "font-src 'self'", "worker-src 'self' blob:", "manifest-src 'self'", "media-src 'self' blob:",
    `frame-src ${frames}`, "object-src 'none'", "base-uri 'self'", "form-action 'self'", ancestors,
  ].filter(Boolean).join("; ");
  const common = [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=(), payment=(), usb=(), interest-cohort=()" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  ];
  const cors = [{ key: "Access-Control-Allow-Origin", value: "*" }];
  return {
    $schema: "https://openapi.vercel.sh/vercel.json",
    cleanUrls: false,
    headers: [
      // Pages: strict policy, and no other site may frame them.
      { source: "/((?!bridge/).*)", headers: [...common, { key: "Content-Security-Policy", value: csp("frame-ancestors 'none'") }] },
      // The bridge is loaded by partner sites in a hidden frame, so it may be framed.
      { source: "/bridge/(.*)", headers: [...common, { key: "Content-Security-Policy", value: csp("") }] },
      { source: "/agent-manifest.json", headers: cors },
      { source: "/(.*)\\.network\\.json", headers: cors },
      { source: "/links.json", headers: cors },
      { source: "/agent-mcp.json", headers: cors },
      { source: "/.well-known/(.*)", headers: cors },
      { source: "/bridge/agent-manifest.json", headers: cors },
      { source: "/runtime/sandbox-worker.js", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'" }] },
      { source: "/(keyvault|keycrypto)\\.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ],
  };
}

/**
 * The headers Vercel sends for one path, from a vercel.json's header rules. Later rules
 * override earlier ones with the same name, as on Vercel. Supports the source patterns
 * used above.
 */
export function headersFor(config, path) {
  const out = {};
  for (const rule of config.headers) {
    const pattern = new RegExp(`^${rule.source}$`);
    if (pattern.test(path)) for (const h of rule.headers) out[h.key.toLowerCase()] = h.value;
  }
  return out;
}
