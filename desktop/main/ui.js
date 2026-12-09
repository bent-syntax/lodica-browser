// Bridge to the renderer bar (ui/): command registry, events, layout, prompts and toasts.
const { ipcMain } = require("electron");

const BAR = 44; // toolbar height with horizontal tabs
const BAR_V = 52; // top bar height next to the vertical tab panel
const TOP = 44; // tab strip above the page
const COLLAPSED = 52; // vertical panel when collapsed (rail)
const INSET = 0; // pages fill the whole page area
const RADIUS = 0; // no card corners
const handlers = new Map();
const waits = new Map(); // id -> resolve
let dockRaised = false, win = null, view = null, top = null, divider = null, panel = null, spot = null, spotOn = false, lyrics = null, panelW = 0, dockW = 0, mode = "bar", cover = false, seq = 0, ready = false, topReady = false, lyricsReady = false;
let lastMusic = null, lastPrefs = null;
let refocus = () => {};
let full = false; // page (e.g. a video) is fullscreen: hide the tab strip and bar
const queue = [];

function init(window, uiView) {
  win = window; view = uiView;
  view.webContents.on("did-start-loading", () => { ready = false; });
  view.webContents.on("did-finish-load", () => {
    ready = true;
    while (queue.length) push(...queue.shift());
  });
  ipcMain.handle("ui", async (e, cmd, ...args) => {
    if (e.sender !== view.webContents && e.sender !== top?.webContents && e.sender !== divider?.webContents && e.sender !== panel?.webContents) throw new Error("Forbidden");
    const fn = handlers.get(cmd);
    if (!fn) throw new Error("Unknown command " + cmd);
    return fn(...args);
  });
  handle("layout", m => layout(m));
  handle("cover", on => { cover = !!on; fit(); });
  handle("prompt.answer", (id, result) => answer(id, result));
}

/** Register the tab strip view (same bridge, same commands, receives every event). */
function initTop(topView) {
  top = topView;
  top.webContents.on("did-start-loading", () => { topReady = false; });
  top.webContents.on("did-finish-load", () => { topReady = true; });
}

/** Register the split-view divider (same bridge, receives every event once loaded). */
function initDivider(v) { divider = v; }

/** Register the AI side panel view (same bridge, receives every event). */
function initPanel(v) { panel = v; }
/** The Spotify side window takes the AI panel's place on the right while it is open. */
function initSpotify(v) { spot = v; }
function setSpotify(on) { spotOn = !!on; fit(); }
const spotifyOn = () => spotOn;
const spotifyView = () => spot;
/** Register the click-through lyric HUD; it only needs the music and prefs streams. */
function initLyrics(v) {
  lyrics = v;
  v.webContents.on("did-start-loading", () => { lyricsReady = false; });
  v.webContents.on("did-finish-load", () => {
    lyricsReady = true;
    if (lastPrefs) sendToLyrics("prefs", lastPrefs);
    if (lastMusic) sendToLyrics("music", lastMusic);
  });
}
function sendToLyrics(event, data) {
  if (!lyrics || !lyricsReady || lyrics.webContents.isDestroyed() || lyrics.webContents.isLoading()) return;
  lyrics.webContents.send("ui-event", event, data);
}
/** Width reserved on the right of the page for the AI panel; 0 = hidden. */
function setPanelWidth(w) { panelW = Math.max(0, Math.round(w) || 0); fit(); }
const panelWidth = () => panelW;
/** Width the support chat takes on the right; the page shrinks like it does for the AI panel. */
function setDockWidth(w) { dockW = w < 0 ? Math.round(size().width / 2) : Math.max(0, Math.round(w) || 0); fit(); }

function handle(cmd, fn) { handlers.set(cmd, fn); }

function push(event, data) {
  const wc = view?.webContents;
  if (!wc || wc.isDestroyed()) return;
  if (!ready) { if (queue.length < 100) queue.push([event, data]); return; }
  wc.send("ui-event", event, data);
  if (top && topReady && !top.webContents.isDestroyed()) top.webContents.send("ui-event", event, data);
  if (divider && !divider.webContents.isDestroyed() && !divider.webContents.isLoading()) divider.webContents.send("ui-event", event, data);
  if (panel && panelW && !panel.webContents.isDestroyed() && !panel.webContents.isLoading()) panel.webContents.send("ui-event", event, data);
  if (event === "prefs") lastPrefs = data;
  if (event === "music") lastMusic = data;
  if (event === "prefs" || event === "music") sendToLyrics(event, data);
  if (event === "music") placeLyrics();
}

function size() {
  const [width, height] = win.getContentSize();
  return { width, height };
}

/** Page area: the window minus the tab strip and the bar. */
function pageBounds() {
  const r = pageRect();
  const w = Math.max(panelW, dockW);
  return w && !full ? { ...r, width: Math.max(0, r.width - w) } : r;
}

function pageRect() {
  const { width, height } = size();
  if (full) return { x: 0, y: 0, width, height };
  const left = sideWidth();
  const bt = barTop();
  const bar = left ? BAR_V : BAR;
  // The card keeps an 8px inset on the sides it does not share with the sidebar or tab strip.
  const x = left || INSET;
  const y = left ? (bt ? bar : INSET) : (bt ? TOP + bar : TOP);
  const bottom = bt ? INSET : bar;
  return { x, y, width: Math.max(0, width - x - INSET), height: Math.max(0, height - y - bottom) };
}

/** True when the toolbar sits under the tab strip (default); false = classic bottom bar. */
function barTop() { return !require("./prefs").p.barBottom; }

