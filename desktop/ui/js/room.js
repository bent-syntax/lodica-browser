"use strict";
// Server chat: one shared room for everyone linked to the same server.
const ROOM = { L: null, state: { messages: [], error: null, name: "Me", room: "", chats: [] } };

function openRoom() {
  if (ROOM.L) return ROOM.L;
  closeSidePanels("room");
  inv("ui.dock", 360);
  ROOM.L = openLayer({ key: "room", cls: "spage-layer settings-tab nb-dock room-layer", dim: false, onClose: () => { inv("ui.dock", 0); ROOM.L = null; inv("room.stop"); } }, (L) => {
    L.tabs = h("div", { class: "chat-tabs", style: "display:flex;gap:6px;flex-wrap:wrap;padding:6px 12px" });
    L.who = h("div", { class: "chat-who" });
    L.note = h("div", { class: "empty", style: "padding:6px 12px" });
    L.thread = h("div", { class: "chat-thread" });
    L.name = h("input", { class: "field", maxlength: "32", placeholder: "Your name" });
    L.name.addEventListener("change", () => inv("room.name", L.name.value).then((r) => { ROOM.state.name = r.name; L.name.value = r.name; if (r.taken) toast("That name is already used by another device"); roomRender(); }));
    L.ta = h("textarea", { class: "field", rows: "1", placeholder: "Message" });
    const send = async () => {
      const v = L.ta.value.trim(); if (!v) return;
      L.ta.value = "";
      const to = ROOM.reply; roomReplyTo(null);
      const err = await inv("room.send", v, undefined, to?.id);
      if (err) { L.ta.value = v; toast(err); }
    };
    L.el.addEventListener("keydown", (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const d = e.key === "+" || e.key === "=" ? 1 : e.key === "-" ? -1 : 0; if (!d) return;
      e.preventDefault();
      const steps = [100, 125, 150, 200], i = Math.max(0, steps.indexOf(S.prefs.chatScale || 100));
      const n = steps[Math.min(steps.length - 1, Math.max(0, i + d))];
      if (n !== S.prefs.chatScale) setPref("chatScale", n);
    });
    L.ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
    // Tell the others we are typing; the main process rate-limits the pings.
    L.ta.addEventListener("input", () => { if (L.ta.value.trim()) inv("room.typing"); });
    // Pasted images and files go up as attachments instead of being dropped.
    L.ta.addEventListener("paste", async (e) => {
      const f = [...(e.clipboardData?.files || [])][0];
      if (!f) return;
      e.preventDefault();
      const err = await inv("room.uploadData", new Uint8Array(await f.arrayBuffer()), f.name || "pasted-image.png");
      if (err) toast(err);
    });
    L.prog = h("div", { class: "empty", style: "padding:0 12px;display:none" });
    const attach = async () => {
      const err = await inv("room.upload");
      if (err) toast(err);
    };
    const put = (t) => {
      const a = L.ta.selectionStart ?? L.ta.value.length, b = L.ta.selectionEnd ?? a;
      L.ta.value = L.ta.value.slice(0, a) + t + L.ta.value.slice(b);
      L.ta.focus(); L.ta.selectionStart = L.ta.selectionEnd = a + t.length;
    };
    L.pick = h("div", { style: "display:none;flex-wrap:wrap;gap:4px;padding:6px 12px;max-height:180px;overflow:auto" });
    const togglePick = async () => {
      if (L.pick.style.display !== "none") { L.pick.style.display = "none"; return; }
      clear(L.pick);
      for (const c of ROOM_EMOJI) {
        const b = h("button", { class: "ib", title: c, text: c, style: "font-size:calc(20px * var(--chat-scale, 1))" });
        b.addEventListener("click", () => put(c));
        L.pick.append(b);
      }
      const list = await inv("emojis.list") || [];
      if (list.length) ROOM.emojis = new Map(list.map((e) => [e.name, e.png]));
      for (const e of list) {
        const b = h("button", { class: "ib", title: ":" + e.name + ":" }, h("img", { src: "data:image/png;base64," + e.png, alt: e.name, style: "width:calc(36px * var(--chat-scale, 1));height:calc(36px * var(--chat-scale, 1))" }));
        b.addEventListener("click", () => put(":" + e.name + ":"));
        L.pick.prepend(b);
      }
      L.pick.style.display = "flex";
      roomRender();
    };
    return h("div", { class: "spage" },
      h("div", { class: "sp-main" },
        h("div", { class: "sp-head" }, h("h2", { text: "Server chat" }), ib("add", "Add people to this group", roomAdd), ib("expand", "Full page", () => { const on = L.el.classList.toggle("room-full"); inv("ui.dock", on ? 0 : 360); }), ib("close", "Close chat", () => L.close())),
        L.tabs, L.inv = h("div", { style: "display:none;flex-direction:column;gap:6px;padding:0 12px 6px" }), L.note, L.thread, L.prog, L.who,
        L.pick, L.rbar = h("div", { style: "display:none;align-items:center;gap:6px;padding:4px 12px;font-size:13px;color:var(--muted)" }),
        h("div", { class: "ai-in" }, L.name, L.ta, ib("clip", "Send a file (max 5 GB)", attach), ib("smile", "Emojis", togglePick), ib("up", "Send", send))));
  });
  // Fetch the server emojis on every open; an empty answer keeps what we have, and one retry covers a slow link.
  const syncEmojis = (retry) => inv("emojis.list").then((l) => {
    if (l && l.length) { ROOM.emojis = new Map(l.map((e) => [e.name, e.png])); roomRender(); }
    else if (retry) setTimeout(() => ROOM.L && syncEmojis(false), 3000);
  });
  syncEmojis(true);
  inv("room.discover").then((s) => { if (s) { ROOM.state = s; roomRender(); } });
  inv("room.start").then((s) => { if (s) ROOM.state = s; ROOM.L && (ROOM.L.name.value = ROOM.state.name || ""); roomRender(); });
  return ROOM.L;
}

