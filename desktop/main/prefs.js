// App preferences, mirrored from the Android Prefs object.
const { EventEmitter } = require("events");
const store = require("./store");

const ENGINES = {
  DUCKDUCKGO: { label: "DuckDuckGo", query: "https://duckduckgo.com/?q=%s", suggest: "https://duckduckgo.com/ac/?type=list&q=%s" },
  STARTPAGE: { label: "Startpage", query: "https://www.startpage.com/do/search?q=%s", suggest: "https://duckduckgo.com/ac/?type=list&q=%s" },
  BRAVE: { label: "Brave", query: "https://search.brave.com/search?q=%s", suggest: "https://duckduckgo.com/ac/?type=list&q=%s" },
  GOOGLE: { label: "Google", query: "https://www.google.com/search?q=%s", suggest: "https://suggestqueries.google.com/complete/search?client=firefox&q=%s" },
  LODICA: { label: "Lodica Search", query: "lodica://search/search.html?q=%s", suggest: "https://duckduckgo.com/ac/?type=list&q=%s" },
};

const AGENTS = {
  DEFAULT: { label: "Lodica default", value: null },
  CHROME_ANDROID: { label: "Chrome on Android", value: "Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36" },
  SAFARI_IPHONE: { label: "Safari on iPhone", value: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1" },
  CHROME_DESKTOP: { label: "Chrome on Windows", value: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36" },
  FIREFOX_DESKTOP: { label: "Firefox on Windows", value: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:143.0) Gecko/20100101 Firefox/143.0" },
};

const LANGUAGES = {
  EN: { label: "English", code: "en", accept: ["en-US", "en"] },
  NL: { label: "Nederlands (België)", code: "nl-BE", accept: ["nl-BE", "nl", "en"] },
};

const QUALITIES = [144, 240, 360, 480, 720, 1080, 1440, 2160];
const ALWAYS_COMPAT = new Set(["accounts.google.com", "accounts.youtube.com", "myaccount.google.com", "gds.google.com", "gemini.google.com"]);

const DEFAULTS = {
  search: "", searchFallback: "GOOGLE", darkMode: "system", googleTheme: false, chatScale: 100, toastSecs: 3, reverseEngine: "google", remoteTest: false, remoteTestAlways: false, testUnlocked: false, chatEmojiScale: 150, chatColors: {}, chatShapes: {}, httpsOnly: true, dummyLogin: true, autoArchiveDays: 14,
  desktopDefault: true, routeVps: false, direct: [], cookieReject: true, smartschoolMs: false, spell: true, spellAuto: false, selTranslate: false, coupons: true, adBlockMode: "browser", adBlockLevel: "standard", perfMode: "medium", translateAi: false, spellLangs: ["en"], speed: 1,
  quality: 720, qualities: {}, userAgent: "DEFAULT", lite: [], compat: [], language: "EN",
  pcTabs: false, pcRemote: false, pcUnlock: "pinphone", themeFrom: "newest", shareHistory: false, linkShare: { tabs: true }, ai: false, aiAlways: false, aiModel: "claude-haiku-5-5", aiAgentMode: "edit", aiAgentMaxSteps: 20, aiChatDir: "", trusted: [], showRedirectOrigin: false,
  siteOverrides: {}, quickSites: [], quickHidden: [],dnsRules: [], searchWords: [], menuPins: null, menuGrid: false, customTheme: null, savedThemes: [], themePlugin: "", autoTop: true, shortcutNames: true, startNotes: true, startPlanner: false, notesBook: "", plannerIcs: "", plannerColors: true, plannerTz: "", plannerSlots: "", plannerPos: "below", notesPos: "left", bgHistory: [], noDummy: [], totpSkip: [],
  emojiPicker: true, claimedThemes: [], holidayFx: true, pets: false, musicLyrics: false,
  betaUnlocked: false, betaEnabled: false,
  uiAlpha: 100, uiBlur: false,
  theme: "system", vertTabs: false, barBottom: false, vertWidth: 256, vertCollapsed: true, historySuggest: true, ramSaving: true,
  bg: { type: "none", value: "", dim: 0, blur: 0 }, keybinds: {}, mouse: { middle: "closeTab", back: "back", forward: "forward" },
  lodicaKeyword: true, sitePreference: false, tourDone: false,
};

const HOLIDAY_IDS = require("./holidays").HOLIDAYS.map(h => h.id);
const events = new EventEmitter();
const stored = store.load("prefs", {});
/** A list pref must stay a list and an object pref an object; a pref without a default (null) takes anything. */
const kind = v => (Array.isArray(v) ? "list" : v !== null && typeof v === "object" ? "object" : "plain");
const fits = (key, v) => DEFAULTS[key] === null || kind(v) === kind(DEFAULTS[key]);
for (const k of Object.keys(stored)) if (Object.hasOwn(DEFAULTS, k) && !fits(k, stored[k])) delete stored[k];
const p = Object.assign({}, DEFAULTS, stored);
// Device-gate enrollment was removed in 1.7.7: drop the old per-device token and host list.
delete p.gatedHosts;
// 1.23: "Dark mode" and "Force dark" merged into one three-way choice (light, system, forced).
if (stored.darkMode === undefined && (stored.darkPages !== undefined || stored.forceDark !== undefined)) {
  p.darkMode = stored.forceDark ? "forced" : stored.darkPages === false ? "light" : "system";
}
delete p.darkPages;
delete p.forceDark;
if (!["light", "system", "forced"].includes(p.darkMode)) p.darkMode = "system";
// The onboarding tour is only for a brand-new profile; an empty stored object is the shortcut for "never run before"
// (upgrade when a cleaner first-run signal exists, e.g. one set by the installer).
if (p.tourDone === false && !("tourDone" in stored) && Object.keys(stored).length > 0) p.tourDone = true;
try { require("fs").rmSync(require("path").join(require("electron").app.getPath("userData"), "deviceGate.bin"), { force: true }); } catch {}
// An empty engine means "not chosen yet": Google.
if (p.search && !Object.hasOwn(ENGINES, p.search)) p.search = "";
if (!Object.hasOwn(ENGINES, p.searchFallback) || p.searchFallback === "LODICA") p.searchFallback = "GOOGLE";
if (!Object.hasOwn(AGENTS, p.userAgent)) p.userAgent = "DEFAULT";
if (!Object.hasOwn(LANGUAGES, p.language)) p.language = "EN";

function persist() { store.save("prefs", () => p); }

/** Sets one pref and tells listeners (net, helper, ui) about it. */
function set(key, value) {
  if (!Object.hasOwn(DEFAULTS, key) || !fits(key, value)) return;
  const table = { search: ENGINES, searchFallback: ENGINES, userAgent: AGENTS, language: LANGUAGES }[key];
  if (table && value !== "" && !Object.hasOwn(table, value)) return;
  if (key === "darkMode" && !["light", "system", "forced"].includes(value)) return;
  // A holiday theme only applies once it has been claimed.
  if (key === "theme" && HOLIDAY_IDS.includes(value) && !p.claimedThemes.includes(value)) return;
  p[key] = value;
  persist();
  events.emit("change", key, value);
}

const bare = h => (h || "").replace(/^www\./, "");
const matches = (h, list) => list.some(d => h === d || h.endsWith("." + d));

function qualityFor(host) {
  const h = bare(host);
  for (const [k, v] of Object.entries(p.qualities)) if (h === k || h.endsWith("." + k)) return v;
  return null;
}
function setQuality(host, v) {
  const h = bare(host).replace(/^m\./, "");
  if (!h) return;
  const next = Object.assign({}, p.qualities);
  if (v == null) delete next[h]; else next[h] = v;
  set("qualities", next);
}
function isLite(host) { const h = bare(host); return !!h && p.lite.includes(h); }
function toggleLite(host) {
  const h = bare(host);
  if (!h) return;
  set("lite", p.lite.includes(h) ? p.lite.filter(x => x !== h) : p.lite.concat(h));
}
function isForcedCompat(host) { const h = bare(host); return ALWAYS_COMPAT.has(h) || /^accounts\.google\.[a-z.]+$/.test(h) || /(^|\.)(godaddy\.com|secureserver\.net)$/.test(h) || /(^|\.)(spotify\.com|scdn\.co)$/.test(h); }
function isCompat(host) { const h = bare(host); return !!h && (isForcedCompat(h) || matches(h, p.compat) || matches(h, privateCompat)); }
let privateCompat = []; // sites met in private tabs, never saved
function setCompat(host, on, isPrivate) {
  const h = bare(host);
  if (h && isPrivate && on) { privateCompat.push(h); return; }
  privateCompat = privateCompat.filter(x => x !== h);
  if (!h || p.compat.includes(h) === on) return;
  set("compat", on ? p.compat.concat(h) : p.compat.filter(x => x !== h));
}
function isTrusted(host) { const h = bare(host); return !!h && matches(h, p.trusted); }
function setTrusted(host, on) {
  const h = bare(host);
  if (!h) return;
  set("trusted", on ? [...new Set(p.trusted.concat(h))] : p.trusted.filter(x => x !== h));
}
function addDirect(domains) {
  const next = [...new Set(p.direct.concat(domains.filter(d => d && d.includes("."))))];
  if (next.length !== p.direct.length) set("direct", next);
}

const GOOGLE = /^https?:\/\/(www\.)?google\.[a-z.]+(\/|$)/i;
/** Google picks its UI language from the IP; pin it to the chosen language instead. */
function withLanguage(url) {
  if (!GOOGLE.test(url)) return url;
  try {
    const u = new URL(url);
    const code = (LANGUAGES[p.language] || LANGUAGES[DEFAULTS.language]).code;
    if (u.searchParams.get("hl") === code) return url;
    u.searchParams.set("hl", code);
    return u.toString();
  } catch { return url; }
}

/** The built-in shortcut for "lodica"; a rule the user added for the same word still wins. */
const LODICA_KEYWORD_URL = "https://github.com/bent-syntax/lodica-browser";
/** The site a typed word is set to open (Settings > Search > Search words), or null. */
function wordTarget(text) {
  const w = text.toLowerCase();
  const hit = (Array.isArray(p.searchWords) ? p.searchWords : []).find(r => r && typeof r.word === "string" && r.word.trim().toLowerCase() === w && typeof r.url === "string" && r.url.trim());
  if (hit) {
    const u = hit.url.trim();
    return SCHEMES.some(s => u.toLowerCase().startsWith(s)) ? u : "https://" + u;
  }
  return p.lodicaKeyword && w === "lodica" ? LODICA_KEYWORD_URL : null;
}
const isBareIp = hp => /^(\d{1,3}\.){3}\d{1,3}(:\d+)?$/.test(hp) || hp.startsWith("[");
const SCHEMES = ["http://", "https://", "about:", "file://", "data:", "view-source:", "lodica://", "chrome://"];
/** Turns typed text into a URL: keeps URLs, adds https:// to hosts, otherwise searches. */
function resolve(input, lodicaAvailable) {
  const t = (input || "").trim();
  if (!t) return "about:blank";
  const web = /^https?:\/\//i.test(t);
  if (SCHEMES.some(s => t.toLowerCase().startsWith(s)) && !(web && (/\s/.test(t) || !/^https?:\/\/[^\s/?#]/i.test(t)))) return t.replace(/^[a-z-]+:/i, m => m.toLowerCase());
  // A trailing "/" after a word forces a web search for it: no search word, keyword shortcut, preferred site or address reading.
  const forced = forcedSearchTerm(t);
  if (forced) return searchUrl(forced, lodicaAvailable);
  const word = wordTarget(t);
  if (word) return word;
  // Experimental: one word that names a site you already visit goes straight to the one you visit most (amazon -> amazon.de).
  if (p.sitePreference && /^[\p{L}\d-]{3,40}$/u.test(t)) { const site = require("./history").preferredHost(t); if (site) return site; }
  const hp = t.split(/[/?#]/)[0], hn = hp.replace(/:\d+$/, ""), hl = hn.replace(/\.$/, "");
  const portOk = !/:\d+$/.test(hp) || Number(hp.slice(hp.lastIndexOf(":") + 1)) <= 65535;
  const label = /^[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?$/u;
  const ip = /^(\d{1,3}\.){3}\d{1,3}$/.test(hn);
  const named = hl.includes(".") && hl.split(".").every(l => label.test(l)) && /\p{L}/u.test(hl.split(".").pop());
  const host = !t.includes(" ") && portOk && (hn === "localhost" || named || (ip && hn.split(".").every(n => n <= 255)) || /^\[[0-9a-f:]+\](:\d+)?$/i.test(hp));
  if (host) return withLanguage((hn === "localhost" || isBareIp(hp) ? "http://" : "https://") + t);
  return searchUrl(t, lodicaAvailable);
}

/** The word to search for when [t] is "word/" (a trailing slash on something that is not an address), else null. */
function forcedSearchTerm(t) {
  if (t.length < 2 || !t.endsWith("/")) return null;
  const body = t.slice(0, -1).trim();
  if (!body || body.includes("/") || /^localhost/i.test(body)) return null;
  if (!/\s/.test(body) && /[.:]/.test(body)) return null; // "github.com/" is still an address
  return body;
}

/** The web search for [t] with the chosen engine. */
function searchUrl(t, lodicaAvailable) {
  const want = p.search || "GOOGLE";
  let engine = ENGINES[want] || ENGINES.GOOGLE;
  if (want === "LODICA" && !lodicaAvailable) engine = ENGINES[p.searchFallback] || ENGINES.GOOGLE;
  return withLanguage(engine.query.replace("%s", encodeURIComponent(t)));
}

/** The query of a Lodica Search page, shown in the address bar instead of its URL. */
function searchQuery(url) {
  if (!url || !url.startsWith("lodica://search/search.html")) return null;
  try { return new URL(url).searchParams.get("q") || null; } catch { return null; }
}

const CHROME_MAJOR = String(process.versions.chrome || "141").split(".")[0];
/** Default desktop identity: plain Chrome on Windows, no "Electron" token, reduced version like real Chrome. */
const DEFAULT_UA = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_MAJOR}.0.0.0 Safari/537.36`;
function userAgentValue() { return (AGENTS[p.userAgent] || {}).value || DEFAULT_UA; }

/** Built-in site overrides. User entries in p.siteOverrides win, so an older saved prefs file never hides these. */
const BUILTIN_OVERRIDES = {
  "classic.minecraft.net": { desktopInput: true },
  "minecraft.net": { desktopInput: true },
};
/** Per-site override for a hostname (exact or parent domain), or null. */
function siteOverride(host) {
  const map = Object.assign({}, BUILTIN_OVERRIDES, p.siteOverrides);
  if (!map || typeof map !== "object" || !host) return null;
  const h = String(host).toLowerCase();
  for (const k of Object.keys(map)) {
    const key = k.toLowerCase();
    if ((h === key || h.endsWith("." + key)) && map[k] && typeof map[k] === "object") return map[k];
  }
  return null;
}

/** UA for a tab: sites marked desktopInput (keyboard-and-mouse games) always get the desktop identity, even in a mobile-site tab. */
function agentFor(tab, host) {
  if (tab && tab.desktop === false && !siteOverride(host || tab.host)?.desktopInput) return AGENTS.CHROME_ANDROID.value;
  return userAgentValue();
}

/** Client hints that match a UA string. null = the UA is not Chromium (Firefox/Safari send none). */
function clientHints(ua) {
  const m = /Chrome\/(\d+)/.exec(ua || "");
  if (!m || /Firefox\//.test(ua)) return null;
  const v = m[1], mobile = /Mobile/.test(ua), android = /Android/.test(ua);
  const brands = [`"Chromium";v="${v}"`, `"Not?A_Brand";v="8"`, `"Google Chrome";v="${v}"`];
  return {
    "sec-ch-ua": brands.join(", "),
    "sec-ch-ua-mobile": mobile ? "?1" : "?0",
    "sec-ch-ua-platform": android ? '"Android"' : '"Windows"',
    "sec-ch-ua-full-version-list": brands.map(b => b.replace(/v="(\d+)"/, 'v="$1.0.0.0"')).join(", "),
    "sec-ch-ua-platform-version": android ? '"14.0.0"' : '"10.0.0"',
    "sec-ch-ua-model": android ? '"K"' : '""',
  };
}
function acceptLanguage() {
  const a = LANGUAGES[p.language].accept;
  return a.map((l, i) => i === 0 ? l : `${l};q=${(1 - i * 0.1).toFixed(1)}`).join(",");
}

module.exports = {
  p, set, events, ENGINES, AGENTS, LANGUAGES, QUALITIES, qualityFor, setQuality, isLite, toggleLite,
  isForcedCompat, isCompat, setCompat, isTrusted, setTrusted, addDirect, withLanguage, resolve, searchQuery,
  wordTarget, LODICA_KEYWORD_URL, userAgentValue, siteOverride, agentFor, clientHints, DEFAULT_UA, acceptLanguage, bare,
};
