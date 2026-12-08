// Hidden-email relay and VPS routing, mirrored from the Android Relay object.
const { EventEmitter } = require("events");
const path = require("path");
const crypto = require("crypto");
const store = require("./store");
const prefs = require("./prefs");
const rs = require("./native").call;

let config = {};
try { config = require(path.join(__dirname, "..", "config.json")); } catch { config = {}; }

// Port 443 first (passes restrictive networks, relay installs from v1.6); 44741/44742 are the older direct ports.
const PORT_API = 44741;
// A link made in Settings (domain + token, stored encrypted) wins over the build-time config.json.
const linked = store.loadSecret("relayLink", null);
let API = "", DOMAIN = "", TOKEN = "", available = false, proxyAuth = "";
let tunnelPort = 443;
function configure(c) {
  DOMAIN = (c && c.domain) || "";
  API = (c && c.api) || "";
  tunnelPort = /:44741$/.test(API) ? 44742 : 443;
  TOKEN = (c && c.token) || "";
  available = TOKEN.length > 0 && API.length > 0;
  proxyAuth = available ? "Basic " + Buffer.from("lodica:" + TOKEN).toString("base64") : "";
}
configure(linked && linked.domain ? { domain: linked.domain, token: linked.token, api: linked.api || `https://lodica.${linked.domain}` } : config);
const POLL = 5000;
const WATCH = 5 * 60 * 1000;


const events = new EventEmitter();
const state = { aliases: store.load("aliases", []), mails: [], incoming: null, loading: false, error: null };
const watches = new Map();
let onCode = null;
// Forgotten addresses whose removal still has to reach the relay.
let removed = store.load("aliasRemoved", []);

function persist() { store.save("aliases", () => state.aliases); }
function changed() { events.emit("change"); }
const local = a => a.address.split("@")[0];

async function request(method, url, timeout = 15000, json) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const headers = { Authorization: "Bearer " + TOKEN };
    if (json !== undefined) headers["Content-Type"] = "application/json";
    const r = await fetch(API + url, { method, headers, body: json === undefined ? undefined : JSON.stringify(json), signal: ctl.signal });
    return [r.status, await r.text()];
  } finally { clearTimeout(t); }
}

/** Raw upload or download against the relay. [onProgress] gets the fraction of the body sent. Resolves to [status, Buffer]. */
async function requestRaw(method, url, timeout = 60000, body, onProgress) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const headers = { Authorization: "Bearer " + TOKEN };
    let payload;
    if (body) {
      headers["Content-Type"] = "application/octet-stream";
      headers["Content-Length"] = String(body.length);
      let sent = 0;
      payload = new ReadableStream({
        pull(c) {
          if (sent >= body.length) return c.close();
          const end = Math.min(body.length, sent + 64 * 1024);
          c.enqueue(body.subarray(sent, end)); sent = end;
          if (onProgress) onProgress(sent / body.length);
        },
      });
    }
    const r = await fetch(API + url, { method, headers, body: payload, duplex: payload ? "half" : undefined, signal: ctl.signal });
    return [r.status, Buffer.from(await r.arrayBuffer())];
  } finally { clearTimeout(t); }
}

/** GET that also returns the X-Frame-Seq header. Resolves to [status, Buffer, seq]. */
async function requestRawSeq(method, url, timeout = 30000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(API + url, { method, headers: { Authorization: "Bearer " + TOKEN }, signal: ctl.signal });
    return [r.status, Buffer.from(await r.arrayBuffer()), r.headers.get("x-frame-seq")];
  } finally { clearTimeout(t); }
}

/** Streams a file from disk to the relay. The timer restarts on every chunk, so only a stalled upload times out. */
async function uploadFile(url, filePath, size, onProgress) {
  const fs = require("fs");
  const ctl = new AbortController();
  let t;
  const kick = () => { clearTimeout(t); t = setTimeout(() => ctl.abort(), 60000); };
  kick();
  try {
    const src = fs.createReadStream(filePath);
    let sent = 0;
    const payload = new ReadableStream({
      start(c) {
        src.on("data", chunk => { sent += chunk.length; kick(); c.enqueue(chunk); if (onProgress) onProgress(sent / size); if (c.desiredSize <= 0) src.pause(); });
        src.on("end", () => c.close());
        src.on("error", e => c.error(e));
      },
      pull() { src.resume(); },
      cancel() { src.destroy(); },
    });
    const r = await fetch(API + url, { method: "POST", headers: { Authorization: "Bearer " + TOKEN, "Content-Type": "application/octet-stream", "Content-Length": String(size) }, body: payload, duplex: "half", signal: ctl.signal });
    return [r.status, Buffer.from(await r.arrayBuffer())];
  } finally { clearTimeout(t); }
}

