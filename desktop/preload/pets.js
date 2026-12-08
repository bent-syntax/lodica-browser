"use strict";
// The zoo (main/pets.js): animals walking along the bottom of the page. Own preload, top frame only, no page scripts: it draws into a closed
// shadow root and does nothing at all when the zoo is switched off in Settings.
const { ipcRenderer } = require("electron");
if (window.top === window && /^(https?|lodica):$/.test(location.protocol)) {
  const start = async () => {
    let s;
    try { s = await ipcRenderer.invoke("pets:state"); } catch { return; }
    if (!s || !s.on || !s.animals.length) return;
    const host = document.createElement("div");
    host.style.cssText = "all:initial;position:fixed;left:0;right:0;bottom:0;height:0;z-index:2147483646;pointer-events:none";
    const root = host.attachShadow({ mode: "closed" });
    const css = document.createElement("style");
    css.textContent = ".a{position:absolute;bottom:2px;font-size:26px;line-height:1;pointer-events:auto;cursor:pointer;user-select:none;animation:w var(--d) linear infinite alternate}"
      + ".a i{display:block;font-style:normal;animation:f calc(var(--d)*2) steps(1) infinite,h .7s ease-in-out infinite alternate}"
      + "@keyframes w{from{left:2%}to{left:94%}}@keyframes f{0%{transform:scaleX(-1)}50%{transform:scaleX(1)}}@keyframes h{to{margin-bottom:5px}}"
      + ".p{position:absolute;bottom:34px;font:600 13px system-ui,sans-serif;color:#F5A524;pointer-events:none;animation:u 1.2s ease-out forwards;text-shadow:0 1px 2px #000}"
      + "@keyframes u{to{transform:translateY(-34px);opacity:0}}:host(.paused) .a,:host(.paused) .a i{animation-play-state:paused}";
    root.append(css);
    const list = [];
    for (const a of s.animals) for (let i = 0; i < Math.min(a.n, 4); i++) list.push(a.emoji);
    const shown = list.slice(0, 10);
    for (const e of shown) {
      const el = document.createElement("span");
      el.className = "a";
      el.style.setProperty("--d", (45 + Math.random() * 60).toFixed(1) + "s");
      el.style.animationDelay = "-" + (Math.random() * 60).toFixed(1) + "s";
      const i = document.createElement("i"); i.textContent = e; el.append(i);
      el.addEventListener("click", async (ev) => {
        ev.stopPropagation();
        let r; try { r = await ipcRenderer.invoke("pets:tap"); } catch { return; }
        const p = document.createElement("span");
        p.className = "p"; p.textContent = "+" + r.gain + " 🪙 " + r.coins;
        p.style.left = ev.clientX + "px"; root.append(p);
        setTimeout(() => p.remove(), 1300);
      });
      root.append(el);
    }
    // No animation work while the page is hidden.
    document.addEventListener("visibilitychange", () => host.classList.toggle("paused", document.hidden));
    (document.body || document.documentElement).append(host);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true }); else start();
}
