// Network: Ghostery blocking, HTTPS upgrade, lite mode, headers and the VPS proxy.
const fs = require("fs");
const path = require("path");
const { app, ipcMain, webFrameMain } = require("electron");
const { ElectronBlocker, Request, adsLists, adsAndTrackingLists, fullLists } = require("@ghostery/adblocker-electron");
const prefs = require("./prefs");
const relay = require("./relay");

const VERSION = (() => {
  try { return JSON.parse(fs.readFileSync(require.resolve("@ghostery/adblocker-electron/package.json"), "utf8")).version; } catch { return ""; }
})();
const LITE_TYPES = new Set(["image", "media", "font"]);
const DAY = 24 * 3600 * 1000;
// YouTube ad endpoints the shared lists miss. Only checked on youtube hosts.
const YT_HOST = /(^|\.)(youtube\.com|youtube-nocookie\.com)$/;
const YT_AD = /\/(pagead\/|api\/stats\/ads|get_midroll_|ptracking|youtubei\/v1\/player\/ad_break)/;
const IP = /^(\d{1,3}(\.\d{1,3}){3}|\[[0-9a-f:]+\])$/i;

// The library's own list of uBlock filter files stops at 2024. The added lists are optional: a year file that does not exist yet
// is skipped. 8 and 16 are AdGuard Dutch and French.
const UBO = (adsLists.find(u => u.endsWith("/ublock-origin/filters.txt")) || "").replace(/filters\.txt$/, "");
const EXTRA = [8, 16].map(n => "https://filters.adtidy.org/extension/ublock/filters/" + n + ".txt");
if (UBO) for (let y = 2025; y <= new Date().getFullYear(); y++) EXTRA.push(UBO + "filters-" + y + ".txt");
/** An error page must not be read as a filter list, or it would replace the good cached one. */
async function fetchList(u) {
  try {
    const r = await fetch(u);
    if (!r.ok) throw new Error(u + " HTTP " + r.status);
    return r;
  } catch (e) { if (EXTRA.includes(u)) return new Response(""); throw e; }
}

let blocker = null, deps = null, sessions = [];
// While the first block list loads, page resources wait for it (at most LOAD_WAIT) instead of slipping through unblocked.
const LOAD_WAIT = 1500;
let loading = null;

// Ad blocking runs in the browser (the Ghostery lists, strength by Settings) or on the Lodica server, which then refuses ad and tracker
// domains for everything sent through it. Without a linked server it is always the browser. YouTube is handled in the browser either way.
const LEVELS = ["light", "standard", "strict"];
// Performance level "fast" (as on Android) turns the in-browser blocker off; "medium" and "features" keep it.
const fast = () => prefs.p.perfMode === "fast";
const level = () => (LEVELS.includes(prefs.p.adBlockLevel) ? prefs.p.adBlockLevel : "standard");
// Only when the server says it can (a relay from before this feature answers 404 and would refuse the login).
let serverSupport = false;
// With the VPN on, pages do not pass the server, so the browser blocks.
const serverAds = () => prefs.p.adBlockMode === "server" && relay.available && serverSupport && !require("./vpn").proxyRules();
let plainLogin = false; // the proxy was logged in to without "+ads", and Chromium keeps that login
async function checkServer() {
  serverSupport = false;
  if (prefs.p.adBlockMode === "server" && relay.available) {
    try { const [status] = await relay.request("GET", "/api/adblock"); serverSupport = status === 200; } catch { /* offline: the browser blocks */ }
  }
  applyProxy();
  if (plainLogin && serverAds()) {
    plainLogin = false;
    for (const ses of sessions) { try { ses.clearAuthCache?.(); ses.closeAllConnections?.(); } catch { /* closing */ } }
  }
}

