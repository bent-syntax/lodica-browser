
// Draw mode (Ctrl+Shift+G) and move mode (Ctrl+Shift+M). Strokes live in an SVG laid over the page, so they scroll with it.
// Moves are saved as a CSS selector plus an offset. Both are stored per page address by the main process.
if (window === window.top && /^https?:$/.test(location.protocol) && !/^gemini\.google\.com$/.test(location.hostname)) (() => {
  const NS = "http://www.w3.org/2000/svg";
  const pageKey = () => location.origin + location.pathname + location.search;
  let key = "", data = { strokes: [], moves: [], texts: [] };
  let mode = "", tool = "pen", color = "#F59E0B", size = 4, theme = null, bar = null, svg = null, host = null;

  const save = () => ipcRenderer.send("drawSave", key, data);
  const docSize = () => [Math.max(document.documentElement.scrollWidth, innerWidth), Math.max(document.documentElement.scrollHeight, innerHeight)];

  function ensureSvg() {
    if (svg && svg.isConnected) return;
    svg = document.createElementNS(NS, "svg");
    svg.style.cssText = "position:absolute;top:0;left:0;pointer-events:none;z-index:2147483646;overflow:visible";
    document.documentElement.appendChild(svg);
    fit();
  }
  function fit() {
    if (!svg) return;
    const [w, h] = docSize();
    svg.setAttribute("width", w); svg.setAttribute("height", h);
  }
  const pathD = p => p.length === 1 ? `M${p[0][0]} ${p[0][1]}l0.1 0` : "M" + p.map(q => q[0] + " " + q[1]).join("L");
  function addPath(s) {
    const el = document.createElementNS(NS, "path");
    el.setAttribute("d", pathD(s.p));
    el.setAttribute("fill", "none");
    el.setAttribute("stroke", s.c);
    el.setAttribute("stroke-width", s.w);
    el.setAttribute("stroke-linecap", "round");
    el.setAttribute("stroke-linejoin", "round");
    if (s.h) el.setAttribute("stroke-opacity", "0.4");
    svg.appendChild(el);
    return el;
  }
  function render() {
    if (!data.strokes.length && !svg) return;
    ensureSvg();
    svg.replaceChildren();
    for (const s of data.strokes) addPath(s);
  }

  const cssPath = el => {
    const parts = [];
    while (el && el !== document.documentElement) {
      if (el.id && document.querySelectorAll("#" + CSS.escape(el.id)).length === 1) { parts.unshift("#" + CSS.escape(el.id)); break; }
      const p = el.parentElement;
      if (!p) break;
      parts.unshift(el.tagName.toLowerCase() + ":nth-child(" + (Array.prototype.indexOf.call(p.children, el) + 1) + ")");
      el = p;
    }
    return parts.join(">");
  };
  const shift = (el, dx, dy) => { if (dx || dy) el.style.setProperty("translate", dx + "px " + dy + "px", "important"); else el.style.removeProperty("translate"); };
  let applyTimer = 0;
  const origText = new WeakMap();
  const SNAP = 6, GRID = 8;
  const offs = el => { const m = /(-?[\d.]+)px (-?[\d.]+)px/.exec(el.style.translate || ""); return m ? [+m[1], +m[2]] : [0, 0]; };
  function applyMoves(tries = 0) {
    clearTimeout(applyTimer);
    let missing = false;
    for (const m of data.moves) {
      let el = null;
      try { el = document.querySelector(m.s); } catch { /* bad selector */ }
      if (el) shift(el, m.x, m.y); else missing = true;
    }
    for (const t of data.texts) {
      let el = null;
      try { el = document.querySelector(t.s); } catch { /* bad selector */ }
      if (el) { if (!origText.has(el)) origText.set(el, el.textContent); if (el.textContent !== t.t) el.textContent = t.t; } else missing = true;
    }
    // Pages that build their content late: keep looking for a few seconds.
    if (missing && tries < 20) applyTimer = setTimeout(() => applyMoves(tries + 1), 500);
  }
  let loadSeq = 0;
  function load() {
    // The preload can run before the page has a root element; the interval and DOMContentLoaded retry.
    if (!document.documentElement) return;
    const k = pageKey();
    if (k === key) return; // this address is loaded or loading
    key = k;
    const seq = ++loadSeq;
    // Async: a sync IPC here froze the page's renderer until the main process answered, on every page start and address change.
    ipcRenderer.invoke("drawGet", k).then((d) => {
      if (seq !== loadSeq) return;
      data = d || { strokes: [], moves: [], texts: [] };
      if (!data.texts) data.texts = [];
      render(); applyMoves();
    }).catch(() => { if (seq === loadSeq) key = ""; });
  }

  function eraseAll() {
    for (const m of data.moves) { try { const el = document.querySelector(m.s); if (el) shift(el, 0, 0); } catch { /* ignore */ } }
    for (const t of data.texts) { try { const el = document.querySelector(t.s); if (el && origText.has(el)) el.textContent = origText.get(el); } catch { /* ignore */ } }
    data = { strokes: [], moves: [], texts: [] };
    render(); save();
  }

  function buildBar() {
    host = document.createElement("div");
    host.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:2147483647;display:flex;justify-content:center;pointer-events:none";
    const r = host.attachShadow({ mode: "open" });
    r.innerHTML = `<style>
      .b{pointer-events:auto;display:flex;align-items:center;gap:8px;margin:8px;padding:8px 12px;background:var(--high,#2B2E33);color:var(--text,#ECEDEE);border:1px solid var(--line,#33363C);border-radius:12px;font:13px system-ui,sans-serif;box-shadow:var(--shadow,0 12px 32px #00000073)}
      button{all:unset;cursor:pointer;padding:4px 12px;border-radius:999px;background:var(--line,#33363C);color:var(--text,#ECEDEE);font:13px system-ui,sans-serif}
      button.on{background:var(--amber,#F59E0B);color:var(--on-amber,#1A1300)}button.x{background:var(--coral,#F87185);color:var(--bg,#17181B)}
      input[type=color]{width:28px;height:28px;border:0;padding:0;background:none;cursor:pointer}
      input[type=range]{width:80px;accent-color:var(--amber,#F59E0B)}.m{color:var(--muted,#A0A4AB)}
    </style><div class="b"></div>`;
    document.documentElement.appendChild(host);
    if (theme) for (const k in theme) host.style.setProperty("--" + k, theme[k]);
    return r.querySelector(".b");
  }
  function drawBar() {
    if (!bar) bar = buildBar();
    if (mode === "move") {
      bar.innerHTML = `<span class="m">Move: drag any spot on the page, double-click text to edit it. Snaps to a grid and to other spots; hold Alt for free movement. Esc to finish.</span><button data-a="erase" class="x">Erase from tab</button><button data-a="done">Done</button>`;
    } else {
      const t = (id, l) => `<button data-t="${id}" class="${tool === id ? "on" : ""}">${l}</button>`;
      bar.innerHTML = t("pen", "Pen") + t("hl", "Highlighter") + t("eraser", "Eraser") +
        `<input type="color" value="${color}" data-c><input type="range" min="1" max="24" value="${size}" data-s>` +
        `<button data-a="undo">Undo</button><button data-a="erase" class="x">Erase from tab</button><button data-a="done">Done</button>`;
    }
  }
  function setMode(m) {
    // Leaving move mode (or switching tool): the element that was last under the pointer must not stay outlined.
    if (hover) { hover.style.removeProperty("outline"); hover = null; }
    mode = mode === m ? "" : m;
    if (!mode) { if (host) host.remove(); host = bar = null; document.documentElement.style.cursor = ""; return; }
    if (!host) { host = null; bar = null; }
    if (!bar) bar = buildBar();
    drawBar();
    document.documentElement.style.cursor = mode === "move" ? "move" : "crosshair";
    ensureSvg();
  }

  // The main process catches Ctrl+Shift+G/M even when the page does not own focus.
  ipcRenderer.on("drawToggle", (e, m, vars) => { theme = vars || null; if (m === "draw" || m === "move") { if (mode && mode !== m) mode = ""; setMode(m); } });
  const onBar = e => e.composedPath().includes(host);
  let cur = null, dragEl = null, start = null, hover = null;

  document.addEventListener("click", e => {
    if (!bar || !host || !e.composedPath().includes(host)) return;
    const b = e.composedPath().find(n => n.dataset && (n.dataset.a || n.dataset.t));
    if (!b) return;
    if (b.dataset.t) { tool = b.dataset.t; drawBar(); }
    else if (b.dataset.a === "undo") { data.strokes.pop(); render(); save(); }
    else if (b.dataset.a === "erase") eraseAll();
    else if (b.dataset.a === "done") setMode(mode);
  }, true);
  document.addEventListener("input", e => {
    const t = e.composedPath()[0];
    if (!host || !t || !t.dataset) return;
    if ("c" in t.dataset) color = t.value;
    if ("s" in t.dataset) size = +t.value;
  }, true);

  // Offsets are measured from the element's original slot: snap to the nearest other slot edge, else to the grid.
  const snapAxis = (v, slots) => {
    let best = null;
    for (const c of slots) if (Math.abs(c - v) <= SNAP && (best === null || Math.abs(c - v) < Math.abs(best - v))) best = c;
    return best !== null ? best : Math.round(v / GRID) * GRID;
  };
  const snapTo = (x, y, free) => free ? [x, y] : [snapAxis(x, dragEl.xs), snapAxis(y, dragEl.ys)];
  const stop = e => { e.preventDefault(); e.stopPropagation(); };
  addEventListener("pointerdown", e => {
    if (!mode || e.button !== 0 || onBar(e)) return;
    if (e.target.isContentEditable) return;
    stop(e);
    const x = e.pageX, y = e.pageY;
    if (mode === "draw") {
      if (tool === "eraser") { cur = { erase: true }; return; }
      cur = { c: color, w: tool === "hl" ? size * 4 : size, p: [[x, y]], h: tool === "hl" };
      cur.el = addPath(cur);
    } else {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      if (!el || el === document.documentElement || el === document.body || el === host) return;
      let s = ""; try { s = cssPath(el); } catch { return; }
      const m = data.moves.find(v => v.s === s) || { s, x: 0, y: 0 };
      const r = el.getBoundingClientRect(), [ox, oy] = offs(el);
      const home = { l: r.left - ox, t: r.top - oy, w: r.width, h: r.height };
      const xs = [], ys = [];
      for (const o of Array.from((el.parentElement || document.body).children).slice(0, 80)) {
        if (o === el || o === host) continue;
        const q = o.getBoundingClientRect(), [qx, qy] = offs(o);
        if (!q.width || !q.height) continue;
        const l = q.left - qx, t = q.top - qy;
        xs.push(l - home.l, l + q.width - home.l - home.w);
        ys.push(t - home.t, t + q.height - home.t - home.h);
      }
      dragEl = { el, s, x, y, m, xs, ys };
    }
  }, true);
  addEventListener("pointermove", e => {
    if (mode === "move" && !dragEl && !onBar(e)) {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      if (hover && hover !== el) hover.style.removeProperty("outline");
      hover = el && el !== document.documentElement && el !== host ? el : null;
      if (hover) hover.style.setProperty("outline", "2px dashed " + ((theme && theme.amber) || "#F59E0B"), "important");
    }
    if (cur && !cur.erase) {
      cur.p.push([e.pageX, e.pageY]);
      cur.el.setAttribute("d", pathD(cur.p));
    } else if (cur && cur.erase) {
      const n = data.strokes.length;
      data.strokes = data.strokes.filter(s => !s.p.some(q => Math.hypot(q[0] - e.pageX, q[1] - e.pageY) < 10 + s.w / 2));
      if (data.strokes.length !== n) render();
    } else if (dragEl) {
      stop(e);
      const [nx, ny] = snapTo(dragEl.m.x + e.pageX - dragEl.x, dragEl.m.y + e.pageY - dragEl.y, e.altKey);
      dragEl.nx = nx; dragEl.ny = ny;
      shift(dragEl.el, nx, ny);
    }
  }, true);
  addEventListener("pointerup", e => {
    if (cur && !cur.erase) { data.strokes.push({ c: cur.c, w: cur.w, p: cur.p, ...(cur.h ? { h: 1 } : {}) }); cur.el.remove(); render(); save(); }
    else if (cur) save();
    else if (dragEl) {
      const m = dragEl.m;
      m.x = dragEl.nx ?? m.x; m.y = dragEl.ny ?? m.y;
      if (!data.moves.includes(m)) data.moves.push(m);
      data.moves = data.moves.filter(v => v.x || v.y);
      save();
    }
    cur = dragEl = null;
  }, true);
  // A click ends a drag in move mode; the page must not also follow a link.
  addEventListener("click", e => { if (mode && !onBar(e)) stop(e); }, true);

  addEventListener("dblclick", e => {
    if (mode !== "move" || onBar(e)) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el || el.children.length || !el.textContent.trim() || el === document.documentElement || el === document.body) return;
    let s = ""; try { s = cssPath(el); } catch { return; }
    stop(e);
    if (!origText.has(el)) origText.set(el, el.textContent);
    el.contentEditable = "plaintext-only"; el.focus();
    const done = () => {
      el.removeEventListener("blur", done);
      el.removeAttribute("contenteditable");
      data.texts = data.texts.filter(t => t.s !== s);
      const t = el.textContent.slice(0, 500);
      if (t !== origText.get(el)) data.texts.push({ s, t });
      save();
    };
    el.addEventListener("blur", done);
  }, true);
  addEventListener("keydown", e => {
    const ed = document.activeElement && document.activeElement.isContentEditable ? document.activeElement : null;
    if (ed && mode && (e.key === "Enter" || e.key === "Escape")) { stop(e); ed.blur(); return; }
    if (e.key === "Escape" && mode) { stop(e); setMode(mode); return; }
  }, true);

  addEventListener("resize", fit);
  addEventListener("DOMContentLoaded", () => { load(); if (data.strokes.length && (!svg || !svg.isConnected)) render(); });
  addEventListener("load", () => { fit(); applyMoves(); });
  // Single-page sites change the address without a reload: switch to that address's drawings.
  setInterval(() => { if (pageKey() !== key) load(); else if (svg) fit(); }, 1000);
  load();
})();
