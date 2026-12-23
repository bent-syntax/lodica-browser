"use strict";
// Vaultwarden (Bitwarden-compatible) password sync, same design as the Android app: the master password only derives keys while
// logging in; the server address, email, refresh token and vault key stay in the encrypted secret store. Logins sync both ways with
// the local vault, the newer copy wins. Argon2id accounts are not supported (switch the account's KDF to PBKDF2 in the web vault).
const crypto = require("crypto");
const store = require("./store");

const b64 = (b) => Buffer.from(b).toString("base64");
const hmac = (key, ...parts) => { const h = crypto.createHmac("sha256", key); parts.forEach((p) => h.update(p)); return h.digest(); };
const stretch = (master) => ({ enc: hmac(master, "enc", Buffer.from([1])), mac: hmac(master, "mac", Buffer.from([1])) });
const keysOf = (buf) => ({ enc: buf.subarray(0, 32), mac: buf.subarray(32, 64) });

function decrypt(s, k) {
  if (!s || typeof s !== "string" || !s.startsWith("2.")) return null;
  const p = s.slice(2).split("|");
  if (p.length !== 3) return null;
  const [iv, ct, mac] = p.map((x) => Buffer.from(x, "base64"));
  if (!crypto.timingSafeEqual(hmac(k.mac, iv, ct), mac.length === 32 ? mac : Buffer.alloc(32))) return null;
  const d = crypto.createDecipheriv("aes-256-cbc", k.enc, iv);
  return Buffer.concat([d.update(ct), d.final()]);
}
const decryptText = (s, k) => { try { const b = decrypt(s, k); return b ? b.toString("utf8") : null; } catch { return null; } };
function encrypt(text, k) {
  const iv = crypto.randomBytes(16);
  const c = crypto.createCipheriv("aes-256-cbc", k.enc, iv);
  const ct = Buffer.concat([c.update(Buffer.from(String(text))), c.final()]);
  return "2." + [iv, ct, hmac(k.mac, iv, ct)].map(b64).join("|");
}

function originOf(uri) {
  try { const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(uri) ? uri : "https://" + uri); return u.origin === "null" ? null : u.origin; } catch { return null; }
}
const baseOf = (a) => { let s = String(a || "").trim().replace(/\/+$/, ""); if (s && !s.includes("://")) s = "https://" + s; return s; };

