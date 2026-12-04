"use strict";
// Startup: init state from main, render the bar, subscribe to events, keyboard shortcuts.

function handleEscape() {
  const L = topLayer();
  if (L && !L.screen) return escTop();
  if (S.mode === "edit") { exitEdit(); return true; }
  if (S.mode === "find") { closeFind(); return true; }
  return false;
}

function runShortcut(name) {
  switch (name) {
    case "address": closeAll(true); enterEdit(); break;
    case "find": closeAll(true); openFind(); break;
    case "switcher": openSwitcher(!!S.tab.private); break;
    case "menu": openMenu(); break;
    case "escape": handleEscape(); break;
    case "settings": openSettings(); break;
    case "history": openHistory(); break;
    case "downloads": openDownloads(); break;
    case "passwords": openPasswords(); break;
    case "chat": if (ROOM.L) ROOM.L.close(); else if (S.relayAvail) openRoom(); break;
    case "assistant": inv("ai.pageCtx").then((c) => openAiAnswer("", c || "")); break;
    case "notebook": if (NB.L) NB.L.close(); else if (S.relayAvail) openNotebook(); break;
  }
}

// main asks for a sheet by name.
function openSheet(d) {
  const name = d && d.name, data = (d && d.data) || {};
  const map = {
    reader: openReader, inbox: openInbox, history: openHistory, downloads: openDownloads,
    passwords: openPasswords, meter: openMeter, remind: openRemind, speed: openVideoSpeed,
    quality: openVideoQuality, closed: openClosed, memory: openAiMemory, menu: openMenu,
    settings: () => openSettings(data.section || (typeof data === "string" ? data : undefined)),
    switcher: () => openSwitcher(!!(data.private != null ? data.private : S.tab.private)),
    aichat: () => openAiChat(),
    ai: () => openAiAnswer(data.q || data.text || "", data.ctx || ""),
    preview: () => data.url && openPreview(data.url),
    music: () => openMusic(),
  };
  const fn = map[name];
  if (fn) fn(); else console.warn("unknown sheet", name);
}

function onTab(d) {
  if (!d) return;
  const prevId = S.tab && S.tab.id;
  S.tab = d;
  if (prevId !== d.id && S.mode === "find") closeFind(true);
  if (prevId !== d.id && S.mode === "edit") exitEdit();
  if (isSettingsTab(d)) { if (!SET.L) { const s = SET.section; SET.section = undefined; showSettings(s); } }
  else if (SET.L) SET.L.close();
  renderBar();
  refreshSwitcher();
  checkCrash();
  checkLock();
}

function onToast(d) {
  if (!d || !d.text) return;
  if (d.action && d.id != null) {
    let answered = false;
    toast({ text: d.text, ms: 8000, actions: [{ label: d.action, fn: () => { answered = true; inv("prompt.answer", d.id, true); } }],
      onGone: () => { if (!answered) inv("prompt.answer", d.id, false); } });
  } else toast(d.text);
}

function subscribe() {
  const on = (ev, fn) => window.lodica.on(ev, (d) => { try { fn(d); } catch (e) { console.warn("event " + ev, e); } });
  on("tab", onTab);
  on("tabs", (d) => { S.tabs = d || S.tabs; renderBar(); refreshSwitcher(); });
  on("find", (d) => { S.find = d || { cur: 0, total: 0 }; updateFindCount(); });
  on("toast", onToast);
  on("live", liveUpdate);
  on("prompt", onPrompt);
  on("context", openContext);
  on("qrDecoded", showQrDecoded);
  on("qrDecodedOpen", openDecoded);
  on("music", renderMusic);
  on("clipboard", onClipboard);
  on("mail", onMail);
  on("prefs", (d) => { if (d) S.prefs = Object.assign({}, d, { sysAccent: "sysAccent" in d ? d.sysAccent : S.prefs && S.prefs.sysAccent }); loadKeys(); applyTheme(); refreshSettings(); renderBar(); });
  on("testsession", onTestSession);
  on("relay", (d) => { S.relay = Object.assign({}, S.relay, d || {}); refreshInbox(); refreshSettings(); });
  on("downloads", (list) => { dlRing(list); refreshDownloads(list); });
  on("openRoom", (r) => { openRoom(); if (r) inv("room.select", r); });
  on("unread", (u) => { const was = (S.unread && S.unread.count) || 0; S.unread = u || { count: 0, room: null }; if (!was && S.unread.count) S.unreadNew = true; if (was !== S.unread.count) renderBar(); });
  on("room", (d) => { ROOM.state = d || ROOM.state; if (ROOM.L) roomRender(); });
  on("ai.chats", (c) => { CHAT.chats = c || []; if (CHAT.L && !CHAT.busy) chatRender(); });
  on("ai", (d) => { S.ai = Object.assign({}, S.ai, d || {}); refreshSettings(); });
  // Opening the dedicated AI view closes the docked remote panels; they are separate views and must not overlap.
  on("aipanel", (d) => {
    if (!d || !d.open) return;
    closeSidePanels("aipanel");
  });
  on("shortcut", (d) => runShortcut(typeof d === "string" ? d : d && d.name));
  on("sheet", openSheet);
  on("overlay", onMainOverlay);
  on("locked", onLocked);
}

