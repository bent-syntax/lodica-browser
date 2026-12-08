"use strict";
// The zoo: small animals walk along the bottom of every page. Tapping one pets it for coins, and the animals also earn coins by themselves,
// even while Lodica is closed (up to a day). Coins buy more animals. Everything stays on this PC. The page only gets a short list to draw.
const store = require("./store");
const prefs = require("./prefs");

const KINDS = {
  turtle: { emoji: "🐢", name: "Turtle", cost: 10, rate: 0.1 },
  rabbit: { emoji: "🐇", name: "Rabbit", cost: 60, rate: 0.5 },
  fox: { emoji: "🦊", name: "Fox", cost: 300, rate: 2 },
  cat: { emoji: "🐈", name: "Cat", cost: 1500, rate: 8 },
  panda: { emoji: "🐼", name: "Panda", cost: 8000, rate: 30 },
  dragon: { emoji: "🐉", name: "Dragon", cost: 40000, rate: 120 },
};
const GROW = 1.15, OFFLINE_MAX = 24 * 3600;

let st = null;
const load = () => {
  if (st) return st;
  const o = store.load("pets", null);
  st = { coins: Number(o && o.coins) || 0, animals: Object.assign({ turtle: 1 }, o && o.animals), last: Number(o && o.last) || Date.now(), taps: Number(o && o.taps) || 0 };
  return st;
};
const rate = (s = load()) => Object.entries(s.animals).reduce((a, [k, n]) => a + (KINDS[k] ? KINDS[k].rate * (Number(n) || 0) : 0), 0);
const price = (k, s = load()) => Math.ceil(KINDS[k].cost * Math.pow(GROW, Number(s.animals[k]) || 0));

/** Adds what the animals earned since the last time (also covers the time the app was closed). */
function tick() {
  const s = load(), now = Date.now();
  s.coins += rate(s) * Math.min(OFFLINE_MAX, Math.max(0, (now - s.last) / 1000));
  s.last = now;
  store.save("pets", () => st);
}

function state() {
  tick();
  const s = load();
  return {
    on: prefs.p.pets !== false, coins: Math.floor(s.coins), rate: Math.round(rate(s) * 10) / 10, taps: s.taps,
    animals: Object.entries(s.animals).filter(([k, n]) => KINDS[k] && n > 0).map(([kind, n]) => ({ kind, n, emoji: KINDS[kind].emoji })),
    shop: Object.entries(KINDS).map(([kind, k]) => ({ kind, emoji: k.emoji, name: k.name, rate: k.rate, price: price(kind), have: s.animals[kind] || 0 })),
  };
}

function buy(kind) {
  const s = load();
  if (!KINDS[kind]) return { ok: false };
  tick();
  const p = price(kind, s);
  if (s.coins < p) return { ok: false, error: "Not enough coins" };
  s.coins -= p; s.animals[kind] = (Number(s.animals[kind]) || 0) + 1;
  store.save("pets", () => st);
  return Object.assign({ ok: true }, state());
}

/** Petting an animal: a few coins, more once the zoo is big. */
function tap() {
  tick();
  const s = load(), gain = Math.max(1, Math.round(rate(s) * 3));
  s.coins += gain; s.taps++;
  store.save("pets", () => st);
  return { gain, coins: Math.floor(s.coins) };
}

function init() {
  const { ipcMain } = require("electron");
  ipcMain.handle("pets:state", () => { const o = state(); return o.on ? { on: true, animals: o.animals.slice(0, 12), coins: o.coins } : { on: false }; });
  ipcMain.handle("pets:tap", () => tap());
}

module.exports = { init, state, buy, tap, KINDS, _reset: () => { st = null; } };
