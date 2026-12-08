// The zoo: coins come in by themselves (also while closed), buying costs more each time, tapping pays.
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

let s = pets.state();
assert.strictEqual(s.coins, 0);
assert.strictEqual(s.rate, 0.1, "a new zoo starts with one turtle");
assert.ok(s.on);
assert.strictEqual(pets.buy("turtle").ok, false, "cannot buy without coins");
assert.strictEqual(pets.buy("nope").ok, false);
// Half a day closed: the turtle earned 0.1 * 43200 coins.
pets._reset();
fs.writeFileSync(path.join(userData, "pets.json"), JSON.stringify({ coins: 0, animals: { turtle: 1 }, last: Date.now() - 12 * 3600 * 1000 }));
s = pets.state();
assert.ok(s.coins >= 4300 && s.coins <= 4400, "offline earnings: " + s.coins);
// More than a day away still pays one day only.
pets._reset();
fs.writeFileSync(path.join(userData, "pets.json"), JSON.stringify({ coins: 0, animals: { turtle: 1 }, last: Date.now() - 10 * 24 * 3600 * 1000 }));
assert.ok(pets.state().coins <= 8700, "offline earnings are capped at a day");
const b = pets.buy("turtle");
assert.ok(b.ok && b.animals.find((a) => a.kind === "turtle").n === 2);
assert.ok(b.shop.find((k) => k.kind === "turtle").price > 10, "the next one costs more");
const t = pets.tap();
assert.ok(t.gain >= 1 && t.coins > 0);
console.log("pets ok");