// "Light": the lightest blocking. The browser fetches the server's ad and tracker host list once a day and refuses those hosts
// with one hash lookup per request. No filter engine in memory, no cosmetic scripts in pages, and traffic does not go through
// the server. Without a linked server it falls back to the browser's own lists.
const liteAds = () => prefs.p.adBlockMode === "lite" && relay.available;
let hostSet = null, hostsLevel = "";
function hostBlocked(h) {
  for (let x = h; x;) {
    if (hostSet.has(x)) return true;
    const i = x.indexOf(".");
    if (i < 0) return false;
    x = x.slice(i + 1);
  }
  return false;
}
async function loadHosts() {
  if (!liteAds()) return;
  const lv = level(), file = path.join(app.getPath("userData"), "adhosts-" + lv + ".txt");
  const use = (txt) => {
    const set = new Set();
    for (const line of String(txt).split("\n")) { const h = line.trim(); if (h) set.add(h); }
    if (liteAds() && level() === lv && set.size) { hostSet = set; hostsLevel = lv; blocker = null; }
  };
  let fresh = false;
  try { const st = fs.statSync(file); if (hostsLevel !== lv) use(await fs.promises.readFile(file, "utf8")); fresh = Date.now() - st.mtimeMs < DAY; } catch { /* first run */ }
  if (fresh && hostSet) return;
  if (!hostSet && !blocker && !loading) loadBlocker(); // nothing cached: block with the browser's own lists while the server answers
  try {
    const [status, buf] = await relay.requestRaw("GET", "/api/adblock/hosts?level=" + lv, 60000);
    if (status === 200 && buf && buf.length) { await fs.promises.writeFile(file, buf); use(buf.toString("utf8")); }
  } catch { /* offline: keep the cached list */ }
  if (liteAds() && !hostSet && !blocker) loadBlocker(); // no host list yet: the browser's own lists
}
// The Ghostery page script only runs while Ghostery does the blocking.
function cosmetics(on) {
  for (const ses of sessions) {
    try {
      if (on) ses.registerPreloadScript({ type: "frame", id: "ghostery", filePath: require.resolve("@ghostery/adblocker-electron-preload") });
      else ses.unregisterPreloadScript?.("ghostery");
    } catch { /* already in that state */ }
  }
}
let modeNow = "";
function applyMode() {
  const want = liteAds() ? "lite" : "full";
  if (want === modeNow) return;
  modeNow = want;
  if (want === "lite") { cosmetics(false); loadHosts(); }
  else { hostSet = null; hostsLevel = ""; cosmetics(true); loadBlocker(); }
}

const isTailnet = h => /\.ts\.net$/i.test(h) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}$/.test(h);
const hostOf = u => { try { return new URL(u).hostname; } catch { return ""; } };
const isLocal = h => !h || h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || IP.test(h) || !h.includes(".");

