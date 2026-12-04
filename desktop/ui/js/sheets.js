"use strict";
// Inbox, Reader, Remind, Video speed/quality, Closed tabs, Ask AI, AI memory, Link preview.
const INB = { L: null, tab: "mail" };
const refreshInbox = debounce(() => { if (INB.L && !INB.L.closed) renderInbox(); }, 40);

function openInbox() {
  INB.L = sheet({ title: "Inbox", key: "inbox", tall: true, onClose: () => { INB.L = null; },
    head: ib("reload", "Refresh", () => inv("relay.refresh")) }, () => {});
  inv("relay.state").then((st) => { if (st) S.relay = Object.assign({}, S.relay, st); renderInbox(); });
  inv("relay.refresh");
  renderInbox();
}
function renderInbox() {
  const b = INB.L.body, st = S.relay || {}, mails = st.mails || [], al = st.aliases || [];
  clear(b);
  const tab = (k, label) => h("button", { class: "chip" + (INB.tab === k ? " sel" : ""), act: () => { INB.tab = k; renderInbox(); } }, label);
  b.append(h("div", { class: "tabs2" }, tab("mail", "Inbox" + (mails.length ? " (" + mails.length + ")" : "")), tab("addr", "Addresses" + (al.length ? " (" + al.length + ")" : ""))));
  if (st.error) b.append(h("div", { class: "empty", style: "color:var(--coral);padding:12px", text: st.error }));
  if (INB.tab === "addr") {
    const own = h("input", { class: "field", type: "email", maxlength: "200", placeholder: "Your own email, e.g. me@gmail.com" });
    const add = async () => {
      const r = await inv("relay.own", own.value);
      if (!r || r.error) return toast(r && r.error || "Link a Lodica server first");
      own.value = "";
      toast("Forward login mails from your email to " + r.alias.address);
      inv("relay.state").then((s2) => { if (s2) { S.relay = Object.assign({}, S.relay, s2); refreshInbox(); } });
    };
    own.addEventListener("keydown", e => { if (e.key === "Enter") add(); });
    b.append(h("div", { class: "row" }, own, btn("Add", add)),
      h("div", { class: "t2", style: "padding:0 12px 8px", text: "Forward login mails from your own email to the address shown. A code that arrives is filled into the open tab." }));
    b.append(h("div", { style: "padding:0 12px 8px" }, h("button", { class: "chip", text: "How to set up mail forwarding", act: () => openForwardGuide() })));
    if (!al.length) return b.append(h("div", { class: "empty", text: "No addresses yet" }));
    for (const a of al) b.append(h("div", { class: "row" }, ico("email"),
      h("div", { class: "main" }, h("div", { class: "t1", text: a.address }), h("div", { class: "t2", text: (a.own ? "Forwarded from " + a.own : a.site || "") + (a.created ? " · " + fmtTime(a.created) : "") })),
      ib("copy", "Copy", () => { navigator.clipboard.writeText(a.address).catch(() => {}); toast("Address copied"); }),
      a.own ? null : ib("reload", "New address", async () => {
        const r = await inv("relay.reroll", a.address);
        if (!r || r.error) return toast(r && r.error || "Could not reroll");
        toast("New address " + r.alias.address);
        inv("relay.state").then((s2) => { if (s2) { S.relay = Object.assign({}, S.relay, s2); refreshInbox(); } });
      }),
      ib("delete", "Forget", async () => {
        if (!(await confirmDialog({ title: "Forget address?", message: a.address, ok: "Forget", danger: true }))) return;
        if (!(await inv("relay.forget", a.address))) toast("Couldn't delete");
        else inv("relay.state").then((s2) => { if (s2) { S.relay = Object.assign({}, S.relay, s2); refreshInbox(); } });
      })));
    return;
  }
  if (st.loading && !mails.length) return b.append(h("div", { class: "think" }, h("span", { class: "spin" }), "Loading…"));
  if (!mails.length) return b.append(h("div", { class: "empty", text: "No mail yet" }));
  for (const m of mails) {
    const links = (m.links || []).filter((l) => /^https?:\/\//i.test(l)).slice(0, 4);
    b.append(h("div", { class: "mail" },
      h("div", { class: "t1", text: m.subject || "(no subject)" }),
      h("div", { class: "t2", text: "From " + (m.from || "?") }),
      h("div", { class: "t2", text: "To " + (m.to || m.alias || "?") + (m.date ? " · " + fmtTime(m.date) : "") }),
      m.text ? h("div", { class: "body", text: m.text }) : null,
      h("div", { class: "acts" },
        links.map((l) => h("button", { class: "btn muted", title: l, act: () => { INB.L.close(); inv("tab.new", { url: l }); } }, ico("link"), " " + hostOf(l))),
        btn("Delete", async () => {
          if (!(await confirmDialog({ title: "Delete mail?", message: m.subject || "", ok: "Delete", danger: true }))) return;
          if (!(await inv("relay.delete", m.id))) toast("Couldn't delete");
        }, "muted"))));
  }
}

// Reader view with text-to-speech.
function openReader() {
  inv("reader").then((r) => {
    if (!r || !r.text) return toast("Page not ready");
    let speaking = false;
    const tts = h("button", { class: "btn muted", act: () => {
      if (speaking) { speechSynthesis.cancel(); return; }
      const u = new SpeechSynthesisUtterance((r.title ? r.title + ". " : "") + r.text);
      u.onend = u.onerror = () => { speaking = false; tts.textContent = "Read aloud"; };
      speechSynthesis.speak(u); speaking = true; tts.textContent = "Stop reading";
    } }, "Read aloud");
    sheet({ title: "Reader", key: "reader", tall: true, wide: true, head: tts,
      onClose: () => { if (speaking) speechSynthesis.cancel(); } }, (b) => {
      // Headings come as "## text", list items as "• text"; dir=auto keeps right-to-left text aligned right.
      b.append(h("div", { class: "prose" }, r.title ? h("h1", { text: r.title, dir: "auto" }) : null,
        r.text.split("\n\n").map(p => p.startsWith("## ") ? h("h2", { text: p.slice(3), dir: "auto" }) : h("p", { text: p, dir: "auto" }))));
    });
  });
}

// Pick-one sheet. items: [{label, value, sub}]
function optSheet(title, key, items, cur, pick) {
  return sheet({ title, key }, (b, L) => {
    b.append(h("div", { class: "opts", style: "margin:0" }, items.map((it) =>
      h("button", { class: "opt" + (it.value === cur ? " sel" : ""), act: () => { L.close(); pick(it.value); } },
        h("span", { class: "dot" }), h("span", { text: it.label })))));
  });
}
function openRemind() {
  const now = new Date(), at = (d, hh) => { const x = new Date(now); x.setDate(x.getDate() + d); x.setHours(hh, 0, 0, 0); return x.getTime(); };
  const set = async (ts) => { const r = await inv("remind.set", ts); if (r && r.text) toast(r.text); };
  const items = [{ label: "In 1 hour", value: "h" }, { label: "This evening (19:00)", value: "e" }, { label: "Tomorrow 9:00", value: "t" }, { label: "Pick date and time…", value: "p" }];
  optSheet("Remind me", "remind", items, null, async (v) => {
    if (v === "h") return set(Date.now() + 3600e3);
    if (v === "e") return set(at(0, 19));
    if (v === "t") return set(at(1, 9));
    const s = await dateTimeDialog();
    if (s) set(new Date(s).getTime());
  });
}
function dateTimeDialog() {
  const pad = (n) => String(n).padStart(2, "0"), d = new Date(Date.now() + 3600e3);
  const v = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":00";
  return dialog({ title: "Remind me", key: "dt" }, (box, L) => {
    const i = h("input", { class: "field", type: "datetime-local", value: v, autofocus: true });
    L.submit = () => L.close(i.value || null);
    box.append(i, btnRow(btn("Cancel", () => L.close(null), "muted"), btn("Set", () => L.submit())));
  });
}

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
function openVideoSpeed() {
  const cur = S.tab.speed || S.prefs.speed || 1;
  optSheet("Video speed", "speed", SPEEDS.map((v) => ({ label: v === 1 ? "Normal" : v + "x", value: v })), cur,
    (v) => inv("video.speed", v));
}
function openVideoQuality() {
  const host = S.tab.host || hostOf(S.tab.url), def = S.prefs.quality || 720;
  const cur = (S.prefs.qualities || {})[host] ?? null;
  const items = [{ label: "Default (" + def + "p)", value: null }].concat((S.qualities || []).map((q) => ({ label: q + "p", value: q })));
  optSheet("Video quality for " + (host || "this site"), "quality", items, cur, (v) => inv("video.quality", v));
}
async function openClosed() {
  const r = (await inv("tab.list")) || {};
  const closed = r.closed || [];
  sheet({ title: "Recently closed", key: "closed" }, (b, L) => {
    if (!closed.length) return b.append(h("div", { class: "empty", text: "Nothing closed recently" }));
    closed.forEach((t, i) => b.append(h("button", { class: "row", act: () => { L.close(); inv("tab.reopen", i); } },
      ico(t.private ? "private" : "globe"),
      h("div", { class: "main" }, h("div", { class: "t1", text: t.title || t.url || "New tab" }), h("div", { class: "t2", text: hostOf(t.url) })))));
  });
}

// Ask AI: question, answer, follow-up box.
let agentSink = null;
window.lodica.on("agent", (p) => { if (agentSink) agentSink(p); });
function openAiAnswer(q, ctx) {
  if (!S.ai || !S.ai.connected) { toast({ text: "Ask AI isn't set up", actions: [{ label: "Settings", fn: () => openSettings("ai") }] }); return; }
  sheet({ title: "Ask AI", key: "ai", tall: true, wide: true }, (b, L) => {
    const thread = h("div", { style: "padding-top:4px" });
    const ta = h("textarea", { class: "field", rows: "1", placeholder: "Ask a follow-up", autofocus: !q });
    let last = "";
    const ask = async (text) => {
      text = (text || "").trim(); if (!text) return;
      const qEl = h("div", { class: "aiq", text });
      const out = h("div", { class: "think" }, h("span", { class: "spin" }), "Thinking…");
      thread.append(qEl, out); out.scrollIntoView({ block: "end" });
      const c = [ctx || "", last ? "Previous answer:\n" + last : ""].filter(Boolean).join("\n\n");
      const r = await inv("ai.ask", text, c);
      if (L.closed) return;
      if (!r || r.error || r.text == null) {
        out.replaceWith(h("div", { class: "think", style: "color:var(--coral)" }, (r && r.error) || "Request failed",
          btn("Retry", () => { qEl.remove(); retry.remove(); ask(text); }, "muted")));
        const retry = thread.lastChild; return;
      }
      last = r.text;
      out.replaceWith(h("div", { class: "prose", style: "padding-bottom:8px" }, r.text,
        h("div", { style: "margin-top:6px" }, ib("copy", "Copy", () => { navigator.clipboard.writeText(r.text).catch(() => {}); toast("Copied"); }))));
    };
    ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); const v = ta.value; ta.value = ""; ask(v); } });
    // Agent: the AI drives the browser for this goal. It asks before risky clicks and can be stopped.
    const act = async () => {
      const goal = ta.value.trim(); if (!goal) { toast("Type what the AI should do"); return; }
      ta.value = "";
      const log = h("div", { class: "think" }, h("span", { class: "spin" }), "Working…");
      const stopBtn = btn("Stop", () => inv("ai.agent.stop"), "muted");
      thread.append(h("div", { class: "aiq", text: goal }), log, stopBtn);
      const steps = [];
      agentSink = (p) => { if (p && p.step) { steps.push(p.step); log.lastChild.textContent = p.step + "…"; } };
      const r = await inv("ai.agent.start", goal);
      agentSink = null;
      stopBtn.remove();
      if (L.closed) return;
      const failed = !r || r.error;
      log.replaceWith(h("div", { class: failed ? "think" : "prose", style: "padding-bottom:8px" + (failed ? ";color:var(--coral)" : "") },
        failed ? (r && r.error) || "Agent failed" : r.text,
        steps.length ? h("div", { style: "margin-top:6px;color:var(--muted);font-size:12px", text: steps.join(" · ") }) : ""));
    };
    L.sheet.append(h("div", { class: "ai-in" }, ta, ib("up", "Send", () => { const v = ta.value; ta.value = ""; ask(v); }), ib("globe", "Let AI do it in the browser", act)));
    b.append(thread);
    if (q) ask(q);
  });
}
async function openAiMemory() {
  const facts = (await inv("ai.memory.get")) || [];
  sheet({ title: "Memory (" + facts.length + " facts)", key: "memory", wide: true }, (b, L) => {
    const ta = h("textarea", { class: "field mem", value: facts.join("\n"), placeholder: "Nothing remembered yet" });
    const save = async (text) => {
      const r = await inv("ai.memory.set", text);
      L.close(); toast(Array.isArray(r) ? "Saved " + r.length + " facts" : "Memory saved");
    };
    b.append(h("p", { style: "color:var(--muted);font-size:13px;padding:0 20px 10px", text: "One fact per line. Stored encrypted on this PC only." }), ta,
      h("div", { class: "btns", style: "padding:12px 20px 0;display:flex;gap:8px;justify-content:flex-end" },
        btn("Clear all", async () => { if (await confirmDialog({ title: "Clear all memory?", ok: "Clear", danger: true })) save(""); }, "muted danger"),
        btn("Save", () => save(ta.value))));
  });
}

