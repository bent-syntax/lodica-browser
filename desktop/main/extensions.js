// Chrome extensions: install from the Chrome Web Store by ID or URL, load them into the browsing session at start.
// Electron supports only part of the Chrome extension API, so simple extensions work and complex ones may not.
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const crypto = require("crypto");
const { app, net, session, BrowserWindow, shell } = require("electron");
const store = require("./store");

let list = store.load("extensions", []).filter(x => x && /^[a-p]{32}$/.test(x.id));
const persist = () => store.save("extensions", () => list, 200);
const dir = () => path.join(app.getPath("userData"), "extensions");
const ID = /[a-p]{32}/;

const sessions = () => [session.defaultSession];
const loader = ses => (ses.extensions && ses.extensions.loadExtension ? ses.extensions : ses);

/** Pull the 32-letter extension id out of a Web Store URL or a bare id. */
function parseId(input) {
  const s = String(input || "").trim();
  if (/^[a-p]{32}$/.test(s)) return s;
  if (!/^https?:\/\/(chromewebstore\.google\.com|chrome\.google\.com)\//i.test(s)) return null;
  const m = s.split(/[?#]/)[0].split("/").reverse().find(p => /^[a-p]{32}$/.test(p));
  return m || null;
}

/** Strip the CRX2/CRX3 header and return the zip bytes. */
function crxToZip(buf) {
  try { return crxToZipRaw(buf); } catch (e) { throw ownError(e); }
}
const MAX_UNPACKED = 200 * 1024 * 1024;
const ownError = e => /archive|Chrome extension|version|Unsafe|Unsupported/.test(e.message) ? e : new Error("Broken extension archive");
function crxToZipRaw(buf) {
  if (buf.length > 4 && buf.toString("latin1", 0, 2) === "PK") return buf;
  if (buf.toString("latin1", 0, 4) !== "Cr24") throw new Error("Not a Chrome extension file");
  const ver = buf.readUInt32LE(4);
  if (ver === 3) return buf.subarray(12 + buf.readUInt32LE(8));
  if (ver === 2) return buf.subarray(16 + buf.readUInt32LE(8) + buf.readUInt32LE(12));
  throw new Error("Unknown extension file version " + ver);
}

/** Minimal zip reader (stored and deflate entries). Rejects paths that leave the target folder. */
function unzip(buf, target) {
  try { unzipRaw(buf, target); } catch (e) { throw ownError(e); }
}
function unzipRaw(buf, target) {
  let total = 0;
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("Broken extension archive");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const root = path.resolve(target) + path.sep;
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("Broken extension archive");
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28), elen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    const off = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nlen);
    p += 46 + nlen + elen + clen;
    const out = path.resolve(target, name);
    if (!out.startsWith(root)) throw new Error("Unsafe path in extension archive");
    if (name.endsWith("/")) { fs.mkdirSync(out, { recursive: true }); continue; }
    const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
    const raw = buf.subarray(start, start + csize);
    const data = method === 0 ? raw : method === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: MAX_UNPACKED }) : null;
    if (!data) throw new Error("Unsupported compression in extension archive");
    if ((total += data.length) > MAX_UNPACKED) throw new Error("Extension archive too large");
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, data);
  }
}

async function download(id) {
  const v = process.versions.chrome || "120.0.0.0";
  const url = "https://clients2.google.com/service/update2/crx?response=redirect&acceptformat=crx2,crx3&prodversion=" + v +
    "&x=" + encodeURIComponent("id=" + id + "&uc");
  const r = await net.fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error("Web Store answered " + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 100) throw new Error("Extension not found in the Web Store");
  if (buf.length > 60 * 1024 * 1024) throw new Error("Extension is too large");
  return buf;
}

async function loadInto(folder) {
  let ext = null;
  for (const ses of sessions()) ext = await loader(ses).loadExtension(folder, { allowFileAccess: false });
  return ext;
}

async function install(input) {
  const id = parseId(input);
  if (!id) return { ok: false, error: "Paste a Chrome Web Store link or a 32-letter extension ID" };
  if (list.some(x => x.id === id)) return { ok: false, error: "Already installed" };
  const target = path.join(dir(), id);
  try {
    const zip = crxToZip(await download(id));
    fs.rmSync(target, { recursive: true, force: true });
    fs.mkdirSync(target, { recursive: true });
    unzip(zip, target);
    const ext = await loadInto(target);
    list.push({ id, name: ext?.name || id, version: ext?.version || "", folder: target, on: true });
    persist();
    return { ok: true, list: view() };
  } catch (e) {
    fs.rmSync(target, { recursive: true, force: true });
    return { ok: false, error: String(e && e.message || e).slice(0, 160) };
  }
}

