"use strict";
// First-run tour: the real toolbar stays live. Each step dims the window except the control it explains, which keeps working; the tour
// moves on only after you used it. Shown once for a brand-new profile (main/prefs.js decides), replayed from Settings > About > "Take the tour".
// Steps: { sel: CSS selector of the control (null = no control), title, body, done: text shown after the action, when: () => bool (skip the step if false) }.
const TOUR_STEPS = [
  { sel: "#bar .pill", title: "Search or type an address", body: "This is the address bar. Click it to try.", done: "That is it. Type a search or a web address and press Enter." },
  { sel: "#bar button[title=\"Tabs\"]", title: "Tabs", body: "This button shows how many tabs are open. Click it to see them all.", done: "Here are your tabs." },
  { sel: "#bar button[title^=\"Back\"]", title: "Back", body: "Go back to the page before. Click it to try (it only works once you have visited a page).", done: "Back works. Alt + Left does the same.", when: () => !!document.querySelector("#bar button[title^=\"Back\"]:not([disabled])"), whenNot: "Visit a page or two first and Back becomes available." },
  { sel: "#bar button[title^=\"Reload\"], #bar button[title=\"Stop\"]", title: "Reload", body: "Load the page again. Click it to try.", done: "Reloading. F5 does the same." },
  { sel: "#bar .shd", title: "Built-in protection", body: "Ads and trackers are blocked everywhere. This shield turns that off for the site you are on. Click it to try.", done: "The shield changed. Click it again later to switch back.", when: () => !!document.querySelector("#bar .shd:not([disabled])"), whenNot: "Open any website first and the shield becomes available." },
  { sel: "#bar .pib[title=\"Reader\"]", title: "Reader view", body: "Strips a page down to its text. Click it to try on an article.", done: "That is the reader view.", when: () => !!document.querySelector("#bar .pib[title=\"Reader\"]:not([disabled])"), whenNot: "Open an article first and the reader view becomes available." },
  { sel: "#bar button[title*=\"ownload\"]", title: "Downloads", body: "Your downloads live here. Click it to see them.", done: "That is your download list.", when: () => !!document.querySelector("#bar button[title*=\"ownload\"]") },
  { sel: "#bar .ib.tile", title: "Ask AI", body: "Link an AI in Settings and ask about the page you are on. Click to open the AI panel.", done: "The AI panel opens here.", when: () => !!document.querySelector("#bar .ib.tile") },
  { sel: "#bar button[title=\"Menu\"]", title: "Menu", body: "Settings, history, find in page, zoom and more are in this menu. Click it to open.", done: "That is the menu. Settings has themes, search words and dark mode." },
  { sel: null, title: "That is the tour", body: "You can take it again any time from Settings > About > Take the tour." },
];
let TOUR = null;
function openTour() {
  if (TOUR) return;
  let i = -1, acted = false, cleanup = () => {};
  const finish = () => { cleanup(); if (!S.prefs.tourDone) { S.prefs.tourDone = true; inv("prefs.set", "tourDone", true); } if (TOUR) TOUR.close(); };
  // Put the toolbar back the way the next step expects it: leave the address field, close the menu, tabs and other panels (not the tour).
  const reset = () => {
    try { if (typeof exitEdit === "function" && S.mode === "edit") exitEdit(); } catch (e) { /* closing */ }
    for (const L of STACK.slice()) if (L !== TOUR) L.close();
  };
  TOUR = openLayer({ key: "tour", cls: "settings-tab tour-layer", dim: false, modal: false, onEsc: finish, onClose: () => { cleanup(); TOUR = null; window.removeEventListener("resize", place); } }, (L) => {
    const spot = h("div", { class: "tour-spot" });
    const card = h("div", { class: "tour-card" });
    L.el.append(spot);
    const target = () => { const s = TOUR_STEPS[i]; return s && s.sel ? document.querySelector(s.sel) : null; };
    place = () => {
      const s = TOUR_STEPS[i], t = target();
      const W = window.innerWidth, H = window.innerHeight, cw = Math.min(340, W - 24);
      card.style.width = cw + "px";
      if (!t) { spot.style.display = "none"; card.style.left = Math.round((W - cw) / 2) + "px"; card.style.top = Math.round(H / 2 - card.offsetHeight / 2) + "px"; return; }
      const r = t.getBoundingClientRect(), pad = 5;
      spot.style.display = "block";
      spot.style.left = r.left - pad + "px"; spot.style.top = r.top - pad + "px"; spot.style.width = r.width + pad * 2 + "px"; spot.style.height = r.height + pad * 2 + "px";
      const below = r.top + r.height / 2 < H / 2;
      card.style.left = Math.max(12, Math.min(W - cw - 12, Math.round(r.left + r.width / 2 - cw / 2))) + "px";
      card.style.top = below ? Math.round(r.bottom + 18) + "px" : Math.max(12, Math.round(r.top - 18 - card.offsetHeight)) + "px";
    };
    const go = (to) => {
      cleanup(); reset(); acted = false;
      let n = to;
      while (TOUR_STEPS[n] && TOUR_STEPS[n].when && !TOUR_STEPS[n].when() && !TOUR_STEPS[n].whenNot) n += to > i ? 1 : -1; // steps with nothing to show (no AI) are skipped
      if (n < 0) n = 0;
      i = n; draw();
    };
    const draw = () => {
      const s = TOUR_STEPS[i], last = i === TOUR_STEPS.length - 1, t = target();
      const blocked = !!(s.when && !s.when());
      clear(card);
      add(card, [
        h("h3", { text: acted ? "Nice, that worked" : s.title }),
        h("p", { text: acted ? (s.done || "") : blocked ? s.whenNot : s.body }),
        h("div", { class: "tour-dots" }, TOUR_STEPS.map((_, n) => h("span", { class: "tour-dot" + (n === i ? " on" : "") }))),
        h("div", { class: "btns" },
          i > 0 ? btn("Back", () => go(i - 1), "muted") : btn("Skip tour", finish, "muted"),
          s.sel && !acted && !blocked ? btn("Skip step", () => go(i + 1), "muted") : null,
          // Steps with a control only offer Next once you used it (or when there is nothing to try).
          (!s.sel || acted || blocked) ? btn(last ? "Done" : "Next", () => { if (last) finish(); else go(i + 1); }, "fill") : null),
      ]);
      // The control keeps working; using it is what completes the step.
      cleanup();
      if (t && !acted && !blocked) {
        // Using the control completes the step: show a short "nice", then move on by itself (Next stays for anyone who wants to stay).
        const on = () => {
          acted = true;
          const at = i;
          setTimeout(() => { if (TOUR && i === at && acted) draw(); }, 250);
          setTimeout(() => { if (TOUR && i === at && acted && i < TOUR_STEPS.length - 1) go(i + 1); }, 1700);
        };
        t.addEventListener("click", on, { once: true, capture: true });
        cleanup = () => t.removeEventListener("click", on, true);
      } else cleanup = () => {};
      place();
      requestAnimationFrame(place);
    };
    L.el.append(card);
    window.addEventListener("resize", place);
    setTimeout(() => go(0), 0);
    return null;
  });
}
let place = () => {};