/** Streams a download to [savePath] (mode 0600). Resolves to the HTTP status; the file is removed unless it is 200. */
async function downloadTo(url, savePath) {
  const fs = require("fs");
  const { Readable } = require("stream");
  const { pipeline } = require("stream/promises");
  const ctl = new AbortController();
  let t;
  const kick = () => { clearTimeout(t); t = setTimeout(() => ctl.abort(), 60000); };
  kick();
  try {
    const r = await fetch(API + url, { headers: { Authorization: "Bearer " + TOKEN }, signal: ctl.signal });
    if (r.status !== 200) { await r.arrayBuffer(); return r.status; }
    const body = Readable.fromWeb(r.body);
    body.on("data", kick);
    try { await pipeline(body, fs.createWriteStream(savePath, { mode: 0o600 })); }
    catch (e) { fs.unlink(savePath, () => {}); throw e; }
    return 200;
  } finally { clearTimeout(t); }
}

async function fetchMail(alias, since) {
  const q = new URLSearchParams();
  if (alias) q.set("alias", alias);
  if (since) q.set("since", String(since));
  const [status, body] = await request("GET", "/api/mail" + (q.toString() ? "?" + q : ""));
  if (status !== 200) throw new Error("HTTP " + status);
  return JSON.parse(body).map(m => Object.assign({ alias: "", to: "", from: "", subject: "", date: "", text: "", html: null, links: [] }, m));
}

/** Address list is kept per account on the relay, so every browser shows every hidden address. */
async function syncAliases() {
  try {
    const [status, body] = await request("GET", "/api/aliases");
    if (status !== 200) return;
    const remote = JSON.parse(body);
    const known = new Set(state.aliases.map(a => a.address.toLowerCase()));
    const gone = new Set(removed.map(a => a.toLowerCase()));
    let added = false;
    for (const a of remote) {
      if (!a || !a.address || known.has(a.address.toLowerCase()) || gone.has(a.address.toLowerCase())) continue;
      state.aliases.push({ address: a.address, site: a.site || "", created: a.created || Date.now(), ...(a.own ? { own: String(a.own).slice(0, 200) } : {}) });
      added = true;
    }
    if (added) { state.aliases.sort((x, y) => y.created - x.created); persist(); }
    const remoteSet = new Set(remote.map(a => a.address.toLowerCase()));
    const missing = state.aliases.filter(a => !remoteSet.has(a.address.toLowerCase()));
    if (missing.length) await request("POST", "/api/aliases", 15000, missing);
    for (const a of removed.slice()) {
      const [st] = await request("DELETE", "/api/aliases/" + encodeURIComponent(a.split("@")[0]));
      if (st === 204 || st === 404) removed = removed.filter(x => x !== a);
    }
    store.save("aliasRemoved", () => removed);
  } catch { /* offline: local list still works */ }
}

/** The custom theme is one record per account, newest write wins. Returns the remote theme when it is newer than `local`. */
async function syncTheme(local) {
  if (!available) return null;
  try {
    const [status, body] = await request("GET", "/api/theme");
    if (status !== 200) return null;
    const remote = JSON.parse(body);
    const mine = local && local.at || 0;
    if (remote && remote.at > mine) return remote;
    if (local && mine > (remote && remote.at || 0)) await request("PUT", "/api/theme", 15000, local);
  } catch { /* offline: local theme still works */ }
  return null;
}

let onRefresh = null;

async function refresh() {
  if (!available || state.loading) return;
  state.loading = true; state.error = null; changed();
  await syncAliases();
  if (onRefresh) await onRefresh();
  try { state.mails = await fetchMail(); } catch { state.error = "Couldn't reach the relay"; }
  state.loading = false; changed();
}

async function deleteMail(id) {
  try {
    const [status] = await request("DELETE", "/api/mail/" + encodeURIComponent(id));
    const ok = status >= 200 && status < 300;
    if (ok) {
      state.mails = state.mails.filter(m => m.id !== id);
      if (state.incoming && state.incoming.id === id) state.incoming = null;
      changed();
    }
    return ok;
  } catch { return false; }
}