/** Install from a local .crx/.zip/.xpi file or an unpacked folder (copied into the extensions folder). Asks first, listing the permissions. */
async function installLocal(src, confirm) {
  try {
    const st = fs.statSync(src);
    fs.mkdirSync(dir(), { recursive: true });
    const stage = fs.mkdtempSync(path.join(dir(), ".stage-"));
    try {
      if (st.isDirectory()) {
        fs.cpSync(src, stage, { recursive: true, filter: f => !fs.lstatSync(f).isSymbolicLink() });
      } else {
        if (st.size > 60 * 1024 * 1024) throw new Error("Extension is too large");
        unzip(crxToZip(fs.readFileSync(src)), stage);
      }
      const mf = JSON.parse(fs.readFileSync(path.join(stage, "manifest.json"), "utf8"));
      const perms = [].concat(mf.permissions || [], mf.host_permissions || []).filter(x => typeof x === "string").slice(0, 30);
      const label = String(mf.name || "this extension").slice(0, 60);
      if (confirm && !(await confirm(label, perms))) { fs.rmSync(stage, { recursive: true, force: true }); return { ok: false, canceled: true }; }
      const id = crypto.createHash("sha1").update(label + "|" + src).digest("hex").slice(0, 32).replace(/[0-9a-f]/g, c => "abcdefghijklmnop"[parseInt(c, 16)]);
      if (list.some(x => x.id === id)) throw new Error("Already installed");
      const target = path.join(dir(), id);
      fs.rmSync(target, { recursive: true, force: true });
      fs.renameSync(stage, target);
      try {
        const ext = await loadInto(target);
        list.push({ id, name: ext?.name || label, version: ext?.version || String(mf.version || ""), folder: target, on: true });
      } catch (e) {
        fs.rmSync(target, { recursive: true, force: true });
        throw new Error("Not supported here: " + String(e && e.message || e).slice(0, 120));
      }
      persist();
      return { ok: true, list: view() };
    } finally { fs.rmSync(stage, { recursive: true, force: true }); }
  } catch (e) {
    return { ok: false, error: String(e && e.message || e).slice(0, 160) };
  }
}

function unload(x) {
  for (const ses of sessions()) {
    try { loader(ses).removeExtension(x.runtimeId || x.id); } catch { /* not loaded */ }
  }
}

function remove(id) {
  const x = list.find(e => e.id === id);
  if (!x) return view();
  unload(x);
  fs.rmSync(path.join(dir(), id), { recursive: true, force: true });
  list = list.filter(e => e.id !== id);
  persist();
  return view();
}

async function toggle(id) {
  const x = list.find(e => e.id === id);
  if (!x) return view();
  try {
    if (x.on) { unload(x); x.on = false; }
    else { const e = await loadInto(path.join(dir(), id)); x.runtimeId = e?.id; x.on = true; }
  } catch { /* leave state unchanged */ }
  persist();
  return view();
}

const view = () => list.map(({ id, name, version, on }) => ({ id, name, version, on }));

/** Popup page of an extension: action/browser_action popup, else its options page. */
function popupPage(id) {
  let m;
  try { m = JSON.parse(fs.readFileSync(path.join(dir(), id, "manifest.json"), "utf8")); } catch { return null; }
  const pick = (m.action && m.action.default_popup) || (m.browser_action && m.browser_action.default_popup) ||
    (m.options_ui && m.options_ui.page) || m.options_page;
  return pick ? String(pick).replace(/^\/+/, "") : null;
}

/** True when the extension has a real toolbar popup; its options page is a normal window that stays open. */
function isPopup(id) {
  try {
    const m = JSON.parse(fs.readFileSync(path.join(dir(), id, "manifest.json"), "utf8"));
    return !!((m.action && m.action.default_popup) || (m.browser_action && m.browser_action.default_popup));
  } catch { return false; }
}

