"use strict";
// VPN: Lodica's own qvpn (see /vpn in the repo). The bundled `qvpn` program tunnels over QUIC to the user's qvpn server and serves a
// local SOCKS5/HTTP proxy; while connected, every Lodica page goes through it (net.js points the sessions at it). No admin rights, and
// the rest of the computer is untouched. Reaches whatever the server's network reaches, such as devices on its Tailscale.
const { spawn } = require("child_process");
const fs = require("fs");
const net = require("net");
const path = require("path");
const store = require("./store");

let proc = null, port = 0, status = "off", error = "", onChange = () => {}, stopping = false;

const exe = process.platform === "win32" ? "qvpn.exe" : "qvpn";
function binary() {
  const candidates = [];
  if (process.resourcesPath) candidates.push(path.join(process.resourcesPath, exe));
  candidates.push(path.join(__dirname, "..", "native", exe));
  return candidates.find((f) => { try { return fs.statSync(f).isFile(); } catch { return false; } }) || null;
}

const linkOk = (l) => /^qvpn:\/\/[^\s@]+@[^\s:]+:\d+\?pin=[0-9a-fA-F]{16,}$/.test(String(l || "").trim());
const getLink = () => store.loadSecret("vpnLink", "") || "";

function freePort() {
  return new Promise((ok, bad) => { const s = net.createServer(); s.once("error", bad); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
}

/** The proxy rules net.js applies to the sessions while connected, else null. */
const proxyRules = () => (status === "on" && port ? "socks5://127.0.0.1:" + port : null);

function set(s, e = "") { status = s; error = e; try { onChange(); } catch { /* no listener */ } }

async function connect(link) {
  if (proc) return state();
  const l = String(link || getLink()).trim();
  if (!linkOk(l)) { set("error", "Paste a qvpn:// link first"); return state(); }
  const bin = binary();
  if (!bin) { set("error", "The VPN program is not part of this build"); return state(); }
  store.saveSecret("vpnLink", l);
  set("connecting");
  stopping = false;
  try { port = await freePort(); } catch { set("error", "No free port for the VPN"); return state(); }
  // The link is a password: it goes in the environment, never on the command line.
  proc = spawn(bin, ["run", "--listen", "127.0.0.1:" + port], { env: { ...process.env, QVPN_LINK: l }, windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
  let last = "";
  proc.stderr.on("data", (d) => { last = String(d).trim().split(/\r?\n/).pop().slice(0, 200) || last; });
  proc.on("exit", () => { const was = stopping; proc = null; port = 0; if (!was) set("error", last || "The VPN stopped"); else set("off"); applyAll(); });
  proc.on("error", (e) => { proc = null; port = 0; set("error", "Could not start the VPN: " + e.message); });
  // Ready when the local proxy accepts connections (qvpn opens it after the QUIC handshake worked).
  const until = Date.now() + 20000;
  while (proc && Date.now() < until) {
    const up = await new Promise((ok) => { const c = net.connect(port, "127.0.0.1"); c.once("connect", () => { c.destroy(); ok(true); }); c.once("error", () => ok(false)); });
    if (up) { set("on"); applyAll(); systemProxy(true); return state(); }
    await new Promise((r) => setTimeout(r, 300));
  }
  if (proc) { stopping = true; try { proc.kill(); } catch { /* gone */ } set("error", last || "Could not reach the VPN server"); }
  return state();
}

function disconnect() {
  systemProxy(false);
  stopping = true;
  if (proc) { try { proc.kill(); } catch { /* gone */ } }
  proc = null; port = 0;
  set("off");
  applyAll();
  return state();
}

/** "Full device" as far as a program without admin rights can: while connected the user's system proxy points at the tunnel too, so other apps that follow it go through the VPN. */
function systemProxy(on) {
  const bin = binary();
  if (!bin || (on && !port)) return;
  try { spawn(bin, on ? ["on", "--listen", "127.0.0.1:" + port] : ["off"], { windowsHide: true, stdio: "ignore" }).on("error", () => {}); } catch { /* no program */ }
}

let applyAll = () => {};
const state = () => ({ status, error, auto: !!store.loadSecret("vpnAuto", false), hasLink: !!getLink(), link: getLink() ? "qvpn://…" + getLink().replace(/^.*@/, "@").replace(/\?pin=.*/, "") : "", available: !!binary() });

function init({ apply, change }) {
  applyAll = apply || applyAll; onChange = change || onChange;
  try { require("electron").app.on("before-quit", () => { if (proc) systemProxy(false); stopping = true; if (proc) { try { proc.kill(); } catch { /* gone */ } } }); } catch { /* tests run without electron */ }
  if (store.loadSecret("vpnAuto", false) && getLink()) connect().catch(() => {});
}
const setAuto = (on) => { store.saveSecret("vpnAuto", !!on); return true; };
const clear = () => { disconnect(); store.saveSecret("vpnLink", ""); store.saveSecret("vpnAuto", false); return state(); };

module.exports = { init, connect, disconnect, state, proxyRules, setAuto, clear, linkOk };
