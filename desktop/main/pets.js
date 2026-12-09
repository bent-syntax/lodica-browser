"use strict";
// The zoo: small animals walk along the bottom of every page. Tapping one pets it for coins, and the animals also earn coins by themselves,
// even while Lodica is closed (up to a day). Coins buy more animals and upgrade the kinds you own; there are 60 kinds, each tier costs and
// earns more than the one before, and upgrades have no top level, so it keeps going. Everything stays on this PC.
const store = require("./store");
const prefs = require("./prefs");

// Weakest first. The ids of the first kinds are kept from the first version of the zoo.
const LIST = [
  ["ant", "🐜", "Ant"], ["ladybug", "🐞", "Ladybug"], ["snail", "🐌", "Snail"], ["bee", "🐝", "Bee"], ["butterfly", "🦋", "Butterfly"],
  ["turtle", "🐢", "Turtle"], ["frog", "🐸", "Frog"], ["mouse", "🐁", "Mouse"], ["hamster", "🐹", "Hamster"], ["rabbit", "🐇", "Rabbit"],
  ["chipmunk", "🐿️", "Chipmunk"], ["hedgehog", "🦔", "Hedgehog"], ["chick", "🐥", "Chick"], ["duck", "🦆", "Duck"], ["owl", "🦉", "Owl"],
  ["fox", "🦊", "Fox"], ["cat", "🐈", "Cat"], ["dog", "🐕", "Dog"], ["sheep", "🐑", "Sheep"], ["goat", "🐐", "Goat"],
  ["pig", "🐖", "Pig"], ["deer", "🦌", "Deer"], ["horse", "🐎", "Horse"], ["cow", "🐄", "Cow"], ["kangaroo", "🦘", "Kangaroo"],
  ["otter", "🦦", "Otter"], ["sloth", "🦥", "Sloth"], ["penguin", "🐧", "Penguin"], ["flamingo", "🦩", "Flamingo"], ["parrot", "🦜", "Parrot"],
  ["peacock", "🦚", "Peacock"], ["swan", "🦢", "Swan"], ["eagle", "🦅", "Eagle"], ["wolf", "🐺", "Wolf"], ["raccoon", "🦝", "Raccoon"],
  ["badger", "🦡", "Badger"], ["leopard", "🐆", "Leopard"], ["tiger", "🐅", "Tiger"], ["lion", "🦁", "Lion"], ["bear", "🐻", "Bear"],
  ["panda", "🐼", "Panda"], ["koala", "🐨", "Koala"], ["giraffe", "🦒", "Giraffe"], ["camel", "🐪", "Camel"], ["zebra", "🦓", "Zebra"],
  ["bison", "🦬", "Bison"], ["rhino", "🦏", "Rhino"], ["hippo", "🦛", "Hippo"], ["elephant", "🐘", "Elephant"], ["mammoth", "🦣", "Mammoth"],
  ["crocodile", "🐊", "Crocodile"], ["shark", "🦈", "Shark"], ["dolphin", "🐬", "Dolphin"], ["whale", "🐋", "Whale"], ["squid", "🦑", "Squid"],
  ["octopus", "🐙", "Octopus"], ["trex", "🦖", "T. rex"], ["sauropod", "🦕", "Sauropod"], ["unicorn", "🦄", "Unicorn"], ["dragon", "🐉", "Dragon"],
];
// Tier i costs 10 * 4.6^i and earns 0.1 * 3.7^i coins a second: the higher tiers are a little worse per coin, so you keep climbing.
const KINDS = {};
LIST.forEach(([id, emoji, name], i) => { KINDS[id] = { id, emoji, name, tier: i, cost: Math.round(10 * Math.pow(4.6, i)), rate: 0.1 * Math.pow(3.7, i) }; });
const ORDER = LIST.map((k) => k[0]);
const GROW = 1.15, OFFLINE_MAX = 24 * 3600;

