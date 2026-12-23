"use strict";
// Share page live (desktop). The sharer sends small pictures of the page they are on; the viewer watches them next to their own page and
// sends pictures of their own page back. Only pictures travel: nobody can click or type into the other person's page. Sharing pauses
// (the viewer's window disappears) whenever the sharer leaves the shared site or the Lodica window.
const relay = require("./relay");
const devices = require("./devices");

const TICK = 900;
const BOTH_WAYS = ". While you watch, they see the page you are on too.";
let asking = "";
let deps = null, st = null, timer = 0, busy = false, ticks = 0, seen = new Set(), watcher = 0;

const nameOf = () => { try { const n = require("./room").state.name; if (n) return String(n).slice(0, 32); } catch { /* no chat name */ } return String(devices.name()).slice(0, 32); };
const post = (body) => relay.request("POST", "/api/live", 10000, { dev: devices.id(), name: nameOf(), ...body });
const push = (extra) => deps && deps.ui.push("live", st ? { role: st.role, sid: st.sid, host: st.host, ...extra } : { ended: true, ...extra });

function init(d) {
  deps = d;
  if (!watcher) { watcher = setInterval(discover, 6000); if (watcher.unref) watcher.unref(); }
}

/** One small JPEG of the current tab, or null. */
async function grab() {
  const wc = deps.tabs.wcOf();
  if (!wc || wc.isDestroyed()) return null;
  const img = await wc.capturePage();
  if (!img || img.isEmpty()) return null;
  const w = Math.min(640, img.getSize().width);
  return img.resize({ width: w, quality: "good" }).toJPEG(55);
}

const windowActive = () => { const w = deps.win && deps.win(); return !!w && !w.isDestroyed() && w.isFocused() && !w.isMinimized(); };
const hostOf = (u) => { try { return new URL(u).hostname; } catch { return ""; } };

/** Start sharing the page of the current tab (a normal, non-private web page). */
async function start() {
  if (st) await stop();
  const t = deps.tabs.current();
  if (!t || t.private || !/^https?:[/][/]/.test(t.url || "")) return { ok: false, error: "Open a web page in a normal tab first" };
  if (!relay.available) return { ok: false, error: "Link a Lodica server first" };
  const [status, body] = await post({ action: "start", url: t.url, title: t.title || "" });
  if (status !== 200) return { ok: false, error: "Could not start sharing" };
  st = { role: "owner", sid: JSON.parse(body).sid, host: hostOf(t.url), away: false, viewer: "" };
  seen.add(st.sid);
  loop();
  push({ other: null, url: t.url, title: t.title || "" });
  return { ok: true, sid: st.sid, link: relay.apiBase() + '/live/' + st.sid, deepLink: t.url.split('#')[0] + '#lodica-live=' + st.sid };
}

/** Watch someone's shared page: the window appears at once and follows their page. */
async function watch(sid) {
  if (st) await stop();
  const [status, body] = await post({ action: "join", sid });
  if (status !== 200) return { ok: false, error: "That share has ended" };
  const v = JSON.parse(body);
  st = { role: "viewer", sid, otherPlat: v.owner.plat || "", host: hostOf(v.url), ownerDev: v.owner.dev, ownerName: v.owner.name, url: v.url, title: v.title };
  seen.add(sid);
  loop();
  return { ok: true };
}

async function stop() {
  if (!st) return false;
  const was = st; st = null;
  clearInterval(timer); timer = 0;
  try { await post({ action: "stop", sid: was.sid }); } catch { /* server gone */ }
  if (deps) deps.ui.push("live", { ended: true });
  return true;
}

function loop() {
  clearInterval(timer); ticks = 0;
  timer = setInterval(tick, TICK);
  if (timer.unref) timer.unref();
  tick();
}

