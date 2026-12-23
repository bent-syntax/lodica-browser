"use strict";
// Tab strip above the page (desktop only). Same bridge and commands as the bar.
const inv = (cmd, ...a) => window.lodica.invoke(cmd, ...a).catch(() => undefined);
const box = document.getElementById("tabs"), mailBtn = document.getElementById("mail");
let timer = 0, busy = false, again = false;
let vert = false, folded = false, privTabs = [];
const privLabel = document.querySelector("#priv .al");
const foldBtn = document.getElementById("fold"), grip = document.getElementById("grip");
// Community theme plugin variables and stylesheet, same as the bar.
let pluginVars = [], pluginKey = "";
const applyPlugin = async (id) => {
  const pl = id ? await inv("plugins.active") : null;
  const key = pl ? JSON.stringify(pl) : "";
  if (key === pluginKey) return;
  pluginKey = key;
  const root = document.documentElement;
  for (const k of pluginVars) root.style.removeProperty(k);
  pluginVars = pl ? Object.keys(pl.vars) : [];
  for (const k of pluginVars) root.style.setProperty(k, pl.vars[k]);
  let el = document.getElementById("plugin-css");
  if (!el) { el = document.createElement("style"); el.id = "plugin-css"; document.head.append(el); }
  el.textContent = pl ? pl.css : "";
};
const applyPrefs = p => {
  document.documentElement.dataset.theme = (p && p.theme) || "system";
  applyCustom(document.documentElement, (p && p.theme) || "system", p && p.customTheme, p && p.sysAccent);
  applyPlugin((p && p.themePlugin) || "");
  const cs = getComputedStyle(document.documentElement), tv = {};
  for (const k of ["bg", "high", "text", "line", "amber", "on-amber", "coral", "muted", "shadow"]) tv[k] = cs.getPropertyValue("--" + k).trim();
  inv("drawTheme", tv);
  document.documentElement.style.setProperty("--ui-a", "1");
  vert = !!(p && p.vertTabs); folded = vert && !!p.vertCollapsed;
  document.body.classList.toggle("vert", vert);
  document.body.classList.toggle("fold", folded);
  document.body.classList.toggle("frameless", !!(p && p.frameless));
  document.body.classList.toggle("bt", !(p && p.barBottom));
  foldBtn.classList.toggle("hidden", !vert);
  for (const id of ["foot", "priv"]) document.getElementById(id).classList.toggle("hidden", !vert);
  grip.classList.toggle("hidden", !vert);
  icon(foldBtn, folded ? PATHS.fwd : PATHS.back);
  foldBtn.title = folded ? "Expand panel" : "Collapse panel";
  soon();
};
const PATHS = {
  back: "M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z",
  fwd: "M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z",
};
function icon(btn, path) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path");
  svg.setAttribute("viewBox", "0 0 24 24");
  p.setAttribute("d", path);
  svg.append(p);
  btn.replaceChildren(svg);
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