function forget(address) {
  state.aliases = state.aliases.filter(a => a.address !== address);
  if (available) { removed.push(address); store.save("aliasRemoved", () => removed); syncAliases(); }
  const w = watches.get(address); if (w) { w.stop = true; watches.delete(address); }
  persist(); changed();
}

function siteOf(address) {
  const a = state.aliases.find(x => x.address.toLowerCase() === (address || "").toLowerCase());
  return a ? a.site : null;
}

function aliasSiteJs(host) {
  const base = (host || "").toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
  const labels = base.split(".");
  const name = labels.length > 1 ? labels[labels.length - 2] : labels[0];
  return { base, slug: name.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "site" };
}
const aliasSite = rs ? host => rs("mail:aliasSite", { host: host || "" }) : aliasSiteJs;
const ownValidJs = own => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(own);
const ownValid = rs ? own => rs("mail:ownValid", { email: own }) : ownValidJs;

function newAlias(host) {
  const { base, slug } = aliasSite(host);
  const old = state.aliases.find(a => a.site === base);
  if (old) return { ...old, reused: true }; // same site, same address
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let tail = ""; for (let i = 0; i < 6; i++) tail += chars[crypto.randomInt(chars.length)];
  const alias = { address: `${slug}-${tail}@${DOMAIN}`, site: base, created: Date.now() };
  state.aliases.unshift(alias);
  persist(); changed();
  if (available) request("POST", "/api/aliases", 15000, alias).catch(() => {});
  return alias;
}

/** New random address for the same site; the old one is forgotten. Own-login aliases cannot be rerolled. */
function reroll(address) {
  const old = state.aliases.find(a => a.address === address);
  if (!old || old.own || !old.site) return { error: "Cannot reroll this address" };
  forget(address);
  return { alias: newAlias(old.site) };
}

/** The user's own address: their mail provider forwards to this alias, so a login code mailed there is filled into the tab in front. */
function addOwn(email) {
  const own = String(email || "").trim().toLowerCase();
  if (!ownValid(own)) return { error: "Enter a valid email address" };
  const old = state.aliases.find(a => a.own === own);
  if (old) return { alias: old };
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let tail = ""; for (let i = 0; i < 8; i++) tail += chars[crypto.randomInt(chars.length)];
  const alias = { address: `login-${tail}@${DOMAIN}`, site: "", created: Date.now(), own };
  state.aliases.unshift(alias);
  persist(); changed();
  if (available) request("POST", "/api/aliases", 15000, alias).catch(() => {});
  return { alias };
}

const ownSeen = new Set();
let ownSince = Date.now();
/** Checks the forwarding addresses for new login codes. Runs while the app is up. */
async function pollOwn() {
  const own = state.aliases.filter(a => a.own);
  if (!available || !own.length) return;
  const since = ownSince; ownSince = Date.now() - 5000;
  for (const a of own) {
    try {
      for (const m of (await fetchMail(local(a), since)).reverse()) {
        if (ownSeen.has(m.id)) continue;
        ownSeen.add(m.id);
        arrived(a, m);
      }
    } catch { /* try again next round */ }
  }
}
setInterval(pollOwn, 8000).unref();

/** Polls the relay for 5 minutes after a sign-up so the confirmation mail shows up fast. */
function watch(alias) {
  const old = watches.get(alias.address); if (old) old.stop = true;
  const w = { stop: false };
  watches.set(alias.address, w);
  const since = alias.created - 60000;
  const end = Date.now() + WATCH;
  (async () => {
    while (!w.stop && Date.now() < end) {
      await new Promise(r => setTimeout(r, POLL));
      if (w.stop) break;
      try {
        const list = await fetchMail(local(alias), since);
        if (list.length) { arrived(alias, list[0]); break; }
      } catch { /* keep polling */ }
    }
    if (watches.get(alias.address) === w) watches.delete(alias.address);
  })();
}

function arrived(alias, m) {
  if (!state.mails.some(x => x.id === m.id)) state.mails.unshift(m);
  state.incoming = m;
  changed();
  events.emit("mail", alias, m);
  const code = codeOf(m);
  if (code && onCode) onCode(alias, code);
}

function dismissIncoming() { state.incoming = null; changed(); }

