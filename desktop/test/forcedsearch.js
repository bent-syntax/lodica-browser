// A trailing "/" after a word forces a web search for it; addresses keep working.
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const Module = require("module");

const userData = fs.mkdtempSync(path.join(os.tmpdir(), "forced-"));
fs.writeFileSync(path.join(userData, "prefs.json"), JSON.stringify({ search: "DUCKDUCKGO", searchWords: [{ word: "amz", url: "https://amazon.de" }] }));
const prev = Module._load;
Module._load = function (r, ...a) { return r === "electron" ? { app: { getPath: () => userData } } : prev.call(this, r, ...a); };
const prefs = require("../main/prefs");
Module._load = prev;

const isSearchUrl = (u) => /duckduckgo\.com/.test(u);
assert.ok(isSearchUrl(prefs.resolve("lodica/", false)), "lodica/ searches instead of opening the project page");
assert.ok(/q=lodica/.test(prefs.resolve("lodica/", false)));
assert.ok(isSearchUrl(prefs.resolve("amz/", false)), "a search word is skipped with a trailing slash");
assert.ok(/q=amz/.test(prefs.resolve("amz/", false)));
assert.ok(/q=red%20shoes/.test(prefs.resolve("red shoes/", false)), "several words work too");
assert.strictEqual(prefs.resolve("amz", false), "https://amazon.de", "without the slash the search word still wins");
assert.ok(/^https:\/\/github\.com\/?$/.test(prefs.resolve("github.com/", false)), "an address with a trailing slash stays an address");
assert.ok(/^http:\/\/localhost/.test(prefs.resolve("localhost/", false)), "localhost/ stays an address");
assert.ok(/^http:\/\/192\.168\.1\.1\/?$/.test(prefs.resolve("192.168.1.1/", false)), "an IP stays an address");
console.log("forced search ok");
