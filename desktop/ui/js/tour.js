"use strict";
// First-run tutorial: a few short screens covering the basics. Shown once automatically for a brand-new profile
// (main decides that, see main/prefs.js); replayed any time from Settings > About > "Take the tour".
const TOUR_STEPS = [
  { icon: "search", title: "Search or type an address", body: "Click the bar at the top, type a search or a web address, and press Enter." },
  { icon: "tabs", title: "Tabs", body: "Open as many tabs as you like. The count button opens the tab switcher." },
  { icon: "shield", title: "Built-in protection", body: "Ads and trackers are blocked everywhere. The shield in the address bar turns that off just for the site you're on." },
  { icon: "ai", title: "Ask AI", body: "Link an AI in Settings to ask about the page you're on, right from the toolbar." },
  { icon: "settings", title: "Make it yours", body: "Themes, search, dark mode and more live in Settings. You can take this tour again from there any time." },
];
let TOUR = null;
function openTour() {
  if (TOUR) return;
  let i = 0;
  const finish = () => { if (!S.prefs.tourDone) { S.prefs.tourDone = true; inv("prefs.set", "tourDone", true); } if (TOUR) TOUR.close(); };
  TOUR = openLayer({ key: "tour", cls: "screenL", dim: false, modal: true, onEsc: finish, onClose: () => { TOUR = null; } }, (L) => {
    const body = h("div", { class: "screen" });
    const render = () => {
      const s = TOUR_STEPS[i], last = i === TOUR_STEPS.length - 1;
      clear(body);
      add(body, [
        ico(s.icon, "big"), h("h2", { text: s.title }), h("p", { text: s.body }),
        h("div", { class: "tour-dots" }, TOUR_STEPS.map((_, n) => h("span", { class: "tour-dot" + (n === i ? " on" : "") }))),
        h("div", { class: "btns" },
          i > 0 ? btn("Back", () => { i--; render(); }, "muted") : btn("Skip", finish, "muted"),
          btn(last ? "Done" : "Next", () => { if (last) finish(); else { i++; render(); } }, "fill")),
      ]);
    };
    render();
    return body;
  });
}
