"use strict";
// ADB for computers that do not have it: Google's platform-tools are downloaded once into the app data folder and used from there.
const fs = require("fs");
const path = require("path");

const URLS = {
  win32: "https://dl.google.com/android/repository/platform-tools-latest-windows.zip",
  linux: "https://dl.google.com/android/repository/platform-tools-latest-linux.zip",
  darwin: "https://dl.google.com/android/repository/platform-tools-latest-darwin.zip",
};
const exe = () => (process.platform === "win32" ? "adb.exe" : "adb");
function home() {
  try { return path.join(require("electron").app.getPath("userData"), "platform-tools"); } catch { return path.join(require("os").tmpdir(), "lodica-platform-tools"); }
}
const local = () => path.join(home(), "platform-tools", exe());

/** The adb to run: the downloaded copy when it exists, else whatever is on the PATH. */
function pathToAdb() { return fs.existsSync(local()) ? local() : "adb"; }

let pending = null;
/** Downloads platform-tools if they are not there yet. Resolves { ok } or { ok: false, error }. */
function ensure() {
  if (fs.existsSync(local())) return Promise.resolve({ ok: true });
  if (pending) return pending;
  pending = (async () => {
    const url = URLS[process.platform];
    if (!url) return { ok: false, error: "adb is not installed and cannot be downloaded on this system" };
    try {
      const res = await fetch(url);
      if (!res.ok) return { ok: false, error: "Could not download adb (" + res.status + ")" };
      const buf = Buffer.from(await res.arrayBuffer());
      fs.mkdirSync(home(), { recursive: true });
      require("./extensions")._unzip(buf, home());
      if (process.platform !== "win32") fs.chmodSync(local(), 0o755);
      return fs.existsSync(local()) ? { ok: true } : { ok: false, error: "The adb download was incomplete" };
    } catch (e) { return { ok: false, error: "Could not get adb: " + String(e && e.message || e).slice(0, 160) }; }
    finally { pending = null; }
  })();
  return pending;
}

module.exports = { path: pathToAdb, ensure, local };