/** Width of the vertical tab panel; 0 when the strip is horizontal. */
function sideWidth() {
  const p = require("./prefs").p;
  if (!p.vertTabs) return 0;
  return p.vertCollapsed ? COLLAPSED : Math.min(480, Math.max(200, p.vertWidth || 256));
}

function fit() {
  if (!win || win.isDestroyed() || !view) return;
  const { width, height } = size();
  const left = sideWidth();
  if (full && mode !== "overlay") {
    top?.setBounds({ x: 0, y: 0, width: 0, height: 0 });
    view.setBounds({ x: 0, y: 0, width: 0, height: 0 });
    placeSpotify();
    placeLyrics();
    return;
  }
  const bt = barTop();
  const bar = left ? BAR_V : BAR;
  top?.setBounds(cover && mode === "overlay" ? { x: 0, y: 0, width: 0, height: 0 } : left ? { x: 0, y: 0, width: left, height: Math.max(0, height - (bt ? 0 : bar)) } : { x: 0, y: 0, width, height: TOP });
  // "keep": overlay below the tab strip, so tabs and toolbar stay clickable (Settings tab).
  const ky = left ? 0 : TOP;
  view.setBounds(mode === "keep" || mode === "dock" ? { x: left, y: ky, width: Math.max(0, width - left), height: Math.max(0, height - ky) }
    : mode === "overlay" ? { x: 0, y: 0, width, height }
    : { x: left && bt ? left : 0, y: bt ? (left ? 0 : TOP) : Math.max(0, height - bar), width: Math.max(0, width - (bt ? left : 0)), height: bar });
  placePanel();
  placeSpotify();
  placeLyrics();
  // Dock mode: the chrome view only paints the bar and dock; the page raised above it takes the clicks.
  if (mode === "dock") { require("./tabs").raisePage(); dockRaised = true; }
  else if (dockRaised) { dockRaised = false; win.contentView.addChildView(view); if (lyrics) win.contentView.addChildView(lyrics); }
}

/** The AI panel sits on the right edge of the page area, as tall as the page. */
function placePanel() {
  if (!panel || panel.webContents.isDestroyed()) return;
  const r = pageRect();
  panel.setBorderRadius(full ? 0 : RADIUS);
  panel.setBounds(panelW && !full && !spotOn ? { x: r.x + r.width - panelW, y: r.y, width: panelW, height: r.height } : { x: 0, y: 0, width: 0, height: 0 });
}

function placeSpotify() {
  if (!spot || spot.webContents.isDestroyed()) return;
  const r = pageRect();
  spot.setBorderRadius(full ? 0 : RADIUS);
  spot.setBounds(spotOn && panelW && !full ? { x: r.x + r.width - panelW, y: r.y, width: panelW, height: r.height } : { x: 0, y: 0, width: 0, height: 0 });
}

/** The lyric HUD lives over the page only during normal browsing, never over an overlay or fullscreen page. */
function placeLyrics() {
  if (!lyrics || lyrics.webContents.isDestroyed()) return;
  const show = !full && mode === "bar" && lastMusic && lastMusic.on && lastMusic.playing && lastMusic.track;
  let r = { x: 0, y: 0, width: 0, height: 0 };
  if (show) {
    const p = pageBounds(), w = Math.min(560, Math.max(0, p.width - 32));
    r = { x: p.x + Math.round((p.width - w) / 2), y: p.y + 16, width: w, height: 84 };
  }
  lyrics.setBounds(r);
}

/** Hide or restore the tab strip and bar while a page is fullscreen. */
function setFull(on) {
  full = !!on;
  fit();
  require("./tabs").fit();
}

function layout(m) {
  const was = mode;
  mode = m === "overlay" || m === "keep" || m === "dock" ? m : "bar";
  fit();
  if (mode !== "bar") view?.webContents.focus();
  else if (was !== "bar") refocus(); // keys must reach the page again once the overlay closes
}

function wait(id, ms) {
  return new Promise(resolve => {
    const timer = ms ? setTimeout(() => answer(id, false), ms) : null;
    waits.set(id, v => { if (timer) clearTimeout(timer); resolve(v); });
  });
}

function answer(id, result) {
  const done = waits.get(id);
  if (!done) return false;
  waits.delete(id);
  done(result);
  return true;
}

/** Show a toast; with an action label, resolves true when the action is tapped. */
function toast(text, action) {
  if (!action) { push("toast", { text }); return Promise.resolve(false); }
  const id = ++seq;
  push("toast", { text, action, id });
  return wait(id, 15000).then(v => !!v);
}

/** Show a modal prompt in the overlay; resolves with the renderer's answer. */
function prompt(opts) {
  const id = ++seq;
  layout("overlay");
  push("overlay", { on: true });
  push("prompt", {
    id, kind: opts.kind || "confirm", title: opts.title || "", message: opts.message || "",
    ok: opts.ok || "OK", cancel: opts.cancel || "Cancel", extra: opts.extra, options: opts.options,
    value: opts.value, user: opts.user, secret: opts.secret, placeholder: opts.placeholder,
  });
  return wait(id);
}

module.exports = { chrome: () => view && !view.webContents.isDestroyed() ? view.webContents : null, setRefocus: fn => { refocus = fn; }, BAR, BAR_V, TOP, INSET, RADIUS, radius: () => full ? 0 : RADIUS, init, initTop, initDivider, initPanel, initSpotify, setSpotify, spotifyOn, spotifyView, initLyrics, setPanelWidth, setDockWidth, panelWidth, handle, push, layout, fit, pageBounds, setFull, sideWidth, barTop, toast, prompt, answer, get mode() { return mode; } };