async function tick() {
  if (!st || busy) return;
  busy = true; ticks++;
  const mine = st;
  try {
    const t = deps.tabs.current();
    const active = windowActive() && t && !t.private;
    if (mine.role === "owner") {
      const on = active && hostOf(t.url) === mine.host;
      if (!on) { if (!mine.away) { mine.away = true; await post({ action: "state", sid: mine.sid, away: true }); push({ away: true }); } return; }
      if (mine.away || ticks % 5 === 1) { mine.away = false; await post({ action: "state", sid: mine.sid, away: false, url: t.url, title: t.title || "" }); }
      const jpeg = await grab();
      if (jpeg && st === mine) await relay.requestRaw("PUT", "/api/live/frame?sid=" + mine.sid + "&dev=" + devices.id() + "&plat=desktop", 10000, jpeg);
      // What the viewer is looking at: the first viewer's own pictures.
      if (ticks % 3 === 1) {
        const [s, b] = await relay.request("GET", "/api/live/info?sid=" + mine.sid, 8000);
        if (s === 200) { const info = JSON.parse(b); if (!info.active) { await stop(); return; } mine.viewer = info.viewers[0] ? info.viewers[0].dev : ""; mine.viewerName = info.viewers[0] ? info.viewers[0].name : ""; mine.otherPlat = info.viewers[0] ? info.viewers[0].plat : ""; }
      }
      let other = null;
      if (mine.viewer) { const [s, buf] = await relay.requestRaw("GET", "/api/live/frame?sid=" + mine.sid + "&of=" + mine.viewer, 8000); if (s === 200) other = buf.toString("base64"); }
      push({ away: false, url: t.url, title: t.title || "", other, otherName: mine.viewerName || "", otherPlat: mine.otherPlat || "" });
    } else {
      // Viewer: send my own page back, fetch the sharer's.
      if (active && !mine.away) { const jpeg = await grab(); if (jpeg && st === mine) await relay.requestRaw("PUT", "/api/live/frame?sid=" + mine.sid + "&dev=" + devices.id() + "&plat=desktop", 10000, jpeg); }
      const [s, buf] = await relay.requestRaw("GET", "/api/live/frame?sid=" + mine.sid + "&of=" + mine.ownerDev, 8000);
      if (s === 404) { await stop(); return; }
      let away = false, url = mine.url, title = mine.title;
      if (ticks % 3 === 1) {
        const [is, ib] = await relay.request("GET", "/api/live/info?sid=" + mine.sid, 8000);
        if (is === 200) { const info = JSON.parse(ib); if (!info.active) { await stop(); return; } away = info.away; mine.url = info.url; mine.title = info.title; mine.away = away; mine.otherPlat = info.owner.plat || ""; }
      }
      push({ away: mine.away, url: mine.url, title: mine.title, other: s === 200 ? buf.toString("base64") : null, otherName: mine.ownerName, otherPlat: mine.otherPlat || "" });
    }
  } catch { /* offline for a moment: the next tick tries again */ }
  finally { busy = false; }
}

/** Looks for shares by other people and offers to watch a new one. */
async function discover() {
  if (!deps || !relay.available || st) return;
  try {
    const [status, body] = await relay.request("GET", "/api/live/list?dev=" + devices.id(), 8000);
    if (status !== 200) return;
    for (const s of JSON.parse(body).sessions || []) {
      if (s.owner.dev === devices.id() || s.away || seen.has(s.sid)) continue;
      seen.add(s.sid);
      if (seen.size > 200) seen = new Set([...seen].slice(-50));
      deps.ui.toast(s.owner.name + " is sharing a page" + BOTH_WAYS, "Watch").then((yes) => { if (yes) watch(s.sid); });
    }
  } catch { /* offline */ }
}

/** A shared link ends in #lodica-live=<id>: opening it in Lodica offers to join that live share (anywhere else it is just the page). */
function fromUrl(u) {
  const m = /#lodica-live=([0-9a-f]{12})$/.exec(String(u || ''));
  if (!m || (st && st.sid === m[1]) || !relay.available) return;
  seen.add(m[1]);
  // Any page can carry such a link, and watching sends pictures of the viewer's own page: always ask first.
  if (!deps || asking === m[1]) return;
  asking = m[1];
  deps.ui.toast("This link opens a live shared page" + BOTH_WAYS, "Watch").then((yes) => {
    asking = "";
    if (yes) watch(m[1]).then((r) => { if (!r.ok) deps.ui.toast(r.error); });
  });
}

const state = () => (st ? { role: st.role, sid: st.sid, host: st.host } : null);
module.exports = { init, start, watch, stop, state, discover, fromUrl };
