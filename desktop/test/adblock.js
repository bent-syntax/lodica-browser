// Ad blocking in main/net.js: hidden referrers, WebSockets, pop-ups and list downloads that fail. Electron and the network are faked.
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), Module = require("module");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lodica-adblock-"));
const hooks = {}, noop = () => {};
const electron = { app: { getPath: () => dir, on: noop }, ipcMain: { handle: noop, on: noop }, webFrameMain: {} };
const prefs = {
  p: { adBlockMode: "browser", adBlockLevel: "standard", perfMode: "medium" }, events: { on: noop },
  isTrusted: (h) => h === "trusted.test", isCompat: () => false, isLite: () => false,
};
const stubs = { electron, "./prefs": prefs, "./relay": { available: false }, "./vpn": { proxyRules: () => null } };
const load = Module._load;
Module._load = function (id, ...a) { return stubs[id] || load.call(this, id, ...a); };
const asked = [];
global.fetch = async (u) => {
  asked.push(u);
  if (/filters-20(2[5-9]|[3-9]\d)\.txt$/.test(u)) return new Response("Not found", { status: 404 });
  if (u.endsWith("resources.json")) return new Response(JSON.stringify({ scriptlets: [], redirects: [] }));
  return new Response(u.endsWith("easylist.txt") ? "||ads.test^$third-party\n" : "");
};
const net = require("../main/net.js");
const on = (k) => (_filter, fn) => { hooks[k] = fn; };
const ses = {
  webRequest: { onBeforeRequest: on("req"), onHeadersReceived: noop, onBeforeSendHeaders: noop, onCompleted: noop },
  setProxy: async () => {}, registerPreloadScript: noop, unregisterPreloadScript: noop,
};
const tabs = { byContents: () => null, current: () => null, refresh: noop };
const ask = (d) => new Promise((res) => hooks.req({ id: 1, method: "GET", referrer: "", resourceType: "script", ...d }, res));
(async () => {
  net.init({ sessions: [ses], tabs, meter: { blocked: noop, used: noop } });
  for (let i = 0; i < 100 && !net.loaded; i++) await new Promise((r) => setTimeout(r, 50));
  assert.ok(net.loaded, "a missing year file must not stop the blocker");
  assert.ok(asked.some((u) => u.endsWith("filters-2025.txt")), "asks for the newer uBlock lists");
  assert.ok((await ask({ url: "https://ads.test/a.js", initiatorOrigin: "https://news.test" })).cancel, "hidden referrer");
  assert.ok((await ask({ url: "wss://ads.test/s", initiatorOrigin: "https://news.test", resourceType: "webSocket" })).cancel, "WebSocket");
  assert.ok(!(await ask({ url: "https://ads.test/a.js", initiatorOrigin: "https://ads.test" })).cancel, "a site's own files");
  assert.ok(!(await ask({ url: "https://ads.test/a.js", initiatorOrigin: "https://trusted.test" })).cancel, "trusted site");
  assert.ok(!(await ask({ url: "https://ads.test/a.png", initiatorOrigin: "lodica://search", resourceType: "image" })).cancel, "own pages");
  assert.ok(net.popupBlocked("https://ads.test/win", "https://news.test/"), "pop-up ad");
  assert.ok(!net.popupBlocked("https://shop.test/", "https://news.test/"), "normal new tab");
  assert.ok(!net.popupBlocked("https://ads.test/win", "https://trusted.test/"), "pop-up from a trusted site");
  fs.rmSync(dir, { recursive: true, force: true });
  console.log("adblock ok");
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
