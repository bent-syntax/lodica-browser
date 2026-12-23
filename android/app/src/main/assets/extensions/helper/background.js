"use strict";

// Routes page traffic through the Lodica VPS tunnel when the app turns it on.
// The app owns the setting and the credential; it pushes {type:"config"} over the native port.

let legacy = false; // relay installed before port 443 support: API on 44741, tunnel on 44742
let domain = ""; // the relay's domain; the app pushes the real one in the config
let dns = []; // the user's own names: [name, target] pairs from the app

function dnsFor(h) {
  for (const [n, t] of dns) {
    if (n.startsWith("*.") ? h.endsWith(n.slice(1)) : n.startsWith(".") ? (h.endsWith(n) || h === n.slice(1)) : h === n) return t;
  }
  return "";
}

// Own names load from the target: a host or IP keeps the page's scheme (http for a bare IP), a full URL is used as is.
function redirectOwn(d) {
  if (!dns.length) return {};
  let u;
  try { u = new URL(d.url); } catch (e) { return {}; }
  const t = dnsFor(u.hostname.toLowerCase());
  if (!t) return {};
  try {
    if (/^https?:\/\//i.test(t)) { const b = new URL(t); return { redirectUrl: new URL(u.pathname + u.search + u.hash, b).href }; }
    const bare = /^[\d.]+(:\d+)?$/.test(t) || t.startsWith("[");
    return { redirectUrl: (bare ? "http:" : u.protocol) + "//" + t + u.pathname + u.search + u.hash };
  } catch (e) { return {}; }
}
const OWN_FILTER = { urls: ["http://*/*", "https://*/*"], types: ["main_frame", "sub_frame", "xmlhttprequest", "image", "script", "stylesheet", "media", "font", "other"] };

const tunnel = () => ({ type: "https", host: "tunnel." + domain, port: legacy ? 44742 : 443 });
const DIRECT = { type: "direct" };

// Identity providers and payment flows stay on the device's own connection: they tend to
// flag logins from datacenter IPs, and the phone's IP is the one the user's accounts know.
const DIRECT_HOSTS = [
  "accounts.google.com", "accounts.youtube.com", "myaccount.google.com",
  "login.microsoftonline.com", "login.live.com", "login.microsoft.com",
  "appleid.apple.com", "idmsa.apple.com", "id.apple.com",
  "github.com/login", "auth0.com", "okta.com", "onelogin.com",
  "paypal.com", "stripe.com", "checkout.stripe.com", "pay.google.com",
  "itsme.be", "itsme-id.com",
];
const SENSITIVE = /(log-?in|sign-?in|sign-?on|oauth|sso|checkout|bank)|(^|[^a-z])(auth|account|pay)/i;

// Planner and notes places on the start page: left, right or below the search bar. They never share one.
function places(p) {
  const ok = ["left", "right", "below"];
  const plan = p && ok.includes(p.plan) ? p.plan : "below";
  let notes = p && ok.includes(p.notes) ? p.notes : "left";
  if (notes === plan) notes = ok.find((x) => x !== plan);
  return { plan, notes };
}
let cfg = { enabled: false, auth: "", direct: [], lite: [], api: "", ai: false, aiAlways: false, theme: null, engine: "", fallback: "", planner: "", plannerOpts: { colors: true, tz: "", slots: "" }, notes: false, pos: places() };
let gotConfig = false;
let ready;
const configured = new Promise((resolve) => { ready = resolve; });
setTimeout(() => ready(), 2000); // never hold page loads hostage to a missing app
// Routing was off last time: do not hold the first page for the config. Whichever answers first wins.
const routed = Promise.race([configured, browser.storage.local.get("page").then((s) => (s.page && s.page.route === false ? undefined : configured), () => configured)]);

function isPrivateHost(h) {
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local")) return true;
  if (domain && (h === domain || h.endsWith("." + domain))) return true;
  if (dnsFor(h)) return true;
  if (h.startsWith("[")) {
    const v6 = h.slice(1, -1).toLowerCase();
    return v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80");
  }
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(h);
  if (!m) return false;
  const a = +m[1], b = +m[2];
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

function sensitive(raw) {
  if (!raw) return false;
  let u;
  try { u = new URL(raw); } catch (e) { return false; }
  const host = u.hostname.toLowerCase();
  if (DIRECT_HOSTS.some((d) => host === d || host.endsWith("." + d))) return true;
  // Sites where the user signed in or up: their risk checks reject datacenter IPs.
  if (cfg.direct.some((d) => host === d || host.endsWith("." + d))) return true;
  return SENSITIVE.test(host) || SENSITIVE.test(u.pathname);
}

function decide(details) {
  if (!cfg.enabled || !cfg.auth) return DIRECT;
  let u;
  try { u = new URL(details.url); } catch (e) { return DIRECT; }
  if (!/^(https?|wss?):$/.test(u.protocol)) return DIRECT;
  if (isPrivateHost(u.hostname.toLowerCase())) return DIRECT;
  // A login page keeps all of its requests direct, not just the form post.
  if (sensitive(details.url) || sensitive(details.documentUrl) || sensitive(details.originUrl)) return DIRECT;
  // No direct fallback on purpose: if the tunnel is down, fail rather than leak the real IP.
  return Object.assign({ proxyAuthorizationHeader: cfg.auth }, tunnel());
}

async function routeRequest(details) {
  if (!cfg.enabled) await routed;
  return decide(details);
}
const PROXY_FILTER = { urls: ["<all_urls>"] };

browser.proxy.onError.addListener((e) => console.warn("lodica proxy error", e && e.message));

// Lite mode: sites the user marked lite load without images, media, fonts or external scripts.
const HEAVY = new Set(["image", "imageset", "media", "font", "script", "object"]);
let saved = {};
let flush = null;
let native = null;

function hostOf(raw) {
  try { return new URL(raw).hostname.toLowerCase().replace(/^www\./, ""); } catch (e) { return ""; }
}

function liteSite(details) {
  const doc = hostOf(details.documentUrl || details.originUrl || "");
  if (!doc) return "";
  return cfg.lite.some((d) => doc === d || doc.endsWith("." + d)) ? doc : "";
}

function blockLite(details) {
  if (!cfg.lite.length || !HEAVY.has(details.type)) return {};
  const site = liteSite(details);
  if (!site) return {};
  saved[site] = (saved[site] || 0) + 1;
  if (!flush) flush = setTimeout(() => {
    flush = null;
    if (native) for (const host in saved) native.postMessage({ type: "saved", host, count: saved[host] });
    saved = {};
  }, 3000);
  return { cancel: true };
}
const LITE_FILTER = { urls: ["<all_urls>"] };

// A listener that has nothing to do still costs an extension round trip per request, so each one is
// registered only while it is needed. The proxy listener stays until the first config: no leak before it.
function toggle(api, fn, on, filter, extra) {
  if (on === api.hasListener(fn)) return;
  if (on) api.addListener(fn, filter, extra); else api.removeListener(fn);
}
function syncListeners() {
  toggle(browser.webRequest.onBeforeRequest, redirectOwn, dns.length > 0, OWN_FILTER, ["blocking"]);
  toggle(browser.webRequest.onBeforeRequest, blockLite, cfg.lite.length > 0, LITE_FILTER, ["blocking"]);
  toggle(browser.proxy.onRequest, routeRequest, cfg.enabled || !gotConfig, PROXY_FILTER);
}
browser.proxy.onRequest.addListener(routeRequest, PROXY_FILTER);

// YouTube ads: the player response carries the ad plan. Renaming its keys in the watch page and in the
// player and next API answers leaves the player with nothing to schedule. The names keep their length class.
const YT_RENAME = [[/"adPlacements"/g, '"noAdPlacements"'], [/"playerAds"/g, '"noPlayerAds"'], [/"adSlots"/g, '"noAdSlots"']];

function stripYoutubeAds(details) {
  if (details.type !== "main_frame" && details.type !== "xmlhttprequest") return {};
  let filter;
  try { filter = browser.webRequest.filterResponseData(details.requestId); } catch (e) { return {}; }
  const dec = new TextDecoder("utf-8");
  const enc = new TextEncoder();
  let text = "";
  const rename = (t) => { for (const [re, to] of YT_RENAME) t = t.replace(re, to); return t; };
  // Pass the page on while it downloads. The last 13 characters wait: the longest key, "adPlacements" with its quotes, is 14.
  filter.ondata = (ev) => {
    text = rename(text + dec.decode(ev.data, { stream: true }));
    let cut = text.length - 13;
    if (cut > 0 && (text.charCodeAt(cut) & 0xfc00) === 0xdc00) cut--; // keep surrogate pairs whole
    if (cut > 0) { filter.write(enc.encode(text.slice(0, cut))); text = text.slice(cut); }
  };
  filter.onstop = () => { filter.write(enc.encode(rename(text + dec.decode()))); filter.close(); };
  filter.onerror = () => { try { filter.disconnect(); } catch (e) { /* closed */ } };
  return {};
}

browser.webRequest.onBeforeRequest.addListener(stripYoutubeAds, {
  urls: [
    "*://www.youtube.com/watch*", "*://m.youtube.com/watch*", "*://www.youtube.com/",
    "*://www.youtube.com/youtubei/v1/player*", "*://www.youtube.com/youtubei/v1/next*",
    "*://m.youtube.com/youtubei/v1/player*", "*://m.youtube.com/youtubei/v1/next*",
  ],
}, ["blocking"]);

// Lodica Search (search.html): results come from the VPS search API, the AI box is answered by the app
// through the local Claude Code bridge, so questions and answers never reach the VPS.
const asks = new Map();
let askId = 0;

// Features mode: the full helper in every frame, not only frames where frame.js saw a sign-in field.
let everyFrame = null;
function allFrames(on) {
  if (on === !!everyFrame || !browser.contentScripts) return;
  if (!on) { everyFrame.then((r) => r.unregister()).catch(() => {}); everyFrame = null; return; }
  everyFrame = browser.contentScripts.register({ matches: ["http://*/*", "https://*/*"], js: [{ file: "/content.js" }], allFrames: true, runAt: "document_idle" });
  everyFrame.catch(() => { everyFrame = null; });
}

// Medium mode: the small frame.js probe in subframes. Fast skips it, Features already runs content.js everywhere.
let probeFrames = null;
function probe(on) {
  if (on === !!probeFrames || !browser.contentScripts) return;
  if (!on) { probeFrames.then((r) => r.unregister()).catch(() => {}); probeFrames = null; return; }
  probeFrames = browser.contentScripts.register({ matches: ["http://*/*", "https://*/*"], js: [{ file: "/frame.js" }], allFrames: true, runAt: "document_idle" });
  probeFrames.catch(() => { probeFrames = null; });
}

browser.runtime.onMessage.addListener(async (msg, sender) => {
  if (!msg) return undefined;
  // frame.js found a sign-in field or consent dialog in a subframe: load the full helper into that frame only.
  if (msg.type === "frameHelper") {
    if (sender.tab && sender.frameId) {
      browser.tabs.executeScript(sender.tab.id, { frameId: sender.frameId, file: "/content.js", runAt: "document_idle" }).catch(() => {});
    }
    return undefined;
  }
  // Smartschool sign-in: does the browser already hold a Microsoft sign-in cookie? Names only, values never read.
  if (msg.type === "msSession") {
    try {
      const cs = await browser.cookies.getAll({ domain: "login.microsoftonline.com" });
      return cs.some((c) => /^ESTSAUTH(PERSISTENT|LIGHT)?$/.test(c.name));
    } catch (e) { return false; }
  }
  if (msg.type === "state") {
    await configured;
    return { api: true, base: domain ? "https://lodica." + domain + (legacy ? ":44741" : "") : "", ai: cfg.ai, aiAlways: !!cfg.aiAlways, theme: cfg.theme, engine: cfg.engine, fallback: cfg.fallback, planner: cfg.planner, plannerOpts: cfg.plannerOpts, notes: cfg.notes, pos: cfg.pos };
  }
  if (msg.type === "search" || msg.type === "shop") {
    // The app fetches the results with its own token; wait briefly for the native port if it is still connecting.
    for (let k = 0; !native && k < 20; k++) await new Promise((r) => setTimeout(r, 250));
    if (!native) return { error: "Search unavailable: the app is not connected" };
    const shop = msg.type === "shop";
    const qs = new URLSearchParams({ q: String(msg.q || "").slice(0, 200) });
    if (shop) {
      qs.set("cc", String(msg.cc || "BE").slice(0, 2));
      for (const k of ["min", "max", "f", "cond", "cat"]) if (msg[k]) qs.set(k, String(msg[k]).slice(0, 300));
    } else {
      qs.set("p", String(msg.p || 1));
      if (msg.c) qs.set("c", String(msg.c));
      if (msg.l) qs.set("l", String(msg.l));
    }
    const id = ++askId;
    return new Promise((resolve) => {
      asks.set(id, resolve);
      setTimeout(() => { if (asks.delete(id)) resolve({ error: "Search took too long" }); }, shop ? 45000 : 25000);
      native.postMessage({ type: "search", id, qs: qs.toString(), path: shop ? "/api/shop" : "/api/search" });
    });
  }
  // Checkout coupon finder (coupons.js): the app asks the server for codes people post for this shop.
  if (msg.type === "coupons") {
    for (let k = 0; !native && k < 20; k++) await new Promise((r) => setTimeout(r, 250));
    if (!msg.site) return { on: !!native && !!domain };
    if (!native) return { codes: [] };
    const id = ++askId;
    return new Promise((resolve) => {
      asks.set(id, resolve);
      setTimeout(() => { if (asks.delete(id)) resolve({ codes: [] }); }, 30000);
      native.postMessage({ type: "search", id, qs: new URLSearchParams({ site: String(msg.site || "").slice(0, 253) }).toString(), path: "/api/coupons" });
    });
  }
  if (msg.type === "ask") {
    if (!native || !cfg.ai) return { error: "AI is not connected" };
    const id = ++askId;
    return new Promise((resolve) => {
      asks.set(id, resolve);
      setTimeout(() => { if (asks.delete(id)) resolve({ error: "AI took too long" }); }, 90000);
      native.postMessage({ type: "ask", id, q: String(msg.q || "").slice(0, 1000), ctx: String(msg.ctx || "").slice(0, 600), history: Array.isArray(msg.history) ? msg.history.slice(-10) : [] });
    });
  }
  if (msg.type === "suggest" || msg.type === "top") {
    if (!native) return [];
    const id = ++askId;
    return new Promise((resolve) => {
      asks.set(id, resolve);
      setTimeout(() => { if (asks.delete(id)) resolve([]); }, 3000);
      native.postMessage({ type: msg.type, id, q: String(msg.q || "").slice(0, 200) });
    });
  }
  if (msg.type === "notes") {
    if (!native || !cfg.notes) return [];
    const id = ++askId;
    return new Promise((resolve) => {
      asks.set(id, resolve);
      setTimeout(() => { if (asks.delete(id)) resolve([]); }, 10000);
      native.postMessage({ type: "notes", id });
    });
  }
  if (msg.type === "icon") return icon(msg.h);
  return undefined;
});

// Site icons for the result circles. Fetched from the site itself (no third-party icon service), cached in memory.
const icons = new Map();
function icon(host) {
  host = String(host || "").toLowerCase();
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host)) return Promise.resolve({ url: null });
  if (!icons.has(host)) icons.set(host, fetchIcon(host));
  return icons.get(host).then((url) => ({ url }));
}
// Subdomain icon missing or blank: fall back to the parent, up to the apex (my.contabo.com -> contabo.com).
function parentHost(host) {
  const l = host.split(".");
  if (l.length < 3) return null;
  const sld = l.length === 3 && l[1].length <= 3 && l[2].length === 2;
  return sld ? null : l.slice(1).join(".");
}
async function fetchIcon(host) {
  const got = await fetchOwnIcon(host);
  if (got) return got;
  const parent = parentHost(host);
  return parent ? fetchIcon(parent) : null;
}
async function fetchOwnIcon(host) {
  try {
    const ctl = new AbortController();
    setTimeout(() => ctl.abort(), 4000);
    const r = await fetch("https://" + host + "/favicon.ico", { signal: ctl.signal, redirect: "follow", credentials: "omit" });
    const type = (r.headers.get("content-type") || "").split(";")[0];
    if (!r.ok || !/^image\/(x-icon|vnd\.microsoft\.icon|png|svg\+xml|webp|gif|jpeg)$/.test(type)) return null;
    const blob = await r.blob();
    if (blob.size < 100 || blob.size > 200000) return null;
    return await new Promise((res) => { const f = new FileReader(); f.onload = () => res(f.result); f.onerror = () => res(null); f.readAsDataURL(new Blob([blob], { type })); });
  } catch (e) { return null; }
}