// Rebuilding the strip on every event made tabs and their icons blink, so an unchanged list is skipped and favicons are reused from a small cache.
let lastSig = "";
const favs = new Map();
// Motion: tabs slide to their new place (FLIP), new tabs grow in, and the selected-tab pill morphs from the old tab to the new
// one instead of jumping. Only transform and opacity animate, on the compositor; reduced motion turns all of it off.
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const EASE = "cubic-bezier(0.33, 1, 0.68, 1)", SPRING = "cubic-bezier(0.34, 1.4, 0.64, 1)";
const ind = el("div", "ind");
function rects() {
  const m = new Map();
  for (const r of box.children) if (r.dataset && r.dataset.id) m.set(r.dataset.id, r.getBoundingClientRect());
  return m;
}
function settle(before, curBefore) {
  const cur = box.querySelector(".t.cur");
  // The pill lives inside the strip, so it scrolls with the tabs.
  if (!cur) { ind.remove(); box.classList.remove("has-ind"); return; }
  const b = box.getBoundingClientRect(), r = cur.getBoundingClientRect();
  const x = r.left - b.left + box.scrollLeft, y = r.top - b.top + box.scrollTop;
  ind.style.width = r.width + "px"; ind.style.height = r.height + "px";
  ind.style.transform = "translate(" + x + "px," + y + "px)";
  if (!ind.isConnected) box.prepend(ind);
  box.classList.add("has-ind");
  if (calm.matches || !before.size) return;
  for (const row of box.children) {
    const id = row.dataset && row.dataset.id;
    if (!id) continue;
    const o = before.get(id), n = row.getBoundingClientRect();
    if (o) {
      const dx = o.left - n.left, dy = o.top - n.top;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) row.animate([{ transform: "translate(" + dx + "px," + dy + "px)" }, { transform: "none" }], { duration: 180, easing: EASE });
    } else row.animate([{ opacity: 0, transform: "scale(.82)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: SPRING });
  }
  if (curBefore && (Math.abs(curBefore.left - r.left) > 0.5 || Math.abs(curBefore.top - r.top) > 0.5 || Math.abs(curBefore.width - r.width) > 0.5)) {
    const ox = curBefore.left - b.left + box.scrollLeft, oy = curBefore.top - b.top + box.scrollTop;
    ind.animate([
      { transform: "translate(" + ox + "px," + oy + "px) scale(" + (curBefore.width / r.width) + "," + (curBefore.height / r.height) + ")" },
      { transform: ind.style.transform },
    ], { duration: 240, easing: SPRING });
  }
}
function render(tabs) {
  // Only what a row shows, plus the strip's own size: progress and blocked counts change many times during a load.
  const sig = JSON.stringify([innerWidth, vert, folded, ...tabs.map(t => [t.id, t.current, t.private, t.locked, t.split, t.title, t.url, t.home, t.icon])]);
  if (sig === lastSig) return;
  lastSig = sig;
  const keep = box.scrollLeft;
  const before = rects(), oldCur = box.querySelector(".t.cur"), curBefore = oldCur ? oldCur.getBoundingClientRect() : null;
  box.replaceChildren(...tabs.map(t => {
    const locked = t.private && t.locked;
    const row = el("div", "t" + (t.current ? " cur" : "") + (t.private ? " priv" : "") + (t.split ? " split" : ""));
    row.dataset.id = String(t.id);
    row.title = locked ? "Private tab (locked)" : (t.title || t.url || "");
    const name = locked ? "Private" : (t.home ? "New tab" : (t.title || t.url));
    let fav;
    if (t.icon && !locked) {
      let img = favs.get(t.icon);
      if (!img) { img = el("img", "fv"); img.src = t.icon; img.alt = ""; favs.set(t.icon, img); if (favs.size > 64) favs.delete(favs.keys().next().value); }
      fav = img.cloneNode();
      fav.addEventListener("error", () => fav.replaceWith(el("span", "fl", ([...(name || "?")][0] || "?").toUpperCase())));
    } else fav = el("span", "fl", ([...(name || "?")][0] || "?").toUpperCase());
    row.append(fav, el("span", "l", name));
    const x = el("button", "x", "×");
    x.title = "Close tab";
    x.addEventListener("click", e => { e.stopPropagation(); inv("tab.close", t.id); });
    row.append(x);
    dragTab(row, t.id);
    row.addEventListener("click", () => inv("tab.select", t.id));
    row.addEventListener("auxclick", e => { if (e.button === 1) inv("tab.middle", t.id); });
    row.addEventListener("contextmenu", e => { e.preventDefault(); inv("tab.menu", t.id); });
    return row;
  }));
  box.scrollLeft = keep;
  box.querySelector(".cur")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  settle(before, curBefore);
}

async function refresh() {
  if (busy) { again = true; return; }
  busy = true;
  try {
    const list = await inv("tab.list");
    if (!list?.tabs) return;
    render(list.tabs.filter(t => !t.private)); // private tabs live behind the Private tabs button
    privTabs = list.tabs.filter(t => t.private);
    const nl = privTabs.filter(t => t.locked).length;
    privLabel.textContent = !privTabs.length ? "Private tabs" : nl ? `Private tabs \u00b7 ${nl} locked` : `Private tabs \u00b7 ${privTabs.length} open`;
    const c = list.tabs.find(t => t.current);
    mailBtn.classList.toggle("hidden", !(c && c.emailForm && !c.locked));
  } finally { busy = false; if (again) { again = false; refresh(); } }
}
const soon = () => { clearTimeout(timer); timer = setTimeout(refresh, 80); };

window.lodica.on("tab", t => {
  mailBtn.classList.toggle("hidden", !(t && t.emailForm && !t.locked));
  soon();
});
window.lodica.on("tabs", soon);
// Update progress: the download is exact, the install is an estimate (the setup runs silently and restarts Lodica when done).
{
  const box = document.getElementById("upd"), label = document.getElementById("updt"), bar = document.getElementById("updb");
  window.lodica.on("update", u => {
    const st = u && u.state, v = u && u.version ? " " + u.version : "";
    const down = st === "downloading", inst = st === "installing";
    box.classList.toggle("hidden", !(down || inst));
    if (!(down || inst)) return;
    // download is the first 70% of the bar, the install the rest
    const frac = down ? 0.7 * (u.size ? Math.min(1, (u.received || 0) / u.size) : 0) : 0.7 + 0.3 * (u.progress || 0);
    box.classList.remove("busy");
    bar.style.width = Math.round(frac * 100) + "%";
    label.textContent = (down ? "Downloading" + v + " " : "Installing" + v + ", Lodica restarts when done ") + Math.round(frac * 100) + "%";
  });
}
window.lodica.on("locked", soon);
document.getElementById("add").addEventListener("click", () => inv("tab.new", {}));
mailBtn.addEventListener("click", () => inv("email.fill"));
foldBtn.addEventListener("click", () => inv("prefs.set", "vertCollapsed", !folded));
let gripRaf = 0;
grip.addEventListener("pointerdown", e => { grip.setPointerCapture(e.pointerId); grip.classList.add("on"); });
grip.addEventListener("pointermove", e => {
  if (!grip.hasPointerCapture(e.pointerId)) return;
  const x = e.clientX;
  cancelAnimationFrame(gripRaf);
  gripRaf = requestAnimationFrame(() => {
    if (x < 100) { if (!folded) inv("prefs.set", "vertCollapsed", true); return; }
    const w = Math.round(Math.min(480, Math.max(160, x)));
    inv("prefs.set", "vertWidth", w);
    if (folded) inv("prefs.set", "vertCollapsed", false);
  });
});
grip.addEventListener("pointerup", e => { grip.releasePointerCapture(e.pointerId); grip.classList.remove("on"); });
inv("prefs.all").then(applyPrefs);
window.lodica.on("prefs", applyPrefs);
refresh();

// Links and images dragged out of a page open in a new tab when dropped on the tab strip.
const dropUrl = dt => {
  const raw = (dt.getData("text/uri-list") || dt.getData("text/plain") || "").split(/\r?\n/).find(l => l && !l.startsWith("#")) || "";
  return /^https?:\/\//i.test(raw.trim()) ? raw.trim() : "";
};
document.addEventListener("dragover", e => {
  if (e.dataTransfer && [...e.dataTransfer.types].some(t => t === "text/uri-list" || t === "text/plain")) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; }
});
document.addEventListener("drop", e => {
  const u = e.dataTransfer && dropUrl(e.dataTransfer);
  if (!u) return;
  e.preventDefault();
  inv("tab.new", { url: u });
});

// Sidebar extras: icons for the new-tab rows and the bottom icon row (vertical mode only).
document.getElementById("add").prepend(ico("add"));
document.getElementById("priv").prepend(ico("private"));
// No private tabs: open one. Otherwise select one; a locked one raises the existing unlock prompt.
document.getElementById("priv").addEventListener("click", () => {
  const t = privTabs.find(x => x.locked) || privTabs[0];
  inv(t ? "tab.select" : "tab.new", t ? t.id : { private: true });
});
const foot = document.getElementById("foot");
[["history", "History", "history"], ["downloads", "Downloads", "download"], ["passwords", "Passwords", "key"], ["settings", "Settings", "settings", "end"]].forEach(([act, title, ic, cls]) => {
  const b = document.createElement("button");
  b.className = "fb" + (cls ? " " + cls : ""); b.title = title; b.setAttribute("aria-label", title);
  b.append(ico(ic));
  b.addEventListener("click", () => inv("key.act", act));
  foot.append(b);
});
