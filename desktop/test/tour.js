// The onboarding tour runs once, only for a profile that never ran Lodica before.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const os = require("os");
const Module = require("module"), load = Module._load;

function freshPrefs(userData, written) {
  if (written) fs.writeFileSync(path.join(userData, "prefs.json"), JSON.stringify(written));
  const prev = Module._load;
  Module._load = function (r, ...a) { return r === "electron" ? { app: { getPath: () => userData } } : prev.call(this, r, ...a); };
  delete require.cache[require.resolve("../main/store")];
  delete require.cache[require.resolve("../main/prefs")];
  try { return require("../main/prefs"); } finally { Module._load = prev; }
}

const dir = (name) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), name + "-")); return d; };

// Brand-new profile (no prefs.json at all): the tour has not run yet.
assert.strictEqual(freshPrefs(dir("tour-new")).p.tourDone, false, "a fresh install gets the tour");

// Upgrade from a version before the tour existed: other settings are already saved, but tourDone was never written.
assert.strictEqual(freshPrefs(dir("tour-upgrade"), { theme: "dark", search: "GOOGLE" }).p.tourDone, true, "an existing profile skips the tour");

// A profile that already finished the tour keeps that.
assert.strictEqual(freshPrefs(dir("tour-done"), { tourDone: true }).p.tourDone, true, "a finished tour stays finished");

// A profile that explicitly has it unset (e.g. mid-tour) stays unset, even though other keys exist.
assert.strictEqual(freshPrefs(dir("tour-explicit"), { tourDone: false, theme: "dark" }).p.tourDone, false, "an explicit false is respected");

console.log("tour ok");