// An attachment: never opened or run, only previewed (verified images) or saved by the user.
const ROOM_PREVIEW = new Map();
function roomSave(f) {
  inv("room.save", f.id, f.name).then((ok) => { if (ok) toast("Saved"); else if (ok === false) toast("Download failed"); });
}
/** A picture from the chat, big: over everything, any click or Esc closes it, with a download button. */
function roomLightbox(u, f) {
  return openLayer({ key: "imgbig", dim: true, onEsc: () => {} }, (L) => {
    const close = () => L.close();
    L.onEsc = close;
    const img = h("img", { src: u, alt: f.name, style: "max-width:100%;max-height:100%;object-fit:contain;border-radius:12px;box-shadow:0 8px 40px rgba(0,0,0,.6)" });
    img.addEventListener("click", (e) => e.stopPropagation());
    return h("div", { class: "imgbig", style: "position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:32px", act: close },
      img,
      h("div", { style: "position:absolute;top:12px;right:12px;display:flex;gap:8px" },
        h("button", { class: "ib", title: "Download", "aria-label": "Download", style: "background:rgba(17,24,39,.7);color:#fff;border-radius:999px", act: (e) => { e.stopPropagation(); roomSave(f); } }, ico("download")),
        h("button", { class: "ib", title: "Close", "aria-label": "Close", style: "background:rgba(17,24,39,.7);color:#fff;border-radius:999px", act: (e) => { e.stopPropagation(); close(); } }, ico("close"))));
  });
}
function roomFile(f) {
  if (/^image\//.test(f.type)) {
    const box = h("div", { style: "position:relative;display:inline-block;max-width:100%;min-width:96px;min-height:96px;border-radius:12px;overflow:hidden;background:var(--raised,#33363C)" + (f.w && f.h ? ";aspect-ratio:" + f.w + "/" + f.h + ";width:min(100%," + Math.round(f.w) + "px);max-height:calc(260px * var(--chat-scale, 1))" : "") });
    const dl = h("button", { class: "ib", title: "Download " + f.name, "aria-label": "Download " + f.name, style: "position:absolute;top:8px;right:8px;background:rgba(17,24,39,.7);color:#fff;border-radius:12px", act: () => roomSave(f) }, ico("download"));
    const show = (u) => {
      const img = h("img", { src: u, alt: f.name, style: "display:block;max-width:100%;width:" + (f.w && f.h ? "100%;height:100%" : "auto;height:auto") + ";object-fit:contain;max-height:calc(260px * var(--chat-scale, 1))" });
      img.addEventListener("load", () => { box.style.minWidth = box.style.minHeight = ""; });
      img.style.cursor = "zoom-in";
      img.addEventListener("click", () => roomLightbox(u, f));
      box.prepend(img);
    };
    box.append(dl);
    if (ROOM_PREVIEW.has(f.id)) show(ROOM_PREVIEW.get(f.id));
    else inv("room.preview", f.id).then((u) => {
      if (!u) { box.prepend(h("div", { style: "padding:12px;font-size:13px", text: f.name })); return; }
      ROOM_PREVIEW.set(f.id, u); show(u);
    });
    return box;
  }
  const kb = f.size < 1024 * 1024 ? Math.max(1, Math.round(f.size / 1024)) + " KB" : (f.size / 1048576).toFixed(1) + " MB";
  return h("button", { class: "btn", text: "Save " + f.name + " (" + kb + ")", act: () => roomSave(f) });
}

const ROOM_EMOJI = [..."😀😃😄😁😆😅😂🤣😊😇🙂😉😍🥰😘😋😎🤩🥳😏😒😞😔😢😭😤😡🤯😱😨😰🤔🙄😴🤗🤭🫡👍👎👏🙌🙏💪👀🔥✨🎉💯❤️💔💙💚💛🧡💜🖤🤝👋✅❌⭐🚀"].reduce((a, c) => { if (c === "\ufe0f" || c === "\u200d") a[a.length - 1] += c; else a.push(c); return a; }, []);

// Reply target shown above the composer; null clears it.
function roomReplyTo(m) {
  ROOM.reply = m;
  const b = ROOM.L?.rbar; if (!b) return;
  clear(b);
  b.style.display = m ? "flex" : "none";
  if (!m) return;
  b.append(h("span", { style: "flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap", text: "Replying to " + m.name + ": " + (m.file ? m.file.name || "file" : m.text) }), h("button", { class: "ib", title: "Cancel reply", text: "✕", act: () => roomReplyTo(null) }));
  ROOM.L.ta.focus();
}

