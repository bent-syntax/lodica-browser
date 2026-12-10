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
  const DESK = location.protocol === "lodica:" && location.hash === "#pets-desk";
  // Settings from the main process: roam the whole page, roam over the desktop, and the effects (footprints, notes, cursor thief).
  let OPT = { roam: false, desk: false, fx: {} }, movers = [], raf = 0, lastT = 0, mouse = { x: -1, y: -1 }, thief = null, noteTimer = 0, lastHit = false;
  const pos = new Map(), prints = [];
  const NOTES = ["Drink some water 💧", "Stretch your back", "Have you saved your work?", "Look away from the screen for 20 seconds", "Time for a short walk?", "Did you reply to that message?", "I found this note: buy milk 🥛", "Check your tabs: too many open?", "Remember to breathe", "I wrote this myself: hello!", "Snack time?", "Sit up straight"];
  const CSS = ".a{position:absolute;bottom:2px;line-height:1;pointer-events:auto;cursor:pointer;user-select:none;animation:w var(--d) linear infinite alternate}"
    + ".a i{display:block;font-style:normal;transform-origin:50% 100%;animation:f calc(var(--d)*2) steps(1) infinite,h .7s ease-in-out infinite alternate}"
    + "@keyframes w{from{left:2%}to{left:90%}}@keyframes f{0%{transform:scaleX(-1)}50%{transform:scaleX(1)}}@keyframes h{to{margin-bottom:5px}}"
    + ".p{position:absolute;bottom:34px;font:600 13px system-ui,sans-serif;color:#F5A524;pointer-events:none;animation:u 1.2s ease-out forwards;text-shadow:0 1px 2px #000}"
    + "@keyframes u{to{transform:translateY(-34px);opacity:0}}:host(.paused) .a,:host(.paused) .a i{animation-play-state:paused}"
    + ".m{position:absolute;right:8px;bottom:6px;width:30px;height:26px;border-radius:8px;background:var(--bg,#202226);border:1px solid var(--ln,#33363C);pointer-events:auto;cursor:pointer;display:flex;flex-direction:column;justify-content:center;gap:4px;padding:0 7px;box-sizing:border-box;opacity:.85}"
    + ".m:hover{opacity:1}.m b{display:block;height:2px;border-radius:1px;background:var(--tx,#ECEDEE)}"
    + ".w{position:absolute;right:8px;bottom:38px;width:480px;max-width:calc(100vw - 16px);max-height:min(70vh,560px);overflow:auto;background:var(--bg,#202226);color:var(--tx,#ECEDEE);border:1px solid var(--ln,#33363C);border-radius:12px;box-shadow:0 8px 28px rgba(0,0,0,.45);pointer-events:auto;font:13px system-ui,sans-serif;padding:8px}"
    + ".hd{position:sticky;top:-8px;z-index:1;margin:-8px -8px 4px;padding:8px 14px 8px;background:var(--bg,#202226);border-bottom:1px solid var(--ln,#33363C)}.hd h3{margin:0 0 2px;font-size:15px;font-weight:600}.hd .s{color:var(--mu,#A0A4AB);font-size:12px}.hd label{display:flex;align-items:center;gap:6px;margin-top:6px;font-size:12px;color:var(--mu,#A0A4AB)}"
    + ".w input[type=number]{width:46px;background:var(--rz,#2B2E33);color:var(--tx,#ECEDEE);border:1px solid var(--ln,#33363C);border-radius:6px;padding:2px 4px;font:12px system-ui,sans-serif}"
    + ".r{display:flex;align-items:center;gap:8px;padding:6px;border-radius:8px}.r:hover{background:var(--rz,#2B2E33)}.r .e{font-size:22px;width:28px;text-align:center}"
    + ".r .t{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.r .t div:first-child{font-weight:500}.r .t div+div{color:var(--mu,#A0A4AB);font-size:12px}"
    + ".r button,.r input{flex:none}.r button{font:500 12px system-ui,sans-serif;border:1px solid var(--ln,#33363C);background:var(--rz,#2B2E33);color:var(--tx,#ECEDEE);border-radius:8px;padding:4px 8px;cursor:pointer;white-space:nowrap}"
    + ".a.g{animation:none;left:0;top:0;bottom:auto;will-change:transform}.a.g i{animation:h .7s ease-in-out infinite alternate}"
    + ".f{position:absolute;left:0;top:0;font-size:12px;opacity:.55;pointer-events:none;animation:fo 8s linear forwards}@keyframes fo{to{opacity:0}}"
    + ".n{position:absolute;bottom:100%;left:50%;margin-bottom:4px;transform:translateX(-50%);white-space:nowrap;font:500 13px system-ui,sans-serif;line-height:1.3;color:#1B1C1F;background:#fff;border-radius:10px;padding:5px 9px;box-shadow:0 2px 8px rgba(0,0,0,.35);pointer-events:none}"
    + ".k{position:absolute;right:-6px;top:-4px;font-size:16px}"
    + ".w .o{display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:6px}.w .o label{margin:0}"
    + ".r button.b{background:var(--am,#F59E0B);border-color:var(--am,#F59E0B);color:#1A1300}.r button:disabled{opacity:.4;cursor:default}";
  const toast = (x, text, y) => {
    const p = document.createElement("span");
    p.className = "p"; p.textContent = text; p.style.left = x + "px";
    if (OPT.roam || OPT.desk || OPT.fx.prints || DESK) { p.style.bottom = "auto"; p.style.top = (y - 30) + "px"; }
    root.append(p);
    setTimeout(() => p.remove(), 1300);
  };
  const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; };
  // Every kind you own shows up to 5 times. Owning more than 5 makes those 5 grow: the extra ones are shared out over them, and each
  // extra one on the same animal adds a little less than the one before (1.3x, then 1.54x, ... never past 2.5x).
  // Each kind shows at most its own limit (5 unless you set it) and can be switched off. When more than the overall limit would show
  // (50 unless you set it), the animals that earn the least hide first: they keep earning, they just do not walk.
  const sizeFor = (extra) => 1 + 0.3 * (1 - Math.pow(0.8, extra)) / 0.2;
  let LIMIT = 50;
  const walkers = (animals) => {
    const out = [];
    for (const a of animals) {
      if (a.show === false) continue;
      const cap = Number.isFinite(a.kmax) ? a.kmax : 5;
      const shown = Math.min(a.n, cap), extras = Math.max(0, a.n - shown);
      for (let i = 0; i < shown; i++) out.push({ key: a.kind + i, kind: a.kind, emoji: a.emoji, profit: a.rate || 0, size: sizeFor(Math.floor(extras / shown) + (i < extras % shown ? 1 : 0)) });
    }
    out.sort((x, y) => y.profit - x.profit);
    return out.slice(0, LIMIT);
  };
  const mk = (emoji, size, g) => {
    const el = document.createElement("span"); el.className = "a" + (g ? " g" : "");
    el.style.fontSize = (26 * size).toFixed(1) + "px";
    const i = document.createElement("i"); i.textContent = emoji; el.append(i);
    return { el, i };
  };
  const W = () => window.innerWidth, H = () => window.innerHeight;
  const aim = (m) => { m.tx = 8 + Math.random() * Math.max(10, W() - 60); m.ty = 8 + Math.random() * Math.max(10, H() - 50); m.wait = Math.random() < 0.3 ? 1 + Math.random() * 3 : 0; };
  const drop = (m) => {
    const f = document.createElement("span"); f.className = "f"; f.textContent = "🐾";
    f.style.transform = "translate(" + (m.x + 8).toFixed(0) + "px," + (m.y + m.size * 22).toFixed(0) + "px) rotate(" + (Math.atan2(m.ty - m.y, m.tx - m.x) * 57.3 + 90).toFixed(0) + "deg)";
    root.append(f); prints.push(f);
    setTimeout(() => { f.remove(); prints.shift(); }, 8000);
    while (prints.length > 150) prints.shift().remove();
  };
  const remove = (m) => { m.el.remove(); movers = movers.filter((x) => x !== m); if (thief && thief.m === m) thief = null; };
  const step = (t) => {
    raf = requestAnimationFrame(step);
    const dt = Math.min(0.1, (t - lastT) / 1000); lastT = t;
    const now = Date.now();
    for (const m of movers.slice()) {
      if (m.chase) {
        if (m.mode === "chase") {
          if (mouse.x >= 0) { m.tx = mouse.x - 12; m.ty = mouse.y - 14; }
          if (now > m.until) { remove(m); continue; }
          if (mouse.x >= 0 && Math.hypot(m.tx - m.x, m.ty - m.y) < 22) {
            m.mode = "carry"; m.until = now + 5000; m.speed = 150;
            const k = document.createElement("span"); k.className = "k"; k.textContent = "🖱️"; m.el.append(k);
            m.tx = m.x < W() / 2 ? -80 : W() + 80; m.ty = m.y;
          }
        } else if (now > m.until) { remove(m); continue; }
      }
      if (m.wait > 0) { m.wait -= dt; continue; }
      const dx = m.tx - m.x, dy = m.ty - m.y, d = Math.hypot(dx, dy);
      if (d < 4) { if (!m.chase) aim(m); continue; }
      const v = Math.min(m.speed * dt, d);
      m.x += dx / d * v; m.y += dy / d * v; m.walked += v;
      if (Math.abs(dx) > 2) m.i.style.transform = "scaleX(" + (dx > 0 ? -1 : 1) + ")";
      m.el.style.transform = "translate(" + m.x.toFixed(1) + "px," + m.y.toFixed(1) + "px)";
      if (OPT.fx.prints && !m.chase && m.walked > 70) { m.walked = 0; drop(m); }
    }
  };
  const note = () => {
    clearTimeout(noteTimer);
    if (!OPT.fx.notes) return;
    noteTimer = setTimeout(() => {
      const list = Array.from(root ? root.querySelectorAll(".a:not(.t)") : []).filter((e) => !e.querySelector(".n"));
      if (list.length) {
        const el = list[Math.floor(Math.random() * list.length)], b = document.createElement("div"); b.className = "n";
        b.textContent = Math.random() < 0.15 ? "You have had Lodica open for " + Math.round(performance.now() / 60000) + " min" : NOTES[Math.floor(Math.random() * NOTES.length)];
        el.append(b); setTimeout(() => b.remove(), 6000);
      }
      note();
    }, 60000 + Math.random() * 120000);
  };
  // One in a hundred taps: another animal of the same kind chases the cursor for 10 seconds; if it catches it, it runs off with it for 5.
  const steal = (emoji, size, from) => {
    if (thief || !root) return;
    const o = mk(emoji, size, true); o.el.classList.add("t"); root.append(o.el);
    const r = from.getBoundingClientRect();
    const m = { el: o.el, i: o.i, x: r.left, y: r.top, tx: r.left, ty: r.top, speed: 240, walked: 0, size, chase: true, mode: "chase", until: Date.now() + 10000 };
    thief = { m }; movers.push(m);
  };
  const roam = (animals) => {
    for (const el of root.querySelectorAll(".a:not(.t)")) el.remove();
    movers = movers.filter((m) => m.chase);
    const free = DESK || OPT.roam || OPT.fx.prints, now = Date.now() / 1000;
    if (!DESK && OPT.desk) return;
    for (const w of walkers(animals)) {
      const o = mk(w.emoji, w.size, free), el = o.el, i = o.i;
      if (free) {
        const p = pos.get(w.key) || { x: Math.random() * Math.max(10, W() - 60), y: Math.random() * Math.max(10, H() - 50) };
        const m = { el, i, x: p.x, y: p.y, speed: 20 + (hash(w.key) % 40), walked: 0, size: w.size, wait: 0 };
        aim(m); movers.push(m); pos.set(w.key, m);
        el.style.transform = "translate(" + m.x + "px," + m.y + "px)";
      } else {
        // The position comes from the clock, not from when the page loaded: every tab shows the animal in the same place.
        const seed = hash(w.key), D = 45 + (seed % 70);
        el.style.setProperty("--d", D + "s");
        el.style.animationDelay = "-" + ((now + (seed % (2 * D))) % (2 * D)).toFixed(2) + "s";
        i.style.animationDelay = el.style.animationDelay + ", 0s";
      }
      el.addEventListener("click", async (ev) => {
        ev.stopPropagation();
        let r; try { r = await ipcRenderer.invoke("pets:tap", w.kind); } catch { return; }
        toast(ev.clientX, "+" + fmt(r.gain) + " 🪙 " + fmt(r.coins), ev.clientY);
        if (OPT.fx.thief && Math.random() < 0.01) steal(w.emoji, w.size, el);
      });
      root.append(el);
    }
    cancelAnimationFrame(raf); if (movers.length) raf = requestAnimationFrame(step);
    note();
  };
  const draw = (z) => {
    if (!panel) return;
    // The panel wears the browser's colours.
    const T = z.theme || {};
    const setv = (n, v) => { if (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v)) panel.style.setProperty(n, v); };
    setv("--bg", T.raised || T.bg); setv("--tx", T.text); setv("--mu", T.muted); setv("--am", T.amber); setv("--rz", T.bg);
    if (T.text && /^#[0-9a-f]{6}$/i.test(T.text)) panel.style.setProperty("--ln", T.text + "33");
    const keep = panel.scrollTop;
    panel.textContent = "";
    // The coins stay at the top while the list scrolls.
    const hd = document.createElement("div"); hd.className = "hd";
    const h3 = document.createElement("h3"); h3.textContent = "🪙 " + fmt(z.coins); hd.append(h3);
    const sub = document.createElement("div"); sub.className = "s"; sub.textContent = "Earning " + fmt(z.rate) + " a second, only while Lodica is open. Tap an animal: you get 10 seconds of what it earns."; hd.append(sub);
    const lab = document.createElement("label"); lab.append("Show at most ");
    const mx = document.createElement("input"); mx.type = "number"; mx.min = "0"; mx.max = "300"; mx.value = String(z.max); mx.title = "The least profitable animals hide first; they keep earning";
    mx.addEventListener("change", () => ipcRenderer.invoke("pets:cfg", { max: mx.value }).then(draw).catch(() => {}));
    lab.append(mx, " animals");
    hd.append(lab);
    const opts = document.createElement("div"); opts.className = "o";
    const chk = (text, title, on, patch) => {
      const l = document.createElement("label"), c = document.createElement("input"); c.type = "checkbox"; c.checked = !!on; l.title = title;
      c.addEventListener("change", () => ipcRenderer.invoke("pets:cfg", patch(c.checked)).then(draw).catch(() => {}));
      l.append(c, text); opts.append(l);
    };
    chk("Roam the whole page", "Animals walk anywhere on the page, not only along the bottom", z.roam, (v) => ({ roam: v }));
    chk("Roam over the desktop", "Animals also walk over other windows, such as when you are in Settings or another program", z.desk, (v) => ({ desk: v }));
    chk("Muddy footprints", "Animals leave footprints where they walk (on the whole page or the desktop)", z.fx && z.fx.prints, (v) => ({ prints: v }));
    chk("Notes", "Now and then an animal shows a reminder or a note", z.fx && z.fx.notes, (v) => ({ notes: v }));
    chk("Cursor thief", "One tap in a hundred, another animal of that kind chases your cursor for 10 seconds and runs off with it for 5", z.fx && z.fx.thief, (v) => ({ thief: v }));
    hd.append(opts); panel.append(hd);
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
        const eye = document.createElement("button"); eye.textContent = k.show ? "👁" : "🚫"; eye.title = k.show ? "Hide this animal (it keeps earning)" : "Show this animal";
        eye.addEventListener("click", () => ipcRenderer.invoke("pets:cfg", { kind: k.kind, show: !k.show }).then(draw).catch(() => {}));
        const cap = document.createElement("input"); cap.type = "number"; cap.min = "0"; cap.max = "50"; cap.value = String(k.kmax); cap.title = "Most of this animal that walk at once";
        cap.addEventListener("change", () => ipcRenderer.invoke("pets:cfg", { kind: k.kind, max: cap.value }).then(draw).catch(() => {}));
        row.append(up, eye, cap);
      }
      panel.append(row);
    }
    panel.scrollTop = keep;
  };
  // Not while a number box is being typed in: redrawing the panel would take the cursor away.
  const refresh = () => { if (root && root.activeElement && root.activeElement.tagName === "INPUT") return; ipcRenderer.invoke("pets:full").then(draw).catch(() => {}); };
  const build = () => {
    host = document.createElement("div");
    host.style.cssText = "all:initial;position:fixed;left:0;right:0;top:0;bottom:0;z-index:2147483646;pointer-events:none";
    if (DESK) { document.documentElement.style.background = "transparent"; if (document.body) document.body.style.background = "transparent"; }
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
    if (!DESK) root.append(menu);
    (document.body || document.documentElement).append(host);
  };
  const teardown = () => { cancelAnimationFrame(raf); clearTimeout(noteTimer); movers = []; thief = null; clearInterval(timer); panel = null; if (host) host.remove(); host = root = null; sig = ""; };
  /** Asks what to draw: nothing when the zoo is off, the animals (rebuilt only when they changed) when it is on. */
  const sync = async () => {
    let s;
    try { s = await ipcRenderer.invoke("pets:state"); } catch { return; }
    if (!s || !s.on) { teardown(); return; }
    if (!host || !host.isConnected) { host = null; build(); sig = ""; }
    LIMIT = Number.isFinite(s.max) ? s.max : 50;
    OPT = { roam: !!s.roam, desk: !!s.desk, fx: s.fx || {} };
    const next = JSON.stringify([LIMIT, OPT, s.animals.map((a) => [a.kind, a.n, a.show, a.kmax, a.rate])]);
    if (next !== sig) { sig = next; roam(s.animals); }
    if (panel) refresh();
  };
  const start = () => {
    ready = true;
    sync();
    ipcRenderer.on("pets:changed", sync);
    window.addEventListener("mousemove", (ev) => {
      mouse.x = ev.clientX; mouse.y = ev.clientY;
      if (DESK && root) {
        const el = root.elementFromPoint(ev.clientX, ev.clientY), hit = !!(el && el.closest && el.closest(".a"));
        if (hit !== lastHit) { lastHit = hit; ipcRenderer.send("pets:hit", hit); }
      }
    }, { passive: true, capture: true });
    document.addEventListener("visibilitychange", () => { if (host) host.classList.toggle("paused", document.hidden); if (!document.hidden) sync(); });
    window.addEventListener("focus", sync);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true }); else start();
}
