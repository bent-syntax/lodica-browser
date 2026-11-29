"use strict";

// Makes pages built for desktop usable on a phone. Runs in the top frame of normal (mobile user agent) tabs only; a tab switched to
// the desktop site keeps its layout. Settings > "Fit desktop sites to the phone" switches the reflow off (the viewport fix stays).
//  1. Viewport: pages without a viewport tag, or with a fixed desktop width, get a device-width viewport and can be zoomed.
//  2. Reflow: if the page is still wider than the screen once loaded, wide images, tables and fixed-width boxes are clamped to the
//     screen, big floated columns stack, and buttons and menu links get a finger-sized target.
// The reflow is a heuristic: it only changes elements that stick out past the screen edge, and it stops after a few seconds.
(() => {
  if (window !== window.top) return;
  if (!/Android.*Mobile|Mobile.*Android/i.test(navigator.userAgent)) return;

  let fit = true;
  const STYLE = "lodica-mobilefit";
  const CSS =
    "img,video,iframe,embed,object{max-width:100%!important}img,video{height:auto}" +
    "pre,code{white-space:pre-wrap!important;word-break:break-word}body{overflow-wrap:anywhere}" +
    "button,input[type=button],input[type=submit],input[type=reset],select,[role=button]{min-height:40px;min-width:40px}" +
    "nav a,[role=navigation] a,header a{padding-top:8px;padding-bottom:8px}";

  const head = () => document.head || document.documentElement;

  function viewport() {
    const m = document.querySelector('meta[name="viewport" i]');
    if (!m) {
      if (!head()) return;
      const v = document.createElement("meta");
      v.name = "viewport";
      v.content = "width=device-width, initial-scale=1";
      head().appendChild(v);
      const s = document.createElement("style");
      s.textContent = "img,video{max-width:100%;height:auto}pre{white-space:pre-wrap;overflow-x:auto}";
      head().appendChild(s);
      return;
    }
    if (!fit) return;
    const c = m.getAttribute("content") || "";
    const w = /width\s*=\s*(\d+)/i.exec(c);
    if (w && +w[1] > 500) m.setAttribute("content", "width=device-width, initial-scale=1"); // a fixed desktop width
    else if (/user-scalable\s*=\s*(no|0)|maximum-scale\s*=/i.test(c)) {
      m.setAttribute("content", c.replace(/,?\s*(user-scalable\s*=\s*[^,;]+|maximum-scale\s*=\s*[^,;]+)/gi, "").replace(/^\s*,/, "") || "width=device-width, initial-scale=1"); // pinch zoom stays possible
    }
  }

  const root = () => document.documentElement;
  const tooWide = () => root().scrollWidth - innerWidth > 4;

  function style() {
    if (document.getElementById(STYLE) || !head()) return;
    const s = document.createElement("style");
    s.id = STYLE;
    s.textContent = CSS;
    head().appendChild(s);
  }

  function reflow() {
    if (!fit || !document.body || !tooWide()) return;
    style();
    if (!tooWide()) return;
    const vw = root().clientWidth || innerWidth;
    let seen = 0;
    for (const el of document.body.querySelectorAll("*")) {
      if (++seen > 4000) break;
      const r = el.getBoundingClientRect();
      if (r.width <= vw + 2 && r.right <= vw + 2) continue;
      const cs = getComputedStyle(el);
      if (cs.position === "fixed" || cs.display === "none" || cs.display === "inline") continue;
      if (el.tagName === "TABLE") {
        el.style.setProperty("display", "block", "important");
        el.style.setProperty("overflow-x", "auto", "important");
        el.style.setProperty("max-width", "100%", "important");
        continue;
      }
      if (cs.float !== "none" && r.width > vw * 0.4) el.style.setProperty("float", "none", "important");
      if (cs.position === "absolute") continue; // positioned boxes keep their place; the final clip below covers any that stick out
      el.style.setProperty("max-width", "100%", "important");
      el.style.setProperty("box-sizing", "border-box", "important");
      if (parseFloat(cs.width) > vw) el.style.setProperty("width", "auto", "important");
      if (parseFloat(cs.minWidth) > vw) el.style.setProperty("min-width", "0", "important");
    }
    // Whatever still sticks out is clipped instead of making the whole page scroll sideways.
    if (tooWide()) { root().style.setProperty("overflow-x", "hidden", "important"); document.body.style.setProperty("overflow-x", "hidden", "important"); }
  }

  let timer = 0;
  const later = (ms) => { clearTimeout(timer); timer = setTimeout(reflow, ms); };

  function start() {
    viewport();
    if (!fit) return;
    const go = () => { reflow(); for (const t of [600, 1800, 4500]) setTimeout(reflow, t); };
    if (document.readyState === "complete") go(); else addEventListener("load", go, { once: true });
    // Pages that build their layout late: look again after changes, for a few seconds.
    const until = Date.now() + 8000;
    new MutationObserver(() => { if (Date.now() < until) later(700); }).observe(root(), { childList: true, subtree: true });
    addEventListener("resize", () => later(300));
  }

  const go = () => (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", start, { once: true }) : start());
  if (typeof browser !== "undefined" && browser.storage) {
    browser.storage.local.get("page").then((r) => { fit = !(r.page && r.page.mobileFit === false); go(); }, go);
  } else go();
})();
