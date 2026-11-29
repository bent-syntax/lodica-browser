"use strict";
// Android helper mobile.js: a desktop-only page is narrowed to the phone width, the off switch leaves it alone. Runs the real file
// in a 412 px window with the extension API stubbed.
const { app, BrowserWindow } = require("electron");
const assert = require("assert");
const fs = require("fs");
const path = require("path");

const SRC = fs.readFileSync(path.join(__dirname, "..", "..", "android", "app", "src", "main", "assets", "extensions", "helper", "mobile.js"), "utf8");
const PAGE = `<!doctype html><body style="margin:0;font:14px Arial"><div style="width:980px">
<div id="left" style="float:left;width:200px">Menu</div><div id="main" style="float:left;width:740px">Main
<table id="t" style="width:900px"><tr><td>a</td></tr></table><img id="im" width="1200" height="100" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">
<button id="btn" style="height:16px">Go</button></div></div></body>`;
const UA = "Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 Chrome/141.0 Mobile Safari/537.36";

async function run(page) {
  const w = new BrowserWindow({ show: false, width: 412, height: 800, useContentSize: true });
  await w.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(PAGE));
  const ex = (s) => w.webContents.executeJavaScript(s);
  await ex(`window.browser={storage:{local:{get:async()=>({page:${JSON.stringify(page)}})}}};Object.defineProperty(navigator,"userAgent",{get:()=>${JSON.stringify(UA)}});`);
  await ex(SRC);
  await new Promise((r) => setTimeout(r, 2000));
  const r = await ex('JSON.stringify({sw:document.documentElement.scrollWidth,tbl:document.getElementById("t").getBoundingClientRect().width,img:document.getElementById("im").getBoundingClientRect().width,btn:document.getElementById("btn").getBoundingClientRect().height})');
  w.destroy();
  return JSON.parse(r);
}

app.on("window-all-closed", () => {}); // the app stays up between the two runs
app.whenReady().then(async () => {
  const on = await run({});
  assert.ok(on.sw <= 416 && on.tbl <= 412 && on.img <= 412, "the page fits the screen: " + JSON.stringify(on));
  assert.ok(on.btn >= 40, "buttons get a finger-sized target");
  const off = await run({ mobileFit: false });
  assert.ok(off.sw > 900, "switched off, the layout is left alone: " + JSON.stringify(off));
  console.log("mobile fit ok");
  app.quit();
}).catch((e) => { console.error(e); process.exit(1); });
