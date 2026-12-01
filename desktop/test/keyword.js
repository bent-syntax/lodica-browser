// "lodica" opens the project page by default; a word the user added wins; the switch turns it off.
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const Module = require("module");

function freshPrefs(written) {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "keyword-"));
  if (written) fs.writeFileSync(path.join(userData, "prefs.json"), JSON.stringify(written));
  const prev = Module._load;
  Module._load = function (r, ...a) { return r === "electron" ? { app: { getPath: () => userData } } : prev.call(this, r, ...a); };
  delete require.cache[require.resolve("../main/store")];
  delete require.cache[require.resolve("../main/prefs")];
  try { return require("../main/prefs"); } finally { Module._load = prev; }
}

const prefs = freshPrefs();
const url = prefs.LODICA_KEYWORD_URL;
assert.strictEqual(prefs.wordTarget("lodica"), url, "lowercase word opens the project page");
assert.strictEqual(prefs.wordTarget("LODICA"), url, "the word is case-insensitive");
assert.strictEqual(prefs.resolve("lodica", false), url, "typed word resolves to the project page");

prefs.set("lodicaKeyword", false);
assert.strictEqual(prefs.wordTarget("lodica"), null, "the switch turns the built-in shortcut off");
const searched = prefs.resolve("lodica", false);
assert.ok(searched !== url && /[?&]q=lodica\b/.test(searched), "off means a normal search");

prefs.set("lodicaKeyword", true);
prefs.set("searchWords", [{ word: "Lodica", url: "example.org/mine" }]);
assert.strictEqual(prefs.wordTarget("lodica"), "https://example.org/mine", "a custom word wins over the built-in one");

prefs.set("searchWords", []);
assert.strictEqual(freshPrefs({ lodicaKeyword: false }).wordTarget("lodica"), null, "the switch survives a reload");
console.log("keyword ok");
