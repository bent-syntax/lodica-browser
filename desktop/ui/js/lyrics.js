"use strict";
// Click-through HUD over the page: the current Spotify lyric line, centred at the top, never a scrolling list.
const LYRICS = { card: document.getElementById("lyrics"), track: document.getElementById("lyrics-track"), line: document.getElementById("lyrics-line"), prefs: null };

function applyLyricsTheme() {
  const p = LYRICS.prefs || {};
  const theme = p.theme || "system";
  document.documentElement.dataset.theme = theme;
  applyCustom(document.documentElement, theme, p.customTheme, p.sysAccent);
}

function renderLyrics(d) {
  if (!d || !d.on || !d.playing || !d.track) { LYRICS.card.hidden = true; return; }
  const index = Math.max(0, Number(d.index) || 0);
  const current = d.lines && d.lines[index];
  const text = current && current.text ? String(current.text) : d.error || "Lyrics unavailable for this song";
  LYRICS.track.textContent = d.track.artist ? d.track.title + " — " + d.track.artist : d.track.title;
  LYRICS.line.textContent = text;
  LYRICS.card.hidden = false;
}

lodica.on("prefs", (d) => { LYRICS.prefs = d || null; applyLyricsTheme(); });
lodica.on("music", renderLyrics);
applyLyricsTheme();