// Reaction picker: a small row of emoji to the LEFT of the pointer; opening rightwards clipped it at the window edge.
function roomReactMenu(m, e) {
  document.querySelector(".react-menu")?.remove();
  const bar = h("div", { class: "react-menu", style: "position:fixed;z-index:9999;display:flex;gap:4px;padding:4px;border-radius:12px;background:var(--raised,#2B2E33);border:1px solid var(--line,#33363C);left:8px;top:8px" });
  for (const x of ["👍", "❤️", "😂", "😮", "😢", "🔥"]) bar.append(h("button", { class: "ib", text: x, act: () => { bar.remove(); inv("room.send", x, m.id); } }));
  bar.append(h("button", { class: "btn", text: "Reply", act: () => { bar.remove(); roomReplyTo(m); } }));
  bar.append(h("button", { class: "btn", text: "Copy", act: () => { bar.remove(); roomCopy(m); } }));
  document.body.append(bar);
  // Measure after it is in the DOM: the row is wider than 220px with the Reply button on smaller translations.
  // While the chat is docked, the page is drawn over everything left of its column, so the popup has to stay inside that column.
  const full = !!(ROOM.L && ROOM.L.el.classList.contains("room-full"));
  const minX = full ? 8 : Math.max(8, innerWidth - 360 + 8);
  bar.style.flexWrap = "wrap"; bar.style.maxWidth = Math.max(120, innerWidth - minX - 8) + "px";
  const place = () => {
    if (!bar.isConnected) return;
    const w = Math.min(bar.offsetWidth || 260, innerWidth - minX - 8), hh = Math.min(bar.offsetHeight || 44, innerHeight - 16);
    const x = Number(e.clientX) || 0, y = Number(e.clientY) || 0;
    bar.style.left = Math.max(minX, Math.min(Math.round(x - w / 2), innerWidth - w - 8)) + "px";
    // Above the pointer when there is room, else below it; never past the window edge.
    const above = y - hh - 10;
    bar.style.top = Math.max(8, Math.min(above >= 8 ? above : y + 14, innerHeight - hh - 8)) + "px";
  };
  place();
  requestAnimationFrame(place);
  setTimeout(() => document.addEventListener("click", () => bar.remove(), { once: true }), 0);
}
// Per-user bubble colour, kept in prefs.chatColors by username ("" is your own bubble).
// Bubble style for one sender ("" is you): colour and shape, kept on this device.
const ROOM_SHAPES = { Round: "12px", Square: "2px", Pill: "20px", Leaf: "20px 4px 20px 4px" };
function roomPickColor(name) {
  const cur = (S.prefs.chatColors || {})[name] || "#2B2E33";
  const inp = h("input", { type: "color", value: /^#[0-9a-f]{6}$/i.test(cur) ? cur : "#2B2E33" });
  const sel = h("select", { class: "field" }, ...Object.keys(ROOM_SHAPES).map((k) => h("option", { value: ROOM_SHAPES[k], text: k, selected: ROOM_SHAPES[k] === (S.prefs.chatShapes || {})[name] })));
  dialog({ key: "bubble-style", title: name ? "Bubble of " + name : "Your bubble", cancelValue: null }, (d, L) => {
    const save = () => { setPref("chatColors", { ...(S.prefs.chatColors || {}), [name]: inp.value }); setPref("chatShapes", { ...(S.prefs.chatShapes || {}), [name]: sel.value }); L.close(true); };
    const reset = () => { const c = { ...(S.prefs.chatColors || {}) }, sh = { ...(S.prefs.chatShapes || {}) }; delete c[name]; delete sh[name]; setPref("chatColors", c); setPref("chatShapes", sh); L.close(true); };
    const idea = h("input", { class: "ct-idea", type: "text", placeholder: "Describe a bubble, like soft mint leaf", maxlength: "200" });
    const aiBtn = h("button", { class: "ct-btn", text: "Make with AI", act: async (ev, b) => {
      if (!idea.value.trim()) return;
      b.disabled = true;
      const r = await inv("bubble.ai", idea.value, name || "");
      b.disabled = false;
      if (r && r.ok) { inp.value = r.color; sel.value = r.radius; toast("Bubble made"); }
      else toast((r && r.error) || "Could not make a bubble");
    } });
    d.append(h("label", { class: "muted", style: "font-size:12px" }, "Colour"), inp, h("label", { class: "muted", style: "font-size:12px" }, "Shape"), sel,
      S.prefs.ai ? h("div", { class: "ct-row" }, idea, aiBtn) : null,
      btnRow(btn("Reset", reset, "muted"), btn("Cancel", () => L.close(null), "muted"), btn("Save", save)));
  });
}
// Black or white text, whichever reads on the given #rrggbb.
function roomInk(c) {
  const n = parseInt(c.slice(1), 16), y = ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000;
  return y > 150 ? "#1B1C1F" : "#ECEDEE";
}
// Plain text with http(s) links made clickable; the main process opens them in the browser.
function roomLinks(t) {
  const out = []; let at = 0;
  for (const m of String(t).matchAll(/https?:\/\/[^\s<>"']+/g)) {
    out.push(t.slice(at, m.index), h("a", { href: m[0], text: m[0], style: "color:inherit;text-decoration:underline", on: { click: (e) => { e.preventDefault(); inv("openExternal", m[0]); } } }));
    at = m.index + m[0].length;
  }
  out.push(t.slice(at));
  return out;
}

// Text with :name: of a server emoji drawn as its image.
function roomText(t) {
  const map = ROOM.emojis; if (!map || !map.size) return h("span", {}, ...roomLinks(t));
  const out = []; let at = 0;
  for (const m of t.matchAll(/:([a-z0-9_]{1,32}):/g)) {
    const png = map.get(m[1]); if (!png) continue;
    out.push(...roomLinks(t.slice(at, m.index)), h("img", { src: "data:image/png;base64," + png, alt: m[0], title: m[0], style: "width:calc(32px * var(--chat-scale, 1) * var(--emoji-scale, 1));height:calc(32px * var(--chat-scale, 1) * var(--emoji-scale, 1));vertical-align:middle" }));
    at = m.index + m[0].length;
  }
  out.push(...roomLinks(t.slice(at)));
  return h("span", {}, ...out);
}

// Online list, Snapchat style: a character built from the device's OS and the username (the colour comes from the name, so it changes when the name changes), the username above, the device below.
const ROOM_OS = { android: ["🤖", "Android"], windows: ["🪟", "Windows"], macos: ["🍎", "Mac"], linux: ["🐧", "Linux"], ios: ["📱", "iPhone"], other: ["💻", "Device"] };
// Cartoon avatar drawn from the name alone, so it changes when the username changes. An AI-made character (u.face) replaces it.
function roomAvatar(name) {
  let n = 7; for (const c of name) n = (n * 31 + c.codePointAt(0)) >>> 0;
  const pick = (k, m) => Math.floor(n / k) % m;
  const bg = "hsl(" + (n % 360) + ",55%,45%)", shirt = "hsl(" + (Math.floor(n / 8) % 360) + ",60%,35%)";
  const skin = ["#F5D0B0", "#E8B58C", "#C68B5E", "#8D5A3B", "#FADDC4"][pick(3, 5)];
  const hair = ["#2B1B12", "#6B3E1E", "#D9A441", "#B33A2B", "#222", "#8A8A8A"][pick(5, 6)];
  const style = pick(11, 4);
  const hairSvg = [
    '<path d="M10 20c0-9 5-13 10-13s10 4 10 13c-3-5-6-6-10-6s-7 1-10 6z" fill="' + hair + '"/>',
    '<path d="M9 22c-1-10 4-15 11-15s12 5 11 15c-1-4-2-8-11-8S10 18 9 22z" fill="' + hair + '"/><rect x="8" y="18" width="4" height="12" rx="2" fill="' + hair + '"/><rect x="28" y="18" width="4" height="12" rx="2" fill="' + hair + '"/>',
    '<path d="M11 15c2-6 16-6 18 0-4-2-14-2-18 0z" fill="' + hair + '"/>',
    '<circle cx="20" cy="9" r="5" fill="' + hair + '"/><path d="M11 18c0-6 4-9 9-9s9 3 9 9c-3-3-6-4-9-4s-6 1-9 4z" fill="' + hair + '"/>',
  ][style];
  const mouth = ['<path d="M15 25q5 4 10 0" stroke="#5a2a1a" stroke-width="1.8" fill="none" stroke-linecap="round"/>', '<ellipse cx="20" cy="26" rx="3" ry="2.2" fill="#5a2a1a"/>', '<path d="M16 26h8" stroke="#5a2a1a" stroke-width="1.8" stroke-linecap="round"/>'][pick(13, 3)];
  const glasses = pick(17, 4) === 0 ? '<g fill="none" stroke="#222" stroke-width="1.4"><circle cx="15.5" cy="20" r="3.6"/><circle cx="24.5" cy="20" r="3.6"/><path d="M19 20h2"/></g>' : "";
  return '<svg viewBox="0 0 40 40" width="100%" height="100%"><rect width="40" height="40" fill="' + bg + '"/><ellipse cx="20" cy="42" rx="14" ry="10" fill="' + shirt + '"/><circle cx="20" cy="21" r="10" fill="' + skin + '"/>' + hairSvg +
    '<circle cx="15.5" cy="20" r="1.5" fill="#222"/><circle cx="24.5" cy="20" r="1.5" fill="#222"/>' + glasses + mouth + '</svg>';
}
// A costume SVG as an image. The main process already cleaned it down to plain shapes, and an image cannot run scripts.
function roomArt(art) { return h("img", { src: "data:image/svg+xml;utf8," + encodeURIComponent(art), alt: "", draggable: "false" }); }
function roomFace(u, cls) {
  const [g, label] = ROOM_OS[u.os] || ROOM_OS.other;
  const el = h("div", { class: cls, title: u.name + " (" + label + ")" });
  if (u.art) { el.classList.add("has-art"); el.append(roomArt(u.art)); } else if (u.face) { el.style.background = "var(--raised)"; el.textContent = u.face; } else el.innerHTML = roomAvatar(u.name);
  return [el, label, g];
}
// Describe a costume; the AI makes the character and everyone sees it. Empty text goes back to the operating system badge.
async function roomCostume() {
  let ask = await roomSketch();
  while (ask) {
    const wait = toast({ text: "Making your character…", ms: 0 });
    const r = await inv("room.face", ask.text, ask.png, !!ask.noHead).finally(() => wait.close());
    if (r && r.ok) { ROOM.state.face = r.glyph || ""; ROOM.state.art = r.art || ""; roomRender(); return; }
    const alts = (r && r.alternatives) || [];
    if (!alts.length) { toast({ text: (r && r.error) || "Could not make the character" }); return; }
    const v = await dialog({ key: "costume-alts", title: "Try one of these instead", message: r.error, cancelValue: null }, (d, L) => {
      d.append(...alts.map((t) => btn(t, () => L.close(t), "muted")), btnRow(btn("Cancel", () => L.close(null), "muted")));
    });
    ask = v == null ? null : { text: v, png: "" };
  }
}
// The "Your character" dialog: a description and an optional sketch. Resolves { text, png } (png is base64, "" when nothing is drawn), or null when cancelled.
function roomSketch() {
  return dialog({ key: "costume", title: "Your character", message: "Describe a character and optionally draw it. Leave both empty for the automatic one. The AI makes three poses: idle, active in the chat and typing.", cancelValue: null }, (d, L) => {
    const text = h("input", { class: "field", maxlength: "300", placeholder: "a pirate cat" });
    const cv = h("canvas", { width: "240", height: "240", style: "width:240px;height:240px;border-radius:12px;background:#fff;touch-action:none;cursor:crosshair;align-self:center" });
    const g = cv.getContext("2d"); g.lineWidth = 5; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = "#17181B";
    let on = false, drawn = false;
    const at = (e) => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * 240 / b.width, (e.clientY - b.top) * 240 / b.height]; };
    cv.addEventListener("pointerdown", (e) => { on = true; drawn = true; cv.setPointerCapture(e.pointerId); const [x, y] = at(e); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.1, y); g.stroke(); });
    cv.addEventListener("pointermove", (e) => { if (!on) return; const [x, y] = at(e); g.lineTo(x, y); g.stroke(); });
    cv.addEventListener("pointerup", () => { on = false; });
    const clear = btn("Clear sketch", () => { g.clearRect(0, 0, 240, 240); drawn = false; }, "muted");
    const nohead = h("input", { type: "checkbox" });
    const go = () => { let png = ""; if (drawn) { const o = document.createElement("canvas"); o.width = o.height = 240; const c = o.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, 240, 240); c.drawImage(cv, 0, 0); png = o.toDataURL("image/png").split(",")[1]; } L.close({ text: text.value.trim(), png, noHead: nohead.checked }); };
    text.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
    d.append(text, h("label", { style: "display:flex;gap:8px;align-items:center;font-size:13px" }, nohead, "No head or face"), h("div", { class: "muted", text: "Sketch (optional)", style: "font-size:12px" }), cv, btnRow(clear, btn("Cancel", () => L.close(null), "muted"), btn("Make it", go, "primary")));
    setTimeout(() => text.focus(), 0);
  });
}
function roomPerson(u) {
  const [face, label, glyph] = roomFace(u, "chat-face");
  face.append(h("i", { class: "chat-dot" + (u.online ? " on" : "") }), h("b", { class: "chat-os", text: glyph }));
  const el = h("div", { class: "chat-person" + (u.online ? "" : " off"), title: u.me ? "Click to make your own costume character" : u.name + (u.online ? " is online" : " was online recently") }, h("div", { class: "chat-pname", text: u.name }), face, h("div", { class: "chat-pos", text: u.me ? "You · " + label : label }));
  if (u.me) { el.style.cursor = "pointer"; el.addEventListener("click", roomCostume); }
  return el;
}

