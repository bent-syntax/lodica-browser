// Tabs: one WebContentsView per tab, created lazily on select, discarded when idle.
const path = require("path");
const crypto = require("crypto");
const { WebContentsView, session, shell } = require("electron");
const store = require("./store");
const prefs = require("./prefs");
const relay = require("./relay");
const history = require("./history");
const errorpage = require("./errorpage");
const rs = require("./native").call;

const HOME = "lodica://search/search.html";
/** Last good favicons per host, so a navigation never blanks the icon while the page loads its own. */
const iconCache = new Map();
let LOGO = "data:image/png;base64," + require("fs").readFileSync(path.join(__dirname, "..", "ui", "logo.png")).toString("base64");
// The themed logo of the last run, so the tab icon does not swap from the stock mark to the themed one after start.
try { LOGO = "data:image/png;base64," + require("fs").readFileSync(path.join(require("electron").app.getPath("userData"), "theme-icon.png")).toString("base64"); } catch {}
const PRELOAD = path.join(__dirname, "..", "preload", "content.js");
const IDLE_MS = 10 * 60 * 1000;
const MAX_CLOSED = 10;

let deps = null, win = null, cur = null, locked = false;
let list = [];
let closed = []; // newest first: {title,url,entries,index,private}

const privSession = () => session.fromPartition("lodica-private");
const hostOf = u => { try { return new URL(u).hostname; } catch { return ""; } };
/** The own domain name (custom DNS rule) that points at this host, so the bar shows the name the user typed. */
function ownNameFor(host) {
  const rules = prefs.p.dnsRules;
  if (!host || !Array.isArray(rules)) return "";
  const h = host.toLowerCase();
  const r = rules.find(r => {
    const from = String(r && r.from || "").trim().toLowerCase(), to = String(r && r.to || "").trim();
    return from && !from.startsWith("*") && !from.startsWith(".") && hostOf(/^https?:\/\//i.test(to) ? to : "http://" + to).toLowerCase() === h;
  });
  return r ? String(r.from).trim() : "";
}
const alive = t => !!t.view && !t.view.webContents.isDestroyed();
const isHomeJs = u => !u || u === "about:blank" || (u.startsWith(HOME) && !/[?&]q=/.test(u));

function make(o = {}) {
  return {
    id: o.id || crypto.randomUUID(), url: o.url || HOME, title: o.title || "", lastUsed: o.lastUsed || Date.now(),
    archived: !!o.archived, entries: o.entries || [], index: o.index, private: !!o.private, view: null,
    host: hostOf(o.url), blocked: 0, audio: false, crashed: false, loading: false, progress: 0,
    desktop: prefs.p.desktopDefault, emailForm: false, emailFocus: false, icons: [], thumb: null,
  };
}

function persist() {
  store.save("tabs", () => ({
    current: cur && !cur.private ? cur.id : null,
    tabs: list.filter(t => !t.private).map(t => ({ id: t.id, url: t.url, title: t.title, lastUsed: t.lastUsed, archived: t.archived, entries: t.entries, index: t.index })),
    closed: closed.filter(c => !c.private),
  }), 1000);
  deps?.onChange?.();
}

function snapshot(t) {
  if (!alive(t)) return;
  const nh = t.view.webContents.navigationHistory;
  try {
    t.entries = nh.getAllEntries().filter(e => e.url && !e.url.startsWith("devtools:"));
    t.index = Math.min(nh.getActiveIndex(), t.entries.length - 1);
  } catch { /* view going away */ }
}

function byContents(wc) { return wc ? list.find(t => t.view && t.view.webContents === wc) || null : null; }
function all() { return list; }
function current() { return cur; }
function open() { return list.filter(t => !t.archived); }

function info(t) {
  if (!t) return null;
  const wc = alive(t) ? t.view.webContents : null;
  const nh = wc?.navigationHistory;
  const home = isHome(t.url);
  const q = prefs.searchQuery(t.url);
  return {
    id: t.id, url: t.url, display: home ? "" : (q ?? t.url), title: t.title || (home ? "New tab" : t.url),
    loading: t.loading, progress: t.progress, canBack: !!nh?.canGoBack(), canForward: !!nh?.canGoForward(),
    private: t.private, host: t.host, https: t.url.startsWith("https://") || t.url.startsWith("lodica://"),
    blocked: t.blocked, trusted: prefs.isTrusted(t.host), lite: prefs.isLite(t.host), compat: prefs.isCompat(t.host),
    desktop: t.desktop, emailForm: t.emailForm, emailFocus: t.emailFocus, routed: relay.routed(t.url),
    audio: t.audio, zoom: wc ? Math.round(100 * Math.pow(1.2, wc.getZoomLevel())) : 100, speed: prefs.p.speed, quality: prefs.qualityFor(t.host) ?? prefs.p.quality,
    origin: home ? "" : (ownNameFor(t.host) || (prefs.p.showRedirectOrigin ? t.origin || "" : "")),
    split: inSplit(t), crashed: t.crashed, locked: locked && t.private, home, lastUsed: t.lastUsed, archived: t.archived,
  };
}

function pushTab(t) { if (t && t === cur) deps.ui.push("tab", info(t)); }
function pushCount() {
  const o = open();
  deps.ui.push("tabs", { count: o.filter(t => !t.private).length, privateCount: o.filter(t => t.private).length });
}

function createView(t) {
  const view = new WebContentsView({
    webPreferences: {
      preload: PRELOAD, sandbox: true, contextIsolation: true, nodeIntegrationInSubFrames: false,
      session: t.private ? privSession() : session.defaultSession,
      additionalArguments: t.private ? ["--lodica-private"] : [],
    },
  });
  view.setBackgroundColor("#ffffff");
  t.view = view;
  t.crashed = false;
  wire(t, view.webContents);
  deps.onView?.(t, view.webContents);
  const wc = view.webContents;
  if (t.entries.length) {
    const index = Number.isInteger(t.index) && t.index >= 0 && t.index < t.entries.length ? t.index : undefined;
    wc.navigationHistory.restore({ entries: t.entries, index }).catch(() => {});
  } else wc.loadURL(pdfViewerUrl(t.url) || t.url).catch(() => {});
  // A restored history can fail without a sound and leave a blank page: load the plain address if nothing arrived.
  if (t.entries.length) setTimeout(() => {
    if (t.view !== view || wc.isDestroyed() || wc.isLoading()) return;
    const u = wc.getURL();
    if ((!u || u === "about:blank") && t.url && t.url !== "about:blank") wc.loadURL(pdfViewerUrl(t.url) || t.url).catch(() => {});
  }, 3000);
}

// Main-frame links to a .pdf open in the bundled viewer instead of Chromium's. A .docx is converted to a PDF first.
function pdfViewerUrlJs(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (!/^(https?|file):$/.test(u.protocol) || !/\.(pdf|docx)$/i.test(u.pathname)) return null;
  if (/\.docx$/i.test(u.pathname)) return "lodica://pdf/web/docxedit.html?u=" + encodeURIComponent(url);
  const file = "lodica://pdf/f?u=" + encodeURIComponent(url);
  return "lodica://pdf/web/viewer.html?file=" + encodeURIComponent(file);
}

function wire(t, wc) {
  // window.open with features (or a blank target, like mail composers) gets a real top-level window with a live
  // opener, as in other browsers. Denying it returns null to the page, which hangs sites such as Smartschool.
  const handleOpen = ({ url, disposition, features }) => {
    if (disposition === "new-window" || !url || url === "about:blank") {
      // Keep the size the page asked for: games such as Smartschool's lay out for it and scroll inside it.
      const size = /\b(width|height)\s*=/i.test(features || "") ? {} : { width: 900, height: 700 };
      return { action: "allow", overrideBrowserWindowOptions: { autoHideMenuBar: true, backgroundColor: "#ffffff", ...size } };
    }
    if (/^(https?|lodica):/i.test(url)) create({ url, private: t.private, background: disposition === "background-tab", after: t.id });
    return { action: "deny" };
  };
  const adopt = (src, owner) => {
    src.setWindowOpenHandler(d => {
      if (!require("./net").popupBlocked(d.url, src.getURL())) return handleOpen(d);
      // A tapped link lands here too, so there is always a way to open it.
      deps.ui.toast("Pop-up blocked: " + hostOf(d.url), "Open").then(ok => { if (ok) handleOpen({ ...d, disposition: "foreground-tab" }); });
      return { action: "deny" };
    });
    src.on("did-create-window", win => {
      win.setMenuBarVisibility(false);
      popupWins.add(win);
      win.once("closed", () => popupWins.delete(win));
      // Like tabs after a swipe: a page that appears under a still cursor drops wheel events until a mouse move.
      win.webContents.once("did-finish-load", () => {
        try {
          const p = require("electron").screen.getCursorScreenPoint(), c = win.getContentBounds();
          win.webContents.sendInputEvent({ type: "mouseMove", x: Math.max(0, p.x - c.x), y: Math.max(0, p.y - c.y) });
        } catch { /* window closing */ }
      });
      adopt(win.webContents, owner);
      owner.once("destroyed", () => { if (!win.isDestroyed()) win.close(); });
    });
  };
  adopt(wc, wc);
  wc.on("focus", () => focusPane(t));
  wc.on("page-favicon-updated", (_, favicons) => {
    if (!Array.isArray(favicons) || !favicons.length) return;
    t.icons = favicons.slice(0, 8);
    if (t.host) { iconCache.set(t.host, t.icons); if (iconCache.size > 200) iconCache.delete(iconCache.keys().next().value); }
    if (t.host && !t.private) require("./search").rememberTabIcons(t.host, t.icons);
    pushCount();
  });
  wc.on("page-title-updated", (_, title) => {
    t.title = title;
    if (!t.private) history.title(t.url, title);
    persist(); pushTab(t);
  });
  wc.on("did-start-navigation", d => {
    if (d.isMainFrame && !d.isSameDocument) {
      t.navStart = d.url;
      if (!t.private && d.url.startsWith("lodica://search/")) require("./search").prefetchUrl(d.url);
    }
  });
  wc.on("zoom-changed", () => pushTab(t)); // Ctrl + wheel
  wc.on("did-navigate", (_, navUrl) => {
    const isErr = errorpage.isErrorUrl(navUrl);
    let url = isErr ? errorpage.failedOf(navUrl) || t.url : navUrl;
    if (isSettingsUrl(url)) url = SETTINGS;
    Object.assign(t, { url, host: hostOf(url), blocked: 0, emailForm: false, emailFocus: false, icons: iconCache.get(hostOf(url)) || [], crashed: false, failUrl: isErr ? url : null });
    const from = t.navStart ? hostOf(t.navStart) : "";
    t.origin = !isErr && /^https?:/i.test(t.navStart || "") && from && from !== t.host ? from : "";
    t.navStart = null;
    snapshot(t);
    if (!t.private && !isErr) history.add(url);
    persist(); pushTab(t);
    require("./live").fromUrl(navUrl);
    require("./qrhover").invalidate(wc); // a decoded QR belongs to the old page, never reuse it after navigation
  });
  wc.on("did-navigate-in-page", (_, url, isMainFrame) => {
    if (!isMainFrame) return;
    require("./live").fromUrl(url);
    if (isSettingsUrl(url)) url = SETTINGS;
    t.url = url; t.host = hostOf(url);
    t.origin = "";
    snapshot(t);
    if (!t.private) history.add(url, t.title);
    persist(); pushTab(t);
    require("./qrhover").invalidate(wc);
  });
  wc.on("did-start-loading", () => { t.loading = true; t.progress = 0.1; pushTab(t); });
  wc.on("dom-ready", () => { t.progress = 0.7; pushTab(t); });
  wc.on("did-stop-loading", () => { t.loading = false; t.progress = 1; snapshot(t); pushTab(t); });
  wc.on("did-fail-load", (_, code, desc, url, isMainFrame) => {
    if (!isMainFrame || code === -3) return;
    // The load that was cancelled on purpose because the built-in PDF viewer takes the address over: no error page, the viewer is already loading.
    if (global.lodicaPdfTaken && global.lodicaPdfTaken.delete(url)) return;
    t.loading = false; t.progress = 1;
    if (!errorpage.isErrorUrl(url) && !errorpage.isActionUrl(url) && /^(https?|file):/i.test(url)) {
      if (!t.private) errorpage.crashLog({ kind: "load-failed", reason: desc + " (" + code + ")", url });
      t.failedFile = url;
      setImmediate(() => { if (!wc.isDestroyed()) wc.loadURL(errorpage.url(code, desc, url)).catch(() => {}); });
    } else if (t === cur) deps.ui.toast("Could not load page (" + desc + ")");
    pushTab(t);
  });
  const toViewer = e => {
    const v = pdfViewerUrl(e.url);
    if (!v) return false;
    e.preventDefault();
    wc.loadURL(v).catch(() => {});
    return true;
  };
  wc.on("will-redirect", toViewer);
  wc.on("will-navigate", e => {
    if (isSettingsUrl(e.url)) { e.preventDefault(); create({ url: SETTINGS }); return; }
    if (toViewer(e)) return;
    if (/^lodica:\/\/search\/search\.html\?/.test(e.url) && !(wc.getURL() || "").startsWith("lodica:")) { e.preventDefault(); wc.loadURL(e.url).catch(() => {}); return; }
    if (!errorpage.isActionUrl(e.url)) return;
    e.preventDefault();
    const { action, url } = errorpage.parseAction(e.url);
    // Any page can link to these addresses, so they only count on the error page itself, and a local file only when that file just failed here.
    if (!errorpage.isErrorUrl(wc.getURL()) || !(/^https?:/i.test(url) || (/^file:/i.test(url) && url === t.failedFile))) return;
    if (action === "retry") wc.loadURL(url).catch(() => {});
    else if (action === "noblock") { t.noBlock = hostOf(url); wc.loadURL(url).catch(() => {}); }
    else if (action === "external" && /^https?:/i.test(url)) shell.openExternal(url);
  });
  wc.on("render-process-gone", (_, details) => {
    const reason = details?.reason || "unknown";
    errorpage.crashLog({ kind: "render-process-gone", reason, exitCode: details?.exitCode, url: t.private ? "" : t.url });
    if (reason === "clean-exit") return;
    t.loading = false;
    const now = Date.now();
    t.crashTimes = (t.crashTimes || []).filter(x => now - x < 60000);
    t.crashTimes.push(now);
    if (t.crashTimes.length > 3) { t.crashed = true; pushTab(t); return; }
    // Auto-reload; the window itself is unaffected by a tab's renderer dying.
    setImmediate(() => {
      if (wc.isDestroyed()) return;
      try { wc.reload(); } catch { t.crashed = true; }
      pushTab(t);
    });
    t.crashed = true;
    pushTab(t);
  });
  wc.on("media-started-playing", () => { t.audio = true; pushTab(t); });
  wc.on("media-paused", () => { t.audio = false; pushTab(t); });
  wc.on("context-menu", (_, p) => {
    if (t !== cur) return;
    deps.ui.push("context", {
      x: p.x, y: p.y, linkURL: p.linkURL, srcURL: p.srcURL, mediaType: p.mediaType,
      selectionText: p.selectionText, editable: p.isEditable,
    });
  });
  wc.on("found-in-page", (_, r) => { if (t === cur) deps.ui.push("find", { cur: r.activeMatchOrdinal, total: r.matches }); });
}

function capture(t) {
  if (!alive(t) || t.crashed) return Promise.resolve(t.thumb);
  return t.view.webContents.capturePage()
    .then(img => { if (!img.isEmpty()) t.thumb = img.resize({ width: 320, quality: "good" }).toDataURL(); return t.thumb; })
    .catch(() => t.thumb);
}

let shown = null;
// Split view: two tabs side by side. `a` is the left pane, `b` the right one.
let split = null; // { a: tabId, b: tabId, ratio }
let shownOther = null, dividerOn = false;
const GAP = 14;

function inSplit(t) { return !!split && !!t && (t.id === split.a || t.id === split.b); }
function partner() {
  if (!split || !cur || !inSplit(cur)) return null;
  const id = cur.id === split.a ? split.b : split.a;
  const t = list.find(x => x.id === id);
  return t && !t.archived && t.private === cur.private ? t : null;
}

function splitRectsJs(r, ratio) {
  const w = Math.max(0, r.width - GAP), left = Math.round(w * ratio);
  return {
    a: { x: r.x, y: r.y, width: left, height: r.height },
    gap: { x: r.x + left, y: r.y, width: GAP, height: r.height },
    b: { x: r.x + left + GAP, y: r.y, width: w - left, height: r.height },
  };
}

function place() {
  if (!shown) return;
  const r = deps.ui.radius();
  shown.setBorderRadius(r);
  if (!shownOther) { shown.setBounds(deps.ui.pageBounds()); return; }
  shownOther.setBorderRadius(r);
  const rc = splitRects();
  const curIsA = cur.id === split.a;
  shown.setBounds(curIsA ? rc.a : rc.b);
  shownOther.setBounds(curIsA ? rc.b : rc.a);
  deps.divider?.setBounds(rc.gap);
}

function show() {
  const want = cur && alive(cur) && !(locked && cur.private) ? cur.view : null;
  const mate = want ? partner() : null;
  if (mate && !alive(mate)) createView(mate);
  const other = mate && alive(mate) ? mate.view : null;
  for (const v of [shown, shownOther]) {
    if (v && v !== want && v !== other) { try { win.contentView.removeChildView(v); } catch { /* destroyed */ } }
  }
  shown = want; shownOther = other;
  if (other) win.contentView.addChildView(other);
  if (want) win.contentView.addChildView(want);
  if (deps.divider) {
    if (other && !dividerOn) { win.contentView.addChildView(deps.divider); dividerOn = true; }
    if (!other && dividerOn) { try { win.contentView.removeChildView(deps.divider); } catch { /* gone */ } dividerOn = false; }
    if (other) win.contentView.addChildView(deps.divider);
  }
  place();
  deps.raise();
  if (deps.ui.mode === "dock") raisePage();
}

function fit() { place(); }
/** Put the page views above the chrome view (docked side panel open): bounds exclude bar and dock, so only the page gains clicks. */
function raisePage() {
  if (!win || win.isDestroyed()) return;
  for (const v of [shownOther, shown]) if (v) { try { win.contentView.addChildView(v); } catch { /* gone */ } }
  if (shownOther && deps.divider) win.contentView.addChildView(deps.divider);
}

function endSplit() {
  if (!split) return false;
  split = null;
  show(); pushCount(); pushTab(cur);
  return true;
}

/** Pair the current tab with another one (default: the most recently used). */
function splitWith(id) {
  if (!cur || cur.private && locked) return false;
  let mate = id ? list.find(x => x.id === id && !x.archived) : neighbor(cur);
  if (!mate || mate === cur || mate.private !== cur.private) {
    if (id) return false;
    create({ private: cur.private, background: true });
    mate = list[list.indexOf(cur) + 1];
    if (!mate) return false;
  }
  split = { a: cur.id, b: mate.id, ratio: 0.5 };
  show(); pushCount(); pushTab(cur); persist();
  return true;
}

function toggleSplit() { return split ? endSplit() : splitWith(); }

function setSplitRatio(r) {
  if (!split || !Number.isFinite(r)) return false;
  split.ratio = Math.min(0.85, Math.max(0.15, r));
  place();
  return true;
}

/** Called when a pane gets keyboard focus (a click inside it). */
function focusPane(t) {
  if (!inSplit(t) || !inSplit(cur) || t === cur) return;
  select(t.id);
}

function destroy(t) {
  if (!t.view) return;
  snapshot(t);
  const v = t.view;
  t.view = null; t.audio = false; t.loading = false;
  if (shown === v) { try { win.contentView.removeChildView(v); } catch { /* gone */ } shown = null; }
  if (shownOther === v) { try { win.contentView.removeChildView(v); } catch { /* gone */ } shownOther = null; }
  try { if (!v.webContents.isDestroyed()) v.webContents.close(); } catch { /* gone */ }
}

function select(id) {
  const t = list.find(x => x.id === id);
  if (!t) return null;
  if (t.archived) t.archived = false;
  const prev = cur;
  if (prev && prev !== t) capture(prev);
  cur = t;
  t.lastUsed = Date.now();
  // Leaving a private tab for a normal one locks private tabs again.
  const relock = !!prev && prev.private && !t.private && !locked;
  if (relock) locked = true;
  if (!alive(t) && !(locked && t.private)) createView(t);
  show();
  if (relock) deps.ui.push("locked", { on: list.some(x => x.private && !x.archived) });
  if (shown) { shown.webContents.focus(); try { shown.webContents.invalidate(); } catch { /* gone */ } }
  deps.ui.push("find", { cur: 0, total: 0 });
  pushTab(t); pushCount(); persist();
  return info(t);
}

const SETTINGS = "lodica://settings";
const isSettingsUrlJs = u => /^lodica:\/\/settings\/?$/i.test(String(u || "").trim());

function create(o = {}) {
  if (isSettingsUrl(o.url)) {
    const s = list.find(x => !x.archived && !x.private && isSettingsUrl(x.url));
    if (s) return select(s.id);
    o = { url: SETTINGS };
  }
  // A first private tab has nothing to protect, so it opens unlocked.
  if (o.private && !list.some(x => x.private && !x.archived)) locked = false;
  // A blank tab is already open: move it to the end instead of opening another.
  if (!o.url && !o.background) {
    const blank = list.find(x => !x.archived && !!x.private === !!o.private && x.url === HOME);
    if (blank) {
      list = list.filter(x => x !== blank);
      list.push(blank);
      return select(blank.id);
    }
  }
  const t = make({ url: o.url || HOME, private: !!o.private });
  // Links and redirects open beside the tab they came from; a plain new tab still goes rightmost.
  const at = o.after ? list.findIndex(x => x.id === o.after) : -1;
  if (at >= 0) list.splice(at + 1, 0, t); else list.push(t);
  if (o.background) {
    createView(t);
    pushCount(); persist();
    deps.ui.toast("Opened in background");
    return info(t);
  }
  return select(t.id);
}

/** Clone a tab with its history and put the copy immediately to its right. */
function duplicate(id) {
  const s = list.find(x => x.id === (id ?? cur?.id));
  if (!s) return null;
  snapshot(s);
  const t = make({ url: s.url, title: s.title, entries: s.entries.slice(), index: s.index, private: s.private });
  list.splice(list.indexOf(s) + 1, 0, t);
  return select(t.id);
}

function neighbor(t) {
  const o = open().filter(x => x !== t);
  const same = o.filter(x => x.private === t.private);
  // Closing a normal tab never lands on a private one: it is locked and would ask to be unlocked, so a fresh normal tab opens instead.
  const pool = same.length || !t.private ? same : o;
  return pool.sort((a, b) => b.lastUsed - a.lastUsed)[0] || null;
}

function close(id) {
  const t = list.find(x => x.id === (id ?? cur?.id));
  if (!t) return false;
  snapshot(t);
  if (!isHome(t.url)) {
    closed.unshift({ title: t.title, url: t.url, entries: t.entries, index: t.index, private: t.private });
    closed = closed.slice(0, MAX_CLOSED);
  }
  deps.helper?.forgetTab(t);
  const wasSplit = inSplit(t);
  if (wasSplit) split = null;
  destroy(t);
  list = list.filter(x => x !== t);
  if (wasSplit && cur !== t) show();
  if (cur === t) {
    cur = null;
    const n = neighbor(t);
    if (n) select(n.id); else create({});
  }
  pushCount(); persist();
  return true;
}

function reopen(index = 0) {
  const c = closed[index];
  if (!c) return null;
  closed.splice(index, 1);
  const t = make({ url: c.url, title: c.title, entries: c.entries, index: c.index, private: c.private });
  list.push(t);
  return select(t.id);
}
const undoClose = () => reopen(0);

// Put tab `id` where tab `toId` is now.
function move(id, toId) {
  const a = list.findIndex(x => x.id === id), b = list.findIndex(x => x.id === toId);
  if (a < 0 || b < 0 || a === b) return false;
  const [t] = list.splice(a, 1);
  list.splice(b, 0, t);
  pushCount(); persist();
  return true;
}

function closeAll(priv) {
  for (const t of list.filter(x => x.private === !!priv && !x.archived)) {
    if (inSplit(t)) split = null;
    deps.helper?.forgetTab(t);
    destroy(t);
  }
  list = list.filter(x => !(x.private === !!priv && !x.archived));
  if (priv) closed = closed.filter(c => !c.private);
  if (!cur || !list.includes(cur)) {
    cur = null;
    // After closing normal tabs, show another normal tab (never a locked private one); after closing private tabs, anything.
    const n = open().filter(x => priv || !x.private).sort((a, b) => b.lastUsed - a.lastUsed)[0];
    if (n) select(n.id); else create({});
  }
  pushCount(); persist();
  return true;
}

function archive(id) {
  const t = list.find(x => x.id === id);
  if (!t || t.private) return false;
  snapshot(t);
  if (inSplit(t)) split = null;
  destroy(t);
  t.archived = true;
  if (cur === t) {
    cur = null;
    const n = neighbor(t);
    if (n) select(n.id); else create({});
  }
  pushCount(); persist();
  return true;
}

function restore(id) { return select(id) ? true : false; }

function deleteArchived(id) {
  const n = list.length;
  list = list.filter(x => !(x.id === id && x.archived));
  persist();
  return list.length !== n;
}
function clearArchived() { list = list.filter(x => !x.archived); persist(); return true; }

function autoArchive(days) {
  if (!days || days <= 0) return 0;
  const cut = Date.now() - days * 86400000;
  const old = list.filter(t => !t.archived && !t.private && t !== cur && !inSplit(t) && t.lastUsed < cut);
  for (const t of old) { destroy(t); t.archived = true; }
  if (old.length) { pushCount(); persist(); }
  return old.length;
}

// No icon reported yet: guess the site's /favicon.ico so every http(s) tab shows one.
function fallbackIconJs(u) {
  try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.origin + "/favicon.ico" : null; } catch { return null; }
}

