"use strict";

// Electron bridge: the helper "port" talks to the main process over IPC.
const { ipcRenderer, webFrame } = require("electron");

// Google sign-in rejects embedded browsers: make the page-visible identity match the Chrome UA we send.
// Only the sign-in pages: faking window.chrome and the client hints on apps like Gemini makes their scripts take extension code paths and stall.
if (/^(accounts|myaccount)\.(google|youtube)\.[a-z.]+$/.test(location.hostname)) {
  try {
    webFrame.executeJavaScript(`(()=>{
      const v=(/Chrome\\/(\\d+)/.exec(navigator.userAgent)||[])[1]||"141";
      const b=[{brand:"Chromium",version:v},{brand:"Not?A_Brand",version:"8"},{brand:"Google Chrome",version:v}];
      const fb=b.map(x=>({brand:x.brand,version:x.version+".0.0.0"}));
      const d=(o,k,g)=>{try{Object.defineProperty(o,k,{get:g,configurable:true})}catch(e){}};
      const u=navigator.userAgentData;
      if(u){
        const P=Object.getPrototypeOf(u);
        const an=/Android/.test(navigator.userAgent),mo=/Mobile/.test(navigator.userAgent),pl=an?"Android":"Windows";
        d(P,"brands",()=>b);
        d(P,"mobile",()=>mo);
        d(P,"platform",()=>pl);
        const gh=P.getHighEntropyValues;
        P.getHighEntropyValues=function(h){return gh.call(this,h).then(r=>Object.assign(r,{brands:b,fullVersionList:fb,mobile:mo,platform:pl,platformVersion:an?"14.0.0":"10.0.0",architecture:an?"":"x86",bitness:"64",model:an?"K":"",wow64:false}))};
      }
      d(Navigator.prototype,"webdriver",()=>false);
      if(!window.chrome)window.chrome={};
      if(!window.chrome.runtime)window.chrome.runtime={};
      if(!window.chrome.loadTimes)window.chrome.loadTimes=()=>({});
      if(!window.chrome.csi)window.chrome.csi=()=>({});
      if(!window.chrome.app)window.chrome.app={isInstalled:false};
    })()`).catch(() => {});
  } catch {}
}
const browser = { runtime: { connectNative() {
  const port = {
    postMessage(m) { ipcRenderer.send("helper", m); },
    onMessage: { addListener(fn) { ipcRenderer.on("helper", (e, m) => fn(m)); } },
    onDisconnect: { addListener() {} },
  };
  ipcRenderer.send("helper", { type: "hello", top: window === window.top, host: location.hostname });
  if (window === window.top) {
    // Mouse buttons 4 and 5 (Linux has no app-command): navigate history.
    window.addEventListener("mouseup", e => {
      if (e.button === 3 || e.button === 4) {
        e.preventDefault();
        ipcRenderer.send("helper", { type: "nav", dir: e.button === 3 ? "back" : "forward" });
      }
    }, true);
  }
  return port;
} } };

