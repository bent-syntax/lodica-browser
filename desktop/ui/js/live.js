"use strict";
// Share page live: a docked panel next to your own page. When someone shares a page with you it shows their page (a picture, never
// clickable); when you share, it shows what the person watching is looking at. Closes by itself when the sharer leaves the site.
const LIVE = { L: null, role: "", img: null, title: null, note: null, url: "" };

function closeLive(keepSession) {
  const L = LIVE.L; LIVE.L = null;
  if (L) { L.keep = !!keepSession; L.close(); }
}

function openLivePanel() {
  if (LIVE.L) return LIVE.L;
  closeSidePanels("live");
  inv("ui.dock", -1);
  document.body.classList.add("live-half");
  LIVE.L = openLayer({
    key: "live", cls: "spage-layer settings-tab nb-dock live-dock", dim: false,
    onClose: () => { inv("ui.dock", 0); document.body.classList.remove("live-half"); const was = LIVE.L; LIVE.L = null; if (!(was && was.keep)) inv("live.stop"); },
  }, (L) => {
    LIVE.img = h("img", { class: "live-img", alt: "" });
    LIVE.title = h("div", { class: "t1", text: "" });
    LIVE.note = h("div", { class: "empty", style: "padding:6px 12px", text: "" });
    const open = h("button", { class: "chip", text: "Open on my device", act: () => { if (LIVE.url) inv("live.open", LIVE.url); } });
    const stop = h("button", { class: "chip", text: "Stop", act: () => { closeLive(false); toast("Live sharing stopped"); } });
    return h("div", { class: "spage" }, h("div", { class: "sp-main", style: "display:flex;flex-direction:column;height:100%" },
      h("div", { class: "sp-head" }, h("h2", { text: "Live page" }), ib("close", "Stop", () => closeLive(false))),
      LIVE.title, LIVE.note, h("div", { class: "live-stage" }, LIVE.img),
      h("div", { style: "display:flex;gap:8px;padding:8px 12px;margin-top:auto" }, open, stop)));
  });
  return LIVE.L;
}

function liveUpdate(d) {
  if (!d) return;
  if (d.ended) { if (LIVE.L) { closeLive(true); toast("Live sharing ended"); } return; }
  LIVE.role = d.role; LIVE.url = d.url || LIVE.url;
  // The sharer left the site: the viewer's window goes away, and comes back when they return.
  if (d.role === "viewer" && d.away) { if (LIVE.L) closeLive(true); return; }
  openLivePanel();
  if (!LIVE.L || !LIVE.img) return;
  const viewer = d.role === "viewer";
  LIVE.title.textContent = viewer ? (d.otherName ? d.otherName + " is sharing: " : "") + (d.title || d.host || "") : "Sharing " + (d.title || d.host || "this page");
  LIVE.img.classList.toggle("phone", d.otherPlat === "phone");
  if (d.other) { LIVE.img.src = "data:image/jpeg;base64," + d.other; LIVE.img.style.display = "block"; LIVE.note.textContent = viewer ? "" : (d.otherName || "The viewer") + " is looking at this:"; }
  else { LIVE.img.style.display = viewer ? "block" : "none"; LIVE.note.textContent = viewer ? "Waiting for the page…" : d.away ? "You left the shared site, so the viewer sees nothing." : "Waiting for someone to join. They get a notice to watch."; }
}

async function startLive() {
  const r = await inv("live.start");
  if (!r || !r.ok) { toast((r && r.error) || "Could not share this page"); return; }
  if (r.link) navigator.clipboard.writeText(r.link).catch(() => {});
  toast("Sharing live. Link copied: anyone can open it in any browser. Stop it from the panel.");
}

/** Share this page: ask how. A live share shows the page to another person while you stay on the site; or just copy the link. */
function sharePage() {
  const t = S.tab || {};
  return sheet({ title: "Share this page", key: "sharepage" }, (b, L) => {
    if (S.relayAvail) b.append(h("div", { class: "row click", act: () => { L.close(); startLive(); } }, ico("share"),
      h("div", { class: "main" }, h("div", { class: "t1", text: "Live share" }), h("div", { class: "t2", text: "The other person sees this page now, in a window, while you stay on this site. They cannot click it." }))));
    b.append(h("div", { class: "row click", act: () => { navigator.clipboard.writeText(t.url || "").catch(() => {}); L.close(); toast("Link copied"); } }, ico("copy"),
      h("div", { class: "main" }, h("div", { class: "t1", text: "Copy link" }), h("div", { class: "t2", text: "Just the address of this page" }))));
  });
}