const PAIRS = new Set(["co", "com", "org", "net", "ac", "gov", "edu", "ne", "or"]);
function baseDomainJs(host) {
  const h = (host || "").toLowerCase();
  const parts = h.split(".");
  if (parts.length <= 2 || h.includes(":") || /^[\d.]+$/.test(h)) return h;
  const tld = parts[parts.length - 1];
  const n = tld.length === 2 && PAIRS.has(parts[parts.length - 2]) ? 3 : 2;
  return parts.slice(-n).join(".");
}

const NUM = /(?<![\d.,:/-])(\d{3}[ -]?\d{3}|\d{4,8})(?![\d.,:/%-])/g;
const KEY = /code|otp|verif|pin|one.time/gi;
const nums = s => [...(s || "").matchAll(NUM)].map(x => x[1].replace(/[ -]/g, ""));

/** Finds a verification code in a mail: subject first, then near a keyword in the body. */
function codeOfJs(m) {
  const subj = nums(m.subject);
  const six = subj.find(n => n.length === 6);
  if (six) return six;
  if (/code|otp|verif|pin|one.time/i.test(m.subject || "")) {
    const any = subj.find(n => n.length >= 4 && n.length <= 8);
    if (any) return any;
  }
  const raw = (m.text || "").trim() ? m.text : (m.html || "").replace(/<[^>]*>/g, " ");
  const body = raw.replace(/\s+/g, " ");
  for (const k of body.matchAll(KEY)) {
    const after = body.slice(k.index + k[0].length, k.index + k[0].length + 160);
    const hit = nums(after).find(n => n.length >= 4 && n.length <= 8);
    if (hit) return hit;
  }
  return nums(body).find(n => n.length === 6) || null;
}