// Keys while the UI view has focus (page-focused keys arrive as "shortcut" events from main).
// The combo -> action map comes from main (rebindable) and is refreshed when prefs change.
const KEYS = { map: {}, ui: new Set(["address", "find", "switcher", "menu", "settings", "history", "downloads", "notebook"]) };
const loadKeys = () => inv("keys.list").then((r) => { if (r && r.map) KEYS.map = r.map; }).catch(() => {});
loadKeys();

const comboOf = (e) => {
  const k = e.key;
  if (["Control", "Shift", "Alt", "Meta"].includes(k)) return "";
  const name = k === " " ? "Space" : k.length === 1 ? k.toUpperCase() : k;
  return [(e.ctrlKey || e.metaKey) && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", name].filter(Boolean).join("+");
};

document.addEventListener("keydown", (e) => {
  if (e.defaultPrevented || e.isComposing) return; // already handled by an input (edit/find/dialog)
  if (e.key === "Escape") { if (handleEscape()) { e.preventDefault(); e.stopPropagation(); } return; }
  if (SET.capture && SET.capture(e)) return; // key-capture row in Settings → Keybinds
  const id = KEYS.map[comboOf(e)];
  if (!id) return;
  if (id === "closeTab" && topLayer()) return;
  e.preventDefault(); e.stopPropagation();
  if (KEYS.ui.has(id)) runShortcut(id); else inv("key.act", id);
});

const applyTheme = () => {
  const t = (S.prefs && S.prefs.theme) || "system";
  document.documentElement.dataset.theme = t;
  applyCustom(document.documentElement, t, S.prefs && S.prefs.customTheme, S.prefs && S.prefs.sysAccent);
  document.documentElement.style.setProperty("--ui-a", "1");
  document.documentElement.style.setProperty("--ui-blur", S.prefs && S.prefs.uiBlur ? "18px" : "0px");
  const P = S.prefs || {}, bt = !P.barBottom;
  const side = P.vertTabs ? (P.vertCollapsed ? 52 : Math.min(480, Math.max(200, P.vertWidth || 256))) : 0;
  document.body.classList.toggle("bt", bt);
  document.body.classList.toggle("frameless", !!S.frameless);
  document.body.classList.toggle("vtabs", !!P.vertTabs);
  document.documentElement.style.setProperty("--side", side + "px");
  document.documentElement.style.setProperty("--dock-y", (P.vertTabs ? 0 : 44) + "px");
  document.documentElement.style.setProperty("--bar-h", (P.vertTabs ? 52 : 44) + "px");
  reportColors();
  applyPlugin();
};

// Community theme plugin: its variables and stylesheet go on top of the chosen theme.
let pluginVars = [], pluginKey = "";
const applyPlugin = async () => {
  const id = (S.prefs && S.prefs.themePlugin) || "";
  const p = id ? await inv("plugins.active") : null;
  const key = p ? JSON.stringify(p) : "";
  if (key === pluginKey) return;
  pluginKey = key;
  const root = document.documentElement;
  for (const k of pluginVars) root.style.removeProperty(k);
  pluginVars = p ? Object.keys(p.vars) : [];
  for (const k of pluginVars) root.style.setProperty(k, p.vars[k]);
  let el = document.getElementById("plugin-css");
  if (!el) { el = document.createElement("style"); el.id = "plugin-css"; document.head.append(el); }
  el.textContent = p ? p.css : "";
  reportColors();
};

// Tells main the theme's kite colors so the window icon follows the theme.
let lastColors = "";
const reportColors = () => requestAnimationFrame(() => {
  const cs = getComputedStyle(document.documentElement);
  const probe = document.createElement("i");
  const hex = v => { v = v.trim(); if (v && !v.startsWith("#")) { probe.style.color = v; document.body.append(probe); const r = /(\d+)[, ]+(\d+)[, ]+(\d+)/.exec(getComputedStyle(probe).color); probe.remove(); if (r) v = "#" + [r[1], r[2], r[3]].map(n => (+n).toString(16).padStart(2, "0")).join(""); } const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v.trim()); if (!m) return ""; const x = m[1]; return "#" + (x.length === 3 ? [...x].map(c => c + c).join("") : x); };
  const c = { bg: hex(cs.getPropertyValue("--bg")), amber: hex(cs.getPropertyValue("--amber")), text: hex(cs.getPropertyValue("--text")), raised: hex(cs.getPropertyValue("--raised")), muted: hex(cs.getPropertyValue("--muted")) };
  const k = JSON.stringify(c);
  if (!c.bg || !c.amber || !c.text || k === lastColors) return;
  lastColors = k;
  inv("theme.colors", c);
});

