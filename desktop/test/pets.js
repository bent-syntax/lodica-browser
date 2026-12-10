// The zoo: coins come in by themselves (also while closed), prices grow, upgrades double the income, there are 60 kinds and no last level.
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const Module = require("module");
const userData = fs.mkdtempSync(path.join(os.tmpdir(), "pets-"));
const prev = Module._load;
Module._load = function (r, ...a) { return r === "electron" ? { app: { getPath: () => userData }, ipcMain: { handle() {} } } : prev.call(this, r, ...a); };
const pets = require("../main/pets");
Module._load = prev;
const put = (o) => { pets._reset(); fs.writeFileSync(path.join(userData, "pets.json"), JSON.stringify(Object.assign({ coins: 0, last: Date.now() }, o))); };

assert.strictEqual(Object.keys(pets.KINDS).length, 60, "sixty kinds");
let s = pets.state();
assert.strictEqual(s.coins, 0);
assert.strictEqual(s.on, false, "the zoo is off until it is switched on");
assert.strictEqual(s.animals.length, 1, "a new zoo starts with one ant");
assert.deepStrictEqual(s.shop.map((k) => k.kind), ["ant", "ladybug"], "only the owned kinds and the next one show");
assert.strictEqual(pets.buy("ant").ok, false, "cannot buy without coins");
assert.strictEqual(pets.buy("dragon").ok, false, "a kind that is not unlocked cannot be bought");
assert.strictEqual(pets.buy("nope").ok, false);

// Closed for half a day: nothing earned. A gap of 30 s while open pays 3 coins (0.1 a second).
put({ animals: { ant: 1 }, last: Date.now() - 12 * 3600 * 1000 });
assert.ok(pets.state().coins <= 6, "time the browser was closed pays only one minute at most");
put({ animals: { ant: 1 }, last: Date.now() - 30 * 1000 });
assert.ok(pets.state().coins >= 2.9 && pets.state().coins <= 3.2);

// Buying costs more each time; a new kind opens the next one.
put({ coins: 1e6, animals: { ant: 1 } });
const b1 = pets.buy("ladybug");
assert.ok(b1.ok && b1.shop.some((k) => k.kind === "snail"), "buying a kind unlocks the next");
const p1 = b1.shop.find((k) => k.kind === "ladybug").price;
assert.ok(pets.buy("ladybug").shop.find((k) => k.kind === "ladybug").price > p1, "the next copy costs more");

// An upgrade doubles the earnings of that kind, and the price keeps rising with no end.
put({ coins: 1e30, animals: { ant: 2 } });
const before = pets.state().rate;
const u1 = pets.upgrade("ant");
assert.ok(u1.ok && Math.abs(u1.rate - before * 2) < 1e-9, "doubles the income");
const up1 = u1.shop.find((k) => k.kind === "ant").upPrice;
const u2 = pets.upgrade("ant");
assert.ok(u2.ok && u2.shop.find((k) => k.kind === "ant").upPrice === up1 * 5, "each level costs five times more");
assert.strictEqual(pets.upgrade("dragon").ok, false, "only kinds you own can be upgraded");

// Tapping an animal pays 10 seconds of what it earns (an ant at level 2 earns 0.1 * 4 = 0.4 a second here, so 4 coins).
const t = pets.tap("ant");
assert.strictEqual(t.gain, 4, "10 seconds of that animal's income");
assert.ok(t.coins > 0);

// Display settings: a kind can be hidden or limited, and the overall limit defaults to 50.
put({ coins: 0, animals: { ant: 7, ladybug: 2 } });
let z = pets.state();
assert.strictEqual(z.max, 50);
assert.ok(z.animals.every((a) => a.show === true && a.kmax === 5));
z = pets.setCfg({ kind: "ant", show: false });
assert.strictEqual(z.animals.find((a) => a.kind === "ant").show, false);
z = pets.setCfg({ kind: "ladybug", max: 1 });
assert.strictEqual(z.animals.find((a) => a.kind === "ladybug").kmax, 1);
z = pets.setCfg({ max: 20 });
assert.strictEqual(z.max, 20);
assert.strictEqual(pets.setCfg({ max: 99999 }).max, 300, "the overall limit is capped");
assert.strictEqual(pets.setCfg({ max: -4 }).max, 0);
console.log("pets ok");

// Roaming and effects settings are plain switches that survive a reload of the state.
{
  const r = pets.setCfg({ roam: true, desk: true, prints: true, notes: false, thief: true, bogus: true });
  assert.ok(r.roam && r.desk && r.fx.prints && r.fx.thief && !r.fx.notes, "roam, desktop and effects switches are stored");
}