// Link preview: main overlays a live view on the .pv-hole rect.
function openPreview(url) {
  let promoted = false;
  const L = openLayer({ key: "preview", onClose: () => { if (!promoted) inv("preview.close"); } }, (L) =>
    h("div", { class: "pv-frame" },
      h("div", { class: "sh-head" }, h("h2", { text: "Preview · " + hostOf(url) }),
        btn("Open in tab", () => { promoted = true; inv("preview.promote"); L.close(); }, "muted"),
        ib("close", "Close preview", () => L.close())),
      h("div", { class: "pv-hole" })));
  const hole = $(".pv-hole", L.el);
  let opened = false;
  function place() {
    if (L.closed) return;
    const r = hole.getBoundingClientRect();
    const rect = { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };
    if (!opened) { opened = true; inv("preview.open", url, rect); }
  }
  setTimeout(place, 200); // after the window has switched to overlay layout and the fade-in settled
}

// How to forward login mails from your own email to a Lodica address (Inbox > Addresses).
function openForwardGuide() {
  const steps = [
      ["1. Add your own email above", "Type the email address you use for logins and press Add. Lodica shows a forwarding address that starts with login-."],
      ["2. Gmail", "Settings > See all settings > Forwarding and POP/IMAP > Add a forwarding address. Paste the Lodica address. Gmail sends a confirmation mail to it: open it here in the inbox and use the link or code. Then choose Forward a copy of incoming mail, or better make a filter (Filters and blocked addresses) for the sites you log in to and forward only those."],
      ["3. Outlook", "Settings > Mail > Forwarding. Turn on forwarding and enter the Lodica address. Rules (Settings > Mail > Rules) can forward only mails with words like code or verification."],
      ["4. iCloud, Yahoo, others", "Look for Forwarding, Auto-forward or Rules in the mail settings and forward to the Lodica address. If your provider asks to confirm, the confirmation arrives in this inbox."],
      ["5. Use it", "When a site mails you a login code, it arrives here and is filled into the open tab by itself. Forward only login mails, because every forwarded mail passes through your Lodica server."],
  ];
  return sheet({ title: "Mail forwarding", key: "fwdguide", tall: true }, (b) => {
    for (const [t, body] of steps) b.append(h("div", { class: "t1", style: "padding:10px 12px 0", text: t }), h("div", { class: "t2", style: "padding:2px 12px 6px", text: body }));
  });
}