function connect() {
  const port = browser.runtime.connectNative("lodica");
  port.onMessage.addListener((msg) => {
    if (msg && msg.type === "trust") {
      browser.runtime.sendMessage("uBlock0@raymondhill.net", { what: "trust", url: String(msg.url), on: !!msg.on }).catch(() => {});
    } else if (msg && msg.type === "popup") {
      browser.runtime.sendMessage("uBlock0@raymondhill.net", { what: "popup", url: String(msg.url), opener: String(msg.opener) })
        .catch(() => false).then((ad) => port.postMessage({ type: "popup", id: msg.id, ad: ad === true }));
    } else if (msg && msg.type === "page" && msg.page) {
      // Small page-only message: the full config can be dropped on some devices.
      gotConfig = true;
      browser.storage.local.set({ page: Object.assign({}, msg.page, { lite: cfg.lite }) });
      try {
        const bs = browser.browserSettings && browser.browserSettings.overrideContentColorScheme;
        if (bs) { if (msg.page.scheme === "dark" || msg.page.scheme === "light") bs.set({ value: msg.page.scheme }); else bs.clear({}); }
      } catch (e) {}
    } else if (msg && msg.type === "config" && !msg.page) {
      // The warm-up message has no options, so it must not wipe the live config (routing, dns, colours).
      cfg.ai = !!msg.ai; cfg.aiAlways = !!msg.aiAlways;
    } else if (msg && msg.type === "config") {
      // The small first config has no page options. Keep asking until the full one arrives.
      gotConfig = !!msg.page;
      if (/^[a-z0-9.-]+$/i.test(String(msg.domain || ""))) domain = String(msg.domain).toLowerCase();
      legacy = !!msg.legacy;
      dns = Array.isArray(msg.dns) ? msg.dns.filter((p) => Array.isArray(p) && p.length === 2).map((p) => [String(p[0]).toLowerCase(), String(p[1])]) : [];
      cfg = {
        enabled: !!msg.enabled,
        auth: String(msg.auth || ""),
        direct: Array.isArray(msg.direct) ? msg.direct.map(String) : [],
        lite: Array.isArray(msg.lite) ? msg.lite.map(String) : [],
        api: String(msg.api || ""),
        ai: !!msg.ai,
        aiAlways: !!msg.aiAlways,
        engine: /^https:\/\/[^\s]*%s/.test(String(msg.engine || "")) ? String(msg.engine) : "",
        fallback: /^https:\/\/[^\s]*%s/.test(String(msg.fallback || "")) ? String(msg.fallback) : "",
        notes: !!msg.notes,
        planner: /^https:\/\/[^\s]+$/.test(String(msg.planner || "")) ? String(msg.planner) : "",
        plannerOpts: { colors: !msg.plannerOpts || msg.plannerOpts.colors !== false, tz: String(msg.plannerOpts && msg.plannerOpts.tz || "").slice(0, 64), slots: String(msg.plannerOpts && msg.plannerOpts.slots || "").slice(0, 4000) },
        pos: places(msg.pos),
        theme: msg.theme && typeof msg.theme === "object" ? msg.theme : null,
      };
      // Content scripts in every frame read page options from storage; the native port only reaches the app.
      if (msg.page) browser.storage.local.set({ page: Object.assign({}, msg.page, { lite: cfg.lite }), domain, legacy });
      // Force the page colour scheme; the engine setting alone did not stop sites from going dark.
      try {
        const bs = browser.browserSettings && browser.browserSettings.overrideContentColorScheme;
        if (bs) { if (msg.page && (msg.page.scheme === "dark" || msg.page.scheme === "light")) bs.set({ value: msg.page.scheme }); else bs.clear({}); }
      } catch (e) {}
      syncListeners();
      if (msg.page) { allFrames(msg.mode === "FEATURES"); probe(msg.mode === "MEDIUM"); }
      ready();
    } else if (msg && msg.type === "found") {
      const done = asks.get(msg.id);
      if (done) { asks.delete(msg.id); done(msg.error ? { error: msg.error } : msg.data); }
    } else if (msg && msg.type === "answer") {
      const done = asks.get(msg.id);
      if (done) { asks.delete(msg.id); done(msg); }
    } else if (msg && msg.type === "reply") {
      const done = asks.get(msg.id);
      if (done) { asks.delete(msg.id); done(Array.isArray(msg.items) ? msg.items : []); }
    }
  });
  native = port;
  // The app may not have its side of the port ready yet, so a single request can be dropped. Ask until it answers.
  gotConfig = false;
  let tries = 0;
  const ask = () => {
    if (gotConfig || native !== port || tries++ > 60) return;
    try { port.postMessage({ type: "config?" }); } catch (e) {}
    setTimeout(ask, 500);
  };
  ask();
  port.onDisconnect.addListener(() => { native = null; setTimeout(connect, 1000); });
}
connect();
