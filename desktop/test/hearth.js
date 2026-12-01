// Hearth stays user-configured: address and key come from secrets, requests go only to that address, and no key leaks in status.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const Module = require("module");

const src = fs.readFileSync(path.join(__dirname, "..", "main", "ai.js"), "utf8");
assert.ok(!/hearthAddr\s*=\s*["']https?:/.test(src), "no bundled Hearth address");
assert.ok(!/hearthKey\s*=\s*["'][^"']+["']/.test(src), "no bundled Hearth key");

const secrets = Object.create(null);
const store = {
  loadSecret: (k, d) => (k in secrets ? secrets[k] : d),
  saveSecret: (k, v) => { if (v == null) delete secrets[k]; else secrets[k] = v; },
  load: (_k, d) => d,
  save: () => {},
};
const prev = Module._load;
Module._load = function (r, ...a) {
  if (r === "./store") return store;
  if (r === "./memory") return { get: () => ({}), set: () => {} };
  if (r === "./prefs") return { p: {}, set: () => {} };
  return prev.call(this, r, ...a);
};
delete require.cache[require.resolve("../main/ai")];
const ai = require("../main/ai");
Module._load = prev;

if (!global.AbortSignal) global.AbortSignal = class AbortSignal {};
if (!global.AbortSignal.timeout) global.AbortSignal.timeout = () => undefined;

const calls = [];
global.fetch = async (url, opts = {}) => {
  calls.push({ url, opts });
  if (url.endsWith("/v1/models")) return { ok: true, status: 200, json: async () => ({ data: [{ id: "auto" }] }) };
  if (url.endsWith("/v1/messages")) return { ok: true, status: 200, json: async () => ({ content: [{ type: "text", text: "from hearth" }] }) };
  return { ok: false, status: 404, json: async () => ({}) };
};

(async () => {
  assert.strictEqual((await ai.setHearth("not an address", "secret-key")).ok, false, "bad address is rejected");
  assert.strictEqual(calls.length, 0, "bad address makes no request");

  const saved = await ai.setHearth("https://hearth.example.test/base/", "secret-key");
  assert.ok(saved.ok, JSON.stringify(saved));
  const models = calls.find(c => c.url.endsWith("/v1/models"));
  assert.strictEqual(models.url, "https://hearth.example.test/base/v1/models", "setup checks the chosen address");
  assert.strictEqual(models.opts.headers["x-api-key"], "secret-key", "setup sends the chosen key");
  assert.strictEqual(ai.status().status, "hearth", "Hearth becomes the active provider");
  assert.ok(!JSON.stringify(ai.status()).includes("secret-key"), "status never exposes the key");

  const reply = await ai.viaHearth([{ role: "user", content: "hi" }], "sys");
  assert.strictEqual(reply.text, "from hearth", "the mock server's answer is used");
  const messages = calls.find(c => c.url.endsWith("/v1/messages"));
  assert.strictEqual(messages.opts.headers["x-api-key"], "secret-key", "chat sends the stored key to the chosen address");
  const body = JSON.parse(messages.opts.body);
  assert.strictEqual(body.model, "auto", "Hearth chooses its own model");
  assert.strictEqual(body.system, "sys", "system prompt is forwarded");
  assert.deepStrictEqual(body.messages, [{ role: "user", content: "hi" }], "turns are forwarded");

  assert.ok((await ai.setHearth("", "")).ok, "empty address and key clear Hearth");
  assert.strictEqual(ai.status().status, "off", "clearing removes the provider");
  assert.strictEqual(ai.status().hearth.address, "", "clearing removes the address");
  assert.ok(!Object.values(secrets).includes("secret-key"), "clearing removes the stored key");
  console.log("hearth ok");
})().catch(e => { console.error(e); process.exit(1); });
