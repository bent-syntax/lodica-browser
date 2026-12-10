"use strict";
// The zoo over the whole desktop: a transparent window the size of the screen, always on top and click-through except where an animal
// stands (the page inside tells us, see preload/pets.js). It closes with the zoo switch or when no other Lodica window is left.
let win = null, watch = null;

function close() {
  if (watch) { clearInterval(watch); watch = null; }
  if (win && !win.isDestroyed()) win.destroy();
  win = null;
}

function sync(want) {
  const { BrowserWindow, screen } = require("electron");
  if (!want) return close();
  if (win && !win.isDestroyed()) return;
  const b = screen.getPrimaryDisplay().bounds;
  win = new BrowserWindow({ x: b.x, y: b.y, width: b.width, height: b.height, transparent: true, frame: false, resizable: false, movable: false, focusable: false, skipTaskbar: true, hasShadow: false, alwaysOnTop: true, show: false, webPreferences: { sandbox: true, contextIsolation: true } });
  win.setIgnoreMouseEvents(true, { forward: true });
  win.setAlwaysOnTop(true, "screen-saver");
  win.loadURL("lodica://settings#pets-desk");
  win.once("ready-to-show", () => { if (win && !win.isDestroyed()) win.showInactive(); });
  win.on("closed", () => { win = null; });
  watch = setInterval(() => { if (!BrowserWindow.getAllWindows().some((w) => w !== win && !w.isDestroyed())) close(); }, 3000);
}

module.exports = { sync, close };
