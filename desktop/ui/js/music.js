"use strict";
// Spotify controls. Live lyrics render in the click-through lyrics view, so this sheet only owns the controls.
const MUSIC = { state: null };

function renderMusic(d) {
  const prev = MUSIC.state;
  MUSIC.state = d || null;
  const was = !!(prev && prev.on), on = !!(MUSIC.state && MUSIC.state.on);
  if (was !== on && typeof refreshSettings === "function") refreshSettings();
}

function openMusic() {
  return sheet({ title: "Spotify", key: "music" }, (b) => {
    const input = h("input", { class: "sp-find", type: "text", placeholder: "Spotify link or song / artist", "aria-label": "Spotify search" });
    const doPlay = async () => {
      const r = await inv("music.play", input.value);
      toast(r && r.ok ? "Opening Spotify" : (r && r.error) || "Could not open Spotify");
    };
    const play = btn("Play in browser", doPlay);
    // h() stores handlers in a WeakMap, so call the extracted function instead of `play.act`.
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); doPlay(); } });
    const side = h("button", { class: "set-row click", act: async () => {
      const open = await inv("spotify.panel");
      toast(open ? "Spotify opened on the side" : "Spotify closed. Music keeps playing");
    } }, h("div", { class: "main" },
      h("div", { class: "t1", text: "Spotify in a side window" }),
      h("div", { class: "t2", text: "The real Spotify web player next to your page, like the server chat. Closing it keeps the music playing." })));
    const on = !!(MUSIC.state && MUSIC.state.on);
    const sw = h("span", { class: "sw-t" + (on ? " on" : ""), role: "switch", "aria-checked": on ? "true" : "false" });
    const toggle = h("button", { class: "set-row click", act: async () => {
      const r = await inv("music.toggle");
      const next = r && typeof r === "object" ? !!r.on : !!(MUSIC.state && MUSIC.state.on);
      sw.classList.toggle("on", next);
      sw.setAttribute("aria-checked", next ? "true" : "false");
    } },
      h("div", { class: "main" },
        h("div", { class: "t1", text: "Lyrics on every tab" }),
        h("div", { class: "t2", text: "One lyric line follows the song at the top of every tab." })), sw);
    const s = MUSIC.state && MUSIC.state.track;
    b.append(side, h("div", { class: "row" }, input, play), toggle,
      h("div", { class: "t2", text: s ? "Now playing: " + s.title + (s.artist ? " — " + s.artist : "") : "No Spotify tab playing yet" }),
      h("div", { class: "t2", text: "Open a track, playlist or search in the browser. Lyrics are fetched locally from LRCLIB." }));
    setTimeout(() => { input.focus(); input.select(); }, 30);
  });
}