try { matchMedia("(prefers-color-scheme:light)").addEventListener("change", () => reportColors()); } catch {}

async function start() {
  const r = await inv("init");
  if (r) {
    S.frameless = !!r.frameless;
    for (const k of ["prefs", "engines", "agents", "languages", "version", "chromium", "ghostery"]) if (r[k] != null) S[k] = r[k];
    if (Array.isArray(r.qualities)) S.qualities = r.qualities;
    if (r.tab) S.tab = r.tab;
    if (r.tabs) S.tabs = r.tabs;
    if (r.ai) S.ai = Object.assign({}, S.ai, r.ai);
    S.relayAvail = !!(r.relay && r.relay.available);
    S.unread = r.unread || { count: 0, room: null };
    S.relay = Object.assign({}, S.relay, r.relay || {});
    S.locked = !!r.locked;
    S.pinSet = !!r.pinSet;
    if (r.music) renderMusic(r.music); // main emits at startup, before this renderer subscribes
  }
  applyTheme();
  renderBar();
  subscribe();
  checkCrash();
  checkLock();
  // A brand-new profile only (main.js decides that); let the window settle before covering it.
  if (S.prefs && !S.prefs.tourDone) setTimeout(() => { if (typeof openTour === "function") openTour(); }, 600);
}
start();

// Toolbar Downloads button: the download arrow. While a file downloads the arrow bobs; when it finishes it settles.
function dlButton() {
  const NS = "http://www.w3.org/2000/svg";
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "ico dlf"); s.setAttribute("aria-hidden", "true");
  const part = (cls, d) => {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d); p.setAttribute("class", cls);
    p.setAttribute("fill", "none"); p.setAttribute("stroke", "currentColor"); p.setAttribute("stroke-width", "1.8");
    p.setAttribute("stroke-linecap", "round"); p.setAttribute("stroke-linejoin", "round");
    s.appendChild(p);
  };
  part("dlf-arrow", "M12 4v11M7.5 10.5 12 15l4.5-4.5");
  part("dlf-tray", "M5 20h14");
  return h("button", { class: "ib dlp", title: "Downloads", "aria-label": "Downloads", act: () => openDownloads() }, s);
}

// Progress ring around the toolbar Downloads button.
let DLP = { on: false, pct: 0, ind: false };
function dlRing(list) {
  if (list) {
    const a = list.filter(d => d.state === "progressing");
    const total = a.reduce((n, d) => n + (d.total || 0), 0);
    const got = a.reduce((n, d) => n + (d.received || 0), 0);
    DLP = { on: a.length > 0, pct: total ? Math.min(100, Math.round(got / total * 100)) : 0, ind: a.length > 0 && !total };
  }
  const b = document.querySelector('button.dlp');
  if (!b) return;
  if (b.classList.contains("on") && !DLP.on) { b.classList.add("done"); setTimeout(() => b.classList.remove("done"), 1400); }
  b.classList.toggle("on", DLP.on);
  b.classList.toggle("ind", DLP.ind);
  b.style.setProperty("--p", DLP.pct);
}
new MutationObserver(() => dlRing()).observe(document.body, { childList: true, subtree: true });

/** Persistent, always visible pill while a support test session runs. It cannot be dismissed except by stopping the session. */
let testBar = null;
function onTestSession(d) {
  if (testBar) { testBar.remove(); testBar = null; }
  S.testsession = d;
  refreshSettings();
  if (!d || !d.on) return;
  const text = d.permanent ? "Support can test this app (always allowed)" : d.state === "active" ? "Support is testing this app" : "Support test session. Read this code to support: " + d.code;
  testBar = h("div", { class: "toast on testbar", role: "status" }, ico("shield"), h("div", { class: "t", text, title: text }),
    h("button", { class: "act danger", act: () => inv("testsession.stop") }, "Stop"));
  $("#banner").append(testBar);
}