function roomLabel(r) {
  if (!r) return "Everyone";
  if (r.startsWith("grp:")) return r.slice(4);
  const me = String(ROOM.state.name || "").replace(/[\s|]/g, "_");
  return r.slice(3).split("|").find((x) => x !== me) || r.slice(3);
}

function roomNew() {
  const L = ROOM.L; if (!L || L.form) return;
  const kind = h("select", { class: "field" }, h("option", { value: "dm", text: "Private" }), h("option", { value: "group", text: "Group" }));
  const target = h("input", { class: "field", maxlength: "32", placeholder: "Device or group name" });
  const done = () => { L.form.remove(); L.form = null; };
  // Group options: a password and/or an invite list. Empty = an open group, as before.
  const pw = h("input", { class: "field", type: "password", maxlength: "100", placeholder: "Group password (optional)", "aria-label": "Group password" });
  const inviteOnly = h("input", { type: "checkbox", id: "grp-invite-only" });
  const invited = new Set();
  const inviteBox = h("div", { style: "display:flex;gap:6px;flex-wrap:wrap" });
  const err = h("div", { style: "color:var(--danger);font-size:12px" });
  const groupOpts = h("div", { style: "display:none;flex-direction:column;gap:6px" }, pw,
    h("label", { style: "display:flex;gap:6px;align-items:center;font-size:13px" }, inviteOnly, h("span", { text: "Invite only: only the people I pick can join" })), inviteBox);
  const open = async () => {
    const t = target.value.trim(); if (!t) return;
    err.textContent = "";
    if (kind.value === "group") {
      const info = await inv("room.groupInfo", t);
      let r = null;
      if (info && info.ok === false) { err.textContent = info.error || "Could not check the group"; return; }
      if (info && info.protected && !info.member) r = await inv("room.groupJoin", t, pw.value);
      else if ((!info || !info.protected) && (pw.value || inviteOnly.checked)) r = await inv("room.groupSet", t, { password: pw.value || undefined, inviteOnly: inviteOnly.checked, invite: [...invited] });
      else if (info && info.protected && info.member && (pw.value || inviteOnly.checked || invited.size)) r = await inv("room.groupSet", t, { password: pw.value ? pw.value : undefined, inviteOnly: inviteOnly.checked, invite: [...invited] });
      if (r && r.ok === false) { err.textContent = r.error || "Could not open the group"; return; }
    }
    done();
    inv("room.open", kind.value, t).then((s) => { if (s) { ROOM.state = s; roomRender(); } });
  };
  target.addEventListener("keydown", (e) => { if (e.key === "Enter") open(); if (e.key === "Escape") done(); });
  const go = h("button", { class: "btn primary", text: "Open" }); go.addEventListener("click", open);
  const pick = h("div", { style: "display:flex;gap:6px;flex-wrap:wrap" });
  const showPick = () => { pick.style.display = kind.value === "dm" && pick.childNodes.length ? "flex" : "none"; groupOpts.style.display = kind.value === "group" ? "flex" : "none"; };
  kind.addEventListener("change", showPick);
  inv("room.users").then((list) => {
    for (const n of list || []) {
      const b = h("button", { class: "btn", text: n, title: "Chat with " + n });
      b.addEventListener("click", () => { target.value = n; open(); });
      pick.append(b);
      // The same people can be invited to a group: tap a name to toggle it.
      const gb = h("button", { class: "btn", text: n, title: "Invite " + n, "aria-pressed": "false" });
      gb.addEventListener("click", () => { if (invited.has(n)) { invited.delete(n); gb.setAttribute("aria-pressed", "false"); gb.style.outline = ""; } else { invited.add(n); gb.setAttribute("aria-pressed", "true"); gb.style.outline = "2px solid var(--amber)"; } });
      inviteBox.append(gb);
    }
    showPick();
  });
  showPick();
  L.form = h("div", { style: "padding:0 12px 6px;display:flex;flex-direction:column;gap:6px" },
    h("div", { style: "color:var(--muted);font-size:12px", text: "Pick a user, or type a device or group name. For a group you can add a password and invite people." }), pick,
    h("div", { style: "display:flex;gap:6px" }, kind, target, go), groupOpts, err);
  L.tabs.after(L.form);
  target.focus();
}

