// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// The encrypted key store: a key comes back only with the right passphrase on the same site.
import assert from "node:assert/strict";
import test from "node:test";
import { checkPassphrase, open, redact, safeRouter, seal } from "../shared/keycrypto.js";

const setup = { provider: "anthropic", router: "https://api.anthropic.com/v1", model: "claude-haiku-4-5", key: "sk-ant-test-0123456789abcdef" };
const site = "https://orbitbin.example";

test("seal and open give the same setup back", async () => {
  const sealed = await seal(setup, "correct horse battery", site, 1000);
  assert.ok(!JSON.stringify(sealed).includes(setup.key), "the saved text must not contain the key");
  assert.deepEqual(await open(sealed, "correct horse battery", site), setup);
});

test("a wrong passphrase, another site or changed text does not open it", async () => {
  const sealed = await seal(setup, "correct horse battery", site, 1000);
  await assert.rejects(open(sealed, "wrong horse battery", site), /Wrong passphrase/);
  await assert.rejects(open(sealed, "correct horse battery", "https://evil.example"), /Wrong passphrase/);
  const bytes = Uint8Array.from(atob(sealed.data), (c) => c.charCodeAt(0));
  bytes[0] ^= 1;
  await assert.rejects(open({ ...sealed, data: btoa(String.fromCharCode(...bytes)) }, "correct horse battery", site), /Wrong passphrase/);
});

test("each save uses a new salt and iv", async () => {
  const a = await seal(setup, "correct horse battery", site, 1000);
  const b = await seal(setup, "correct horse battery", site, 1000);
  assert.notEqual(a.salt, b.salt);
  assert.notEqual(a.iv, b.iv);
  assert.notEqual(a.data, b.data);
});

test("weak passphrases and unsafe addresses are refused", async () => {
  assert.ok(checkPassphrase("short"));
  assert.ok(checkPassphrase("aaaaaaaaaa"));
  assert.equal(checkPassphrase("tram-lime-9-orbit"), "");
  await assert.rejects(seal(setup, "short", site, 1000));
  assert.equal(safeRouter("http://api.example.com/v1"), "");
  assert.equal(safeRouter("https://user:pw@api.example.com/v1"), "");
  assert.equal(safeRouter("https://api.anthropic.com/v1/"), "https://api.anthropic.com/v1");
  assert.equal(safeRouter("http://127.0.0.1:11434/v1"), "http://127.0.0.1:11434/v1");
});

test("keys are hidden in messages", () => {
  assert.equal(redact(`bad key ${setup.key}`, setup.key), "bad key [your key]");
  assert.equal(redact("got sk-or-abcdef123456 here"), "got [a key] here");
});
