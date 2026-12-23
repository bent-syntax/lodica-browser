// Plain-node checks: login origin, private downloads and damaged prefs. Run: node test/bugfix3.js
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path");
const Module = require("module"), load = Module._load;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bf3-"));
fs.writeFileSync(path.join(tmp, "prefs.json"), JSON.stringify({ search: "constructor", language: "toString", userAgent: "valueOf", lite: null, trusted: "x", bg: [], theme: "dark" }));
const ipc = {}, saved = [], resumed = [];
const ses = name => ({ createInterruptedDownload: () => resumed.push(name), on() {} });
const anything = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => "" : anything), apply: () => anything, construct: () => anything });
const normal = ses("normal"), priv = ses("private");
const electron = { app: { getPath: () => tmp, on() {} }, ipcMain: { on: (n, f) => { ipc[n] = f; }, handle() {} }, session: { defaultSession: normal, fromPartition: () => priv } };
const vault = { find: () => [], save: (...a) => saved.push(a) };
Module._load = function (r, ...a) {
  if (r === "electron") return new Proxy(electron, { get: (t, k) => (k in t ? t[k] : anything) });
  if (r === "./vaultwarden") return { get: () => ({ changed() {} }) };
  return load.call(this, r, ...a);
};

const prefs = require("../main/prefs");
assert.strictEqual(prefs.p.theme, "dark", "good values stay");
assert(prefs.resolve("weather").startsWith("https://www.google.com/search?q=weather"));
assert.strictEqual(prefs.isLite("a.com"), false);
prefs.toggleLite("a.com"); assert.deepStrictEqual(prefs.p.lite, ["a.com"]);
prefs.set("search", "constructor"); assert.strictEqual(prefs.p.search, "");
prefs.set("search", "BRAVE"); assert.strictEqual(prefs.p.search, "BRAVE");
prefs.set("lite", null); prefs.set("toString", 1); assert.deepStrictEqual(prefs.p.lite, ["a.com"]);
prefs.set("customTheme", { a: 1 }); prefs.set("customTheme", null); assert.strictEqual(prefs.p.customTheme, null);

const { RISKY } = require("../main/aiagent");
for (const w of ["Remove filter", "Remove all filters"]) assert(!RISKY.test(w), w);
for (const w of ["Remove account", "Remove", "Send feedback", "Remove filter and pay"]) assert(RISKY.test(w), w);

const dl = require("../main/downloads");
let start; const item = { getSavePath: () => "", setSavePath() {}, getFilename: () => "f.zip", getURL: () => "https://a.example/f.zip", getTotalBytes: () => 9, getReceivedBytes: () => 1, getURLChain: () => ["https://a.example/f.zip"], getMimeType: () => "", getLastModifiedTime: () => "", getETag: () => "", on() {}, once: (_, f) => { item.done = f; } };
dl.init({ sessions: [{ on: (_, f) => { start = f; } }], ui: { push() {}, toast: async () => false } });
for (const s of [priv, normal]) { start({}, item, { session: s }); item.done({}, "interrupted"); }
assert.deepStrictEqual(dl.list().map(d => d.private), [false, true]);
for (const d of dl.list()) dl.resume(d.id);
assert.deepStrictEqual(resumed, ["normal", "private"]);

(async () => {
  const tab = { private: false, host: "evil.example" };
  require("../main/helper").init({ vault, tabs: { byContents: () => tab, info: () => ({}) }, ui: { prompt: async () => true, toast() {}, push() {} } });
  const send = async (url, origin) => { ipc.helper({ sender: {}, senderFrame: { url } }, { type: "creds", origin, user: "u", pass: "p" }); await new Promise(r => setTimeout(r, 20)); };
  await send("https://evil.example/login", "https://bank.example");
  assert.deepStrictEqual(saved, [], "a claimed origin of another site is dropped");
  await send("https://evil.example/login", "https://evil.example");
  assert.deepStrictEqual(saved, [["https://evil.example", "u", "p"]]);
  console.log("bugfix3 ok");
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