// Where everyone else last read: each reader sits under the newest loaded message they have seen, whoever sent it.
function roomSeen() {
  const st = ROOM.state, msgs = st.messages || [], at = new Map();
  for (const n of Object.keys(st.reads || {})) {
    if (n === st.name || (st.names || []).includes(n)) continue;
    const m = [...msgs].reverse().find((x) => x.id <= st.reads[n]);
    if (!m || m.name === n) continue;
    const u = (st.online || []).find((x) => x.name === n) || { name: n, os: "other" };
    if (!at.has(m.id)) at.set(m.id, []);
    at.get(m.id).push({ name: n, os: u.os, face: u.face, art: u.art });
  }
  return [...at].map(([id, readers]) => ({ id, readers }));
}

function roomRender() {
  const L = ROOM.L; if (!L) return;
  if (!L.invAt || Date.now() - L.invAt > 10000) { L.invAt = Date.now(); roomInvites(); }
  if (document.activeElement !== L.name && L.name.value !== (ROOM.state.name || "")) L.name.value = ROOM.state.name || "";
  clear(L.tabs);
  for (const r of ["", ...(ROOM.state.chats || [])]) {
    const b = h("button", { class: "btn" + (r === ROOM.state.room ? " primary" : ""), text: roomLabel(r) });
    b.addEventListener("click", () => inv("room.select", r).then((s) => { if (s) { ROOM.state = s; roomRender(); } }));
    if (r) b.addEventListener("contextmenu", (e) => { e.preventDefault(); inv("room.remove", r).then((s) => { if (s) { ROOM.state = s; roomRender(); } }); });
    L.tabs.append(b);
  }
  const add = h("button", { class: "btn", text: "+", title: "New private chat or group" });
  add.addEventListener("click", roomNew);
  L.tabs.append(add);
  L.note.textContent = ROOM.state.error || (ROOM.state.room ? "Anyone who knows this chat name can read it. Messages are not end-to-end encrypted and are kept 30 days." : null) || "Everyone linked to this server is in this room. Messages are not end-to-end encrypted and are kept 30 days.";
  const people = (ROOM.state.online || []).filter((u) => u.name && u.online && u.name !== ROOM.state.name);
  const wsig = JSON.stringify([people, ROOM.state.face, ROOM.state.art, L.peek]);
  if (L.wsig !== wsig) {
    L.wsig = wsig; clear(L.who);
    const open = people.find((u) => u.name === L.peek);
    if (L.peek && !open) L.peek = null;
    if (open) {
      const card = roomPerson({ ...open, me: false });
      card.classList.add("chat-pop");
      const go = h("button", { class: "btn", text: "Private chat" });
      go.addEventListener("click", () => inv("room.open", "dm", open.name).then((s) => { L.peek = null; if (s) { ROOM.state = s; } roomRender(); }));
      const x = h("button", { class: "btn", text: "Close" });
      x.addEventListener("click", () => { L.peek = null; roomRender(); });
      card.append(h("div", { class: "chat-pop-b" }, go, x));
      L.who.append(card);
    }
    const row = h("div", { class: "chat-peeks" });
    for (const u of people) {
      // Idle drawing by default, the active pose while they are in the chat, the typing pose while they type.
      const pose = (u.typing ? u.bubble : u.online ? u.hands : "") || u.art;
      const pk = h("div", { class: "chat-peek", title: u.name + (u.typing ? " is typing…" : " is online. Click to see them.") }, h("div", { class: "chat-clip" }, roomFace({ ...u, art: pose }, "chat-face")[0]));
      pk.addEventListener("click", () => { L.peek = u.name; roomRender(); });
      row.append(pk);
    }
    const me = h("button", { class: "btn chat-me", text: ROOM.state.art ? null : ROOM.state.face || "🎭", title: "Make your own costume character" });
    if (ROOM.state.art) { me.classList.add("has-art"); me.append(roomArt(ROOM.state.art)); }
    me.addEventListener("click", roomCostume);
    row.append(me);
    L.who.append(row);
    L.who.style.display = "flex";
  }
  const up = ROOM.state.upload;
  L.prog.style.display = up ? "" : "none";
  L.prog.textContent = up ? "Uploading " + up.name + " " + up.pct + "%" : "";
  const scale = (S.prefs.chatScale || 100) / 100;
  L.thread.style.setProperty("--chat-scale", scale);
  L.pick.style.setProperty("--chat-scale", scale);
  const emo = (S.prefs.chatEmojiScale || 150) / 100;
  L.thread.style.setProperty("--emoji-scale", emo);
  L.ta.style.fontSize = Math.round(14 * scale) + "px";
  const seen = roomSeen();
  const sig = JSON.stringify([scale, emo, S.prefs.chatColors, S.prefs.chatShapes, ROOM.state.messages, ROOM.state.pending, ROOM.state.name, ROOM.state.room, seen]);
  if (L.sig === sig) return;
  L.sig = sig;
  const stick = L.thread.scrollTop + L.thread.clientHeight >= L.thread.scrollHeight - 40;
  clear(L.thread);
  // Reactions are messages with `re`: fold them into chips under their target.
  const reacts = new Map();
  for (const m of ROOM.state.messages) if (m.re) { const r = reacts.get(m.re) || new Map(); r.set(m.text, [...(r.get(m.text) || []), m.name]); reacts.set(m.re, r); }
  const colors = S.prefs.chatColors || {};
  const quoted = (m) => {
    const t = m.rt && ROOM.state.messages.find((x) => x.id === m.rt);
    return t ? h("div", { style: "border-left:2px solid var(--amber);padding-left:6px;margin-bottom:4px;opacity:.7;font-size:calc(12px * var(--chat-scale, 1));overflow:hidden;text-overflow:ellipsis;white-space:nowrap", text: t.name + ": " + (t.file ? t.file.name || "file" : t.text) }) : "";
  };
  for (const m of ROOM.state.messages) {
    if (m.re) continue;
    const mine = m.name === ROOM.state.name || (ROOM.state.names || []).includes(m.name);
    const col = colors[mine ? "" : m.name], shape = (S.prefs.chatShapes || {})[mine ? "" : m.name];
    const face = mine ? null : (ROOM.state.online || []).find((u) => u.name === m.name);
    const bub = h("div", { class: mine ? "aiq chat-q" : "prose chat-a", style: (col ? "background:" + col + ";color:" + roomInk(col) + ";" : mine ? "" : "background:var(--raised);padding:8px 12px;border-radius:12px;") + (shape ? "border-radius:" + shape : "") },
      mine ? "" : h("div", { style: "display:flex;gap:4px;align-items:center;color:" + (col ? "inherit" : "var(--amber)") + ";font-size:calc(12px * var(--chat-scale, 1));cursor:pointer", title: "Bubble style", on: { click: () => roomPickColor(m.name) } }, face ? roomFace(face, "chat-mini")[0] : "", m.name),
      quoted(m), m.file ? roomFile(m.file) : roomText(m.text));
    // Double-click (or right-click) opens the reactions; holding the bubble down opens its look (colour and shape).
    bub.addEventListener("dblclick", (e) => { e.preventDefault(); roomReactMenu(m, e); });
    bub.addEventListener("contextmenu", (e) => { e.preventDefault(); roomReactMenu(m, e); });
    L.thread.append(bub);
    const rs = reacts.get(m.id);
    if (rs) {
      const chips = h("div", { style: "display:flex;gap:4px;flex-wrap:wrap;margin:2px 0" + (mine ? ";justify-content:flex-end" : "") });
      for (const [e, who] of rs) chips.append(h("button", { class: "btn", style: "padding:0 8px;font-size:13px", title: who.join(", "), text: e + (who.length > 1 ? " " + who.length : ""), act: () => inv("room.send", e, m.id) }));
      L.thread.append(chips);
    }
    bub.addEventListener("pointerdown", (e) => {
      if (e.button > 0) return;
      const x0 = e.clientX, y0 = e.clientY;
      const t = setTimeout(() => { held = true; roomPickColor(mine ? "" : m.name); }, 600);
      let held = false;
      const stop = () => { clearTimeout(t); bub.removeEventListener("pointerup", stop); bub.removeEventListener("pointercancel", stop); bub.removeEventListener("pointermove", move); };
      const move = (ev) => { if (Math.abs(ev.clientX - x0) > 6 || Math.abs(ev.clientY - y0) > 6) stop(); };
      bub.addEventListener("pointerup", stop); bub.addEventListener("pointercancel", stop); bub.addEventListener("pointermove", move);
    });
    const here = seen.find((x) => x.id === m.id);
    if (here) {
      const row = h("div", { class: "chat-seen" + (mine ? "" : " left") });
      for (const u of here.readers) row.append(roomFace(u, "chat-mini")[0]);
      row.append(h("span", { class: "chat-seen-t", text: "Seen by " + here.readers.map((u) => u.name).join(", ") }));
      L.thread.append(row);
    }
  }
  for (const t of ROOM.state.pending || []) L.thread.append(h("div", { class: "aiq chat-q", style: "opacity:.55", title: "Waiting for the server" }, t, h("div", { style: "font-size:calc(11px * var(--chat-scale, 1))", text: "Waiting for the server…" })));
  if (stick) L.thread.scrollTop = L.thread.scrollHeight;
}