// Own domain redirects: [{from, to}], same matching as the Android app.
function ownDns(url) {
  const rules = prefs.p.dnsRules;
  if (!Array.isArray(rules) || !rules.length) return null;
  try {
    const u = new URL(url), h = u.hostname.toLowerCase();
    const r = rules.find(r => {
      const x = String(r && r.from || "").trim().toLowerCase();
      if (!x) return false;
      if (x.startsWith("*.")) return h.endsWith(x.slice(1));
      if (x.startsWith(".")) return h.endsWith(x) || h === x.slice(1);
      return h === x;
    });
    const t = r && String(r.to || "").trim();
    if (!t) return null;
    const rest = u.pathname + u.search + u.hash;
    if (/^https?:\/\//i.test(t)) return rest === "/" ? t : new URL(t).origin + rest;
    const bare = /^[\d.]+(:\d+)?$/.test(t) || t.startsWith("[");
    return (bare ? "http:" : u.protocol) + "//" + t + rest;
  } catch { return null; }
}

function tabOf(details) { try { return deps.tabs.byContents(details.webContents); } catch { return null; } }

/** The blocker must always answer: a request whose callback never fires (or throws) would leave the page loading forever. */
function answered(cb) {
  let done = false;
  const t = setTimeout(() => { if (!done) { done = true; cb({}); } }, 4000);
  return (r) => { if (done) return; done = true; clearTimeout(t); cb(r || {}); };
}

let bumpTimer = 0;
/** The blocked counter is only a badge: at most one toolbar update per 250 ms, and only for the tab on screen. */
function bump(tab) {
  tab.blocked++;
  if (!bumpTimer && tab === deps.tabs.current()) bumpTimer = setTimeout(() => { bumpTimer = 0; deps.tabs.refresh(); }, 250);
}

function onBeforeRequest(details, cb) {
  const tab = tabOf(details);
  const host = hostOf(details.url);
  if (details.resourceType === "mainFrame" && /^https?:/.test(details.url)) {
    const to = ownDns(details.url);
    if (to && to !== details.url) return cb({ redirectURL: to });
  }
  // A Tailscale address (100.64.0.0/10 or *.ts.net) with the VPN saved but off: connect first, then load the page through the tunnel.
  if (details.resourceType === "mainFrame" && isTailnet(host)) {
    const vpn = require("./vpn"), st = vpn.state();
    if (st.status === "off" && st.hasLink && st.available) return vpn.connect().then(() => cb({}), () => cb({}));
  }
  if (details.resourceType === "mainFrame" && prefs.p.httpsOnly && details.url.startsWith("http://") && !isLocal(host)) {
    return cb({ redirectURL: "https://" + details.url.slice(7) });
  }
  if (!/^(https?|wss?):/.test(details.url)) return cb({});
  // A page can hide the referrer, not initiatorOrigin. Only web origins count: lodica:// pages have no site of their own.
  const web = u => (/^https?:/i.test(u || "") ? u : "");
  const from = web(details.initiatorOrigin) || details.referrer || web(tab?.url);
  const page = tab?.host || hostOf(from) || host;
  if (LITE_TYPES.has(details.resourceType) && prefs.isLite(page)) return cb({ cancel: true });
  if (details.resourceType === "mainFrame") return cb({});
  if (!prefs.isTrusted(page) && !prefs.isCompat(page) && YT_HOST.test(host) && YT_AD.test(details.url)) {
    if (tab) bump(tab);
    return cb({ cancel: true });
  }
  if (liteAds() && hostSet) {
    if (prefs.isTrusted(page) || prefs.isCompat(page) || (tab?.noBlock && tab.noBlock === page)) return cb({});
    // A site's own hosts stay reachable when it is itself on the list (you opened it on purpose).
    if (!hostBlocked(host) || hostBlocked(page)) return cb({});
    if (tab) bump(tab);
    if (!tab?.private) deps.meter.blocked(host);
    return cb({ cancel: true });
  }
  if (fast() || serverAds()) return cb({});
  if (prefs.isTrusted(page) || prefs.isCompat(page) || (tab?.noBlock && tab.noBlock === page)) return cb({});
  if (!blocker) return loading ? loading.then(() => onBeforeRequest(details, cb)) : cb({});
  const reply = answered(cb);
  try {
    blocker.onBeforeRequest({ id: details.id, url: details.url, resourceType: details.resourceType, webContentsId: details.webContentsId, referrer: from }, r => {
      if (r && (r.cancel || r.redirectURL)) {
        if (tab) bump(tab);
        if (!tab?.private) deps.meter.blocked(host);
      }
      reply(r);
    });
  } catch { reply({}); }
}

/** A pop-up or new tab whose address the ad lists block. Ghostery does not know $popup-only rules, so this uses the general ones. */
function popupBlocked(url, opener) {
  const h = hostOf(opener);
  if (fast() || !/^https?:/i.test(url) || !/^https?:/i.test(opener) || prefs.isTrusted(h) || prefs.isCompat(h)) return false;
  if (liteAds() && hostSet) return hostBlocked(hostOf(url)) && !hostBlocked(h);
  return !!blocker && blocker.match(Request.fromRawDetails({ url, sourceUrl: opener, type: "subFrame" })).match;
}

/** A page that is really a PDF (no .pdf in the address, e.g. a school portal download link) opens in the bundled viewer, not Chromium's slow one. */
function viewPdf(details) {
  // Only a plain GET that answered 200: a PDF that comes from a form post, a redirect or a one-time link cannot be fetched a second time.
  // An address the viewer could not read is remembered, and then opens in Chromium's own viewer instead (see fetchPdf in main.js).
  if (details.method !== "GET" || details.statusCode !== 200 || (global.lodicaPdfBypass && global.lodicaPdfBypass.has(details.url))) return false;
  const h = details.responseHeaders || {};
  const get = (n) => { const k = Object.keys(h).find((x) => x.toLowerCase() === n); return k ? String(h[k]).toLowerCase() : ""; };
  if (!/^application\/pdf\b/.test(get("content-type")) || /^attachment/.test(get("content-disposition"))) return false;
  (global.lodicaPdfTaken = global.lodicaPdfTaken || new Set()).add(details.url);
  const wc = details.webContents;
  const target = "lodica://pdf/web/viewer.html?file=" + encodeURIComponent("lodica://pdf/f?u=" + encodeURIComponent(details.url));
  setImmediate(() => { if (!wc.isDestroyed()) wc.loadURL(target).catch(() => {}); });
  return true;
}

function onHeadersReceived(details, cb) {
  if (details.resourceType === "mainFrame" && /^https?:/i.test(details.url) && details.webContents && viewPdf(details)) return cb({ cancel: true });
  if (!blocker || fast() || serverAds() || liteAds() || !/^https?:/i.test(details.url)) return cb({});
  const tab = tabOf(details);
  const page = tab?.host || hostOf(details.url);
  if (prefs.isTrusted(page) || prefs.isCompat(page) || (tab?.noBlock && tab.noBlock === page)) return cb({});
  const reply = answered(cb);
  try { blocker.onHeadersReceived(details, reply); } catch { reply({}); }
}

function onBeforeSendHeaders(details, cb) {
  const h = details.requestHeaders;
  h["Accept-Language"] = prefs.acceptLanguage();
  const tab = tabOf(details);
  const ua = prefs.agentFor(tab, details.resourceType === "mainFrame" || !tab ? hostOf(details.url) : tab.host);
  h["User-Agent"] = ua;
  const hints = prefs.clientHints(ua);
  for (const k of Object.keys(h)) if (k.toLowerCase().startsWith("sec-ch-ua")) delete h[k];
  if (hints) for (const k of ["sec-ch-ua", "sec-ch-ua-mobile", "sec-ch-ua-platform", "sec-ch-ua-full-version-list", "sec-ch-ua-platform-version", "sec-ch-ua-model"]) h[k] = hints[k];
  cb({ requestHeaders: h });
}

function onCompleted(details) {
  if (details.fromCache || !deps.meter) return;
  const tab = tabOf(details);
  if (tab?.private) return;
  const len = Number(details.responseHeaders?.["content-length"]?.[0] ?? details.responseHeaders?.["Content-Length"]?.[0]) || 0;
  if (len > 0) deps.meter.used(hostOf(details.url), len);
}

function proxyConfig() {
  // Connected to the VPN: every page goes through the local proxy of the bundled qvpn (local addresses stay direct).
  const vpnRules = require("./vpn").proxyRules();
  if (vpnRules) return { mode: "fixed_servers", proxyRules: vpnRules, proxyBypassRules: "<local>" };
  if ((prefs.p.routeVps || serverAds()) && relay.available) {
    return { mode: "pac_script", pacScript: "data:application/x-ns-proxy-autoconfig;base64," + Buffer.from(relay.pacScript()).toString("base64") };
  }
  return { mode: "system" };
}

function applyProxy() {
  const cfg = proxyConfig();
  for (const ses of sessions) ses.setProxy(cfg).catch(e => console.error("proxy", e.message));
}

function init(d) {
  deps = d;
  sessions = d.sessions;
  for (const ses of sessions) {
    ses.webRequest.onBeforeRequest({ urls: ["<all_urls>"] }, onBeforeRequest);
    // Only documents matter here (PDF view, Ghostery's CSP rules); every other response would wait for this process for nothing.
    ses.webRequest.onHeadersReceived({ urls: ["<all_urls>"], types: ["mainFrame", "subFrame"] }, onHeadersReceived);
    ses.webRequest.onBeforeSendHeaders({ urls: ["<all_urls>"] }, onBeforeSendHeaders);
    ses.webRequest.onCompleted({ urls: ["<all_urls>"] }, onCompleted);
  }
  // YouTube players embedded in other sites: preloads run only in the top frame, so this one script is put in those frames directly.
  const yt = fs.readFileSync(path.join(__dirname, "..", "preload", "youtube.js"), "utf8");
  const ytPage = "(" + yt.slice(yt.indexOf("function inPage()")) + ")()";
  const free = h => prefs.isTrusted(h) || prefs.isCompat(h);
  app.on("web-contents-created", (_, wc) => wc.on("did-frame-navigate", (_e, url, _code, _text, isMain, pid, rid) => {
    const h = isMain ? "" : hostOf(url);
    if (!YT_HOST.test(h) || free(h) || free(deps.tabs.byContents(wc)?.host || hostOf(wc.getURL()))) return;
    try { webFrameMain.fromId(pid, rid)?.executeJavaScript(ytPage).catch(() => {}); } catch { /* frame gone */ }
  }));
  // Sites on the allow lists get no injected hiding rules or scriptlets either (Gemini and other web apps break on them).
  ipcMain.handle("@ghostery/adblocker/inject-cosmetic-filters", (e, url, ...a) => {
    if (fast()) return undefined;
    const host = hostOf(url);
    if (host && (prefs.isTrusted(host) || prefs.isCompat(host))) return undefined;
    // Scriptlets (page JavaScript that filter lists inject) are what breaks sites, so only Strict runs them; the hiding CSS always applies.
    const ev = level() === "strict" ? e : { frameId: e.frameId, processId: e.processId, sender: { insertCSS: (...x) => e.sender.insertCSS(...x), executeJavaScript: () => Promise.resolve() } };
    return blocker?.onInjectCosmeticFilters(ev, url, ...a);
  });
  // Cosmetic filters keep watching the DOM only in the top frame. In embedded frames a DOM observer slowed every page script
  // (Speedometer runs each test in an iframe); their ads are mostly stopped by the network filters anyway.
  ipcMain.handle("@ghostery/adblocker/is-mutation-observer-enabled", (e, ...a) => (e.senderFrame && e.senderFrame.parent ? false : blocker?.onIsMutationObserverEnabled(e, ...a) ?? false));
  app.on("login", (e, wc, details, authInfo, cb) => {
    if (!authInfo.isProxy || !relay.available || !relay.proxyAuth) return;
    e.preventDefault();
    const [user, ...pass] = Buffer.from(relay.proxyAuth.replace(/^Basic\s+/i, ""), "base64").toString().split(":");
    // "+ads-<strength>" after the user name asks the server to refuse ad and tracker domains.
    plainLogin = !serverAds();
    cb(serverAds() ? user + "+ads-" + level() : user, pass.join(":"));
  });
  prefs.events.on("change", key => {
    if (!key || key === "routeVps" || key === "adBlockMode" || key === "adBlockLevel") applyProxy();
    if (key === "adBlockMode" || key === "adBlockLevel" || key === "perfMode") for (const ses of sessions) { try { ses.clearAuthCache?.(); ses.closeAllConnections?.(); } catch { /* closing */ } }
    if (key === "adBlockLevel") { if (liteAds()) loadHosts(); else loadBlocker(); }
    if (key === "adBlockMode") { checkServer(); applyMode(); }
  });
  // The YouTube preload asks whether this site is on the allow lists before it touches the player.
  ipcMain.on("lodica-adblock", (e, host) => { e.returnValue = !(prefs.isTrusted(String(host)) || prefs.isCompat(String(host))); });
  applyProxy();
  applyMode();
  // The server link can come up after start; a daily pass also refreshes whichever list is in use.
  relay.events?.on?.("change", () => applyMode());
  setInterval(() => (liteAds() ? loadHosts() : loadBlocker()), DAY).unref();
  checkServer();
}

// The cached list always works at once. When it is over a day old, a fresh one replaces it after its download; a failed download keeps the cached one.
function loadBlocker() {
  const lv = level(), file = path.join(app.getPath("userData"), lv === "standard" ? "ghostery.bin" : "ghostery-" + lv + ".bin");
  const lists = [...new Set([...(lv === "light" ? adsLists : lv === "strict" ? fullLists : adsAndTrackingLists), ...EXTRA])];
  const stale = () => { try { return Date.now() - fs.statSync(file).mtimeMs > DAY; } catch { return true; } };
  const make = fresh => ElectronBlocker.fromLists(fetchList, lists, {}, {
    path: file,
    read: fresh ? () => Promise.reject(new Error("stale")) : fs.promises.readFile,
    write: fs.promises.writeFile,
  });
  const apply = b => { if (level() === lv && !(liteAds() && hostSet)) blocker = b; };
  const first = make(false).then(apply);
  first.then(() => stale() && make(true).then(apply)).catch(e => console.error("ghostery load failed:", e.message));
  const wait = Promise.race([first.catch(() => {}), new Promise(r => setTimeout(r, LOAD_WAIT))]).then(() => { if (loading === wait) loading = null; });
  loading = wait;
}

module.exports = { init, VERSION, applyProxy, popupBlocked, get loaded() { return !!blocker || !!hostSet; } };
