"use strict";
// The zoo (main/pets.js): animals walking along the bottom of the page, and a small menu (three stripes, bottom right) to buy and upgrade
// them. Own preload, top frame only, no page scripts: it draws into a closed shadow root and does nothing when the zoo is switched off.
const { ipcRenderer } = require("electron");
if (window.top === window && /^(https?|lodica):$/.test(location.protocol)) {
  const SUFFIX = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
  const fmt = (n) => {
    n = Number(n) || 0;
    if (n < 1000) return n < 10 && n % 1 ? n.toFixed(1) : String(Math.floor(n));
    const t = Math.floor(Math.log10(n) / 3);
    if (t >= SUFFIX.length) return n.toExponential(2).replace("+", "");
    return (n / Math.pow(1000, t)).toFixed(2).replace(/\.?0+$/, "") + SUFFIX[t];
  };
  // One closed shadow root per page; built when the zoo is on, removed when it is off, and redrawn when something changed
  // (the main process tells every page), so a tab that was open earlier never needs a reload.
  let host = null, root = null, panel = null, timer = 0, sig = "", ready = false;
  const CSS = ".a{position:absolute;bottom:2px;line-height:1;pointer-events:auto;cursor:pointer;user-select:none;animation:w var(--d) linear infinite alternate}"
    + ".a i{display:block;font-style:normal;transform-origin:50% 100%;animation:f calc(var(--d)*2) steps(1) infinite,h .7s ease-in-out infinite alternate}"
    + "@keyframes w{from{left:2%}to{left:90%}}@keyframes f{0%{transform:scaleX(-1)}50%{transform:scaleX(1)}}@keyframes h{to{margin-bottom:5px}}"
    + ".p{position:absolute;bottom:34px;font:600 13px system-ui,sans-serif;color:#F5A524;pointer-events:none;animation:u 1.2s ease-out forwards;text-shadow:0 1px 2px #000}"
    + "@keyframes u{to{transform:translateY(-34px);opacity:0}}:host(.paused) .a,:host(.paused) .a i{animation-play-state:paused}"
    + ".m{position:absolute;right:8px;bottom:6px;width:30px;height:26px;border-radius:8px;background:#202226;border:1px solid #33363C;pointer-events:auto;cursor:pointer;display:flex;flex-direction:column;justify-content:center;gap:4px;padding:0 7px;box-sizing:border-box;opacity:.85}"
    + ".m:hover{opacity:1}.m b{display:block;height:2px;border-radius:1px;background:#ECEDEE}"
    + ".w{position:absolute;right:8px;bottom:38px;width:320px;max-height:min(70vh,520px);overflow:auto;background:#202226;color:#ECEDEE;border:1px solid #33363C;border-radius:12px;box-shadow:0 8px 28px rgba(0,0,0,.45);pointer-events:auto;font:13px system-ui,sans-serif;padding:8px}"
    + ".w h3{margin:4px 6px 2px;font-size:15px;font-weight:600}.w .s{margin:0 6px 8px;color:#A0A4AB;font-size:12px}"
    + ".r{display:flex;align-items:center;gap:8px;padding:6px;border-radius:8px}.r:hover{background:#2B2E33}.r .e{font-size:22px;width:28px;text-align:center}"
    + ".r .t{flex:1;min-width:0}.r .t div:first-child{font-weight:500}.r .t div+div{color:#A0A4AB;font-size:12px}"
    + ".r button{font:500 12px system-ui,sans-serif;border:1px solid #33363C;background:#2B2E33;color:#ECEDEE;border-radius:8px;padding:4px 8px;cursor:pointer;white-space:nowrap}"
    + ".r button.b{background:#F59E0B;border-color:#F59E0B;color:#1A1300}.r button:disabled{opacity:.4;cursor:default}";
  const toast = (x, text) => {
    const p = document.createElement("span");
    p.className = "p"; p.textContent = text; p.style.left = x + "px"; root.append(p);
    setTimeout(() => p.remove(), 1300);
  };
  const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; };
  // Every kind you own shows up to 5 times. Owning more than 5 makes those 5 grow: the extra ones are shared out over them, and each
  // extra one on the same animal adds a little less than the one before (1.3x, then 1.54x, ... never past 2.5x).
  const FIVE = 5, MAX = 60;
  const sizeFor = (extra) => 1 + 0.3 * (1 - Math.pow(0.8, extra)) / 0.2;
  const walkers = (animals) => {
    const out = [];
    for (const a of animals.slice().sort((x, y) => y.tier - x.tier)) {
      const shown = Math.min(a.n, FIVE), extras = Math.max(0, a.n - FIVE);
      for (let i = 0; i < shown; i++) out.push({ key: a.kind + i, emoji: a.emoji, size: sizeFor(Math.floor(extras / shown) + (i < extras % shown ? 1 : 0)) });
    }
    return out.slice(0, MAX);
  };
  const roam = (animals) => {
    for (const el of root.querySelectorAll(".a")) el.remove();
    const now = Date.now() / 1000;
    for (const w of walkers(animals)) {
      const el = document.createElement("span");
      el.className = "a";
      const seed = hash(w.key), D = 45 + (seed % 70);
      // The position comes from the clock, not from when the page loaded: every tab shows the animal in the same place, so nothing jumps back when you switch tabs.
      el.style.setProperty("--d", D + "s");
      el.style.animationDelay = "-" + ((now + (seed % (2 * D))) % (2 * D)).toFixed(2) + "s";
      el.style.fontSize = (26 * w.size).toFixed(1) + "px";
      const i = document.createElement("i"); i.textContent = w.emoji;
      i.style.animationDelay = el.style.animationDelay + ", 0s";
      el.append(i);
      el.addEventListener("click", async (ev) => {
        ev.stopPropagation();
        let r; try { r = await ipcRenderer.invoke("pets:tap"); } catch { return; }
        toast(ev.clientX, "+" + fmt(r.gain) + " 🪙 " + fmt(r.coins));
      });
      root.append(el);
    }
  };
  const draw = (z) => {
    if (!panel) return;
    panel.textContent = "";
    const h3 = document.createElement("h3"); h3.textContent = "🪙 " + fmt(z.coins); panel.append(h3);
    const sub = document.createElement("div"); sub.className = "s"; sub.textContent = "Earning " + fmt(z.rate) + " a second, also when Lodica is closed. Tap an animal to pet it."; panel.append(sub);
    const act = async (cmd, kind) => {
      let r; try { r = await ipcRenderer.invoke(cmd, kind); } catch { return; }
      if (r && r.ok) draw(r);
    };
    for (const k of z.shop) {
      const row = document.createElement("div"); row.className = "r";
      const e = document.createElement("div"); e.className = "e"; e.textContent = k.have ? k.emoji : "❔";
      const t = document.createElement("div"); t.className = "t";
      const a = document.createElement("div"); a.textContent = (k.have ? k.name : "New animal") + (k.have ? " × " + k.have : "") + (k.level ? " · level " + k.level : "");
      const b = document.createElement("div"); b.textContent = "+" + fmt(k.rate) + " each a second";
      t.append(a, b);
      const buy = document.createElement("button"); buy.className = "b"; buy.textContent = "Buy " + fmt(k.price); buy.disabled = z.coins < k.price;
      buy.addEventListener("click", () => act("pets:buy", k.kind));
      row.append(e, t, buy);
      if (k.have) {
        const up = document.createElement("button"); up.textContent = "Upgrade " + fmt(k.upPrice); up.disabled = z.coins < k.upPrice; up.title = "Doubles what every " + k.name + " earns";
        up.addEventListener("click", () => act("pets:up", k.kind));
        row.append(up);
      }
      panel.append(row);
    }
  };
  const refresh = () => ipcRenderer.invoke("pets:full").then(draw).catch(() => {});
  const build = () => {
    host = document.createElement("div");
    host.style.cssText = "all:initial;position:fixed;left:0;right:0;bottom:0;height:0;z-index:2147483646;pointer-events:none";
    root = host.attachShadow({ mode: "closed" });
    const css = document.createElement("style"); css.textContent = CSS; root.append(css);
    const menu = document.createElement("div");
    menu.className = "m"; menu.title = "Zoo";
    for (let i = 0; i < 3; i++) menu.append(document.createElement("b"));
    menu.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (panel) { panel.remove(); panel = null; clearInterval(timer); return; }
      panel = document.createElement("div"); panel.className = "w"; root.append(panel);
      refresh(); timer = setInterval(refresh, 2000);
    });
    root.append(menu);
    (document.body || document.documentElement).append(host);
  };
  const teardown = () => { clearInterval(timer); panel = null; if (host) host.remove(); host = root = null; sig = ""; };
  /** Asks what to draw: nothing when the zoo is off, the animals (rebuilt only when they changed) when it is on. */
  const sync = async () => {
    let s;
    try { s = await ipcRenderer.invoke("pets:state"); } catch { return; }
    if (!s || !s.on) { teardown(); return; }
    if (!host || !host.isConnected) { host = null; build(); sig = ""; }
    const next = JSON.stringify(s.animals.map((a) => [a.kind, a.n]));
    if (next !== sig) { sig = next; roam(s.animals); }
    if (panel) refresh();
  };
  const start = () => {
    ready = true;
    sync();
    ipcRenderer.on("pets:changed", sync);
    document.addEventListener("visibilitychange", () => { if (host) host.classList.toggle("paused", document.hidden); if (!document.hidden) sync(); });
    window.addEventListener("focus", sync);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true }); else start();
}