let st = null;
const load = () => {
  if (st) return st;
  const o = store.load("pets", null);
  st = { coins: Number(o && o.coins) || 0, animals: Object.assign({ ant: 1 }, o && o.animals), levels: Object.assign({}, o && o.levels), last: Number(o && o.last) || Date.now(), taps: Number(o && o.taps) || 0 };
  return st;
};
const mult = (k, s) => Math.pow(2, Number(s.levels[k]) || 0);
const rate = (s = load()) => Object.entries(s.animals).reduce((a, [k, n]) => a + (KINDS[k] ? KINDS[k].rate * mult(k, s) * (Number(n) || 0) : 0), 0);
const price = (k, s = load()) => Math.ceil(KINDS[k].cost * Math.pow(GROW, Number(s.animals[k]) || 0));
const upPrice = (k, s = load()) => Math.ceil(KINDS[k].cost * 20 * Math.pow(5, Number(s.levels[k]) || 0));

/** Adds what the animals earned since the last time (also covers the time the app was closed). */
function tick() {
  const s = load(), now = Date.now();
  s.coins += rate(s) * Math.min(OFFLINE_MAX, Math.max(0, (now - s.last) / 1000));
  s.last = now;
  store.save("pets", () => st);
}

/** Kinds shown in the shop: every one you own, the next one to unlock, and nothing further (the rest stay a surprise). */
function visible(s) {
  const out = [];
  let open = true;
  for (const id of ORDER) {
    const have = Number(s.animals[id]) || 0;
    if (have > 0) out.push(id);
    else if (open) { out.push(id); open = false; }
  }
  return out;
}

function state() {
  tick();
  const s = load();
  return {
    on: prefs.p.pets === true, coins: s.coins, rate: rate(s), taps: s.taps, kinds: ORDER.length,
    animals: ORDER.filter((k) => s.animals[k] > 0).map((kind) => ({ kind, n: s.animals[kind], emoji: KINDS[kind].emoji, tier: KINDS[kind].tier })),
    shop: visible(s).map((id) => ({ kind: id, emoji: KINDS[id].emoji, name: KINDS[id].name, rate: KINDS[id].rate * mult(id, s), price: price(id, s),
      have: s.animals[id] || 0, level: s.levels[id] || 0, upPrice: upPrice(id, s) })),
  };
}

function buy(kind) {
  const s = load();
  if (!KINDS[kind]) return { ok: false };
  tick();
  if (!visible(s).includes(kind)) return { ok: false };
  const p = price(kind, s);
  if (s.coins < p) return { ok: false, error: "Not enough coins" };
  s.coins -= p; s.animals[kind] = (Number(s.animals[kind]) || 0) + 1;
  store.save("pets", () => st);
  return Object.assign({ ok: true }, state());
}

/** Upgrading doubles what every animal of that kind earns. The price goes up five times each level, with no last level. */
function upgrade(kind) {
  const s = load();
  if (!KINDS[kind] || !(s.animals[kind] > 0)) return { ok: false };
  tick();
  const p = upPrice(kind, s);
  if (s.coins < p) return { ok: false, error: "Not enough coins" };
  s.coins -= p; s.levels[kind] = (Number(s.levels[kind]) || 0) + 1;
  store.save("pets", () => st);
  return Object.assign({ ok: true }, state());
}

/** Petting an animal: a few coins, more once the zoo is big. */
function tap() {
  tick();
  const s = load(), gain = Math.max(1, Math.round(rate(s) * 3));
  s.coins += gain; s.taps++;
  store.save("pets", () => st);
  return { gain, coins: s.coins };
}

/** Tells every open page to redraw its animals (a purchase, or the zoo switched on or off), so a tab opened earlier does not need a reload. */
function changed() {
  try { for (const wc of require("electron").webContents.getAllWebContents()) if (!wc.isDestroyed()) wc.send("pets:changed"); } catch { /* no windows */ }
}

function init() {
  const { ipcMain } = require("electron");
  ipcMain.handle("pets:state", () => { const o = state(); return o.on ? { on: true, animals: o.animals, coins: o.coins } : { on: false }; });
  ipcMain.handle("pets:full", () => state());
  ipcMain.handle("pets:buy", (e, kind) => { const r = buy(String(kind)); if (r.ok) changed(); return r; });
  ipcMain.handle("pets:up", (e, kind) => { const r = upgrade(String(kind)); if (r.ok) changed(); return r; });
  ipcMain.handle("pets:tap", () => tap());
}

module.exports = { init, changed, state, buy, upgrade, tap, KINDS, _reset: () => { st = null; } };
