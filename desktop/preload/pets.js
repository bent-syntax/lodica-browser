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
  const start = async () => {
    let s;
    try { s = await ipcRenderer.invoke("pets:state"); } catch { return; }
    if (!s || !s.on) return;
    const host = document.createElement("div");
    host.style.cssText = "all:initial;position:fixed;left:0;right:0;bottom:0;height:0;z-index:2147483646;pointer-events:none";
    const root = host.attachShadow({ mode: "closed" });
    const css = document.createElement("style");
    css.textContent = ".a{position:absolute;bottom:2px;font-size:26px;line-height:1;pointer-events:auto;cursor:pointer;user-select:none;animation:w var(--d) linear infinite alternate}"
      + ".a i{display:block;font-style:normal;animation:f calc(var(--d)*2) steps(1) infinite,h .7s ease-in-out infinite alternate}"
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
    root.append(css);
    const toast = (x, y, text) => {
      const p = document.createElement("span");
      p.className = "p"; p.textContent = text; p.style.left = x + "px"; root.append(p);
      setTimeout(() => p.remove(), 1300);
    };
    // The roaming animals; rebuilt after a purchase so a new one walks in.
    let roamers = [];
    const roam = (animals) => {
      for (const el of roamers) el.remove();
      roamers = [];
      const list = [];
      for (const a of animals) for (let i = 0; i < Math.min(a.n, 2); i++) list.push(a.emoji);
      for (const e of list.slice(-30)) {
        const el = document.createElement("span");
        el.className = "a";
        el.style.setProperty("--d", (45 + Math.random() * 70).toFixed(1) + "s");
        el.style.animationDelay = "-" + (Math.random() * 100).toFixed(1) + "s";
        const i = document.createElement("i"); i.textContent = e; el.append(i);
        el.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          let r; try { r = await ipcRenderer.invoke("pets:tap"); } catch { return; }
          toast(ev.clientX, 0, "+" + fmt(r.gain) + " 🪙 " + fmt(r.coins));
        });
        root.append(el); roamers.push(el);
      }
    };
    roam(s.animals);
    // The menu: three stripes bottom right.
    let panel = null, timer = 0;
    const draw = (z) => {
      if (!panel) return;
      panel.textContent = "";
      const h3 = document.createElement("h3"); h3.textContent = "🪙 " + fmt(z.coins); panel.append(h3);
      const sub = document.createElement("div"); sub.className = "s"; sub.textContent = "Earning " + fmt(z.rate) + " a second, also when Lodica is closed. Tap an animal to pet it."; panel.append(sub);
      const act = async (cmd, kind) => {
        let r; try { r = await ipcRenderer.invoke(cmd, kind); } catch { return; }
        if (r && r.ok) { draw(r); roam(r.animals.slice(-24)); }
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
    // No animation work while the page is hidden.
    document.addEventListener("visibilitychange", () => host.classList.toggle("paused", document.hidden));
    (document.body || document.documentElement).append(host);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true }); else start();
}
