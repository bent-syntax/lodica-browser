"use strict";
// "Install into Lodica" on the Chrome Web Store and Firefox add-on pages. Its own preload (registered per session in main.js) because
// preload/content.js is generated from the Android helper on every build and would lose anything added there.
const { ipcRenderer } = require("electron");
// Chrome Web Store and Firefox add-on pages: the page's "Add to Chrome" / "Add to Firefox" button becomes "Install into Lodica" and installs here.
// The store pages are written in the visitor's language and rebuild themselves often, so the button is found by its wording, in any of a few
// languages, and re-checked whenever the page changes.
{
  const chromeStore = /^(chromewebstore\.google\.com|chrome\.google\.com)$/.test(location.hostname);
  const amo = location.hostname === "addons.mozilla.org";
  if (chromeStore || amo) {
    const extId = () => location.pathname.split("/").reverse().find((p) => /^[a-p]{32}$/.test(p)) || "";
    const slug = () => { const m = /\/addon\/([^/]+)/.exec(location.pathname); return m ? m[1] : ""; };
    const WORDS = chromeStore
      ? /^(add|toev|ajout|zu chrome|hinzuf|añad|agreg|aggiung|adicion|dodaj|lisää|lägg|tilføj|добав)/i
      : /^(add|download|toev|ajout|hinzuf|añad|agreg|aggiung|adicion|dodaj|lisää|lägg|tilføj|добав|install|télécharg|herunterlad|descarg|scaric|pobierz)/i;
    const TARGET = chromeStore ? /chrome/i : /firefox/i;
    const REMOVE = /^(remove|verwijder|supprim|entfern|elimin|rimuov|usuń|poista|ta bort|fjern|удал)/i;
    const patchStore = () => {
      if (chromeStore ? !extId() : !slug()) return;
      for (const el of document.querySelectorAll("button, a, [role=button], div[jsaction], span")) {
        if (el.hasAttribute("data-lodica-install")) continue;
        const t = (el.textContent || "").trim();
        if (t.length > 40 || !TARGET.test(t) || !WORDS.test(t) || REMOVE.test(t)) continue;
        // The wording sits in the innermost element; the clickable one is its button (or itself).
        if ([...el.children].some((c) => (c.textContent || "").trim() === t && c.tagName !== "SVG")) continue;
        const b = el.closest("button, a, [role=button]") || el;
        if (b.hasAttribute("data-lodica-install")) continue;
        b.setAttribute("data-lodica-install", "1");
        el.setAttribute("data-lodica-install", "1");
        el.textContent = "Install into Lodica";
        b.removeAttribute("disabled"); b.removeAttribute("aria-disabled");
        b.style.cssText += ";opacity:1!important;pointer-events:auto!important;cursor:pointer!important;background:#F59E0B!important;color:#1A1300!important;border-color:#F59E0B!important";
        b.addEventListener("click", async (e) => {
          e.preventDefault(); e.stopImmediatePropagation();
          el.textContent = "Installing…";
          const r = await ipcRenderer.invoke("storeInstall", chromeStore ? extId() : { amo: slug() }).catch(() => null);
          el.textContent = r && r.ok ? "Installed in Lodica" : (r && r.error) || "Could not install";
        }, true);
      }
    };
    window.addEventListener("DOMContentLoaded", () => { patchStore(); new MutationObserver(patchStore).observe(document.documentElement, { childList: true, subtree: true }); });
  }
}