// Spots email/login fields (also inside iframes and shadow DOM) and lets the app fill a hidden
// @your-domain alias, then the one-time code mailed to it. Reports sign-in pages so the app can
// keep those sites off the VPS. The top frame always connects so the menu action works on any
// page; subframes connect once they hold a field.
const lodicaMain = () => {
  // Features mode registers this file in every frame too, so a frame can get it twice.
  if (window.__lodicaHelper || /^gemini\.google\.com$/.test(location.hostname)) return;
  window.__lodicaHelper = true;
  const TOP = window === window.top;
  const KEY = /e-?mail|user-?name|login|identifier|account/i;
  const SKIP = /search|query|otp|code|phone|tel|zip|postal|captcha|coupon|promo/i;
  const TEXT = new Set(["", "text", "email"]);
  const CODE_TYPES = new Set(["", "text", "tel", "number"]);
  const CODE = /otp|one-?time|verif|code|pin|token|2fa|mfa|passcode/i;
  const NOT_CODE = /promo|coupon|discount|gift|zip|postal|country|area|phone|search/i;
  const LOGIN = /log-?in|sign-?(in|up|on)|regist|join|auth|account|identifier|verif/i;
  let port = null;
  let last = null;     // last focused email field
  let lastText = null; // last focused text input, used when nothing matches
  let seen = false;    // this frame has reported a field
  let login = false;   // this frame has reported a sign-in page
  let code = null;     // { value, until }: a code that arrived before its field showed up
  let user = "";       // last username typed or filled in this frame
  let sent = "";       // last login reported, so one submit isn't offered twice
  let signup = null;   // { d: identity from the app, until, pass: password used, done }: fills sign-up forms
  const SUBMIT = /log-?\s?in|sign-?\s?(in|on|up)|continue|next|submit|enter|verify|weiter|anmelden|connexion|inloggen|aanmelden|volgende|doorgaan/i;
  const TOGGLE = /show|hide|reveal|toon|verberg|zeig|eye/i;

  const attr = (el, n) => el.getAttribute(n) || "";

  function labelText(el) {
    let t = attr(el, "aria-label") + " " + attr(el, "placeholder");
    const root = el.getRootNode();
    for (const id of attr(el, "aria-labelledby").split(/\s+/)) {
      const l = id && root.getElementById ? root.getElementById(id) : null;
      if (l) t += " " + l.textContent;
    }
    if (el.labels) for (const l of el.labels) t += " " + l.textContent;
    return t;
  }

  function isText(el) {
    if (!el || el.tagName !== "INPUT" || el.disabled || el.readOnly) return false;
    return TEXT.has(attr(el, "type").toLowerCase());
  }

  function isEmailField(el) {
    if (!isText(el)) return false;
    if (attr(el, "type").toLowerCase() === "email" || attr(el, "inputmode").toLowerCase() === "email") return true;
    const ac = attr(el, "autocomplete").toLowerCase();
    if (/email|username/.test(ac)) return true;
    const ids = attr(el, "name") + " " + attr(el, "id");
    return KEY.test(ids + " " + labelText(el)) && !SKIP.test(ids + " " + ac);
  }

  function visible(el) {
    return el.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
  }

  // All inputs (or other tags), piercing open and closed shadow roots.
  function inputs(root, out, tags = ["INPUT"]) {
    for (const el of root.querySelectorAll("*")) {
      if (tags.includes(el.tagName)) out.push(el);
      const sr = el.shadowRoot;
      if (sr) inputs(sr, out, tags);
    }
    return out;
  }

  function fields() {
    return inputs(document, []).filter((el) => isEmailField(el) && visible(el));
  }

  function active() {
    let el = document.activeElement;
    while (el && el.shadowRoot && el.shadowRoot.activeElement) {
      el = el.shadowRoot.activeElement;
    }
    return el;
  }

  // Sets a value the way typing would: the native setter (so framework value trackers notice the
  // change), then input, change and blur, which React, Vue and form validators listen for.
  function typeIn(el, v) {
    const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype
      : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    if (v) { cleared.delete(el); clearedList.delete(el); typed.delete(el); } // an explicit fill from the app lifts the locks
    if (setter) setter.call(el, v); else el.value = v;
    el.dispatchEvent(el instanceof HTMLSelectElement
      ? new Event("input", { bubbles: true, composed: true })
      : new InputEvent("input", { bubbles: true, composed: true, data: v, inputType: "insertText" }));
    el.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    el.dispatchEvent(new FocusEvent("blur"));
    el.dispatchEvent(new FocusEvent("focusout", { bubbles: true, composed: true }));
  }

  function fill(value) {
    const a = active();
    const el = isEmailField(a) ? a
      : last && visible(last) ? last
      : fields()[0] || (isText(a) ? a : lastText && visible(lastText) ? lastText : null);
    if (!el) return false;
    el.focus();
    typeIn(el, value);
    user = value;
    return true;
  }

  function isCodeField(el) {
    if (!el || el.tagName !== "INPUT" || el.disabled || el.readOnly) return false;
    if (!CODE_TYPES.has(attr(el, "type").toLowerCase())) return false;
    const ac = attr(el, "autocomplete").toLowerCase();
    if (ac.includes("one-time-code")) return true;
    const t = attr(el, "name") + " " + attr(el, "id") + " " + labelText(el);
    if (NOT_CODE.test(t + " " + ac)) return false;
    if (CODE.test(t)) return true;
    const max = el.maxLength;
    return attr(el, "inputmode").toLowerCase() === "numeric" && (max === 1 || (max >= 4 && max <= 8));
  }

  const set = (el, v) => { el.focus(); typeIn(el, v); };

  // One input for the whole code, or one box per digit.
  function fillCode(value) {
    const all = inputs(document, []).filter((el) => visible(el) && isCodeField(el));
    const boxes = all.filter((el) => el.maxLength === 1);
    if (boxes.length >= value.length) {
      boxes.slice(0, value.length).forEach((el, i) => set(el, value[i]));
      boxes[value.length - 1].blur();
      return true;
    }
    const one = all.find((el) => el.maxLength !== 1);
    if (!one) return false;
    set(one, value);
    return true;
  }

  function tryCode() {
    if (!code) return;
    if (Date.now() > code.until) { code = null; return; }
    if (!fillCode(code.value)) return;
    code = null;
    if (port) port.postMessage({ type: "coded", ok: true });
  }

  // Password and code fields mean sign-in; email fields only when the page or label says so.
  function isLogin(el) {
    if (!el || el.tagName !== "INPUT" || !visible(el)) return false;
    if (attr(el, "type").toLowerCase() === "password") return true;
    if (attr(el, "autocomplete").toLowerCase().includes("one-time-code")) return true;
    return isEmailField(el) && LOGIN.test(location.href + " " + attr(el, "name") + " " + attr(el, "id") + " " + labelText(el));
  }

  function reportLogin() {
    if (login) return;
    login = true;
    connect();
    if (port) port.postMessage({ type: "login", host: location.hostname });
  }

  const SIGNUP = /sign-?\s?up|regist|create[-_ ]?(an[-_ ])?account|join|new[-_ ]?account|maak[-_ ]?(een[-_ ])?account/i;
  // Sign-up page: new-password field, two password fields, or sign-up wording. A lone current-password field is sign-in.
  function isSignup() {
    const all = inputs(document, []).filter(visible);
    const pw = all.filter((el) => attr(el, "type").toLowerCase() === "password");
    if (pw.some((el) => attr(el, "autocomplete").toLowerCase() === "new-password")) return true;
    if (pw.length >= 2) return true;
    if (pw.length === 1 && attr(pw[0], "autocomplete").toLowerCase() === "current-password") return false;
    if (SIGNUP.test(location.pathname + " " + location.search + " " + document.title)) return true;
    if (all.some((el) => isEmailField(el) && SIGNUP.test(attr(el, "name") + " " + attr(el, "id") + " " + labelText(el)))) return true;
    const BTN = /^\s*(sign\s?up|create (an )?account|register|registreer|join|get started|maak (een )?account)\b/i;
    return [...document.querySelectorAll("h1, h2, button, input[type=submit]")].slice(0, 40)
      .some((el) => el.getClientRects().length > 0 && BTN.test(el.value || el.textContent || ""));
  }

  function report() {
    if (port) port.postMessage({ type: "email", focused: isEmailField(active()), signup: isSignup() });
  }


  // ---- AI agent: numbers visible elements, clicks, types and shows a glow while the agent works. Top frame only. ----
  const AG_SEL = 'a[href],button,input,textarea,select,summary,[role=button],[role=link],[role=tab],[role=menuitem],[role=treeitem],[role=option],[onclick],[tabindex]:not([tabindex="-1"]),li[class*=menu],li[class*=nav]';
  let agEls = [];
  function agentOp(raw) {
    let o; try { o = JSON.parse(raw); } catch { return; }
    const reply = (extra) => port && port.postMessage({ type: "agent", value: JSON.stringify(Object.assign({ op: o.op, rid: o.rid }, extra)) });
    try {
      if (o.op === "glow") {
        const ID = "__lodica_agent_glow";
        for (const id of [ID, ID + "_s"]) document.getElementById(id)?.remove();
        if (o.on && document.documentElement) {
          const st = document.createElement("style");
          st.id = ID + "_s";
          st.textContent = "@keyframes lodglow{0%,100%{box-shadow:inset 0 0 18px 4px rgba(245,158,11,.55),inset 0 0 60px 8px rgba(245,158,11,.25)}50%{box-shadow:inset 0 0 28px 8px rgba(245,158,11,.85),inset 0 0 90px 16px rgba(245,158,11,.4)}}";
          const d = document.createElement("div");
          d.id = ID;
          d.style.cssText = "position:fixed;inset:0;z-index:2147483647;pointer-events:none;animation:lodglow 2s ease-in-out infinite";
          document.documentElement.append(st, d);
        }
        return;
      }
      if (o.op === "snap") {
        const docs = [document];
        for (const f of document.querySelectorAll("iframe")) { try { if (f.contentDocument && f.contentDocument.body) docs.push(f.contentDocument); } catch (e) {} }
        const vis = (e) => { const r = e.getBoundingClientRect(), s = (e.ownerDocument.defaultView || window).getComputedStyle(e); return r.width > 4 && r.height > 4 && s.visibility !== "hidden" && s.display !== "none"; };
        const all = [];
        for (const d of docs) {
          const fr = d === document ? null : [...document.querySelectorAll("iframe")].find((f) => { try { return f.contentDocument === d; } catch (e) { return false; } });
          const off = fr ? fr.getBoundingClientRect() : { top: 0 };
          for (const e of d.querySelectorAll(AG_SEL)) {
            if (!vis(e)) continue;
            const y = e.getBoundingClientRect().top + off.top;
            all.push({ e, y, inView: y > -20 && y < innerHeight + 20 });
          }
        }
        all.sort((a, b) => (b.inView - a.inView) || (a.y - b.y));
        agEls = all.slice(0, 140).map((x) => x.e);
        const els = agEls.map((e, i) => {
          const t = (e.getAttribute("aria-label") || e.innerText || (e.type === "password" ? "" : e.value) || e.placeholder || e.title || e.alt || "").replace(/\s+/g, " ").trim().slice(0, 80);
          const kind = e.tagName.toLowerCase() + (e.type && e.tagName === "INPUT" ? ":" + e.type : "") + (e.ownerDocument !== document ? " (frame)" : "");
          return "[" + i + "] " + kind + (t ? " " + JSON.stringify(t) : "");
        }).join("\n");
        const txt = (document.body ? document.body.innerText : "") + docs.slice(1).map((d) => "\n" + d.body.innerText).join("");
        reply({ url: location.href, title: document.title, text: txt.replace(/\n{3,}/g, "\n\n").slice(0, 3000), els });
        return;
      }
      const e = agEls[Number(o.id)];
      if (o.op === "label") { reply({ label: e ? String(e.getAttribute("aria-label") || e.innerText || (e.type === "password" ? "" : e.value) || e.title || "").slice(0, 80) : "" }); return; }
      if (o.op === "scroll") { window.scrollBy(0, (o.dir === "up" ? -1 : 1) * innerHeight * 0.8); reply({ result: "ok" }); return; }
      if (!e) { reply({ result: "no such element" }); return; }
      if (o.op === "click") { e.scrollIntoView({ block: "center" }); e.click(); reply({ result: "ok" }); return; }
      if (o.op === "type") {
        if (e.type === "password") { reply({ result: "refused: password field" }); return; }
        e.scrollIntoView({ block: "center" }); e.focus();
        const proto = e.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        const set = Object.getOwnPropertyDescriptor(proto, "value");
        const text = String(o.text || "").slice(0, 500);
        if (set && set.set && "value" in e) set.set.call(e, text); else e.textContent = text;
        e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true }));
        if (o.enter) { if (e.form && e.form.requestSubmit) e.form.requestSubmit(); else e.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true })); }
        reply({ result: "ok" });
      }
    } catch (err) { reply({ result: "failed: " + err.message }); }
  }

  function connect() {
    if (port) return;
    try {
      port = browser.runtime.connectNative("lodica");
    } catch (e) {
      return;
    }
    port.onMessage.addListener((msg) => {
      if (!msg || typeof msg.value !== "string") return;
      if (msg.type === "fill") {
        const ok = fill(msg.value);
        port.postMessage({ type: "filled", ok });
        if (ok) startSignup(msg);
      }
      if (msg.type === "signup") startSignup(msg);
      if (msg.type === "autologin") autoLogin(msg.value, msg.pass, msg.submit);
      if (msg.type === "reader" && TOP) port.postMessage(article());
      if (msg.type === "agent" && TOP) agentOp(msg.value);
      if (msg.type === "code") {
        code = { value: msg.value, until: Date.now() + 120000 };
        tryCode();
        if (code) watch();
      }
    });
    port.onDisconnect.addListener(() => { port = null; });
    if (seen) report();
  }

  function found() {
    if (seen) return;
    seen = true;
    if (port) report(); else connect();
  }

  // Closed shadow roots retarget the event to the host; fall back to the deep active element.
  const target = (e) => {
    const p = e.composedPath()[0];
    return p && p.tagName === "INPUT" ? p : active();
  };

  // Pages that focus the code box by themselves (GitHub's authenticator page) give no focus event to react to: look for it after load.
  // "auto" means the app fills only when it already holds a code for this site and never asks anything.
  let codeAsked = false;
  function askCode() {
    if (codeAsked || !inputs(document, []).some((el) => visible(el) && isCodeField(el))) return;
    codeAsked = true; connect();
    if (port) port.postMessage({ type: "codefield", host: location.hostname, auto: true });
  }
  [400, 1200, 2600].forEach((ms) => setTimeout(askCode, ms));

  document.addEventListener("focusin", (e) => {
    const el = target(e);
    if (isText(el)) lastText = el;
    if (isLogin(el)) reportLogin();
    // A verification-code box: ask the app for a saved authenticator code for this site.
    if (el && el.tagName === "INPUT" && isCodeField(el)) { connect(); if (port) port.postMessage({ type: "codefield", host: location.hostname }); }
    if (!isEmailField(el)) return;
    last = el;
    found();
    if (port) port.postMessage({ type: "focus", on: true, signup: isSignup() });
  }, true);
  document.addEventListener("focusout", () => {
    if (port) setTimeout(() => { if (port) port.postMessage({ type: "focus", on: isEmailField(active()), signup: isSignup() }); }, 0);
  }, true);

  const isPassword = (el) => el && el.tagName === "INPUT" && attr(el, "type").toLowerCase() === "password";

  function noteUser(el) {
    if (!isEmailField(el)) return;
    const v = el.value.trim();
    if (!v || v === user) return;
    user = v;
    connect();
    if (port) port.postMessage({ type: "user", host: location.hostname, value: v });
  }

  // A login field the user emptied by hand stays empty: Gecko's saved-login fill (untrusted input
  // events) must not refill it. Typing in it again lifts the lock.
  const cleared = new WeakSet();
  // What the user typed in a login field: a later untrusted fill (Gecko saved login) must not overwrite it.
  const typed = new WeakMap();
  // Gecko's fill may set .value without any event, so emptied fields are also re-checked on a timer.
  const clearedList = new Set();
  let clearTick = 0;
  function watchCleared() {
    if (clearTick) return;
    clearTick = setInterval(() => {
      for (const el of clearedList) {
        if (!el.isConnected) clearedList.delete(el);
        else if (el.value && cleared.has(el)) el.value = "";
      }
      if (!clearedList.size) { clearInterval(clearTick); clearTick = 0; }
    }, 300);
  }
  function credField(el) {
    return el instanceof HTMLInputElement && (isPassword(el) || isEmailField(el) || /username|current-password/i.test(attr(el, "autocomplete")));
  }
  for (const type of ["input", "change"]) {
    document.addEventListener(type, (e) => {
      const el = e.target;
      if (!credField(el)) return;
      if (e.isTrusted) { if (el.value) { cleared.delete(el); clearedList.delete(el); typed.set(el, el.value); } else { typed.delete(el); cleared.add(el); clearedList.add(el); watchCleared(); } }
      else if (cleared.has(el) && el.value) el.value = "";
      else if (typed.has(el) && el.value !== typed.get(el)) el.value = typed.get(el);
    }, true);
  }

  // Gecko only offers to save on a classic form submit; script logins, alias fills and two-step
  // pages slip past it, so report what was typed when the user sends the form. Stays on the phone.
  function capture() {
    const all = inputs(document, []);
    const u = all.find((el) => isEmailField(el) && el.value.trim() && visible(el));
    if (u) noteUser(u);
    const pws = all.filter((el) => isPassword(el) && el.value);
    if (!pws.length) return;
    const pass = (pws.length >= 3 ? pws[1] : pws[0]).value; // change-password forms: current, new, confirm
    if (signup && pass === signup.pass) return; // the app already stored the generated login
    const name = u ? u.value.trim() : user;
    const key = name + "\n" + pass;
    if (key === sent) return;
    sent = key;
    deferLogin(name, pass);
  }

  // Offer to save only after the sign-in worked: a wrong password leaves the login form on screen, a good one does not.
  // The typed login waits in sessionStorage (it survives the redirect to the next page of the same site) and is judged on
  // the page that follows, or after a few seconds on pages that sign in without navigating.
  const PENDING = "lodica-login-pending";
  function pageHasPassword() { return inputs(document, []).some((el) => isPassword(el) && visible(el)); }
  function deferLogin(name, pass) {
    try { sessionStorage.setItem(PENDING, JSON.stringify({ name, pass, at: Date.now() })); } catch (e) { return; }
    setTimeout(settleLogin, 3000);
  }
  function settleLogin() {
    let p = null;
    try { p = JSON.parse(sessionStorage.getItem(PENDING) || "null"); sessionStorage.removeItem(PENDING); } catch (e) { return; }
    if (!p || Date.now() - p.at > 60000 || pageHasPassword()) return;
    connect();
    if (port) port.postMessage({ type: "creds", origin: location.origin, user: p.name, pass: p.pass });
  }
  try { if (sessionStorage.getItem(PENDING)) setTimeout(settleLogin, 1500); } catch (e) { /* no storage */ }

  function isSubmit(e) {
    for (const el of e.composedPath()) {
      if (!el.tagName) continue;
      const tag = el.tagName;
      const type = attr(el, "type").toLowerCase();
      const button = tag === "BUTTON" || (tag === "INPUT" && /^(submit|button|image)$/.test(type)) || attr(el, "role") === "button";
      if (!button) continue;
      const text = (el.textContent || el.value || "") + " " + attr(el, "aria-label");
      if (TOGGLE.test(text + " " + attr(el, "class"))) return false;
      if (tag === "BUTTON" && (type === "" || type === "submit") && el.form) return true;
      if (tag === "INPUT" && (type === "submit" || type === "image")) return true;
      return SUBMIT.test(text);
    }
    return false;
  }

  document.addEventListener("submit", capture, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Enter" && target(e)?.tagName === "INPUT") capture(); }, true);
  document.addEventListener("click", (e) => { if (isSubmit(e)) capture(); if (obs) watch(); }, true); // a tap can open a login box
  document.addEventListener("change", (e) => noteUser(target(e)), true);
  window.addEventListener("pagehide", capture);

  // Returns true when there is nothing left to watch for.
  function scan() {
    const all = inputs(document, []).filter(visible);
    if (!seen && all.some(isEmailField)) found();
    if (!login && all.some(isLogin)) reportLogin();
    tryCode();
    if (signup && Date.now() > signup.until) signup = null;
    if (signup) signupFill();
    return seen && login && !code && !signup;
  }

  // Single-page login flows render or reveal the form late; keep watching, throttled.
  let obs = null, watchTimer = 0, watchRuns = 0;
  const watchTick = () => { watchTimer = 0; if (obs && scan()) { obs.disconnect(); obs = null; } };
  function watch() {
    watchRuns = 0;
    if (obs) { if (watchTimer) { clearTimeout(watchTimer); watchTimer = setTimeout(watchTick, 800); } return; }
    // Pages that never stop changing are checked less and less often, down to once per 8 s.
    obs = new MutationObserver(() => {
      if (!watchTimer) watchTimer = setTimeout(watchTick, code || signup ? 800 : Math.min(800 * 2 ** Math.max(0, (watchRuns++ >> 3) - 1), 8000));
    });
    obs.observe(document.documentElement, {
      childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class", "hidden"],
    });
  }

  // --- Sign-up: the alias goes in every mail field (confirm ones too), the generated password in
  // every new-password field, plus username, name, birthday and the required terms box, so a
  // sign-up needs no typing. Only empty fields are touched; phone numbers and captchas are left.
  const MAIL = /e-?mail|courriel|correo|mail.?addr/i;
  const USERNAME = /user-?name|nick|handle|screen.?name|gebruikersnaam|benutzername|pseudo|login.?name/i;
  const FIRST = /first.?name|fname|given|voornaam|vorname|pr[eé]nom|nombre/i;
  const LAST = /last.?name|lname|surname|family|achternaam|nachname|apellido/i;
  const FULL = /full.?name|your.?name|volledige.?naam|display.?name/i;
  const BDAY = /birth|bday|dob|geboort|geburt|naissance|nacimiento/i;
  const TERMS = /terms|agree|accept|privacy|condition|policy|voorwaarden|akkoord|datenschutz|agb|cgu|nutzungsbedingungen/i;
  const OPTIONAL = /newsletter|nieuwsbrief|marketing|offer|promo|news|updates|aanbieding|werbung|partner|sms|third|subscribe|mailing|deals|inspiration|advert|reclame|publicit|commercial/i;
  const ticked = new WeakSet(); // terms boxes clicked once, so a page that unticks one wins

  const ids = (el) => attr(el, "name") + " " + attr(el, "id") + " " + labelText(el);
  const ac = (el) => attr(el, "autocomplete").toLowerCase();
  const empty = (el) => !el.value.trim();

  function isMail(el) {
    if (!isText(el)) return false;
    return attr(el, "type").toLowerCase() === "email" || attr(el, "inputmode").toLowerCase() === "email" ||
      ac(el).includes("email") || MAIL.test(ids(el));
  }

  function isUsername(el) {
    return isText(el) && !isMail(el) && (ac(el).includes("username") || USERNAME.test(ids(el)));
  }

  function nameKind(el) {
    if (!isText(el) || isMail(el) || isUsername(el)) return "";
    const a = ac(el);
    if (a.includes("given-name")) return "first";
    if (a.includes("family-name")) return "last";
    if (/(^|\s)name$/.test(a)) return "full";
    if (SKIP.test(attr(el, "name") + " " + attr(el, "id")) || BDAY.test(ids(el))) return "";
    const t = ids(el);
    if (FIRST.test(t)) return "first";
    if (LAST.test(t)) return "last";
    if (FULL.test(t) || /^(name|naam|nom|fullname)$/i.test(attr(el, "name"))) return "full";
    return "";
  }

  // "full", "day", "month", "year" or "" for fields asking for a date of birth.
  function bdayPart(el) {
    const a = ac(el);
    if (a === "bday") return "full";
    const m = a.match(/bday-(day|month|year)/);
    if (m) return m[1];
    const raw = ids(el);
    if (!BDAY.test(raw) && !/^(day|month|year|dd|mm|yyyy)$/i.test(attr(el, "name"))) return "";
    const t = raw.replace(/birth.?day|bday|geburtstag|verjaardag|geboortedag/gi, " ");
    const isY = /year|jaar|jahr|ann[eé]e|a[nñ]o|yyyy/i.test(t), isM = /month|maand|monat|mois|mes\b|\bmm\b/i.test(t),
      isD = /day|dag|tag|jour|d[ií]a|\bdd\b/i.test(t);
    // A format hint such as "mm/dd/yyyy" names several parts: that is one full-date field.
    if (isY + isM + isD > 1) return "full";
    return isY ? "year" : isM ? "month" : isD ? "day" : "full";
  }

  // Fixed dummy details, the same on every site. The identity may override them (d.addr, d.bday);
  // the app does not send them yet, so these defaults apply. They match the desktop app.
  const ADDR0 = { street: "Rue de la Loi", number: "16", postcode: "1000", city: "Brussels", state: "Brussels-Capital Region", country: "Belgium" };
  const BDAY0 = { year: 1994, month: 5, day: 17 };
  const MONTH_RE = [/^jan|^ene/, /^f[eé]b|^fév/, /^m[aä]r|^maa|^mrt/, /^apr|^avr|^abr/, /^may|^mei|^mai|^mag/, /^juin|^jun/,
    /^juil|^jul/, /^aug|^aou|^ago/, /^sep|^set/, /^o[ck]t|^okt|^out/, /^nov/, /^d[ei]c|^dez/];
  const pad2 = (n) => String(n).padStart(2, "0");

  // A required field is one the page marks: required, aria-required, or a "*" in its label.
  function isRequired(el) {
    if (el.required || attr(el, "aria-required") === "true") return true;
    let t = labelText(el) + " " + (el.closest("label")?.textContent || "");
    const prev = el.previousElementSibling;
    if (prev && prev.textContent.length < 80) t += " " + prev.textContent;
    const par = el.parentElement;
    if (par && par.querySelectorAll("input,select,textarea").length === 1) {
      const l = par.querySelector("label");
      if (l && l.textContent.length < 80) t += " " + l.textContent;
    }
    return /[*\u2217\uFF0A]/.test(t);
  }

  // Month number of an option text or value: "5", "05", "05 - May", "mei", "Mai".
  function monthOf(t) {
    t = t.trim().toLowerCase();
    const n = t.match(/^0*(\d{1,2})(\D|$)/);
    if (n) return Number(n[1]);
    const i = MONTH_RE.findIndex((r) => r.test(t));
    return i < 0 ? 0 : i + 1;
  }

  function pickOption(sel, part, B) {
    const n = { day: B.day, month: B.month, year: B.year }[part];
    if (!n) return null;
    const opts = [...sel.options].filter((o) => !o.disabled);
    const ok = (t) => t.trim() && (part === "month" ? monthOf(t) === n : new RegExp("^\\s*0*" + n + "(\\D|$)").test(t));
    return opts.find((o) => ok(o.value) || ok(o.text)) ||
      (part === "month" && opts.filter((o) => o.value).length === 12 ? opts.filter((o) => o.value)[n - 1] : null);
  }

  function pickText(sel, re) {
    return [...sel.options].filter((o) => !o.disabled).find((o) => re.test(o.value.trim()) || re.test(o.text.trim())) || null;
  }

  // Date text in the field's own format: ISO for type=date, else read from the placeholder, label or
  // pattern (dd-mm-yyyy, mm/dd/yyyy, yyyy-mm-dd, dd.mm.yyyy, jj/mm/aaaa, TT.MM.JJJJ ...).
  const TOK = "(?:d{1,2}|t{1,2}|m{1,2}|y{2,4}|j{1,4}|a{2,4})";
  const FMT = new RegExp("(?:^|[^a-z])(" + TOK + ")\\s*([/.\\-])\\s*(" + TOK + ")\\s*\\2\\s*(" + TOK + ")(?![a-z])", "i");
  const tokKind = (t) => { const c = t[0].toLowerCase(); return c === "d" || c === "t" ? "day" : c === "m" ? "month" : c === "j" ? (t.length >= 3 ? "year" : "day") : "year"; };

  function dateText(el, B) {
    const part = (k, len) => k === "day" ? (len === 1 ? String(B.day) : pad2(B.day))
      : k === "month" ? (len === 1 ? String(B.month) : pad2(B.month)) : (len === 2 ? String(B.year).slice(2) : String(B.year));
    if (attr(el, "type").toLowerCase() === "date") return B.year + "-" + pad2(B.month) + "-" + pad2(B.day);
    const hint = [labelText(el), attr(el, "title"), attr(el, "pattern"), attr(el, "data-format"), attr(el, "data-date-format")].join(" ");
    const m = hint.match(FMT);
    if (m) return [m[1], m[3], m[4]].map((t) => part(tokKind(t), t.length)).join(m[2]);
    const pat = attr(el, "pattern");
    const sep = (pat.match(/[/.\-]/) || ["/"])[0];
    if (/^\^?\\d\{4\}/.test(pat)) return B.year + sep + pad2(B.month) + sep + pad2(B.day);
    if (el.maxLength === 8) return pad2(B.day) + pad2(B.month) + B.year;
    return pad2(B.day) + sep + pad2(B.month) + sep + B.year;
  }

  // Single day, month or year inputs: month as 1-12 or 01-12 following the placeholder.
  function partText(el, kind, B) {
    if (kind === "day") return /^\s*d\s*$/i.test(attr(el, "placeholder")) ? String(B.day) : pad2(B.day);
    if (kind === "month") return /^\s*m\s*$/i.test(attr(el, "placeholder")) ? String(B.month) : pad2(B.month);
    return el.maxLength === 2 ? String(B.year).slice(2) : String(B.year);
  }

  // Address fields: "street", "number", "postcode", "city", "state", "country" or "".
  const NOT_ADDR = /e-?mail|phone|\btel\b|fax|ip.?addr|card|company|bedrijf|firma|line.?[23]|apt\b|suite|unit\b|flat\b|apartment|appartement|\bbus\b/i;
  function addrKind(el) {
    const a = ac(el);
    if (/postal-code/.test(a)) return "postcode";
    if (/address-level2/.test(a)) return "city";
    if (/address-level1/.test(a)) return "state";
    if (/country/.test(a)) return "country";
    if (/street-address|address-line1/.test(a)) return "street";
    if (/address-line[23]/.test(a)) return "";
    const raw = attr(el, "name") + " " + attr(el, "id") + " " + labelText(el);
    if (BDAY.test(raw) || NOT_ADDR.test(raw) || MAIL.test(raw)) return "";
    if (/zip|postal|postcode|\bplz\b|postleitzahl/i.test(raw)) return "postcode";
    if (/country|\bpays\b|\bland\b|nation|pa[ií]s/i.test(raw)) return "country";
    if (/\bstate\b|province|provincie|\bregion|gewest|bundesland|canton/i.test(raw)) return "state";
    if (/\bcity\b|\btown\b|\bstad\b|gemeente|\bville\b|\bort\b|plaats|locality|commune/i.test(raw)) return "city";
    if (/house.?(no|num|nr)|huisnummer|hausnummer|street.?(no|num|nr)|\bn°/i.test(raw)) return "number";
    if (/street|straat|stra[sß]e|adres|address|\brue\b|\baddr/i.test(raw)) return "street";
    return "";
  }

  function setSelect(sel, opt) {
    typeIn(sel, opt.value);
  }

  function startSignup(msg) {
    if (typeof msg.pass !== "string" || !msg.pass) return;
    signup = { d: msg, until: Date.now() + 300000, pass: "", done: false };
    signupFill();
    watch();
  }

  function signupFill() {
    const d = signup.d;
    const all = inputs(document, [], ["INPUT", "SELECT"]).filter(visible);
    let lastSet = null;
    const put = (el, v) => { set(el, el.maxLength > 0 ? v.slice(0, el.maxLength) : v); lastSet = el; };
    const mails = all.filter(isMail);

    const A = { ...ADDR0, ...(d.addr || {}) }, B = { ...BDAY0, ...(d.bday || {}) };
    const hasNumber = all.some((el) => el.tagName === "INPUT" && addrKind(el) === "number");
    const addrText = { street: hasNumber ? A.street : A.street + " " + A.number, number: A.number, postcode: A.postcode, city: A.city, state: A.state, country: A.country };
    const addrPick = { country: /^\s*(be|bel|bgm)\s*$|b[eé]lg/i, state: /brus|bruxel/i, city: /brus|bruxel/i };

    for (const el of all) {
      if (el.tagName === "SELECT") {
        // Only required selects: a date part, country, state or city.
        if (el.disabled || el.selectedIndex > 0 || !isRequired(el)) continue;
        const bp = bdayPart(el);
        const k = bp ? "" : addrKind(el);
        const opt = bp ? pickOption(el, bp, B) : addrPick[k] ? pickText(el, addrPick[k]) : null;
        if (opt) setSelect(el, opt);
        continue;
      }
      if (isMail(el)) { if (empty(el)) put(el, d.value); continue; }
      if (isUsername(el)) {
        // An alias that landed in a username box moves to the mail box when the form has one.
        if (empty(el) || (el.value === d.value && mails.length)) put(el, d.user);
        continue;
      }
      const type = attr(el, "type").toLowerCase();
      const numeric = (type === "tel" || type === "number") && !el.disabled && !el.readOnly;
      if (!isText(el) && type !== "date" && !numeric) continue;
      if (!empty(el)) continue;
      // The saved phone number (only sent when the user filled the sign-up from their saved data).
      if (d.phone && !el.disabled && !el.readOnly && (type === "tel" || /phone|\btel\b|gsm|mobile|mobiel|telefoon|tel[eé]fono|t[eé]l[eé]phone/i.test(attr(el, "name") + " " + attr(el, "id") + " " + labelText(el) + " " + ac(el)))) { put(el, d.phone); continue; }
      if (numeric) {
        const k = addrKind(el);
        if ((k === "postcode" || k === "number") && isRequired(el)) put(el, addrText[k]);
        continue;
      }
      if (!isRequired(el)) continue;
      const part = bdayPart(el);
      if (part) { put(el, part === "full" ? dateText(el, B) : partText(el, part, B)); continue; }
      const kind = nameKind(el);
      if (kind) { put(el, kind === "first" ? d.first : kind === "last" ? d.last : d.first + " " + d.last); continue; }
      const ak = addrKind(el);
      if (ak) put(el, addrText[ak]);
    }

    // Passwords: on sign-up pages only the new ones; one shared value cut to the tightest maxLength.
    const pws = all.filter((el) => isPassword(el) && !el.disabled && !el.readOnly);
    const fresh = pws.filter((el) => ac(el).includes("new-password"));
    const targets = fresh.length ? fresh : pws.filter((el) => ac(el).includes("current-password")).length ? [] : pws;
    if (!signup.pass) {
      let p = d.pass;
      for (const el of targets) if (el.maxLength > 0 && el.maxLength < p.length) p = p.slice(0, el.maxLength);
      if (targets.length) signup.pass = p;
    }
    for (const el of targets) if (!el.value) { set(el, signup.pass); lastSet = el; }

    for (const el of inputs(document, [])) {
      if (attr(el, "type").toLowerCase() !== "checkbox" || el.checked || el.disabled || ticked.has(el)) continue;
      // Judge by the box's own label; the surrounding text only when it has none (it may hold other boxes).
      const own = labelText(el) + " " + (el.closest("label")?.textContent || "");
      const t = own.trim() ? own : (el.parentElement?.textContent || "").slice(0, 300);
      if (!TERMS.test(t) || OPTIONAL.test(t)) continue;
      if (!visible(el) && !(el.parentElement && visible(el.parentElement))) continue;
      ticked.add(el);
      el.click();
    }

    if (lastSet) lastSet.blur();
    if (!signup.done && signup.pass && targets.some((el) => el.value === signup.pass)) {
      signup.done = true;
      sent = d.value + "\n" + signup.pass;
      connect();
      if (port) port.postMessage({ type: "signed", origin: location.origin, pass: signup.pass });
    }
  }


  // --- Page options: cookie-banner rejection, forced dark, playback speed (all set by the app) ---

  const REJECT = /^\s*(reject|decline|deny|refuse|disagree|weigeren|afwijzen|alles weigeren|alles afwijzen|alle ablehnen|ablehnen|tout refuser|refuser|rechazar|rifiuta|rejeitar|continuer sans accepter|continue without accepting|only (strictly )?(necessary|essential|required)|(use |accept )?(only )?(necessary|essential|required) (cookies )?only|alleen (noodzakelijk|functioneel|essenti)|nur (notwendige|essenzielle|erforderliche)|uniquement (les )?(n[ée]cessaires|essentiels)|necessary only|essential only)/i;
  const CONSENT = /cookie|consent|gdpr|privacy|tracking|cmp|didomi|onetrust|cybot|usercentrics|sp_message|qc-cmp|truste|osano|klaro|tarteaucitron|toestemming|einwilligung/i;
  const CONSENT_TEXT = /cookie|consent|privacy|gdpr|toestemming|einwilligung/i;
  // Buttons that only ever mean "reject all".
  const CMP_BUTTONS = [
    "#onetrust-reject-all-handler", ".ot-pc-refuse-all-handler", "#CybotCookiebotDialogBodyButtonDecline",
    "#CybotCookiebotDialogBodyLevelButtonLevelOptinDeclineAll", "[data-testid='uc-deny-all-button']",
    "#didomi-notice-disagree-button", ".didomi-continue-without-agreeing", ".sp_choice_type_REJECT_ALL",
    ".cmpboxbtnno", "#truste-consent-required", ".fc-cta-do-not-consent", ".osano-cm-denyAll",
    ".cky-btn-reject", "#cookie_action_close_header_reject", ".cc-deny", "#tarteaucitronAllDenied2",
    ".klaro .cn-decline", "[data-cookiefirst-action='reject']", ".iubenda-cs-reject-btn",
  ];
  // Selectors that also match other buttons (Quantcast's secondary button can be "More options", Google's form holds Accept too): the label must read as a rejection.
  const CMP_LABELLED = [
    ".qc-cmp2-summary-buttons button[mode='secondary']", ".qc-cmp2-footer button",
    "form[action*='consent.google'] button", "form[action*='consent.youtube'] button",
    "#sp_message_container button", "[class*='sp_choice_type'] button",
  ];
  const BANNER_SEL = "[id*='cookie' i],[class*='cookie' i],[id*='consent' i],[class*='consent' i],[id*='gdpr' i],[class*='gdpr' i],[id*='cmp' i],[class*='cmp-' i]";
  let page = {};
  let cookieUntil = 0;
  let cookieDone = false;
  let cookieClicks = 0;
  let cookieObs = null;
  let cookieSeen = 0;
  const clicked = new WeakSet();

  function visible(el) {
    if (!el || !el.getClientRects().length) return false;
    const st = getComputedStyle(el);
    return st.visibility !== "hidden" && st.display !== "none" && +st.opacity !== 0;
  }

  function inBanner(el) {
    for (let n = el, i = 0; n && n !== document.body && i < 12; n = n.parentElement, i++) {
      if (CONSENT.test((n.id || "") + " " + (typeof n.className === "string" ? n.className : "") + " " + (n.getAttribute("aria-label") || ""))) return true;
    }
    // Consent iframes (Sourcepoint, Google) hold nothing but the dialog: judge by the frame's own text.
    if (!TOP) return document.body.textContent.length < 6000 && CONSENT_TEXT.test(document.body.textContent);
    // Banners without telling ids: a small container whose text talks about cookies.
    const box = el.closest("div,section,aside,dialog,form,footer");
    return !!box && box.textContent.length < 3000 && CONSENT_TEXT.test(box.textContent);
  }

  const labelOf = (el) => (el.value || el.textContent || el.getAttribute("aria-label") || "").trim();

  function findReject() {
    for (const sel of CMP_BUTTONS) {
      let el = null;
      try { el = document.querySelector(sel); } catch { /* bad selector */ }
      if (visible(el) && !clicked.has(el)) return el;
    }
    for (const sel of CMP_LABELLED) {
      for (const el of document.querySelectorAll(sel)) {
        if (REJECT.test(labelOf(el)) && visible(el) && !clicked.has(el)) return el;
      }
    }
    for (const el of document.querySelectorAll("button, a[role=button], [role=button], input[type=button], input[type=submit], a")) {
      const label = labelOf(el);
      if (label.length > 60 || !REJECT.test(label)) continue;
      if (visible(el) && !clicked.has(el) && inBanner(el)) return el;
    }
    return null;
  }

  // Last resort when no reject button exists: hide the fixed-position consent dialog and give the page its scroll back.
  function hideBanners() {
    let hidden = false;
    for (const el of document.querySelectorAll(BANNER_SEL)) {
      if (el === document.body || el === document.documentElement || el.dataset.lodicaHidden) continue;
      if (!visible(el)) continue;
      const pos = getComputedStyle(el).position;
      if (pos !== "fixed" && pos !== "sticky") continue;
      // A sticky header or menu that merely mentions privacy is not a consent dialog: hiding it would take the page's own buttons away.
      if (el.closest("header,nav") || el.querySelectorAll("a").length > 8) continue;
      const text = el.textContent;
      if (text.length > 4000 || !CONSENT_TEXT.test(text) || !el.querySelector("button, a, input")) continue;
      el.dataset.lodicaHidden = "1";
      el.style.setProperty("display", "none", "important");
      hidden = true;
    }
    if (hidden) {
      for (const e of [document.documentElement, document.body]) {
        if (e && /hidden|clip/.test(getComputedStyle(e).overflow)) e.style.setProperty("overflow", "auto", "important");
      }
    }
    return hidden;
  }

  function rejectCookies() {
    if (cookieDone || !page.cookies) return;
    const hit = findReject();
    if (hit) {
      cookieDone = true;
      clicked.add(hit);
      hit.click();
      // A second dialog (preferences step, late banner) may follow: allow a few more clicks.
      if (++cookieClicks < 3) setTimeout(() => { cookieDone = false; }, 1500);
      return;
    }
    if (!TOP) return;
    // No reject button after a few seconds: the banner probably has none we know, so hide it.
    if (!cookieSeen) { if (document.querySelector(BANNER_SEL)) cookieSeen = Date.now(); return; }
    if (Date.now() - cookieSeen > 3000) hideBanners();
  }

  function watchCookies() {
    if (!page.cookies || cookieObs) return;
    cookieUntil = Date.now() + 60000;
    rejectCookies();
    let queued = false;
    cookieObs = new MutationObserver(() => {
      if (Date.now() > cookieUntil) { cookieObs.disconnect(); return; }
      if (queued) return;
      queued = true;
      setTimeout(() => { queued = false; rejectCookies(); }, Date.now() < cookieUntil - 50000 ? 250 : 1500);
    });
    cookieObs.observe(document.documentElement, { childList: true, subtree: true });
    // The hide fallback waits on a timer too: a banner that never mutates again must still go.
    const tick = setInterval(() => { if (Date.now() > cookieUntil) clearInterval(tick); else rejectCookies(); }, 2000);
  }

  function luminance(c) {
    const p = parseRgb(c);
    if (!p || p[3] < 0.1) return -1;
    return (0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]) / 255;
  }

  // Force dark: a hue-preserving lightness remap. Each element's computed text, background and border
  // colours are converted to HSL and only the lightness is changed (backgrounds go dark, text goes light),
  // so a blue stays blue. Images, video, canvas, iframes and svg internals are never touched. Pages that
  // already ship a dark mode are skipped. Remapped values are written as inline !important styles, with
  // the previous inline values remembered so that switching the option off restores the page exactly.
  const DARK_PROPS = ["color", "background-color", "border-top-color", "border-right-color", "border-bottom-color", "border-left-color"];
  const DARK_SKIP = new Set(["IMG", "VIDEO", "CANVAS", "PICTURE", "IFRAME", "EMBED", "OBJECT", "SOURCE", "SCRIPT", "STYLE", "LINK", "META", "HEAD", "TITLE", "NOSCRIPT", "BR", "WBR"]);
  const DARK_MAX = 8000; // shortcut: big or churning pages (apps, benchmarks) stop recolouring past this, to keep the main thread free
  let darkRecs = new WeakMap();
  let darkTouched = [];
  let darkObs = null;
  let darkAttrObs = null;
  let darkQueue = [];
  let darkTimer = 0;
  let darkCount = 0;

  // Modern colour syntaxes (oklch, lab, color-mix, color()) are read back through a 1px canvas.
  let colCtx = null;
  const colCache = new Map();
  function parseRgb(c) {
    const m = /^rgba?\(\s*(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)(?:[,\s/]+([\d.]+%?))?/.exec(c || "");
    if (m) {
      let a = 1;
      if (m[4] !== undefined) a = m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      return [Math.round(+m[1]), Math.round(+m[2]), Math.round(+m[3]), a];
    }
    if (!c || c === "transparent" || !/^(oklch|oklab|lab|lch|color|hwb|hsl|hsla|#)/i.test(c)) return null;
    if (colCache.has(c)) return colCache.get(c);
    let out = null;
    try {
      if (!colCtx) { const cv = document.createElement("canvas"); cv.width = cv.height = 1; colCtx = cv.getContext("2d", { willReadFrequently: true }); }
      colCtx.clearRect(0, 0, 1, 1);
      colCtx.fillStyle = "#000";
      colCtx.fillStyle = c;
      colCtx.fillRect(0, 0, 1, 1);
      const d = colCtx.getImageData(0, 0, 1, 1).data;
      out = [d[0], d[1], d[2], d[3] / 255];
    } catch (e) { out = null; }
    if (colCache.size > 500) colCache.clear();
    colCache.set(c, out);
    return out;
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    if (mx === mn) return [0, 0, l];
    const d = mx - mn;
    const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    let h;
    if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return [h * 60, s, l];
  }

  function remapColor(c, kind) {
    const p = parseRgb(c);
    if (!p) return null;
    const hsl = rgbToHsl(p[0], p[1], p[2]);
    let l = hsl[2], s = hsl[1];
    if (kind === "bg" && s > 0.3 && l > 0.15 && l < 0.75) { l = Math.min(0.6, l * 1.15 + 0.05); } // accent fills (buttons, badges) keep their tint instead of sinking into the dark page
    else if (kind === "bg") { l = l >= 0.5 ? 0.1 + (1 - l) * 0.3 : Math.max(0.08, l * 0.6); s *= 0.85; }
    else if (kind === "text") { if (l < 0.6) l = 0.64 + (1 - l) * 0.3; } // light text (white on a button) stays as it is
    else { l = 0.2 + (1 - l) * 0.28; s *= 0.85; }
    const rgb = hslToRgb(hsl[0], s, l);
    return { css: "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + "," + p[3] + ")", rgb };
  }

  function hslToRgb(h, s, l) {
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => Math.round((l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))) * 255);
    return [f(0), f(8), f(4)];
  }

  // True when the page already styles itself for a dark scheme.
  function pageIsDark() {
    const bg = [document.body, document.documentElement].map((e) => e && luminance(getComputedStyle(e).backgroundColor)).find((l) => l >= 0);
    if (bg !== undefined && bg < 0.4) return true;
    const meta = document.querySelector("meta[name='color-scheme']");
    if (meta && /\bdark\b/i.test(meta.content || "")) return true;
    if (/\bdark\b/.test(getComputedStyle(document.documentElement).colorScheme || "")) return true;
    // A dark media rule in a sheet is no proof: most light sites ship one that is not active here.
    return false;
  }

  function rl(c) {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  }
  function contrast(a, b) {
    const x = rl(a), y = rl(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  function lum(c) { return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255; }

  function darkSet(el, prop, value) {
    let rec = darkRecs.get(el);
    if (!rec.saved) { rec.saved = {}; darkTouched.push(new WeakRef(el)); }
    if (!(prop in rec.saved)) rec.saved[prop] = [el.style.getPropertyValue(prop), el.style.getPropertyPriority(prop)];
    el.style.setProperty(prop, value, "important");
  }

  function darkElement(el, parentRec) {
    const rec = { oc: null, nc: null, bg: null, keep: false, saved: null };
    // oc is the original text colour as [r,g,b], nc the remapped one (null when left alone).
    darkRecs.set(el, rec);
    if (DARK_SKIP.has(el.tagName)) { rec.keep = true; return; }
    const root = el === document.documentElement || el === document.body;
    const cs = getComputedStyle(el);
    const col = (parseRgb(cs.color) || [0, 0, 0, 1]).slice(0, 3);
    const same = (a, b) => !!a && !!b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
    rec.oc = col;
    if (parentRec && parentRec.keep && !root) { rec.keep = true; return; }
    const bgImg = cs.backgroundImage !== "none";
    if (bgImg && !root) {
      const g = !/url\(/.test(cs.backgroundImage) && parseRgb((cs.backgroundImage.match(/rgba?\([^)]*\)/) || [""])[0]);
      if (!g) { rec.keep = true; return; }
      // A plain gradient is not a picture: keep this element as is, but let its children adapt to the gradient colour.
      rec.nc = col;
      rec.bg = g.slice(0, 3);
      return;
    }
    if (parentRec && (parentRec.nc ? same(parentRec.nc, col) : same(parentRec.oc, col))) {
      // Inherited from the parent, which already carries the new colour (or keeps the old one).
      rec.oc = parentRec.oc;
      rec.nc = parentRec.nc;
    } else {
      const nc = remapColor(cs.color, "text");
      if (nc) { darkSet(el, "color", nc.css); rec.nc = nc.rgb; }
    }
    const bg = parseRgb(cs.backgroundColor);
    if (bg && bg[3] > 0.5) {
      const nb = remapColor(cs.backgroundColor, "bg");
      darkSet(el, "background-color", nb.css);
      rec.bg = nb.rgb;
    } else {
      if (bg && bg[3] > 0) darkSet(el, "background-color", remapColor(cs.backgroundColor, "bg").css);
      else if (el === document.documentElement) darkSet(el, "background-color", "hsl(0,0%,10%)");
      rec.bg = (parentRec && parentRec.bg) || [26, 26, 26];
    }
    // Keep text readable on its background: when the contrast is low, flip it to light or dark,
    // keeping the hue (black becomes white on a dark background, white becomes black on a light one).
    const tc = rec.nc || rec.oc;
    if (tc && rec.bg && contrast(tc, rec.bg) < 3.5) {
      const h = rgbToHsl(tc[0], tc[1], tc[2]);
      const dark = lum(rec.bg) < 0.45;
      const rgb = hslToRgb(h[0], h[1], dark ? Math.max(0.78, 1 - h[2]) : Math.min(0.15, 1 - h[2]));
      darkSet(el, "color", "rgb(" + rgb.join(",") + ")");
      rec.nc = rgb;
    }
    for (const side of ["top", "right", "bottom", "left"]) {
      if (cs.getPropertyValue("border-" + side + "-style") === "none" || parseFloat(cs.getPropertyValue("border-" + side + "-width")) === 0) continue;
      const bc = remapColor(cs.getPropertyValue("border-" + side + "-color"), "border");
      if (bc) darkSet(el, "border-" + side + "-color", bc.css);
    }
  }

  function darkWalk(root) {
    const parents = (n) => (n.parentElement && darkRecs.get(n.parentElement)) || null;
    const visit = (el) => {
      if (darkCount >= DARK_MAX || darkRecs.has(el)) return;
      darkCount++;
      darkElement(el, parents(el));
    };
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
      acceptNode: (n) => (n.namespaceURI === "http://www.w3.org/2000/svg" && n.localName !== "svg" ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    const list = [];
    if (root.nodeType === 1) list.push(root);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) list.push(n);
    return list.map((el) => () => visit(el));
  }

  function darkPump() {
    darkTimer = 0;
    if (!page.dark) return;
    const t0 = performance.now();
    while (darkQueue.length && performance.now() - t0 < 12) darkQueue.shift()();
    if (darkQueue.length) darkTimer = setTimeout(darkPump, 16);
  }

  function darkEnqueue(root) {
    for (const job of darkWalk(root)) darkQueue.push(job);
    if (!darkTimer) darkTimer = setTimeout(darkPump, 0);
  }

  function darkStop() {
    if (darkObs) { darkObs.disconnect(); darkObs = null; }
    if (darkAttrObs) { darkAttrObs.disconnect(); darkAttrObs = null; }
    clearTimeout(darkTimer); darkTimer = 0;
    darkQueue = [];
    for (const ref of darkTouched) {
      const el = ref.deref();
      const rec = el && darkRecs.get(el);
      if (!rec || !rec.saved) continue;
      for (const prop in rec.saved) {
        const [v, pri] = rec.saved[prop];
        if (v) el.style.setProperty(prop, v, pri); else el.style.removeProperty(prop);
      }
    }
    darkTouched = [];
    darkRecs = new WeakMap();
    darkCount = 0;
  }

  function applyDark() {
    if (!TOP) return;
    let st = document.getElementById("lodica-dark");
    const want = !!page.dark;
    const pre = document.getElementById("lodica-predark");
    // The early style would make every page look dark, so measure without it and put it back if the site is dark.
    if (pre) pre.remove();
    if (want && !st) {
      if (pageIsDark()) return; // the site brings its own dark mode, so the early style stays removed
      st = document.createElement("style");
      st.id = "lodica-dark";
      st.textContent = "html{color-scheme:dark!important}";
      (document.head || document.documentElement).appendChild(st);
      darkEnqueue(document.documentElement);
      let pending = new Set();
      let queued = false;
      darkObs = new MutationObserver((muts) => {
        if (darkCount >= DARK_MAX) { darkObs.disconnect(); if (darkAttrObs) darkAttrObs.disconnect(); return; }
        for (const m of muts) for (const n of m.addedNodes) if (n.nodeType === 1) pending.add(n);
        if (queued || !pending.size) return;
        queued = true;
        setTimeout(() => {
          queued = false;
          const nodes = [...pending];
          pending = new Set();
          for (const n of nodes) if (n.isConnected) darkEnqueue(n);
        }, 200);
      });
      darkObs.observe(document.documentElement, { childList: true, subtree: true });
      darkAttrObs = new MutationObserver((muts) => {
        if (darkCount >= DARK_MAX) { darkAttrObs.disconnect(); return; }
        for (const m of muts) {
          const el = m.target;
          const rec = darkRecs.get(el);
          if (!rec || !el.isConnected) continue;
          if (rec.saved) for (const prop in rec.saved) {
            const [v, pri] = rec.saved[prop];
            if (v) el.style.setProperty(prop, v, pri); else el.style.removeProperty(prop);
          }
          darkRecs.delete(el);
          darkCount--;
          darkQueue.push(() => { if (el.isConnected && !darkRecs.has(el)) { darkCount++; darkElement(el, el.parentElement && darkRecs.get(el.parentElement) || null); } });
        }
        if (!darkTimer) darkTimer = setTimeout(darkPump, 0);
      });
      darkAttrObs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"], subtree: true });
    } else if (!want && st) {
      st.remove();
      darkStop();
    }
  }

  function applySpeed(el) {
    const r = +page.speed || 1;
    for (const m of el ? [el] : document.querySelectorAll("video, audio")) {
      if (m.playbackRate !== r) m.playbackRate = r;
    }
  }
  document.addEventListener("play", (e) => { if (page.speed && page.speed !== 1) applySpeed(e.target); }, true);
  document.addEventListener("ratechange", (e) => {
    const r = +page.speed || 1;
    if (r !== 1 && Math.abs(e.target.playbackRate - r) > 0.01 && e.target.playbackRate === 1) e.target.playbackRate = r;
  }, true);

  // Video quality (#35): YouTube only, through its player API. A per-site value beats the global default.
  const YT = /(^|\.)(youtube\.com|youtube-nocookie\.com)$/.test(location.hostname);
  const QUALITY = [[144, "tiny"], [240, "small"], [360, "medium"], [480, "large"], [720, "hd720"],
    [1080, "hd1080"], [1440, "hd1440"], [2160, "hd2160"]];
  function qualityTarget() {
    const qs = page.qualities || {};
    let h = location.hostname.replace(/^(www|m)\./, "");
    while (h) {
      if (qs[h]) return +qs[h];
      const i = h.indexOf(".");
      h = i < 0 ? "" : h.slice(i + 1);
    }
    return +page.quality || 720;
  }
  let qualityTimer = 0;
  function applyQuality(tries) {
    if (!YT) return;
    const want = qualityTarget();
    try {
      localStorage.setItem("yt-player-quality", JSON.stringify({
        data: JSON.stringify({ quality: want, previousQuality: want }),
        expiration: Date.now() + 31536000000, creation: Date.now(),
      }));
    } catch (e) { /* storage blocked */ }
    webFrame.executeJavaScript('(()=>{const p=document.getElementById("movie_player");try{return p&&p.getAvailableQualityLevels?Array.from(p.getAvailableQualityLevels()):[]}catch(e){return []}})()')
      .then((levels) => pickQuality(levels || [], want, tries), () => pickQuality([], want, tries));
  }
  function pickQuality(levels, want, tries) {
    if (!levels.length) {
      if ((tries || 0) < 10) { clearTimeout(qualityTimer); qualityTimer = setTimeout(() => applyQuality((tries || 0) + 1), 800); }
      return;
    }
    const known = QUALITY.filter(([, n]) => levels.includes(n));
    if (!known.length) return;
    const pick = (known.filter(([px]) => px <= want).pop() || known[0])[1];
    const q = JSON.stringify(pick);
    webFrame.executeJavaScript('(()=>{const p=document.getElementById("movie_player");try{if(!p||p.getPlaybackQuality&&p.getPlaybackQuality()===' + q +
      ')return;if(p.setPlaybackQualityRange)p.setPlaybackQualityRange(' + q + ',' + q + ');if(p.setPlaybackQuality)p.setPlaybackQuality(' + q + ')}catch(e){}})()').catch(() => {});
  }
  if (YT) {
    document.addEventListener("loadeddata", () => applyQuality(), true);
    document.addEventListener("play", () => applyQuality(), true);
    document.addEventListener("yt-navigate-finish", () => applyQuality(), true);
  }

  // --- Math answer: select an equation and the result shows above it ---

  // lodica:math:start
  function calc(src) {
    let s = String(src).trim().replace(/\s*=\s*\??\s*$/, "");
    if (!s || s.length > 200 || !/\d/.test(s)) return null;
    s = s.replace(/[×·⋅]/g, "*").replace(/÷/g, "/").replace(/[−–—]/g, "-").replace(/ /g, " ");
    s = s.replace(/(?<=[\d)])\s*x\s*(?=[\d(])/gi, "*").replace(/\*\*/g, "^");
    if (!/^[\d\s.,+\-*/^%()a-z]+$/i.test(s)) return null;
    if (/^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/.test(s) || /^\+?[\d\s()-]{7,}$/.test(s) && !/[+*/^%]/.test(s)) return null;
    if (!/[+\-*/^%]|sqrt|pi/i.test(s)) return null;
    if (/^-?[\d.,]+(?:\s*-\s*[\d.,]+)$/.test(s) && !/\s/.test(s)) return null;
    // 1,234.5 and 1.234,5 both read as one number; a lone comma is a decimal comma
    s = s.replace(/\d[\d.,]*/g, (n) => {
      const c = n.lastIndexOf(","), d = n.lastIndexOf(".");
      if (c < 0) return n;
      if (d >= 0) return c > d ? n.replace(/\./g, "").replace(",", ".") : n.replace(/,/g, "");
      return /^\d{1,3}(,\d{3})+$/.test(n) ? n.replace(/,/g, "") : n.replace(",", ".");
    });
    const t = s.match(/\d+\.?\d*|\.\d+|sqrt|pi|[+\-*/^%()]|\s+/gi);
    if (!t || t.join("") !== s) return null;
    const tk = t.filter((x) => !/^\s+$/.test(x));
    let i = 0, ops = 0;
    const peek = () => tk[i];
    function expr() {
      let v = term();
      while (peek() === "+" || peek() === "-") { const o = tk[i++]; const r = term(); v = o === "+" ? v + r : v - r; ops++; }
      return v;
    }
    function term() {
      let v = unary();
      while (peek() === "*" || peek() === "/") { const o = tk[i++]; const r = unary(); v = o === "*" ? v * r : v / r; ops++; }
      return v;
    }
    function unary() {
      if (peek() === "-") { i++; return -unary(); }
      if (peek() === "+") { i++; return unary(); }
      return power();
    }
    function power() {
      const b = post();
      if (peek() === "^") { i++; const e = unary(); ops++; return Math.pow(b, e); }
      return b;
    }
    function post() {
      let v = atom();
      while (peek() === "%") { i++; v = v / 100; ops++; }
      return v;
    }
    function atom() {
      const x = tk[i++];
      if (x === undefined) throw 0;
      if (x === "(") { const v = expr(); if (tk[i++] !== ")") throw 0; return v; }
      if (/^sqrt$/i.test(x)) { ops++; const v = atom(); return Math.sqrt(v); }
      if (/^pi$/i.test(x)) return Math.PI;
      if (/^[\d.]/.test(x)) return parseFloat(x);
      throw 0;
    }
    let v;
    try { v = expr(); if (i !== tk.length) return null; } catch (e) { return null; }
    if (!ops || typeof v !== "number" || !isFinite(v)) return null;
    if (Math.abs(v) >= 1e15 || (v !== 0 && Math.abs(v) < 1e-9)) return v.toExponential(6).replace(/\.?0+e/, "e");
    return String(Number(v.toPrecision(12)));
  }

  // "3x - 24 = -6" -> "x = 6"; one letter unknown, degree 1 or 2
  function solve(src) {
    let s = String(src).trim().replace(/[−–—]/g, "-").replace(/[×·⋅]/g, "*").replace(/÷/g, "/").replace(/\*\*/g, "^");
    if (s.length > 120 || (s.match(/=/g) || []).length !== 1) return null;
    const [l, r] = s.split("=");
    if (!l.trim() || !r.trim()) return null;
    const vars = new Set((s.replace(/sqrt|pi/gi, "").match(/[a-z]/gi) || []).map((c) => c.toLowerCase()));
    if (vars.size !== 1) return null;
    const v = [...vars][0];
    if (!/^[\d\s.,+\-*/^%()a-z=]+$/i.test(s) || !/\d/.test(s)) return null;
    const side = (t, x) => t.replace(/sqrt|pi/gi, (m) => "\0" + m.toLowerCase() + "\0")
      .replace(new RegExp(v, "gi"), "\u0001")
      .replace(/(?<=[\d)])\s*(?=\u0001)/g, "*").replace(/(?<=\u0001)\s*(?=[\d(])/g, "*").replace(/\u0001\s*(?=\u0001)/g, "\u0001*")
      .replace(/\u0001/g, "(" + x + ")").replace(/\0/g, "").replace(/(?<=[\d)])\s*(?=\()/g, "*");
    const f = (x) => {
      const a = calc("(" + side(l, x) + ")-(" + side(r, x) + ")");
      return a == null ? NaN : Number(a);
    };
    const f0 = f(0), f1 = f(1), f2 = f(2), f3 = f(3);
    if (![f0, f1, f2, f3].every(isFinite)) return null;
    const A = (f2 - 2 * f1 + f0) / 2, B = f1 - f0 - A, C = f0;
    const tol = 1e-7 * (1 + Math.abs(f0) + Math.abs(f1) + Math.abs(f2));
    if (Math.abs(A * 9 + B * 3 + C - f3) > tol) return null;
    const fmt = (n) => String(Number(n.toPrecision(10)));
    const eps = 1e-9;
    if (Math.abs(A) < eps) {
      if (Math.abs(B) < eps) return null;
      return v + " = " + fmt(-C / B);
    }
    const D = B * B - 4 * A * C;
    if (D < -eps) return null;
    if (Math.abs(D) <= eps) return v + " = " + fmt(-B / (2 * A));
    const q = Math.sqrt(D), x1 = (-B - q) / (2 * A), x2 = (-B + q) / (2 * A);
    const [p, o] = x1 < x2 ? [x1, x2] : [x2, x1];
    return v + " = " + fmt(p) + " or " + fmt(o);
  }
  // "n=m/M" -> ["m = n*M", "M = m/n"]; every single-letter variable that occurs once, solved for in turn
  function rearrange(src) {
    const s = String(src).trim().replace(/[−–—]/g, "-").replace(/[×·⋅]/g, "*").replace(/÷/g, "/").replace(/\*\*/g, "^");
    if (s.length > 80 || (s.match(/=/g) || []).length !== 1) return null;
    const sides = s.split("=");
    if (!sides[0].trim() || !sides[1].trim()) return null;
    const parse = (t) => {
      const tk = t.match(/\d+\.?\d*|\.\d+|sqrt|[a-z]|[+\-*/^()]|\s+/gi);
      if (!tk || tk.join("") !== t) return null;
      const k = tk.filter((x) => !/^\s+$/.test(x));
      let i = 0;
      const isOperand = (x) => x !== undefined && (/^[\d.a-z]/i.test(x) || x === "(");
      const expr = () => {
        let a = term();
        while (k[i] === "+" || k[i] === "-") { const o = k[i++]; a = { o, a, b: term() }; }
        return a;
      };
      const term = () => {
        let a = unary();
        for (;;) {
          if (k[i] === "*" || k[i] === "/") { const o = k[i++]; a = { o, a, b: unary() }; }
          else if (isOperand(k[i])) a = { o: "*", a, b: unary() };
          else return a;
        }
      };
      const unary = () => (k[i] === "-" ? (i++, { o: "neg", a: unary() }) : power());
      const power = () => { const b = atom(); if (k[i] === "^") { i++; return { o: "^", a: b, b: unary() }; } return b; };
      const atom = () => {
        const x = k[i++];
        if (x === undefined) throw 0;
        if (x === "(") { const e = expr(); if (k[i++] !== ")") throw 0; return e; }
        if (x.toLowerCase() === "sqrt") return { o: "sqrt", a: atom() };
        if (/^[\d.]/.test(x)) return { n: parseFloat(x) };
        if (/^[a-z]$/i.test(x)) return { v: x };
        throw 0;
      };
      try { const e = expr(); return i === k.length ? e : null; } catch (e) { return null; }
    };
    const L = parse(sides[0]), R = parse(sides[1]);
    if (!L || !R) return null;
    const has = (n, x) => n.v === x || (!!n.o && (has(n.a, x) || (!!n.b && has(n.b, x))));
    const count = (n, x) => (n.v === x ? 1 : n.o ? count(n.a, x) + (n.b ? count(n.b, x) : 0) : 0);
    const names = [];
    const walk = (n) => { if (n.v && !names.includes(n.v)) names.push(n.v); if (n.o) { walk(n.a); if (n.b) walk(n.b); } };
    walk(L); walk(R);
    if (names.length < 2) return null;
    const mk = (o, a, b) => {
      if (o === "neg" && a.n !== undefined) return { n: -a.n };
      if (b && a.n !== undefined && b.n !== undefined && o !== "^") return { n: o === "+" ? a.n + b.n : o === "-" ? a.n - b.n : o === "*" ? a.n * b.n : a.n / b.n };
      if (o === "*" && (a.n === 1 || b.n === 1)) return a.n === 1 ? b : a;
      if (o === "/" && b.n === 1) return a;
      return b ? { o, a, b } : { o, a };
    };
    const prec = { "+": 1, "-": 1, "*": 2, "/": 2, neg: 1, "^": 4 };
    const pr = (n, min) => {
      if (n.v) return n.v;
      if (n.n !== undefined) return n.n < 0 && min > 0 ? "(" + n.n + ")" : String(Number(n.n.toPrecision(10)));
      let t;
      if (n.o === "sqrt") return "sqrt(" + pr(n.a, 0) + ")";
      if (n.o === "neg") t = "-" + pr(n.a, 3);
      else if (n.o === "^") t = pr(n.a, 5) + "^" + pr(n.b, 4);
      else t = pr(n.a, prec[n.o]) + (n.o === "*" || n.o === "/" ? n.o : " " + n.o + " ") + pr(n.b, n.o === "-" ? 2 : n.o === "/" ? 3 : prec[n.o]);
      return prec[n.o] < min ? "(" + t + ")" : t;
    };
    const out = [];
    const norm = (t) => t.replace(/\s+/g, "");
    for (const x of names) {
      if (count(L, x) + count(R, x) !== 1) continue;
      let lhs = has(L, x) ? L : R, rhs = has(L, x) ? R : L, ok = true;
      while (ok && lhs.v !== x) {
        const inA = has(lhs.a, x);
        if (lhs.o === "neg") { rhs = mk("neg", rhs); lhs = lhs.a; }
        else if (lhs.o === "sqrt") { rhs = mk("^", rhs, { n: 2 }); lhs = lhs.a; }
        else if (lhs.o === "+") { rhs = mk("-", rhs, inA ? lhs.b : lhs.a); lhs = inA ? lhs.a : lhs.b; }
        else if (lhs.o === "-") { rhs = inA ? mk("+", rhs, lhs.b) : mk("-", lhs.a, rhs); lhs = inA ? lhs.a : lhs.b; }
        else if (lhs.o === "*") { rhs = mk("/", rhs, inA ? lhs.b : lhs.a); lhs = inA ? lhs.a : lhs.b; }
        else if (lhs.o === "/") { rhs = inA ? mk("*", rhs, lhs.b) : mk("/", lhs.a, rhs); lhs = inA ? lhs.a : lhs.b; }
        else if (lhs.o === "^" && inA && lhs.b.n !== undefined && lhs.b.n !== 0) {
          rhs = lhs.b.n === 2 ? { o: "sqrt", a: rhs } : mk("^", rhs, mk("/", { n: 1 }, lhs.b)); lhs = lhs.a;
        } else ok = false;
      }
      if (!ok) continue;
      const line = x + " = " + pr(rhs, 0);
      if (norm(line) !== norm(s)) out.push(line);
    }
    return out.length ? out : null;
  }
  // "f(x) = 3x + 14" or "y = x^2" -> { v, f } where f maps the unknown to a number
  function graphOf(src) {
    const s = String(src).trim().replace(/[−–—]/g, "-").replace(/[×·⋅]/g, "*").replace(/÷/g, "/").replace(/\*\*/g, "^");
    const m = /^(?:[a-z]\s*\(\s*([a-z])\s*\)|y)\s*=\s*([^=]+)$/i.exec(s);
    if (!m || s.length > 120) return null;
    const e = m[2].trim();
    const vars = new Set((e.replace(/sqrt|pi/gi, "").match(/[a-z]/gi) || []).map((c) => c.toLowerCase()));
    const v = m[1] ? m[1].toLowerCase() : [...vars][0] || "x";
    if (vars.size > 1 || (vars.size === 1 && !vars.has(v)) || !vars.size) return null;
    if (!/^[\d\s.,+\-*/^%()a-z]+$/i.test(e)) return null;
    const sub = (x) => e.replace(/sqrt/gi, "\u0002").replace(/pi/gi, "\u0003")
      .replace(new RegExp(v, "gi"), "\u0001")
      .replace(/(?<=[\d)])\s*(?=\u0001)/g, "*").replace(/(?<=\u0001)\s*(?=[\d(])/g, "*").replace(/\u0001\s*(?=\u0001)/g, "\u0001*")
      .replace(/\u0001/g, "(" + x + ")").replace(/\u0002/g, "sqrt").replace(/\u0003/g, "pi").replace(/(?<=[\d)])\s*(?=\()/g, "*");
    const f = (x) => { const a = calc("(" + sub(x) + ")+0"); return a == null ? NaN : Number(a); };
    if (!isFinite(f(1)) && !isFinite(f(2)) && !isFinite(f(0.5))) return null;
    return { v, f };
  }

  function drawGraph(g) {
    const W = 260, H = 180, c = document.createElement("canvas");
    c.width = W * 2; c.height = H * 2;
    c.style.cssText = "display:block;width:" + W + "px;height:" + H + "px;border-radius:6px;background:#111";
    const k = c.getContext("2d");
    k.scale(2, 2);
    const xs = [], ys = [];
    for (let i = 0; i <= 240; i++) { const x = -10 + i / 12; xs.push(x); ys.push(g.f(x)); }
    const fin = ys.filter(isFinite).sort((a, b) => a - b);
    if (!fin.length) return null;
    let lo = fin[0], hi = fin[fin.length - 1];
    if (hi - lo > 200) { lo = fin[Math.floor(fin.length * 0.05)]; hi = fin[Math.ceil(fin.length * 0.95) - 1]; }
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.1; lo -= pad; hi += pad;
    const px = (x) => (x + 10) / 20 * W, py = (y) => H - (y - lo) / (hi - lo) * H;
    k.strokeStyle = "#555"; k.lineWidth = 1; k.beginPath();
    if (lo < 0 && hi > 0) { k.moveTo(0, py(0)); k.lineTo(W, py(0)); }
    k.moveTo(px(0), 0); k.lineTo(px(0), H); k.stroke();
    k.fillStyle = "#aaa"; k.font = "10px system-ui,sans-serif";
    k.fillText(String(Number(hi.toPrecision(3))), 3, 11);
    k.fillText(String(Number(lo.toPrecision(3))), 3, H - 4);
    k.strokeStyle = "#F59E0B"; k.lineWidth = 2; k.beginPath();
    let pen = false;
    for (let i = 0; i < xs.length; i++) {
      const y = ys[i];
      if (!isFinite(y) || y < lo - (hi - lo) || y > hi + (hi - lo)) { pen = false; continue; }
      if (pen) k.lineTo(px(xs[i]), py(y)); else { k.moveTo(px(xs[i]), py(y)); pen = true; }
    }
    k.stroke();
    // where the line crosses y = 0 (x intercepts, found by bisection) and x = 0
    const pts = [];
    for (let i = 0; i < xs.length - 1 && pts.length < 4; i++) {
      let a = xs[i], b = xs[i + 1], fa = ys[i], fb = ys[i + 1];
      if (!isFinite(fa) || !isFinite(fb)) continue;
      if (fa === 0) { pts.push([a, 0]); continue; }
      if (fa * fb > 0) continue;
      if (Math.abs(fa) > 1e6 || Math.abs(fb) > 1e6) continue;
      for (let n = 0; n < 40; n++) { const m = (a + b) / 2, fm = g.f(m); if (!isFinite(fm)) break; if (fa * fm <= 0) { b = m; fb = fm; } else { a = m; fa = fm; } }
      pts.push([(a + b) / 2, 0]);
    }
    const y0 = g.f(0);
    if (isFinite(y0)) pts.push([0, y0]);
    k.fillStyle = "#fff"; k.font = "10px system-ui,sans-serif";
    const fm = (n) => String(Number(n.toPrecision(3)));
    for (const [x, y] of pts) {
      if (y < lo || y > hi) continue;
      k.beginPath(); k.arc(px(x), py(y), 3, 0, 7); k.fill();
      const t = "(" + fm(x) + ", " + fm(y) + ")";
      k.fillText(t, Math.min(Math.max(px(x) + 5, 2), W - k.measureText(t).width - 2), Math.min(Math.max(py(y) - 5, 22), H - 14));
    }
    return c;
  }

  // lodica:math:end

  // lodica:spell:start
  const SPELL_LANGS = ["da", "de", "en", "es", "fr", "it", "nl", "pl", "pt", "sv"];
  const dicts = new Map(); // lang -> Map(word -> frequency rank)
  let letters = "";
  let spell = { on: false, auto: false, langs: [] };
  const ignored = new Set();

  function loadDictText(l) { return ipcRenderer.invoke("dict", l); }

  function loadDict(l) {
    let p = dicts.get(l);
    if (!p) {
      p = loadDictText(l).then((t) => {
        const m = new Map();
        let n = 0;
        for (const w of t.split("\n")) if (w) m.set(w, n++);
        return m;
      }).catch(() => new Map());
      dicts.set(l, p);
    }
    return p;
  }

  let ready = [];
  async function ensureDicts() {
    const want = (spell.langs || []).filter((l) => SPELL_LANGS.includes(l));
    const got = await Promise.all(want.map(loadDict));
    ready = got;
    const set = new Set();
    for (const m of got) for (const w of m.keys()) for (const ch of w) set.add(ch);
    letters = [...set].join("");
  }

  function known(w) {
    const k = w.toLowerCase().replace(/’/g, "'");
    if (k.length < 2 || ignored.has(k)) return true;
    for (const m of ready) if (m.has(k)) return true;
    // possessives and clitics: "dog's" is fine when "dog" is
    const q = k.indexOf("'");
    if (q > 0) { const b = k.slice(0, q); for (const m of ready) if (m.has(b)) return true; }
    return false;
  }

  function suggest(word, max) {
    const k = word.toLowerCase().replace(/’/g, "'");
    const seen = new Set();
    const out = [];
    const add = (c) => {
      if (seen.has(c)) return;
      seen.add(c);
      let r = Infinity;
      for (const m of ready) { const x = m.get(c); if (x !== undefined && x < r) r = x; }
      if (r !== Infinity) out.push([c, r + (c[0] === k[0] ? 0 : 20000)]);
    };
    for (let i = 0; i <= k.length; i++) {
      const a = k.slice(0, i), b = k.slice(i);
      if (b) add(a + b.slice(1));
      if (b.length > 1) add(a + b[1] + b[0] + b.slice(2));
      for (const ch of letters) {
        if (b) add(a + ch + b.slice(1));
        add(a + ch + b);
      }
    }
    out.sort((x, y) => x[1] - y[1]);
    return out.slice(0, max || 5).map((x) => matchCase(word, x[0]));
  }

  function matchCase(orig, w) {
    if (orig.length > 1 && orig === orig.toUpperCase()) return w.toUpperCase();
    return orig[0] !== orig[0].toLowerCase() ? w[0].toUpperCase() + w.slice(1) : w;
  }
  // lodica:spell:end

  const TEXTY = new Set(["text", "search", ""]);
  function editable(el) {
    if (!el || el.nodeType !== 1) return null;
    if (el.tagName === "TEXTAREA") return el;
    if (el.tagName === "INPUT") return TEXTY.has((el.getAttribute("type") || "").toLowerCase()) ? el : null;
    return el.isContentEditable ? el : null;
  }

  // Word under or before offset c in a string; null when it is not worth checking
  function wordAt(text, c, strict) {
    let a = c, b = c;
    const L = /[\p{L}'’]/u;
    while (a > 0 && L.test(text[a - 1])) a--;
    while (b < text.length && L.test(text[b])) b++;
    while (a < b && /['’]/.test(text[a])) a++;
    while (b > a && /['’]/.test(text[b - 1])) b--;
    const w = text.slice(a, b);
    if (w.length < (strict ? 3 : 2)) return null;
    const tok = (text.slice(0, b).match(/\S*$/) || [""])[0] + (text.slice(b).match(/^\S*/) || [""])[0];
    if (/[@\/\\_\d#]|\.\w|:\/\//.test(tok)) return null;
    if (strict && (w[0] !== w[0].toLowerCase() || w !== w.toLowerCase())) return null;
    if (w.length > 1 && w === w.toUpperCase() && w !== w.toLowerCase()) return null;
    return { w, a, b };
  }

  let bubble = null;
  function hideBubble() { if (bubble) { bubble.remove(); bubble = null; } }
  function showBubble(x, y, build, sticky) {
    hideBubble();
    const d = document.createElement("div");
    d.setAttribute("data-lodica", "bubble");
    d.style.cssText = "all:initial;position:fixed;z-index:2147483647;font:14px/1.3 system-ui,sans-serif;color:#fff;background:#222;" +
      "border-radius:8px;padding:6px 10px;box-shadow:0 2px 10px rgba(0,0,0,.4);max-width:80vw;left:0;top:0;visibility:hidden;" + (sticky ? "" : "pointer-events:none;");
    build(d);
    (document.documentElement || document.body).appendChild(d);
    const r = d.getBoundingClientRect();
    d.style.left = Math.max(4, Math.min(x - r.width / 2, innerWidth - r.width - 4)) + "px";
    d.style.top = Math.max(4, Math.min(y - r.height - 8, innerHeight - r.height - 4)) + "px";
    d.style.visibility = "visible";
    bubble = d;
  }

  // Selected text and where it sits, for plain pages and for text fields
  function selected() {
    const el = document.activeElement;
    if (el && (el.tagName === "TEXTAREA" || el.tagName === "INPUT")) {
      try {
        const s = el.selectionStart, e = el.selectionEnd;
        if (s != null && s !== e) {
          const r = el.getBoundingClientRect();
          return { text: el.value.slice(s, e), x: r.left + r.width / 2, y: r.top };
        }
      } catch (e) { return null; }
    }
    const sel = getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const t = sel.toString();
    if (t.length > 5000) return null;
    const r = sel.getRangeAt(0).getBoundingClientRect();
    if (!r.width && !r.height) return null;
    return { text: t, x: r.left + r.width / 2, y: r.top };
  }

  const trFetch = (u) => ipcRenderer.invoke("fetchJson", u);

  // Translate / dictionary for a selected word or short phrase (Dutch, French, English)
  const TR_LANGS = ["en", "nl", "fr"];
  const TR_TARGET = { en: "nl", nl: "fr", fr: "nl" };
  async function detectLang(text) {
    const words = text.toLowerCase().match(/[\p{L}']+/gu) || [];
    const ds = await Promise.all(TR_LANGS.map(loadDict));
    const score = TR_LANGS.map((l, i) => words.filter((w) => ds[i].has(w)).length);
    const best = Math.max(...score);
    if (!best) return /[éèêàçùâîôû]/i.test(text) ? "fr" : null;
    const tied = TR_LANGS.filter((l, i) => score[i] === best);
    if (tied.length > 1 && /[éèêàçùâîôû]/i.test(text) && tied.includes("fr")) return "fr";
    return tied[0];
  }

  // Any language: the bubble offers a picker, and unknown source languages are auto-detected by the service
  const TR_ALL = "af sq am ar hy az eu be bn bs bg ca zh-CN zh-TW hr cs da nl en et fi fr gl ka de el gu he hi hu is id ga it ja kn kk ko lv lt mk ms ml mt mr ne no fa pl pt ro ru sr si sk sl es sw sv ta te th tr uk ur uz vi cy".split(" ");
  const trName = (c) => { try { return new Intl.DisplayNames(["en"], { type: "language" }).of(c); } catch (e) { return c; } };
  async function lookupText(text, target) {
    const det = await detectLang(text);
    const from = det || "autodetect";
    const to = target || TR_TARGET[det] || "en";
    const out = { from, to, text: "", def: "" };
    try { out.text = (await ipcRenderer.invoke("translate", { text, from, to })) || ""; } catch (e) { /* offline */ }
    if (from === "en" && !/\s/.test(text.trim())) {
      try {
        const j = await trFetch("https://api.dictionaryapi.dev/api/v2/entries/en/" + encodeURIComponent(text.trim().toLowerCase()));
        const m = j && j[0] && j[0].meanings && j[0].meanings[0];
        if (m) out.def = m.partOfSpeech + ": " + m.definitions[0].definition;
      } catch (e) { /* no entry */ }
    }
    if (!out.text && !out.def) return { error: "No translation found" };
    return out;
  }

  // Read the selection out loud in the language it is written in
  async function speechLang(text) {
    const sc = [[/[\u0400-\u04ff]/, "ru-RU"], [/[\u0370-\u03ff]/, "el-GR"], [/[\u3040-\u30ff]/, "ja-JP"], [/[\u4e00-\u9fff]/, "zh-CN"],
      [/[\uac00-\ud7af]/, "ko-KR"], [/[\u0600-\u06ff]/, "ar-SA"], [/[\u0590-\u05ff]/, "he-IL"], [/[\u0e00-\u0e7f]/, "th-TH"], [/[\u0900-\u097f]/, "hi-IN"]];
    for (const [re, l] of sc) if (re.test(text)) return l;
    const det = await detectLang(text.slice(0, 600));
    if (det) return { en: "en-GB", nl: "nl-BE", fr: "fr-FR" }[det];
    return document.documentElement.lang || navigator.language || "en-US";
  }
  async function speak(text) {
    const ss = window.speechSynthesis;
    if (!ss) return false;
    ss.cancel();
    const u = new SpeechSynthesisUtterance(text.slice(0, 5000));
    u.lang = await speechLang(text);
    const base = u.lang.slice(0, 2).toLowerCase();
    const v = ss.getVoices().find((x) => x.lang.toLowerCase() === u.lang.toLowerCase()) || ss.getVoices().find((x) => x.lang.toLowerCase().startsWith(base));
    if (v) u.voice = v;
    ss.speak(u);
    return true;
  }

  function translateBubble(s) {
    showBubble(s.x, s.y, (d) => {
      d.setAttribute("data-kind", "translate");
      const rd = document.createElement("button");
      const NS = "http://www.w3.org/2000/svg";
      const ic = document.createElementNS(NS, "svg");
      for (const [k, v] of [["viewBox", "0 0 24 24"], ["width", "18"], ["height", "18"], ["fill", "none"], ["stroke", "#fff"], ["stroke-width", "1.8"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"]]) ic.setAttribute(k, v);
      ic.style.cssText = "display:block";
      for (const dd of ["M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z", "M15.5 9a4 4 0 0 1 0 6", "M18 6.5a8 8 0 0 1 0 11"]) {
        const pa = document.createElementNS(NS, "path");
        pa.setAttribute("d", dd);
        ic.appendChild(pa);
      }
      rd.appendChild(ic);
      rd.title = "Read aloud";
      rd.setAttribute("aria-label", "Read aloud");
      rd.style.cssText = "all:initial;cursor:pointer;display:flex;align-items:center;padding:2px 6px 2px 4px";
      rd.addEventListener("mousedown", (e) => e.preventDefault());
      rd.addEventListener("click", () => { if (window.speechSynthesis && window.speechSynthesis.speaking) window.speechSynthesis.cancel(); else speak(s.text); });
      d.appendChild(rd);
      if (s.text.length > 200 || page.selTranslate) return;
      const b = document.createElement("button");
      b.textContent = "Translate";
      b.style.cssText = "all:initial;cursor:pointer;font:600 13px system-ui,sans-serif;color:#fff;padding:2px 4px";
      b.addEventListener("mousedown", (e) => e.preventDefault());
      const run = async (target) => {
        b.textContent = "…";
        const r = await lookupText(s.text, target);
        showBubble(s.x, s.y, (d2) => {
          d2.setAttribute("data-kind", "translate");
          if (r.error) { d2.textContent = r.error; return; }
          const h = document.createElement("div");
          h.textContent = r.from.toUpperCase() + " → " + r.to.toUpperCase() + (r.text ? ": " + r.text : "");
          h.style.cssText = "font-weight:600";
          d2.appendChild(h);
          const pick = document.createElement("select");
          pick.style.cssText = "margin-top:4px;font:12px system-ui,sans-serif;max-width:200px";
          for (const c of TR_ALL) { const o = document.createElement("option"); o.value = c; o.textContent = trName(c); o.selected = c === r.to; pick.appendChild(o); }
          pick.addEventListener("change", () => run(pick.value));
          d2.appendChild(pick);
          if (r.def) { const p = document.createElement("div"); p.textContent = r.def; p.style.cssText = "margin-top:4px;opacity:.85;max-width:260px"; d2.appendChild(p); }
        }, true);
      };
      b.addEventListener("click", () => run());
      d.appendChild(b);
    }, true);
  }

  let selTimer = 0;
  document.addEventListener("selectionchange", () => {
    clearTimeout(selTimer);
    selTimer = setTimeout(() => {
      const s = selected();
      const ans = s && s.text.length <= 200 && (solve(s.text) || calc(s.text));
      if (ans == null) {
        const g = s && s.text.length <= 200 && graphOf(s.text);
        const cv = g && drawGraph(g);
        if (cv) { showBubble(s.x, s.y, (d) => { d.appendChild(cv); d.setAttribute("data-kind", "math"); }); return; }
        const alt = s && s.text.length <= 200 && rearrange(s.text);
        if (alt) {
          showBubble(s.x, s.y, (d) => {
            d.setAttribute("data-kind", "math");
            for (const line of alt) {
              const r = document.createElement("div");
              r.textContent = line; r.title = "Copy";
              r.style.cssText = "cursor:pointer;padding:1px 0";
              r.addEventListener("mousedown", (e) => e.preventDefault());
              r.addEventListener("click", () => { try { navigator.clipboard.writeText(line); } catch (e) { /* blocked */ } });
              d.appendChild(r);
            }
          });
          return;
        }
        if (bubble && bubble.getAttribute("data-kind") === "math") hideBubble();
        if (s && s.text.trim().length > 1 && s.text.length <= 5000 && /\p{L}/u.test(s.text) && !(bubble && bubble.getAttribute("data-kind") === "translate" && bubble.dataset.t === s.text)) { translateBubble(s); bubble.dataset.t = s.text; }
        else if (!s && bubble && bubble.getAttribute("data-kind") === "translate") hideBubble();
        return;
      }
      showBubble(s.x, s.y, (d) => { d.textContent = (ans.includes("=") ? "" : "= ") + ans; d.setAttribute("data-kind", "math"); });
    }, 200);
  });

  // Replace [a, b) of the field with text, keeping undo and page listeners working
  function replaceRange(el, a, b, text, node) {
    if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") {
      el.focus();
      el.setSelectionRange(a, b);
      if (!document.execCommand("insertText", false, text)) {
        el.setRangeText(text, a, b, "end");
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }
    } else {
      const sel = getSelection();
      const r = document.createRange();
      r.setStart(node, a); r.setEnd(node, b);
      sel.removeAllRanges(); sel.addRange(r);
      document.execCommand("insertText", false, text);
    }
  }

  function caretInfo(el) {
    if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") {
      if (el.selectionStart !== el.selectionEnd) return null;
      return { text: el.value, c: el.selectionStart, node: null };
    }
    const sel = getSelection();
    if (!sel || !sel.isCollapsed || !sel.anchorNode || sel.anchorNode.nodeType !== 3) return null;
    return { text: sel.anchorNode.data, c: sel.anchorOffset, node: sel.anchorNode };
  }

  let lastFix = null; // the latest automatic correction, so Backspace can take it back
  document.addEventListener("input", (e) => {
    if (!spell.on || !spell.auto || !ready.length || e.isComposing || e.inputType !== "insertText" || !e.data || e.data.length !== 1) return;
    if (!/[\s.,;:!?)\]]/.test(e.data)) return;
    const el = editable(e.target);
    if (!el) return;
    const ci = caretInfo(el);
    if (!ci || ci.c < 2) return;
    const hit = wordAt(ci.text, ci.c - 1, true);
    if (!hit || hit.b !== ci.c - 1 || known(hit.w)) return;
    const sg = suggest(hit.w, 1);
    if (!sg.length) return;
    replaceRange(el, hit.a, ci.c, sg[0] + e.data, ci.node);
    lastFix = { el, from: hit.w, to: sg[0], at: hit.a + sg[0].length + 1, t: Date.now() };
  }, true);

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Backspace" || !lastFix || lastFix.el !== e.target || Date.now() - lastFix.t > 8000) { if (e.key.length === 1) lastFix = null; return; }
    const ci = caretInfo(lastFix.el);
    if (!ci || ci.c !== lastFix.at) { lastFix = null; return; }
    e.preventDefault();
    ignored.add(lastFix.from.toLowerCase());
    replaceRange(lastFix.el, lastFix.at - lastFix.to.length - 1, lastFix.at, lastFix.from + ci.text[lastFix.at - 1], ci.node);
    lastFix = null;
  }, true);

  document.addEventListener("focusin", (e) => {
    if (spell.on && editable(e.target)) ensureDicts().catch(() => {});
  }, true);

  document.addEventListener("contextmenu", (e) => {
    hideBubble();
    if (!spell.on || spell.auto) return;
    const el = editable(e.target);
    if (!el) return;
    const x = e.clientX, y = e.clientY;
    ensureDicts().then(() => setTimeout(() => {
      const ci = caretInfo(el);
      if (!ci) return;
      const hit = wordAt(ci.text, ci.c, false);
      if (!hit || known(hit.w)) return;
      const sg = suggest(hit.w, 5);
      showBubble(x, y, (d) => {
        d.style.pointerEvents = "auto";
        d.setAttribute("data-kind", "spell");
        if (!sg.length) { d.textContent = "No suggestions for “" + hit.w + "”"; return; }
        for (const s of sg) {
          const b = document.createElement("button");
          b.textContent = s;
          b.style.cssText = "all:initial;cursor:pointer;color:#fff;font:inherit;padding:4px 8px;margin:0 2px;border-radius:6px;background:#3a6df0;display:inline-block";
          b.addEventListener("mousedown", (ev) => ev.preventDefault());
          b.addEventListener("click", (ev) => {
            ev.preventDefault();
            const cur = caretInfo(el);
            if (cur) replaceRange(el, hit.a, hit.b, s, cur.node);
            hideBubble();
          });
          d.appendChild(b);
        }
      }, true);
    }, 30)).catch(() => {});
  }, true);
  addEventListener("scroll", hideBubble, { passive: true, capture: true });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") hideBubble(); }, true);
  document.addEventListener("mousedown", (e) => { if (bubble && !bubble.contains(e.target)) hideBubble(); }, true);

  function spellUse(s) {
    spell = Object.assign({ on: false, auto: false, langs: [] }, s || {});
    if (spell.on && editable(document.activeElement)) ensureDicts().catch(() => {});
    if (!spell.on) hideBubble();
  }

  function googleTheme() {
    const G = /(^|\.)google\.[a-z.]+$/.test(location.hostname) && /^\/(search|\?|$)/.test(location.pathname) && TOP;
    let st = document.getElementById("lodica-gtheme");
    const t = page.googleTheme ? page.theme : null; // off unless Settings > Match Google to the theme is on
    if (!G || !t) { if (st) st.remove(); return; }
    if (!st) { st = document.createElement("style"); st.id = "lodica-gtheme"; (document.head || document.documentElement).appendChild(st); }
    st.textContent = `html,body,#main,#cnt,#rcnt,#center_col,#search,#appbar,#hdtb,#hdtb-msb,#top_nav,.main,header,#searchform,form{background:${t.bg}!important;color:${t.text}!important}
.g,.MjjYud>div,.related-question-pair,.cUnQKe,.RzdJxc,.ULSxyf{background:transparent!important;color:${t.text}!important}
a h3,h3,.LC20lb{color:${t.amber}!important}
a:link,a:visited{color:${t.amber}!important}
cite,.VuuXrf,.byrV5b,.tjvcx,.TbwUpd{color:${t.muted}!important}
.VwiC3b,.lEBKkf,.hgKElc,.MUxGbd,.lyLwlc,span,div{color:${t.text}}
/* Mobile and current desktop SERPs use different containers than the old #main/.g skin. */
#rso,#search,.MjjYud,.Gx5Zad,.N54PNb,.kbwPne,.wDYxjb,.UUbT9,.hlcw0c,.D0JrFf,[role=main],[role=tablist],button{background:transparent!important;color:${t.text}!important;border-color:${t.raised}!important}
#rso a h3,#rso h3,.Gx5Zad h3,.MjjYud h3,[role=heading] a{color:${t.amber}!important}
.VwiC3b,.lEBKkf,.hgKElc,.MUxGbd,.lyLwlc,.aCOpRe{color:${t.text}!important}
#rso a:link,#rso a:visited,.MjjYud a:link,.MjjYud a:visited{color:${t.amber}!important}
input,button{border-radius:8px!important}
input,textarea{background:transparent!important;color:${t.text}!important}
.RNNXgb,.SDkEP,.a4bIc{background:${t.raised}!important;color:${t.text}!important}
.RNNXgb{border-color:${t.raised}!important;box-shadow:none!important}
.RNNXgb *{background:transparent!important;background-image:none!important;box-shadow:none!important}
.RNNXgb *::before,.RNNXgb *::after{background:none!important}
a[href*="accounts.google.com"][href*="ServiceLogin"],a.gb_Ka,a.gb_Ea{background:#F59E0B!important;color:#1A1300!important;border-radius:8px!important}
a[href*="accounts.google.com"][href*="ServiceLogin"] *,a.gb_Ka *,a.gb_Ea *{color:#1A1300!important}
.H9lube,.H9lube img,.XNo5Ab,.eqA2re img,.WZ8Tjf img,.xA33Gc img,a img[src*="favicon"],a img[src^="data:image"][width="16"]{width:18px!important;height:18px!important;max-width:18px!important;max-height:18px!important;position:static!important;transform:none!important}
#tads,#tadsb,#bottomads,.commercial-unit-desktop-top,.commercial-unit-desktop-rhs,.cu-container,.pla-unit,.top-pla-group-inner,[data-text-ad],[data-pla],[aria-label*="Gesponsord"],[aria-label*="Sponsored"]{display:none!important}
#hdtb-msb .hdtb-mitem,#hdtb-msb a{color:${t.muted}!important}
#hdtb-msb .hdtb-msel{color:${t.amber}!important;border-bottom-color:${t.amber}!important}
#lodica-shop{color:${t.muted}!important;padding:0 12px;text-decoration:none;font-size:13px;white-space:nowrap}`;
    const q = new URLSearchParams(location.search).get("q");
    const imgTab = document.querySelector('a[href*="udm=2"],a[href*="tbm=isch"]');
    const bar = imgTab ? imgTab.parentElement : document.querySelector("#hdtb-msb");
    for (const h of document.querySelectorAll("h1,h2,h3,div[role=heading],span")) {
      if (h.children.length === 0 && /^(gesponsorde producten|sponsored products|sponsored)$/i.test(h.textContent.trim())) {
        const blk = h.closest("[data-hveid],.MjjYud,.cu-container,g-section-with-header") || h.parentElement;
        if (blk && blk.style.display !== "none") blk.style.display = "none";
      }
    }
    if (q && bar && !document.getElementById("lodica-shop")) {
      const a = document.createElement("a");
      a.id = "lodica-shop";
      a.textContent = "Shop";
      a.href = "#";
      a.addEventListener("click", e => { e.preventDefault(); port && port.postMessage({ type: "shop", q }); });
      if (imgTab) { a.className = imgTab.className; imgTab.insertAdjacentElement("afterend", a); } else bar.appendChild(a);
    }
  }
  if (TOP && /(^|\.)google\.[a-z.]+$/.test(location.hostname)) new MutationObserver(() => { if (page.googleTheme && page.theme && (!document.getElementById("lodica-gtheme") || !document.getElementById("lodica-shop"))) googleTheme(); }).observe(document, { childList: true, subtree: true });

  function usePage(p) {
    const prev = page;
    page = p || {};
    spellUse(page.spell);
    applyDark();
    if ((+prev.speed || 1) !== (+page.speed || 1)) applySpeed();
    if (YT && JSON.stringify([prev.quality, prev.qualities]) !== JSON.stringify([page.quality, page.qualities])) applyQuality();
    watchCookies();
    msLogin();
    googleTheme();
  }

  // Late retries: the page options can arrive after the first paint.
  for (const t of [500, 1500, 4000]) setTimeout(() => { if (TOP) { applyDark(); googleTheme(); } }, t);

  // Smartschool login page: click its Microsoft button once, only when a Microsoft session exists.
  let msTried = false;
  function msLogin() {
    if (msTried || !page.msLogin || !TOP || !/(^|\.)smartschool\.be$/i.test(location.hostname)) return;
    const link = () => document.querySelector('a[href*="/login/sso/init/office365"]');
    // The link is clicked as soon as it is in the page, even while the "show more" list still hides it, and the page is checked every 50 ms (it was 250 ms and visible only).
    let n = 0;
    const tick = () => {
      if (msTried) return;
      const el = link();
      if (el) {
        msTried = true;
        el.click();
        return;
      }
      if (++n < 160) setTimeout(tick, 50);
    };
    tick();
  }

  ipcRenderer.invoke("page").then(usePage, () => {});
  ipcRenderer.on("page", (e, p) => usePage(p));

  // Saved login for a trusted site: fill the visible username and password fields and submit once.
  function autoLogin(name, pass, submit) {
    if (!name || !pass) return;
    let tries = 0;
    const go = () => {
      const pw = [...document.querySelectorAll("input[type=password]")].find(visible);
      if (!pw) { if (++tries < 20) setTimeout(go, 500); return; }
      const scope = pw.form || document;
      const un = [...scope.querySelectorAll("input")].filter((el) => visible(el) && el !== pw && /^(text|email|tel|)$/.test(attr(el, "type").toLowerCase()))[0];
      if (un) { un.focus(); typeIn(un, name); }
      pw.focus(); typeIn(pw, pass);
      if (submit === false) return;
      setTimeout(() => {
        const btn = (pw.form || document).querySelector("button[type=submit], input[type=submit], button:not([type])");
        if (pw.form && pw.form.requestSubmit) pw.form.requestSubmit(btn || undefined);
        else if (btn) btn.click();
        else pw.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true }));
      }, 300);
    };
    go();
  }

  // --- Reader view: the app asks the top frame for the main text ---

  function article() {
    let best = null, bestLen = 0;
    const scores = new Map();
    for (const p of document.querySelectorAll("p")) {
      const len = p.textContent.trim().length;
      if (len < 40) continue;
      const box = p.parentElement;
      if (!box) continue;
      const v = (scores.get(box) || 0) + len;
      scores.set(box, v);
      if (v > bestLen) { best = box; bestLen = v; }
    }
    const root = best && best.closest("article, main, [role=main]") || best || document.body;
    const parts = [];
    for (const el of root.querySelectorAll("h1, h2, h3, h4, p, li, blockquote, pre")) {
      if (el.closest("nav, footer, aside, form, figure figcaption, table, [aria-hidden=true], .infobox, .navbox, .toc, #toc")) continue;
      if (el.parentElement && el.parentElement.closest("p, li, blockquote")) continue;
      const t = el.textContent.replace(/\s+/g, " ").replace(/\s*\[(\d+|[a-z]|citation needed|edit)\]/gi, "").trim();
      if (t.length < (/^H/.test(el.tagName) ? 2 : 25)) continue;
      parts.push(/^H/.test(el.tagName) ? "## " + t : el.tagName === "LI" ? "• " + t : t);
    }
    if (parts.join("").length < 200) {
      // Script-rendered portals have few <p>: fall back to the visible text of the main area.
      const main = document.querySelector("main, [role=main], #content, .content") || document.body;
      const raw = (main.innerText || "").split(/\n+/).map((l) => l.trim()).filter((l) => l.length > 1);
      if (raw.join("").length > parts.join("").length) { parts.length = 0; parts.push(...raw); }
    }
    const title = (document.querySelector("h1") || {}).textContent || document.title;
    return { type: "article", title: (title || "").trim(), text: parts.join("\n\n").slice(0, 200000) };
  }

  // --- Data meter: bytes this page pulled over the network, reported in deltas ---

  let reportedBytes = 0;
  function reportData() {
    if (!TOP || !port || !performance.getEntriesByType) return;
    let total = 0;
    for (const e of performance.getEntriesByType("navigation").concat(performance.getEntriesByType("resource"))) {
      total += e.transferSize || 0;
    }
    if (total > reportedBytes) {
      port.postMessage({ type: "data", host: location.hostname.replace(/^www\./, ""), used: total - reportedBytes });
      reportedBytes = total;
    }
  }
  if (TOP) {
    setTimeout(reportData, 5000);
    setInterval(() => { if (!document.hidden) reportData(); }, 30000);
    addEventListener("pagehide", reportData);
  }

  // --- Bot challenges: a Cloudflare, Akamai or GoDaddy check page asks the app for compatibility mode ---

  function challenged() {
    if (document.getElementsByTagName("*").length > 1500) return false; // check pages are tiny
    const title = document.title || "";
    const html = document.documentElement ? document.documentElement.innerHTML.slice(0, 60000) : "";
    const text = (document.body && document.body.innerText || "").slice(0, 4000);
    if (/challenges\.cloudflare\.com|cf-challenge|cf_chl_opt|cf-turnstile/i.test(html) &&
        /just a moment|attention required|een ogenblik|verify you are human|checking your browser/i.test(title + " " + text)) return true;
    if (/^access denied/i.test(title) && /edgesuite\.net|reference\s*#/i.test(html)) return true;
    if (/godaddy|sucuri/i.test(html) &&
        /is this a vpn|captcha|verify you are human|access denied|are you a robot/i.test(title + " " + text)) return true;
    return false;
  }
  let challengeSent = false;
  function checkChallenge() {
    if (challengeSent || !port || !challenged()) return;
    challengeSent = true;
    port.postMessage({ type: "challenge", host: location.hostname });
  }
  if (TOP) {
    addEventListener("load", () => setTimeout(checkChallenge, 300));
    setTimeout(checkChallenge, 2500);
  }

  // Icons the page links, biggest first, so a web app can use the site's own logo (#33).
  function icons() {
    const size = (l) => {
      const s = (l.getAttribute("sizes") || "").toLowerCase();
      if (s.includes("any") || /\.svg(\?|$)/i.test(l.href) || (l.type || "").includes("svg")) return 10000;
      return Math.max(0, ...s.split(/\s+/).map((x) => parseInt(x, 10) || 0)) || (/apple-touch/i.test(l.rel) ? 180 : 16);
    };
    const list = [...document.querySelectorAll("link[rel~='icon' i], link[rel~='apple-touch-icon' i], link[rel~='apple-touch-icon-precomposed' i]")]
      .filter((l) => l.href).sort((a, b) => size(b) - size(a)).map((l) => l.href);
    if (port && list.length) port.postMessage({ type: "icons", list: [...new Set(list)].slice(0, 12) });
  }
  if (TOP) {
    addEventListener("load", () => setTimeout(icons, 500));
    if (document.readyState === "complete") setTimeout(icons, 500);
  }

  if (TOP) connect();
  if (!scan()) watch();
};

// Double tap selects the word under the finger, triple tap selects the whole block of text.
// Form fields keep the native behaviour.
(() => {
  const BLOCK = "p,li,td,th,dd,dt,blockquote,pre,h1,h2,h3,h4,h5,h6,figcaption,article,section,div";
  let taps = 0, last = 0, lx = 0, ly = 0, sx = 0, sy = 0, moved = false;

  const select = (x, y, count) => {
    const pos = document.caretPositionFromPoint && document.caretPositionFromPoint(x, y);
    if (!pos || !pos.offsetNode) return;
    const sel = getSelection();
    if (count === 2) {
      sel.collapse(pos.offsetNode, pos.offset);
      sel.modify("move", "backward", "word");
      sel.modify("extend", "forward", "word");
    } else {
      const el = (pos.offsetNode.nodeType === 1 ? pos.offsetNode : pos.offsetNode.parentElement)?.closest(BLOCK);
      if (!el) return;
      const r = document.createRange();
      r.selectNodeContents(el);
      sel.removeAllRanges();
      sel.addRange(r);
    }
  };

  addEventListener("touchstart", e => {
    if (e.touches.length !== 1) { taps = 0; return; }
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; moved = false;
  }, { passive: true, capture: true });

  addEventListener("touchmove", e => {
    const t = e.touches[0];
    if (t && Math.hypot(t.clientX - sx, t.clientY - sy) > 12) moved = true;
  }, { passive: true, capture: true });

  addEventListener("touchend", e => {
    const t = e.changedTouches[0];
    if (moved || !t) { taps = 0; return; }
    const now = Date.now();
    const near = Math.hypot(t.clientX - lx, t.clientY - ly) < 30;
    taps = now - last < 350 && near ? taps + 1 : 1;
    last = now; lx = t.clientX; ly = t.clientY;
    if (taps < 2) return;
    const el = e.target;
    if (el && el.closest && el.closest("input,textarea,select,[contenteditable='true'],a,button")) return;
    select(t.clientX, t.clientY, Math.min(taps, 3));
    if (taps >= 3) taps = 0;
  }, { passive: true, capture: true });
})();
if (/^https?:$/.test(location.protocol) || (location.protocol === "lodica:" && location.hostname === "pdf" && /\/viewer\.html$/.test(location.pathname))) {
  const lodicaStart = () => {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", lodicaMain, { once: true });
    else lodicaMain();
  };
  if (window === window.top) lodicaStart();
  else {
    // Embedded frames (ads, widgets, every Speedometer test) get no observers: in each iframe they cost half the score.
    // Like the Android frame probe, the full helper starts only in a frame that holds a sign-in field or a consent dialog,
    // or once a text field in it gets focus.
    const FIELD = 'input[type=password],input[type=email],input[inputmode=email],input[autocomplete*=email],'
      + 'input[autocomplete*=username],input[autocomplete*=one-time-code],input[name*=mail i],input[id*=mail i]';
    let n = 0, started = false;
    const go = () => { if (started) return; started = true; removeEventListener("focusin", onFocus, true); lodicaStart(); };
    const onFocus = (e) => { const t = e.target; if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) go(); };
    const want = () => {
      if (document.querySelector(FIELD)) return true;
      const b = document.body;
      return !!b && b.textContent.length < 6000 && /cookie|consent|privacy|gdpr|toestemming|einwilligung/i.test(b.textContent);
    };
    const check = () => { if (started) return; if (want()) go(); else if (++n < 3) setTimeout(check, 1500); };
    addEventListener("focusin", onFocus, true);
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", check, { once: true }); else check();
  }
}

// Draw mode (Ctrl+Shift+G) and move mode (Ctrl+Shift+M). Strokes live in an SVG laid over the page, so they scroll with it.
// Moves are saved as a CSS selector plus an offset. Both are stored per page address by the main process.
if (window === window.top && /^https?:$/.test(location.protocol) && !/^gemini\.google\.com$/.test(location.hostname)) (() => {
  const NS = "http://www.w3.org/2000/svg";
  const pageKey = () => location.origin + location.pathname + location.search;
  let key = "", data = { strokes: [], moves: [], texts: [] };
  let mode = "", tool = "pen", color = "#F59E0B", size = 4, theme = null, bar = null, svg = null, host = null;

  const save = () => ipcRenderer.send("drawSave", key, data);
  const docSize = () => [Math.max(document.documentElement.scrollWidth, innerWidth), Math.max(document.documentElement.scrollHeight, innerHeight)];

  function ensureSvg() {
    if (svg && svg.isConnected) return;
    svg = document.createElementNS(NS, "svg");
    svg.style.cssText = "position:absolute;top:0;left:0;pointer-events:none;z-index:2147483646;overflow:visible";
    document.documentElement.appendChild(svg);
    fit();
  }
  function fit() {
    if (!svg) return;
    const [w, h] = docSize();
    svg.setAttribute("width", w); svg.setAttribute("height", h);
  }
  const pathD = p => p.length === 1 ? `M${p[0][0]} ${p[0][1]}l0.1 0` : "M" + p.map(q => q[0] + " " + q[1]).join("L");
  function addPath(s) {
    const el = document.createElementNS(NS, "path");
    el.setAttribute("d", pathD(s.p));
    el.setAttribute("fill", "none");
    el.setAttribute("stroke", s.c);
    el.setAttribute("stroke-width", s.w);
    el.setAttribute("stroke-linecap", "round");
    el.setAttribute("stroke-linejoin", "round");
    if (s.h) el.setAttribute("stroke-opacity", "0.4");
    svg.appendChild(el);
    return el;
  }
  function render() {
    if (!data.strokes.length && !svg) return;
    ensureSvg();
    svg.replaceChildren();
    for (const s of data.strokes) addPath(s);
  }

  const cssPath = el => {
    const parts = [];
    while (el && el !== document.documentElement) {
      if (el.id && document.querySelectorAll("#" + CSS.escape(el.id)).length === 1) { parts.unshift("#" + CSS.escape(el.id)); break; }
      const p = el.parentElement;
      if (!p) break;
      parts.unshift(el.tagName.toLowerCase() + ":nth-child(" + (Array.prototype.indexOf.call(p.children, el) + 1) + ")");
      el = p;
    }
    return parts.join(">");
  };
  const shift = (el, dx, dy) => { if (dx || dy) el.style.setProperty("translate", dx + "px " + dy + "px", "important"); else el.style.removeProperty("translate"); };
  let applyTimer = 0;
  const origText = new WeakMap();
  const SNAP = 6, GRID = 8;
  const offs = el => { const m = /(-?[\d.]+)px (-?[\d.]+)px/.exec(el.style.translate || ""); return m ? [+m[1], +m[2]] : [0, 0]; };
  function applyMoves(tries = 0) {
    clearTimeout(applyTimer);
    let missing = false;
    for (const m of data.moves) {
      let el = null;
      try { el = document.querySelector(m.s); } catch { /* bad selector */ }
      if (el) shift(el, m.x, m.y); else missing = true;
    }
    for (const t of data.texts) {
      let el = null;
      try { el = document.querySelector(t.s); } catch { /* bad selector */ }
      if (el) { if (!origText.has(el)) origText.set(el, el.textContent); if (el.textContent !== t.t) el.textContent = t.t; } else missing = true;
    }
    // Pages that build their content late: keep looking for a few seconds.
    if (missing && tries < 20) applyTimer = setTimeout(() => applyMoves(tries + 1), 500);
  }
  let loadSeq = 0;
  function load() {
    // The preload can run before the page has a root element; the interval and DOMContentLoaded retry.
    if (!document.documentElement) return;
    const k = pageKey();
    if (k === key) return; // this address is loaded or loading
    key = k;
    const seq = ++loadSeq;
    // Async: a sync IPC here froze the page's renderer until the main process answered, on every page start and address change.
    ipcRenderer.invoke("drawGet", k).then((d) => {
      if (seq !== loadSeq) return;
      data = d || { strokes: [], moves: [], texts: [] };
      if (!data.texts) data.texts = [];
      render(); applyMoves();
    }).catch(() => { if (seq === loadSeq) key = ""; });
  }

  function eraseAll() {
    for (const m of data.moves) { try { const el = document.querySelector(m.s); if (el) shift(el, 0, 0); } catch { /* ignore */ } }
    for (const t of data.texts) { try { const el = document.querySelector(t.s); if (el && origText.has(el)) el.textContent = origText.get(el); } catch { /* ignore */ } }
    data = { strokes: [], moves: [], texts: [] };
    render(); save();
  }

  function buildBar() {
    host = document.createElement("div");
    host.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:2147483647;display:flex;justify-content:center;pointer-events:none";
    const r = host.attachShadow({ mode: "open" });
    r.innerHTML = `<style>
      .b{pointer-events:auto;display:flex;align-items:center;gap:8px;margin:8px;padding:8px 12px;background:var(--high,#2B2E33);color:var(--text,#ECEDEE);border:1px solid var(--line,#33363C);border-radius:12px;font:13px system-ui,sans-serif;box-shadow:var(--shadow,0 12px 32px #00000073)}
      button{all:unset;cursor:pointer;padding:4px 12px;border-radius:999px;background:var(--line,#33363C);color:var(--text,#ECEDEE);font:13px system-ui,sans-serif}
      button.on{background:var(--amber,#F59E0B);color:var(--on-amber,#1A1300)}button.x{background:var(--coral,#F87185);color:var(--bg,#17181B)}
      input[type=color]{width:28px;height:28px;border:0;padding:0;background:none;cursor:pointer}
      input[type=range]{width:80px;accent-color:var(--amber,#F59E0B)}.m{color:var(--muted,#A0A4AB)}
    </style><div class="b"></div>`;
    document.documentElement.appendChild(host);
    if (theme) for (const k in theme) host.style.setProperty("--" + k, theme[k]);
    return r.querySelector(".b");
  }
  function drawBar() {
    if (!bar) bar = buildBar();
    if (mode === "move") {
      bar.innerHTML = `<span class="m">Move: drag any spot on the page, double-click text to edit it. Snaps to a grid and to other spots; hold Alt for free movement. Esc to finish.</span><button data-a="erase" class="x">Erase from tab</button><button data-a="done">Done</button>`;
    } else {
      const t = (id, l) => `<button data-t="${id}" class="${tool === id ? "on" : ""}">${l}</button>`;
      bar.innerHTML = t("pen", "Pen") + t("hl", "Highlighter") + t("eraser", "Eraser") +
        `<input type="color" value="${color}" data-c><input type="range" min="1" max="24" value="${size}" data-s>` +
        `<button data-a="undo">Undo</button><button data-a="erase" class="x">Erase from tab</button><button data-a="done">Done</button>`;
    }
  }
  function setMode(m) {
    // Leaving move mode (or switching tool): the element that was last under the pointer must not stay outlined.
    if (hover) { hover.style.removeProperty("outline"); hover = null; }
    mode = mode === m ? "" : m;
    if (!mode) { if (host) host.remove(); host = bar = null; document.documentElement.style.cursor = ""; return; }
    if (!host) { host = null; bar = null; }
    if (!bar) bar = buildBar();
    drawBar();
    document.documentElement.style.cursor = mode === "move" ? "move" : "crosshair";
    ensureSvg();
  }

  // The main process catches Ctrl+Shift+G/M even when the page does not own focus.
  ipcRenderer.on("drawToggle", (e, m, vars) => { theme = vars || null; if (m === "draw" || m === "move") { if (mode && mode !== m) mode = ""; setMode(m); } });
  const onBar = e => e.composedPath().includes(host);
  let cur = null, dragEl = null, start = null, hover = null;

  document.addEventListener("click", e => {
    if (!bar || !host || !e.composedPath().includes(host)) return;
    const b = e.composedPath().find(n => n.dataset && (n.dataset.a || n.dataset.t));
    if (!b) return;
    if (b.dataset.t) { tool = b.dataset.t; drawBar(); }
    else if (b.dataset.a === "undo") { data.strokes.pop(); render(); save(); }
    else if (b.dataset.a === "erase") eraseAll();
    else if (b.dataset.a === "done") setMode(mode);
  }, true);
  document.addEventListener("input", e => {
    const t = e.composedPath()[0];
    if (!host || !t || !t.dataset) return;
    if ("c" in t.dataset) color = t.value;
    if ("s" in t.dataset) size = +t.value;
  }, true);

  // Offsets are measured from the element's original slot: snap to the nearest other slot edge, else to the grid.
  const snapAxis = (v, slots) => {
    let best = null;
    for (const c of slots) if (Math.abs(c - v) <= SNAP && (best === null || Math.abs(c - v) < Math.abs(best - v))) best = c;
    return best !== null ? best : Math.round(v / GRID) * GRID;
  };
  const snapTo = (x, y, free) => free ? [x, y] : [snapAxis(x, dragEl.xs), snapAxis(y, dragEl.ys)];
  const stop = e => { e.preventDefault(); e.stopPropagation(); };
  addEventListener("pointerdown", e => {
    if (!mode || e.button !== 0 || onBar(e)) return;
    if (e.target.isContentEditable) return;
    stop(e);
    const x = e.pageX, y = e.pageY;
    if (mode === "draw") {
      if (tool === "eraser") { cur = { erase: true }; return; }
      cur = { c: color, w: tool === "hl" ? size * 4 : size, p: [[x, y]], h: tool === "hl" };
      cur.el = addPath(cur);
    } else {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      if (!el || el === document.documentElement || el === document.body || el === host) return;
      let s = ""; try { s = cssPath(el); } catch { return; }
      const m = data.moves.find(v => v.s === s) || { s, x: 0, y: 0 };
      const r = el.getBoundingClientRect(), [ox, oy] = offs(el);
      const home = { l: r.left - ox, t: r.top - oy, w: r.width, h: r.height };
      const xs = [], ys = [];
      for (const o of Array.from((el.parentElement || document.body).children).slice(0, 80)) {
        if (o === el || o === host) continue;
        const q = o.getBoundingClientRect(), [qx, qy] = offs(o);
        if (!q.width || !q.height) continue;
        const l = q.left - qx, t = q.top - qy;
        xs.push(l - home.l, l + q.width - home.l - home.w);
        ys.push(t - home.t, t + q.height - home.t - home.h);
      }
      dragEl = { el, s, x, y, m, xs, ys };
    }
  }, true);
  addEventListener("pointermove", e => {
    if (mode === "move" && !dragEl && !onBar(e)) {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      if (hover && hover !== el) hover.style.removeProperty("outline");
      hover = el && el !== document.documentElement && el !== host ? el : null;
      if (hover) hover.style.setProperty("outline", "2px dashed " + ((theme && theme.amber) || "#F59E0B"), "important");
    }
    if (cur && !cur.erase) {
      cur.p.push([e.pageX, e.pageY]);
      cur.el.setAttribute("d", pathD(cur.p));
    } else if (cur && cur.erase) {
      const n = data.strokes.length;
      data.strokes = data.strokes.filter(s => !s.p.some(q => Math.hypot(q[0] - e.pageX, q[1] - e.pageY) < 10 + s.w / 2));
      if (data.strokes.length !== n) render();
    } else if (dragEl) {
      stop(e);
      const [nx, ny] = snapTo(dragEl.m.x + e.pageX - dragEl.x, dragEl.m.y + e.pageY - dragEl.y, e.altKey);
      dragEl.nx = nx; dragEl.ny = ny;
      shift(dragEl.el, nx, ny);
    }
  }, true);
  addEventListener("pointerup", e => {
    if (cur && !cur.erase) { data.strokes.push({ c: cur.c, w: cur.w, p: cur.p, ...(cur.h ? { h: 1 } : {}) }); cur.el.remove(); render(); save(); }
    else if (cur) save();
    else if (dragEl) {
      const m = dragEl.m;
      m.x = dragEl.nx ?? m.x; m.y = dragEl.ny ?? m.y;
      if (!data.moves.includes(m)) data.moves.push(m);
      data.moves = data.moves.filter(v => v.x || v.y);
      save();
    }
    cur = dragEl = null;
  }, true);
  // A click ends a drag in move mode; the page must not also follow a link.
  addEventListener("click", e => { if (mode && !onBar(e)) stop(e); }, true);

  addEventListener("dblclick", e => {
    if (mode !== "move" || onBar(e)) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el || el.children.length || !el.textContent.trim() || el === document.documentElement || el === document.body) return;
    let s = ""; try { s = cssPath(el); } catch { return; }
    stop(e);
    if (!origText.has(el)) origText.set(el, el.textContent);
    el.contentEditable = "plaintext-only"; el.focus();
    const done = () => {
      el.removeEventListener("blur", done);
      el.removeAttribute("contenteditable");
      data.texts = data.texts.filter(t => t.s !== s);
      const t = el.textContent.slice(0, 500);
      if (t !== origText.get(el)) data.texts.push({ s, t });
      save();
    };
    el.addEventListener("blur", done);
  }, true);
  addEventListener("keydown", e => {
    const ed = document.activeElement && document.activeElement.isContentEditable ? document.activeElement : null;
    if (ed && mode && (e.key === "Enter" || e.key === "Escape")) { stop(e); ed.blur(); return; }
    if (e.key === "Escape" && mode) { stop(e); setMode(mode); return; }
  }, true);

  addEventListener("resize", fit);
  addEventListener("DOMContentLoaded", () => { load(); if (data.strokes.length && (!svg || !svg.isConnected)) render(); });
  addEventListener("load", () => { fit(); applyMoves(); });
  // Single-page sites change the address without a reload: switch to that address's drawings.
  setInterval(() => { if (pageKey() !== key) load(); else if (svg) fit(); }, 1000);
  load();
})();

// QR hover decode: report the element under the cursor so main can crop and decode it locally.
// Top-frame http(s) pages only; this script never reads image bytes, uploads or fetches anything.
if (typeof ipcRenderer !== "undefined" && window === window.top && /^https?:$/.test(location.protocol) && !/^gemini\.google\.com$/.test(location.hostname)) (() => {
  const SEL = "img,canvas,svg,[data-qr]";
  const MIN = 24, MAX = 2048, THROTTLE = 120;
  const SAFE = /^(https?:|lodica:|mailto:|tel:)/i;
  let sentAt = -Infinity, lastKey = "", lastNonce = "", lastEl = null, lastRect = null, cleared = true, result = null, seq = 0;

  function targetOf(e) {
    const path = e.composedPath ? e.composedPath() : [];
    for (const n of path) if (n && n.nodeType === 1 && n.matches && n.matches(SEL)) return n;
    let n = e.target;
    while (n && n.nodeType === 1) {
      if (n.matches && n.matches(SEL)) return n;
      n = n.parentElement;
    }
    return null;
  }
  // The decoded link, drawn above the QR inside the page. Opaque, never takes the pointer, gone when the pointer leaves the QR.
  let box = null;
  function hideBox() { if (box) { try { box.remove(); } catch (e) { /* gone */ } box = null; } }
  function showBox(url, r, th) {
    hideBox();
    if (!document.createElement || !document.documentElement) return;
    const col = (v, d) => (typeof v === "string" && /^#[0-9a-f]{3,8}$/i.test(v) ? v : d);
    const bg = col(th && th.bg, "#17181B"), fg = col(th && th.text, "#ECEDEE"), mu = col(th && th.muted, "#A0A4AB");
    const el = document.createElement("div");
    const line = document.createElement("div"), hint = document.createElement("div");
    line.textContent = url; hint.textContent = "Click the QR code again to open";
    Object.assign(el.style, { all: "initial", position: "fixed", zIndex: "2147483647", pointerEvents: "none", boxSizing: "border-box", maxWidth: "340px",
      padding: "8px 12px", borderRadius: "12px", background: bg, border: "1px solid " + mu + "55", boxShadow: "0 8px 24px rgba(0,0,0,.35)", fontFamily: "system-ui,Segoe UI,sans-serif", left: "0px", top: "0px" });
    Object.assign(line.style, { all: "initial", display: "block", color: fg, font: "13px system-ui,Segoe UI,sans-serif", wordBreak: "break-all" });
    Object.assign(hint.style, { all: "initial", display: "block", marginTop: "2px", color: mu, font: "12px system-ui,Segoe UI,sans-serif" });
    el.appendChild(line); el.appendChild(hint);
    document.documentElement.appendChild(el);
    const w = el.offsetWidth || 260, h = el.offsetHeight || 48, vw = typeof innerWidth === "number" && innerWidth > 0 ? innerWidth : 1024;
    const left = Math.min(Math.max(8, Math.round(r.left + r.width / 2 - w / 2)), Math.max(8, vw - w - 8));
    const top = r.top - h - 6 >= 8 ? Math.round(r.top - h - 6) : Math.round(r.top + r.height + 6);
    el.style.left = left + "px"; el.style.top = top + "px";
    box = el;
  }
  function clear() {
    hideBox();
    if (cleared) return;
    cleared = true; lastKey = ""; lastNonce = ""; lastEl = null; lastRect = null; sentAt = -Infinity; result = null;
    ipcRenderer.send("qrHover", { clear: true });
  }
  // Main echoes the decode with a nonce for the exact crop it belongs to, so only a real QR blocks a page click.
  if (ipcRenderer.on) ipcRenderer.on("qrResult", (_e, d) => {
    result = d || null;
    if (result && lastRect && result.key === lastKey && result.nonce && result.nonce === lastNonce && SAFE.test(String(result.url || ""))) showBox(result.url, lastRect, result.theme);
  });
  // Nothing happens on hover (hover decoding made the tooltip flicker). The first click decodes the image under the pointer
  // and shows the link; the next click on the same image opens it. A click that is not on a QR hides the tooltip.
  function describe(e) {
    const el = targetOf(e);
    if (!el || !Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return null;
    const r = el.getBoundingClientRect && el.getBoundingClientRect();
    if (!r || !(r.width >= MIN) || !(r.height >= MIN) || r.width > MAX || r.height > MAX) return null;
    if (typeof getComputedStyle === "function") {
      const cs = getComputedStyle(el);
      if (!cs || cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return null;
    }
    // capturePage takes document coordinates; the cursor stays in viewport coordinates for the tooltip.
    const x = Math.round(r.left + (typeof scrollX === "number" ? scrollX : 0));
    const y = Math.round(r.top + (typeof scrollY === "number" ? scrollY : 0));
    const width = Math.round(r.width), height = Math.round(r.height);
    const tag = el.hasAttribute && el.hasAttribute("data-qr") ? "qr" : (el.tagName ? String(el.tagName).toLowerCase() : "qr");
    const src = el.currentSrc || el.src || (el.getAttribute && el.getAttribute("href")) || "";
    const key = [tag, x, y, width, height, String(src).slice(0, 200)].join("|");
    return { el, r, x, y, width, height, tag, key };
  }
  function onClick(e) {
    const d = describe(e);
    if (!d) { clear(); return; }
    // Second click: main already confirmed this exact image is a QR with a safe link, so open it instead of the page's own click.
    if (result && d.key === lastKey && result.key === lastKey && result.nonce && result.nonce === lastNonce && SAFE.test(String(result.url || ""))) {
      if (e.defaultPrevented) return;
      e.preventDefault();
      if (e.stopPropagation) e.stopPropagation();
      ipcRenderer.send("qrClick", { url: result.url });
      hideBox();
      return;
    }
    if (d.key === lastKey) return; // decode still running
    cleared = false; sentAt = Date.now(); lastKey = d.key; lastEl = d.el; lastRect = d.r; result = null;
    lastNonce = sentAt + "|" + (++seq);
    ipcRenderer.send("qrHover", { x: d.x, y: d.y, width: d.width, height: d.height, tag: d.tag, cx: e.clientX, cy: e.clientY, key: d.key, nonce: lastNonce, vx: d.r.left, vy: d.r.top });
  }
  // The link box stays while the pointer is on the QR and goes as soon as it leaves it.
  document.addEventListener("pointermove", (e) => {
    if (cleared || !lastRect) return;
    const pad = 2;
    if (e.clientX < lastRect.left - pad || e.clientX > lastRect.right + pad || e.clientY < lastRect.top - pad || e.clientY > lastRect.bottom + pad) clear();
  }, true);
  addEventListener("scroll", clear, { capture: true, passive: true });
  document.addEventListener("click", onClick, true);
})();