function create(vault, fetchFn = (...a) => fetch(...a), totp = null) {
  let server = "", email = "", busy = false, status = "", timer = null;
  const load = () => {
    server = store.loadSecret("vwserver", "") || ""; email = store.loadSecret("vwemail", "") || "";
  };
  const connected = () => !!(server && store.loadSecret("vwrefresh", "") && store.loadSecret("vwkey", ""));
  const deviceId = () => { let d = store.loadSecret("vwdevice", ""); if (!d) { d = crypto.randomUUID(); store.saveSecret("vwdevice", d); } return d; };
  load();

  async function call(method, url, { body, form, bearer, headers } = {}) {
    const h = { Accept: "application/json", ...(headers || {}) };
    if (bearer) h.Authorization = "Bearer " + bearer;
    let data;
    if (form) { h["Content-Type"] = "application/x-www-form-urlencoded"; data = new URLSearchParams(form).toString(); }
    else if (body !== undefined) { h["Content-Type"] = "application/json"; data = JSON.stringify(body); }
    const r = await fetchFn(url, { method, headers: h, body: data });
    const text = await r.text();
    let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
    return { code: r.status, json, text };
  }

  async function login(addr, mail, password, code) {
    const srv = baseOf(addr), em = String(mail || "").trim().toLowerCase();
    if (!srv || !em || !password) return { ok: false, error: "Enter the server, email and master password" };
    try {
      const pre = await call("POST", srv + "/identity/accounts/prelogin", { body: { email: em } });
      if (pre.code !== 200 || !pre.json) return { ok: false, error: "Could not reach " + srv + " (" + pre.code + ")" };
      const kdf = pre.json.kdf ?? pre.json.Kdf ?? 0;
      if (kdf !== 0) return { ok: false, error: "This account uses Argon2. In the web vault, Settings > Security > Keys, switch the KDF to PBKDF2 first." };
      const iters = pre.json.kdfIterations ?? pre.json.KdfIterations ?? 600000;
      const master = crypto.pbkdf2Sync(password, em, iters, 32, "sha256");
      const hash = crypto.pbkdf2Sync(master, password, 1, 32, "sha256").toString("base64");
      const form = { grant_type: "password", username: em, password: hash, scope: "api offline_access", client_id: "web", deviceType: "9", deviceName: "Lodica", deviceIdentifier: deviceId() };
      if (code && String(code).trim()) Object.assign(form, { twoFactorToken: String(code).trim(), twoFactorProvider: "0", twoFactorRemember: "0" });
      const tok = await call("POST", srv + "/identity/connect/token", { form, headers: { "Auth-Email": Buffer.from(em).toString("base64url") } });
      if (tok.code !== 200 || !tok.json) {
        const j = tok.json || {};
        if (j.TwoFactorProviders || j.TwoFactorProviders2) return { ok: false, error: "Enter your two-step login code and try again" };
        const d = j.error_description;
        return { ok: false, error: d && d !== "invalid_username_or_password" ? d : "Wrong email or master password" };
      }
      const userKey = decrypt(tok.json.Key || tok.json.key, stretch(master));
      if (!userKey || userKey.length !== 64) return { ok: false, error: "Could not unlock the vault key" };
      store.saveSecret("vwserver", srv); store.saveSecret("vwemail", em);
      store.saveSecret("vwrefresh", tok.json.refresh_token); store.saveSecret("vwkey", userKey.toString("base64"));
      load(); status = "Logged in";
      sync().catch(() => {});
      return { ok: true };
    } catch (e) { return { ok: false, error: String(e && e.message || e).slice(0, 300) }; }
  }

  function logout() {
    for (const k of ["vwserver", "vwemail", "vwrefresh", "vwkey"]) store.saveSecret(k, "");
    server = email = status = "";
    return true;
  }

  async function token() {
    const r = await call("POST", server + "/identity/connect/token", { form: { grant_type: "refresh_token", client_id: "web", refresh_token: store.loadSecret("vwrefresh", "") } });
    if (r.code !== 200 || !r.json) throw new Error("Session expired. Log in to Vaultwarden again");
    if (r.json.refresh_token) store.saveSecret("vwrefresh", r.json.refresh_token);
    return r.json.access_token;
  }

  async function fetchAll(tok, uk) {
    const r = await call("GET", server + "/api/sync?excludeDomains=true", { bearer: tok });
    if (r.code !== 200 || !r.json) throw new Error("Sync failed (" + r.code + ")");
    const out = [];
    for (const c of r.json.ciphers || r.json.Ciphers || []) {
      if ((c.type ?? c.Type) !== 1 || c.deletedDate) continue;
      let k = uk;
      if (c.key) { const kb = decrypt(c.key, uk); if (kb && kb.length === 64) k = keysOf(kb); }
      const l = c.login; if (!l) continue;
      const uri = l.uris && l.uris.length ? decryptText(l.uris[0].uri, k) : null; const origin = (uri && originOf(uri)) || "";
      const otp = l.totp ? decryptText(l.totp, k) : null;
      if (!origin && !otp) continue; // nothing Lodica can use
      out.push({ id: c.id, origin, user: decryptText(l.username, k) || "", pass: decryptText(l.password, k) || "", at: Date.parse(c.revisionDate) || 0, raw: c, keys: k, name: decryptText(c.name, k) || "", totp: otp || "" });
    }
    return out;
  }

  /** [pushOnly] is the Export button: nothing is pulled, everything on this computer is sent and wins over the server's copy. */
  async function sync(pushOnly = false) {
    if (!connected()) return { ok: false, error: "Not logged in" };
    if (busy) return { ok: false, error: "Already syncing" };
    busy = true; status = "Syncing…";
    try {
      const tok = await token();
      const uk = keysOf(Buffer.from(store.loadSecret("vwkey", ""), "base64"));
      let all = await fetchAll(tok, uk);
      let remote = all.filter((r) => r.origin && r.pass); // logins with an address and a password; the rest only carries authenticator keys
      // The same login twice (same site with its port, and username): keep the newest, trash the older server copies and drop older local ones.
      const acct = (o, u) => { let h = ""; try { h = new URL(o).host.toLowerCase().replace(/^www\./, ""); } catch { h = o; } return h + "\n" + String(u || "").toLowerCase(); };
      const keep = new Map();
      for (const r of remote.slice().sort((x, y) => y.at - x.at)) { const k = acct(r.origin, r.user); if (keep.has(k)) { await call("PUT", server + "/api/ciphers/" + r.id + "/delete", { body: {}, bearer: tok }).catch(() => {}); } else keep.set(k, r); }
      remote = [...keep.values()];
      const seen = new Set();
      for (const l of vault.exportAll().sort((x, y) => (y.saved || 0) - (x.saved || 0))) { const k = acct(l.origin, l.user); if (seen.has(k)) vault.remove && vault.remove(l.origin, l.user); else seen.add(k); }
      const local = vault.exportAll();
      let pulled = 0, pushed = 0;
      for (const r of remote) {
        const l = local.find((x) => x.origin === r.origin && (x.user || "") === r.user);
        if (!l) { if (!pushOnly) { vault.save(r.origin, r.user, r.pass); pulled++; } continue; }
        if (l.pass === r.pass) continue;
        if (!pushOnly && r.at > (l.saved || 0)) { vault.save(r.origin, r.user, r.pass); pulled++; continue; }
        const c = JSON.parse(JSON.stringify(r.raw));
        c.login.username = encrypt(l.user || "", r.keys); c.login.password = encrypt(l.pass, r.keys);
        const u = await call("PUT", server + "/api/ciphers/" + r.id, { body: c, bearer: tok });
        if (u.code < 200 || u.code > 299) throw new Error("Could not update " + r.origin + " (" + u.code + ")");
        pushed++;
      }
      for (const l of local) {
        if (!l.pass || remote.some((r) => r.origin === l.origin && r.user === (l.user || ""))) continue;
        const host = new URL(l.origin).hostname;
        const body = { type: 1, folderId: null, organizationId: null, name: encrypt(host, uk), notes: null, favorite: false, reprompt: 0, fields: [], passwordHistory: [], login: { username: encrypt(l.user || "", uk), password: encrypt(l.pass, uk), totp: null, uris: [{ uri: encrypt(l.origin, uk), match: null }] } };
        const c = await call("POST", server + "/api/ciphers", { body, bearer: tok });
        if (c.code < 200 || c.code > 299) { const cfg = await call("GET", server + "/api/config").catch(() => null); throw new Error("Could not save " + host + " (" + c.code + "): " + String(c.text || "").replace(/\s+/g, " ").slice(0, 400) + ". Server version " + ((cfg && cfg.json && cfg.json.version) || "unknown") + ". Your server rejected the item. Use Export as Bitwarden file instead."); }
        pushed++;
      }
      // Authenticator keys ride along in the login item's one-time-code field (an otpauth:// link or a bare base32 secret).
      const otp = totp || require("./totp");
      const norm = (x) => String(x || "").toUpperCase().replace(/[\s=-]/g, "");
      const bare = (h) => String(h || "").toLowerCase().replace(/^www\./, "").split(".").slice(-2).join(".");
      const mineOtp = otp.exportAll();
      const known = new Set();
      for (const r of all) {
        if (!r.totp) continue;
        const t = otp.fromText(r.totp); if (!t) continue;
        known.add(norm(t.secret));
        if (!pushOnly && !mineOtp.some((m) => norm(m.secret) === norm(t.secret))) {
          let host = ""; try { host = r.origin ? new URL(r.origin).hostname.replace(/^www\./, "") : ""; } catch { /* no host */ }
          otp.importMany([{ id: "vw-" + r.id, label: r.name || t.label, issuer: t.issuer, name: t.name, secret: norm(t.secret), digits: t.digits, period: t.period, algo: t.algo, host }]);
          pulled++;
        }
      }
      const uriOf = (m) => "otpauth://totp/" + encodeURIComponent(m.label || m.host || "Account") + "?secret=" + norm(m.secret) + "&algorithm=" + (m.algo || "SHA1") + "&digits=" + (m.digits || 6) + "&period=" + (m.period || 30);
      for (const m of mineOtp) {
        if (known.has(norm(m.secret))) continue;
        const target = m.host ? all.find((r) => !r.totp && r.origin && bare(new URL(r.origin).hostname) === bare(m.host)) : null;
        if (target) {
          const c = JSON.parse(JSON.stringify(target.raw));
          c.login.totp = encrypt(uriOf(m), target.keys);
          const u = await call("PUT", server + "/api/ciphers/" + target.id, { body: c, bearer: tok });
          if (u.code < 200 || u.code > 299) throw new Error("Could not save the authenticator key for " + m.host + " (" + u.code + ")");
          target.totp = uriOf(m);
        } else {
          const login = { username: null, password: null, totp: encrypt(uriOf(m), uk) };
          if (m.host) login.uris = [{ uri: encrypt("https://" + m.host, uk), match: null }];
          const cr = await call("POST", server + "/api/ciphers", { body: { type: 1, name: encrypt(m.label || m.host || "Authenticator", uk), favorite: false, login }, bearer: tok });
          if (cr.code < 200 || cr.code > 299) throw new Error("Could not save the authenticator key (" + cr.code + ")");
        }
        pushed++;
      }
      status = "Synced: " + pulled + " from the server, " + pushed + " sent";
      return { ok: true, pulled, pushed, message: status };
    } catch (e) { status = String(e && e.message || e).slice(0, 300); return { ok: false, error: status }; }
    finally { busy = false; }
  }

  /** A login was saved on this computer: sync shortly after (debounced). */
  function changed() {
    if (!connected()) return;
    clearTimeout(timer);
    timer = setTimeout(() => { sync().catch(() => {}); }, 3000);
    if (timer.unref) timer.unref();
  }

  /** A login was deleted here: remove it on the server too so the next sync does not bring it back. */
  async function forget(origin, user) {
    if (!connected()) return false;
    try {
      const tok = await token();
      const uk = keysOf(Buffer.from(store.loadSecret("vwkey", ""), "base64"));
      for (const r of await fetchAll(tok, uk)) if (r.origin === origin && r.user === (user || "")) await call("PUT", server + "/api/ciphers/" + r.id + "/delete", { body: {}, bearer: tok });
      return true;
    } catch { return false; }
  }

  /** The whole vault as an unencrypted Bitwarden JSON export, importable in any Vaultwarden or Bitwarden web vault. */
  function exportJson() {
    const otp = totp || require("./totp");
    const norm = (x) => String(x || "").toUpperCase().replace(/[\s=-]/g, "");
    const bare = (h) => String(h || "").toLowerCase().replace(/^www\./, "").split(".").slice(-2).join(".");
    const make = (name, user, pass, uri, totpUri) => ({ id: crypto.randomUUID(), organizationId: null, folderId: null, type: 1, reprompt: 0, name, notes: null, favorite: false, login: { uris: uri ? [{ match: null, uri }] : [], username: user || null, password: pass || null, totp: totpUri || null }, collectionIds: null });
    const items = vault.exportAll().map((l) => { let h = l.origin; try { h = new URL(l.origin).hostname; } catch { /* keep */ } return make(h, l.user, l.pass, l.origin, null); });
    for (const m of otp.exportAll()) {
      const uri = "otpauth://totp/" + encodeURIComponent(m.label || m.host || "Account") + "?secret=" + norm(m.secret) + "&algorithm=" + (m.algo || "SHA1") + "&digits=" + (m.digits || 6) + "&period=" + (m.period || 30);
      const t = m.host ? items.find((i) => !i.login.totp && i.login.uris.length && bare(new URL(i.login.uris[0].uri).hostname) === bare(m.host)) : null;
      if (t) t.login.totp = uri; else items.push(make(m.label || m.host || "Authenticator", "", "", m.host ? "https://" + m.host : "", uri));
    }
    return JSON.stringify({ encrypted: false, folders: [], items }, null, 2);
  }

  return { exportJson, login, logout, sync, changed, forget, state: () => ({ connected: connected(), server, email, status, busy }), _crypto: { encrypt, decrypt, stretch } };
}

let shared = null;
/** The app-wide instance, tied to the real vault. */
const get = () => shared || (shared = create(require("./vault")));

module.exports = { create, originOf, get };