const pdfViewerUrl = rs ? url => rs("tabs:pdfViewerUrl", { url }) : pdfViewerUrlJs;
const isHome = rs ? u => rs("tabs:isHome", { url: u || "" }) : isHomeJs;
const isSettingsUrl = rs ? u => rs("tabs:isSettingsUrl", { url: String(u || "") }) : isSettingsUrlJs;
const fallbackIcon = rs ? u => rs("tabs:fallbackIcon", { url: String(u || "") }) : fallbackIconJs;
const splitRects = () => {
  const r = deps.ui.pageBounds();
  return rs ? rs("tabs:splitRects", { bounds: r, ratio: split.ratio, gap: GAP }) : splitRectsJs(r, split.ratio);
};
const _js = { pdfViewerUrl: pdfViewerUrlJs, isHome: isHomeJs, isSettingsUrl: isSettingsUrlJs, fallbackIcon: fallbackIconJs, splitRects: splitRectsJs, GAP };

/** Tab icon of the Lodica start page, re-rendered in the theme colours. */
function setLogo(png) { LOGO = "data:image/png;base64," + png.toString("base64"); }

function listing() {
  const byRecent = (a, b) => b.lastUsed - a.lastUsed;
  return {
    tabs: open().map(t => ({ ...info(t), current: t === cur, icon: ((t.url || "").startsWith("lodica://search/") || isSettingsUrl(t.url)) ? LOGO : t.private ? "" : (t.icons && t.icons[0]) || fallbackIcon(t.url) })),
    archived: list.filter(t => t.archived).sort(byRecent).map(info),
    closed: closed.map(c => ({ title: c.title || c.url, url: c.url })),
  };
}

