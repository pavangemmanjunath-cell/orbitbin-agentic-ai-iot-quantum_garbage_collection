// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// Encrypts a visitor's AI key in their own browser. Nothing here talks to a server.
//
// The passphrase is stretched with PBKDF2-SHA-256 (600,000 rounds, a new random salt each
// time) into an AES-GCM 256-bit key that cannot be exported. AES-GCM also proves that the
// saved text was not changed. The site's address is bound in as extra data, so a copy of
// the saved text does not open on another site. The passphrase is never stored.

export const VAULT_VERSION = 1;
export const ROUNDS = 600000;
const enc = new TextEncoder();
const dec = new TextDecoder();

// The providers the panel offers. Each takes an OpenAI-style /chat/completions call from
// the browser. The model is a default the visitor can change.
export const PROVIDERS = {
  anthropic: { label: "Anthropic (Claude)", router: "https://api.anthropic.com/v1", model: "claude-haiku-5-5", models: ["claude-haiku-5-5", "claude-haiku-4-5", "claude-sonnet-4-6"], keyHint: "sk-ant-…" },
  openai: { label: "OpenAI", router: "https://api.openai.com/v1", model: "gpt-4.1-mini", models: ["gpt-4.1-mini", "gpt-4.1"], keyHint: "sk-…" },
  openrouter: { label: "OpenRouter", router: "https://openrouter.ai/api/v1", model: "anthropic/claude-haiku-5.5", models: ["anthropic/claude-haiku-5.5", "openai/gpt-4.1-mini", "google/gemma-4-31b-it:free"], keyHint: "sk-or-…" },
  otari: { label: "Otari (Mozilla.ai)", router: "https://api.otari.ai/api/v1", model: "alibaba/qwen3.8-flash", models: ["alibaba/qwen3.8-flash"], keyHint: "otk_…" },
  custom: { label: "Other (OpenAI-compatible)", router: "", model: "", models: [], keyHint: "your key" },
};

/** Only https, or plain http to this computer, may receive a key. */
export function safeRouter(router) {
  let url;
  try { url = new URL(String(router || "").trim()); } catch { return ""; }
  const local = ["localhost", "127.0.0.1", "[::1]", "::1"].includes(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) return "";
  if (url.username || url.password || url.search || url.hash) return "";
  return url.href.replace(/\/+$/, "");
}

/** Replace the key, and anything that looks like a key, in text that will be shown. */
export function redact(text, key = "") {
  let out = String(text ?? "");
  if (key && key.length >= 6) out = out.split(key).join("[your key]");
  return out.replace(/\b(sk-[A-Za-z0-9_-]{6,}|otk_[A-Za-z0-9_-]{6,}|AIza[A-Za-z0-9_-]{10,})/g, "[a key]");
}

const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const aad = (origin) => enc.encode(`orbitbin-keyvault-v${VAULT_VERSION} ${origin}`);

async function stretch(passphrase, salt, rounds) {
  const base = await crypto.subtle.importKey("raw", enc.encode(String(passphrase).normalize("NFKC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

/** A passphrase must be long enough to be worth the work. */
export function checkPassphrase(passphrase) {
  const p = String(passphrase || "");
  if (p.length < 8) return "Use a passphrase of at least 8 characters.";
  if (/^(.)\1+$/.test(p) || /^(12345678|password|passphrase|qwertyui)/i.test(p)) return "Choose a passphrase that is harder to guess.";
  return "";
}

/**
 * Encrypt a setup ({provider, router, model, key}) with a passphrase.
 * :return: A plain object that is safe to keep in localStorage.
 */
export async function seal(setup, passphrase, origin, rounds = ROUNDS) {
  const problem = checkPassphrase(passphrase);
  if (problem) throw new Error(problem);
  if (!setup?.key) throw new Error("Paste your API key first.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const secret = await stretch(passphrase, salt, rounds);
  const body = enc.encode(JSON.stringify({ provider: setup.provider, router: setup.router, model: setup.model, key: setup.key }));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad(origin) }, secret, body);
  body.fill(0);
  return { v: VAULT_VERSION, kdf: "PBKDF2-SHA-256", rounds, cipher: "AES-GCM-256", salt: b64(salt), iv: b64(iv), data: b64(ct), provider: setup.provider, model: setup.model, savedAt: new Date().toISOString() };
}

/**
 * Decrypt what seal() made.
 * :raises Error: "Wrong passphrase" when the passphrase or the saved text does not fit.
 */
export async function open(sealed, passphrase, origin) {
  if (!sealed || sealed.v !== VAULT_VERSION) throw new Error("There is no saved key, or it was saved by another version.");
  const secret = await stretch(passphrase, unb64(sealed.salt), sealed.rounds || ROUNDS);
  let plain;
  try {
    plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(sealed.iv), additionalData: aad(origin) }, secret, unb64(sealed.data));
  } catch {
    throw new Error("Wrong passphrase.");
  }
  const bytes = new Uint8Array(plain);
  const setup = JSON.parse(dec.decode(bytes));
  bytes.fill(0);
  return setup;
}

/**
 * Send one tiny request to the provider with this key, straight from the browser.
 * The key goes only to the provider's address. Nothing else is sent.
 * :return: {ok, status, message}
 */
export async function testKey({ key, router, model }) {
  const base = safeRouter(router);
  if (!base) return { ok: false, message: "The provider address must start with https://." };
  if (!model) return { ok: false, message: "Enter a model name." };
  const headers = { "content-type": "application/json", authorization: `Bearer ${key}` };
  if (new URL(base).hostname === "api.anthropic.com") headers["anthropic-dangerous-direct-browser-access"] = "true";
  let response;
  try {
    response = await fetch(`${base}/chat/completions`, {
      method: "POST", headers, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store",
      body: JSON.stringify({ model, max_tokens: 8, messages: [{ role: "user", content: "Reply with the single word OK." }] }),
    });
  } catch {
    return { ok: false, message: `Could not reach ${new URL(base).host}. Check the address, or the provider does not accept calls from a browser.` };
  }
  const text = await response.text().catch(() => "");
  if (response.ok) return { ok: true, status: response.status, message: `${new URL(base).host} accepted the key and ${model} answered.` };
  let reason = text;
  try { reason = JSON.parse(text)?.error?.message || text; } catch {}
  return { ok: false, status: response.status, message: redact(`${new URL(base).host} said ${response.status}: ${String(reason).slice(0, 220)}`, key) };
}