function confirmLinkJs(m) {
  const links = (m.links || []).filter(l => /^https?:\/\//i.test(l));
  return links.find(l => /confirm|verif|activat|token/i.test(l)) || links.find(l => !/unsubscribe|privacy|terms|help/i.test(l)) || null;
}

const DIRECT_HOSTS = [
  "accounts.google.com", "gemini.google.com", "accounts.youtube.com", "myaccount.google.com", "login.microsoftonline.com", "login.live.com",
  "login.microsoft.com", "appleid.apple.com", "idmsa.apple.com", "id.apple.com", "auth0.com", "okta.com", "onelogin.com",
  "paypal.com", "stripe.com", "pay.google.com", "itsme.be", "itsme-id.com",
];
const SENSITIVE = /(log-?in|sign-?in|sign-?on|oauth|sso|checkout|bank)|(^|[^a-z])(auth|account|pay)/i;
const PRIVATE_IP = /^(10|127|0)\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\.|^169\.254\./;
const under = (h, d) => h === d || h.endsWith("." + d);

function directHostJs(h) {
  if (!h || h === "localhost" || h.endsWith(".local") || under(h, DOMAIN)) return true;
  if (PRIVATE_IP.test(h) || h.startsWith("[") || h.includes(":")) return true;
  if (DIRECT_HOSTS.some(d => under(h, d)) || prefs.p.direct.some(d => under(h, d))) return true;
  return SENSITIVE.test(h);
}

const baseDomain = rs ? host => rs("mail:baseDomain", { host: host || "" }) : baseDomainJs;
const codeOf = rs ? m => rs("mail:code", { subject: m.subject || "", text: m.text || "", html: m.html || "" }) : codeOfJs;
const confirmLink = rs ? m => rs("mail:confirmLink", { links: m.links || [] }) : confirmLinkJs;
const directHost = rs ? h => rs("mail:directHost", { host: h || "", domain: DOMAIN, direct: prefs.p.direct }) : directHostJs;

/** True when this URL goes through the VPS tunnel. Logins, payments and local hosts stay direct. */
function routed(url) {
  if (!available || !prefs.p.routeVps) return false;
  if (rs) return rs("mail:routed", { url: String(url || ""), domain: DOMAIN, direct: prefs.p.direct });
  let u; try { u = new URL(url); } catch { return false; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return false;
  const h = u.hostname.toLowerCase();
  return !directHostJs(h) && !SENSITIVE.test(u.pathname);
}

/** PAC script: https paths are hidden from PAC, so only host rules apply here. */
function pacScriptJs() {
  const list = JSON.stringify(DIRECT_HOSTS.concat(prefs.p.direct));
  return `function FindProxyForURL(url, host) {
  host = host.toLowerCase();
  var d = ${list};
  function under(h, x) { return h === x || h.substring(h.length - x.length - 1) === "." + x; }
  if (url.substring(0, 5) !== "http:" && url.substring(0, 6) !== "https:") return "DIRECT";
  if (host === "localhost" || under(host, "local") || under(host, "${DOMAIN}")) return "DIRECT";
  if (${PRIVATE_IP}.test(host) || host.charAt(0) === "[" || host.indexOf(":") >= 0) return "DIRECT";
  for (var i = 0; i < d.length; i++) if (under(host, d[i])) return "DIRECT";
  if (${SENSITIVE}.test(host)) return "DIRECT";
  if (url.substring(0, 5) === "http:" && ${SENSITIVE}.test(url.replace(/^http:\\/\\/[^\\/]*/, ""))) return "DIRECT";
  return "HTTPS tunnel.${DOMAIN}:${tunnelPort}";
}`;
}

const pacScript = rs ? () => rs("mail:pac", { domain: DOMAIN, direct: prefs.p.direct, port: tunnelPort }) : pacScriptJs;

const cleanDomainJs = d => String(d || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^(lodica|tunnel)\./, "").replace(/[/:].*$/, "");

/** Checks the domain and token against the relay, then saves the link and switches to it. */
async function link(domain, token) {
  domain = cleanDomain(domain); token = String(token || "").trim();
  if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/.test(domain)) return { ok: false, error: "Enter the domain you gave the installer, like example.com" };
  if (!token) return { ok: false, error: "Enter the token from /etc/lodica-relay/token" };
  let api = "", fail = null;
  for (const cand of [`https://lodica.${domain}`, `https://lodica.${domain}:${PORT_API}`]) {
    try {
      const h = await fetch(cand + "/api/health", { signal: AbortSignal.timeout(10000) });
      if (!h.ok) { fail = "Server answered HTTP " + h.status; continue; }
      const a = await fetch(cand + "/api/aliases", { headers: { Authorization: "Bearer " + token }, signal: AbortSignal.timeout(10000) });
      if (a.status === 401 || a.status === 403) return { ok: false, error: "Token rejected" };
      if (!/json/i.test(a.headers.get("content-type") || "")) { fail = "That address is not a Lodica relay"; continue; }
      api = cand; break;
    } catch (e) {
      const why = (e && e.cause && (e.cause.code || e.cause.message)) || (e && (e.name === "TimeoutError" ? "timed out" : e.message)) || "unknown error";
      fail = `Can't reach lodica.${domain} (${why}). Check DNS, then re-run the relay installer on the server so it serves port 443`;
    }
  }
  if (!api) return { ok: false, error: fail || "Can't reach the server" };
  if (!store.saveSecret("relayLink", { domain, token, api })) return { ok: false, error: "Can't store the token: disk write failed" };
  configure({ domain, token, api });
  changed(); refresh();
  return { ok: true, domain };
}

function unlink() {
  try { require("fs").unlinkSync(require("path").join(require("electron").app.getPath("userData"), "relayLink.bin")); } catch {}
  configure(config);
  changed();
  return { ok: true };
}
const cleanDomain = rs ? d => rs("mail:cleanDomain", { domain: String(d || "") }) : cleanDomainJs;

module.exports = {
  apiBase: () => API,
  _js: { baseDomain: baseDomainJs, codeOf: codeOfJs, confirmLink: confirmLinkJs, cleanDomain: cleanDomainJs, aliasSite: aliasSiteJs, ownValid: ownValidJs, pacScript: pacScriptJs },
  get API() { return API; }, get DOMAIN() { return DOMAIN; }, get available() { return available; },
  get token() { return TOKEN; }, get proxyAuth() { return proxyAuth; },
  link, unlink, linked: () => ({ linked: !!(store.loadSecret("relayLink", null)), domain: DOMAIN }), state, events, request, requestRaw, requestRawSeq, uploadFile, downloadTo, fetchMail, refresh, deleteMail,
  forget, reroll, siteOf, newAlias, addOwn, watch, arrived, dismissIncoming, baseDomain, codeOf, confirmLink, routed, pacScript,
  setOnCode: fn => { onCode = fn; }, setOnRefresh: fn => { onRefresh = fn; }, syncTheme, local,
};