async function thumb(id) {
  const t = list.find(x => x.id === id);
  if (!t) return null;
  if (t === cur) await capture(t);
  return t.thumb || null;
}

function discardIdle() {
  if (!prefs.p.ramSaving) return;
  const cut = Date.now() - IDLE_MS;
  for (const t of list) {
    if (t === cur || inSplit(t) || !t.view || t.audio || t.lastUsed > cut) continue;
    destroy(t);
  }
}

function setLocked(on) {
  locked = !!on;
  show();
  if (cur) pushTab(cur);
  deps.ui.push("locked", { on: locked && list.some(t => t.private && !t.archived) });
}
const isLocked = () => locked;

function cycle(dir) {
  const o = open();
  if (o.length < 2 || !cur) return;
  const i = o.indexOf(cur);
  select(o[(i + dir + o.length) % o.length].id);
}

function wcOf(t = cur) { return t && alive(t) ? t.view.webContents : null; }

function load(url, t = cur) {
  if (!t) return;
  if (isSettingsUrl(url)) { create({ url: SETTINGS }); return; }
  if (!alive(t)) {
    t.url = url; t.entries = []; t.index = undefined;
    if (!(locked && t.private)) { createView(t); show(); }
    return;
  }
  t.view.webContents.loadURL(pdfViewerUrl(url) || url).catch(() => {});
}