const popups = new Map();
/** Open the extension's popup (or options page) in a small window, like Chrome's toolbar button. */
function open(id, anchor) {
  const x = list.find(e => e.id === id);
  if (!x || !x.on) return { ok: false, error: "Extension is off" };
  const page = popupPage(id);
  if (!page) return { ok: false, error: "This extension has no screen to open" };
  const old = popups.get(id);
  if (old && !old.isDestroyed()) { old.focus(); return { ok: true }; }
  const rid = x.runtimeId || id;
  const w = new BrowserWindow({
    width: 380, height: 560, minWidth: 200, minHeight: 100, show: false, autoHideMenuBar: true,
    title: x.name, useContentSize: true, skipTaskbar: true,
    x: anchor && Number.isFinite(anchor.x) ? Math.round(anchor.x) : undefined,
    y: anchor && Number.isFinite(anchor.y) ? Math.round(anchor.y) : undefined,
    webPreferences: { session: session.defaultSession, sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  w.removeMenu();
  popups.set(id, w);
  w.on("closed", () => popups.delete(id));
  w.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: "deny" }; });
  w.once("ready-to-show", () => w.show());
  // Grow or shrink to the page, like a toolbar popup.
  w.webContents.on("did-finish-load", async () => {
    try {
      const [cw, ch] = await w.webContents.executeJavaScript("[document.documentElement.scrollWidth, document.documentElement.scrollHeight]");
      w.setContentSize(Math.min(800, Math.max(200, cw)), Math.min(600, Math.max(100, ch)));
    } catch { /* keep default size */ }
  });
  w.webContents.on("console-message", (_e, level, msg, line, src) => { if (level >= 2) console.error("extension", x.name, msg, src + ":" + line); });
  w.webContents.on("render-process-gone", (_e, d) => console.error("extension", x.name, "page crashed:", d.reason));
  if (!isPopup(id)) w.setSkipTaskbar(false);
  else w.on("blur", () => { setTimeout(() => { if (!w.isDestroyed() && !w.isFocused() && !w.webContents.isDevToolsOpened()) w.close(); }, 150); });
  w.loadURL("chrome-extension://" + rid + "/" + page).catch(() => { if (!w.isDestroyed()) w.close(); });
  return { ok: true };
}

/** Load every enabled extension. Call once after the app is ready. */
/** Firefox add-on page: look the add-on up on addons.mozilla.org, download its file and install it like a local .xpi (asks about its permissions first). */
async function installFromAmo(slug) {
  if (!/^[A-Za-z0-9_@.%-]{1,80}$/.test(String(slug))) return { ok: false, error: "Not an add-on page" };
  try {
    const meta = await (await fetch("https://addons.mozilla.org/api/v5/addons/addon/" + encodeURIComponent(decodeURIComponent(slug)) + "/?lang=en-US")).json();
    const xpi = meta && meta.current_version && meta.current_version.file && meta.current_version.file.url;
    if (!/^https:\/\/addons\.mozilla\.org\//.test(String(xpi))) return { ok: false, error: "No installable file for this add-on" };
    const res = await fetch(xpi);
    if (!res.ok) return { ok: false, error: "Download failed (" + res.status + ")" };
    const tmp = path.join(require("os").tmpdir(), "lodica-amo-" + Date.now() + ".xpi");
    fs.writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
    try {
      const { dialog, BrowserWindow } = require("electron");
      const r = await installLocal(tmp, async (name, perms) => (await dialog.showMessageBox(BrowserWindow.getAllWindows()[0], {
        type: "question", buttons: ["Add", "Cancel"], defaultId: 0, cancelId: 1, title: "Add to Lodica",
        message: "Add " + name + " to Lodica?", detail: perms.length ? "It asks for: " + perms.join(", ") : "It asks for no special permissions.",
      })).response === 0);
      return r.ok ? { ok: true } : { ok: false, error: r.canceled ? "Cancelled" : r.error };
    } finally { fs.rmSync(tmp, { force: true }); }
  } catch (e) { return { ok: false, error: String(e && e.message || e).slice(0, 160) }; }
}

/** "Install into Lodica" on the Chrome Web Store and Firefox add-on pages (preload/content.js): only those sites may ask, and only for an extension ID or add-on name. */
function listenStore() {
  const { ipcMain } = require("electron");
  ipcMain.handle("storeInstall", async (e, arg) => {
    let host = "";
    try { host = new URL(e.senderFrame ? e.senderFrame.url : e.sender.getURL()).hostname; } catch { /* no url */ }
    if (arg && typeof arg === "object" && arg.amo) return host === "addons.mozilla.org" ? installFromAmo(arg.amo) : { ok: false, error: "Not allowed" };
    if (!/^(chromewebstore\.google\.com|chrome\.google\.com)$/.test(host) || !/^[a-p]{32}$/.test(String(arg))) return { ok: false, error: "Not allowed" };
    const r = await install(String(arg));
    return r.ok ? { ok: true } : { ok: false, error: r.error };
  });
}

let storeListening = false;
async function init() {
  if (!storeListening) { storeListening = true; try { listenStore(); } catch { /* no electron (tests) */ } }
  for (const x of list) {
    if (!x.on) continue;
    try { const e = await loadInto(path.join(dir(), x.id)); x.runtimeId = e?.id; } catch (e) { console.error("extension", x.id, e.message); }
  }
}

module.exports = { open, install, installLocal, remove, toggle, list: view, init, parseId, _unzip: unzip, _crxToZip: crxToZip };