/** Copies the one message that was right-clicked: its text, or the file name for a file. */
function roomCopy(m) {
  const text = m.file ? (m.file.name || "") : (m.text || "");
  if (!text) { toast("Nothing to copy"); return; }
  navigator.clipboard.writeText(text).then(() => toast("Copied"), () => toast("Could not copy"));
}

/** Pending group invitations for this device, each with a Join button (asks for the password when the group has one). Checked while the chat is open. */
async function roomInvites() {
  const L = ROOM.L; if (!L || !L.inv) return;
  const list = (await inv("room.invites")) || [];
  const sig = JSON.stringify(list);
  if (L.invSig === sig) return;
  L.invSig = sig; clear(L.inv);
  L.inv.style.display = list.length ? "flex" : "none";
  for (const g of list) {
    const label = g.room.replace(/^grp:/, "");
    const pw = g.password ? h("input", { class: "field", type: "password", placeholder: "Group password", style: "flex:1;min-width:0" }) : null;
    const join = h("button", { class: "btn primary", text: "Join" });
    join.addEventListener("click", async () => {
      const r = await inv("room.groupJoin", label, pw ? pw.value : "");
      if (r && r.ok === false) { toast(r.error || "Could not join"); return; }
      const s = await inv("room.open", "group", label); if (s) { ROOM.state = s; }
      L.invSig = ""; roomRender(); roomInvites();
    });
    L.inv.append(h("div", { style: "display:flex;gap:6px;align-items:center" }, h("span", { style: "flex:1;font-size:13px", text: g.owner + " invited you to " + label }), pw, join));
  }
}