function go(text) {
  if (isSettingsUrl(text)) { create({ url: SETTINGS }); return true; }
  if (cur && !cur.private && prefs.p.historySuggest) history.addSearch(text);
  const url = prefs.resolve(String(text || ""), relay.available);
  load(url);
  wcOf()?.focus();
  return true;
}

function back() { const w = wcOf(); if (w?.navigationHistory.canGoBack()) w.navigationHistory.goBack(); }
function forward() { const w = wcOf(); if (w?.navigationHistory.canGoForward()) w.navigationHistory.goForward(); }
function stop() { wcOf()?.stop(); }
function home() { load(HOME); }
function reload(hard) {
  if (!cur) return;
  if (cur.crashed || !alive(cur)) { destroy(cur); createView(cur); show(); return; }
  if (cur.failUrl) { cur.view.webContents.loadURL(cur.failUrl).catch(() => {}); return; }
  if (hard) cur.view.webContents.reloadIgnoringCache(); else cur.view.webContents.reload();
}
function refresh() { if (cur) pushTab(cur); }

function init(d) {
  deps = d; win = d.win;
  const saved = store.load("tabs", { current: null, tabs: [], closed: [] });
  list = (Array.isArray(saved.tabs) ? saved.tabs : []).filter(t => t && t.url).map(make);
  closed = Array.isArray(saved.closed) ? saved.closed.filter(c => c && c.url).slice(0, MAX_CLOSED) : [];
  setInterval(discardIdle, 60 * 1000).unref?.();
  const start = list.find(t => t.id === saved.current && !t.archived) || open().sort((a, b) => b.lastUsed - a.lastUsed)[0];
  if (start) select(start.id); else create({});
}

/** Real popup windows (for example a school mail composer) that pages opened; the AI agent can read and control them. */
const popupWins = new Set();
const popups = () => [...popupWins].filter(w => !w.isDestroyed());

module.exports = {
  raisePage,
  popups,
  HOME, init, byContents, all, current, open, info, listing, select, create, duplicate, move, newTab: create, close, reopen,
  undoClose, closeAll, archive, setLogo, restore, deleteArchived, clearArchived, autoArchive, thumb, setLocked,
  _js, isLocked, cycle, splitWith, toggleSplit, endSplit, setSplitRatio, isSplit: () => !!split, go, load, back, forward, stop, home, reload, refresh, fit, show, wcOf, pushTab, persist,
};