/** Add people to the group you are in (you must own it): tap the people online or type names, separated by commas. */
function roomAdd() {
  const L = ROOM.L; if (!L || L.form) return;
  const r = ROOM.state.room || "";
  if (!r.startsWith("grp:")) { toast("Open a group first, then add people"); return; }
  const done = () => { L.form.remove(); L.form = null; };
  const names = h("input", { class: "field", placeholder: "Names, separated by commas" });
  const go = h("button", { class: "btn primary", text: "Invite" });
  const send = async () => {
    const list = names.value.split(",").map((x) => x.trim()).filter(Boolean);
    if (!list.length) return;
    const res = await inv("room.groupSet", r.replace(/^grp:/, ""), { invite: list });
    if (res && res.ok === false) { toast(res.error || "Could not invite"); return; }
    toast("Invited " + list.join(", ")); done();
  };
  go.addEventListener("click", send);
  names.addEventListener("keydown", (e) => { if (e.key === "Enter") send(); if (e.key === "Escape") done(); });
  const pick = h("div", { style: "display:flex;gap:6px;flex-wrap:wrap" });
  inv("room.users").then((l) => { for (const n of l || []) { const b = h("button", { class: "btn", text: n }); b.addEventListener("click", () => { names.value = names.value ? names.value + ", " + n : n; }); pick.append(b); } });
  const x = h("button", { class: "btn", text: "Cancel" }); x.addEventListener("click", done);
  L.form = h("div", { style: "padding:0 12px 6px;display:flex;flex-direction:column;gap:6px" }, names, pick, h("div", { style: "display:flex;gap:6px" }, go, x));
  L.tabs.after(L.form);
  names.focus();
}
