'use strict';
// HTTPS API on its own port (default 44741): https://lodica.<domain>:44741/{api,t}/*.
const http = require('http');
const https = require('https');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const { cfg, tokenOk, limited, noteFail } = require('./config');
const { parseMessage } = require('./mime');
const page = require('./tabs-page');
const search = require('./search');
const shop = require('./shop');
const coupons = require('./coupons');
const adblock = require('./adblock');
const updates = require('./updates');
const selfupdate = require('./selfupdate');
const chat = require('./chat');
const support = require('./support');
const testsession = require('./testsession');
const chatfile = require('./chatfile');
const notebook = require('./notebook');
const screen = require('./screen');
const pcscreen = require('./pcscreen');
const live = require('./live');
const devices = require('./devices');
const enroll = require('./enroll');
const { cleanTheme } = require('./theme');
const livePage = require('fs').readFileSync(require('path').join(__dirname, 'live-page.html'), 'utf8');
const gatePage = require('fs').readFileSync(require('path').join(__dirname, 'gate-page.html'), 'utf8');

// Exim delivers every recipient to one maildir (tainted local parts cannot name
// directories); the alias comes from the Envelope-to header Exim adds per delivery.
const MAIL_DIR = path.join(cfg.dataDir, 'mail', 'inbox');
const TAB_DIR = path.join(cfg.dataDir, 'tabs');
const FILE_RE = /^[A-Za-z0-9_,:=-][A-Za-z0-9._,:=-]{0,254}$/;

const stats = { requests: 0, authFail: 0, mailListed: 0, mailDeleted: 0, tabPut: 0, tabGet: 0, tabDeleted: 0, sweptMail: 0, sweptTabs: 0, errors: 0, updChecks: 0, updDownloads: 0 };

// ---------- helpers ----------
function clientIp(req) {
  // Behind your own reverse proxy (loopback listener only) the proxy appends the real client
  // address as the last X-Forwarded-For entry. Direct connections are never trusted for it.
  const ra = req.socket.remoteAddress || '';
  const xff = req.headers['x-forwarded-for'];
  if ((ra === '127.0.0.1' || ra === '::1' || ra === '::ffff:127.0.0.1') && typeof xff === 'string' && xff) {
    const parts = xff.split(',');
    return parts[parts.length - 1].trim() || req.socket.remoteAddress;
  }
  return req.socket.remoteAddress || '?';
}

function send(req, res, status, body, headers = {}) {
  const buf = body == null ? Buffer.alloc(0) : Buffer.isBuffer(body) ? body : Buffer.from(String(body), 'utf8');
  const h = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers };
  if (status !== 204 && status !== 304) h['Content-Length'] = buf.length;
  res.writeHead(status, h);
  res.end(req.method === 'HEAD' || status === 204 ? undefined : buf);
}
const sendText = (req, res, status, text, extra) => send(req, res, status, text + '\n', { 'Content-Type': 'text/plain; charset=utf-8', ...extra });
const sendJson = (req, res, status, obj, extra) => send(req, res, status, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8', ...extra });

function authed(req, res) {
  const ip = clientIp(req);
  if (limited(ip)) { sendText(req, res, 429, 'too many failed attempts', { 'Retry-After': '900' }); return false; }
  const h = req.headers.authorization;
  const m = typeof h === 'string' && /^Bearer[ \t]+(\S+)[ \t]*$/i.exec(h);
  if (m && tokenOk(m[1])) return true;
  stats.authFail++;
  noteFail(ip);
  sendText(req, res, 401, 'unauthorized', { 'WWW-Authenticate': 'Bearer realm="Lodica"' });
  return false;
}

let native = null;
try { native = require('../native/lodica_native.node'); } catch { /* not built: use JS */ }

const b64u = (s) => Buffer.from(s, 'utf8').toString('base64url');
// Mail id = base64url(maildir file name).
function mailIdDecode(id) {
  if (native) { const file = native.mailIdDecode(id); return file == null ? null : { file }; }
  if (!/^[A-Za-z0-9_-]{4,512}$/.test(id)) return null;
  const file = Buffer.from(id, 'base64url').toString('utf8');
  if (!FILE_RE.test(file) || b64u(file) !== id) return null;
  return { file };
}

function parseSince(v) {
  if (native) { const n = native.parseSince(v == null ? '' : v); return n < 0 ? NaN : n; }
  if (v == null || v === '') return 0;
  if (/^\d{1,16}$/.test(v)) {
    const n = Number(v);
    return n < 1e11 ? n * 1000 : n;                  // accept seconds or milliseconds
  }
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : NaN;
}

async function listDir(d) {
  try { return await fsp.readdir(d); } catch (e) { if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return []; throw e; }
}

// Alias of a stored message, from the Envelope-to header (Exim strips any
// sender-supplied Envelope-to and adds its own). Cached per file name.
const aliasCache = new Map();
const domRe = new RegExp('@' + cfg.mailDomain.replace(/\./g, '\\.') + '$', 'i');
async function aliasOf(full, file) {
  let a = aliasCache.get(file);
  if (a !== undefined) return a;
  a = '';
  let fh;
  try {
    fh = await fsp.open(full, 'r');
    const buf = Buffer.alloc(16384);
    const { bytesRead } = await fh.read(buf, 0, buf.length, 0);
    let head = buf.subarray(0, bytesRead).toString('latin1');
    const end = head.search(/\r?\n\r?\n/);
    if (end >= 0) head = head.slice(0, end);
    head = head.replace(/\r?\n[ \t]+/g, ' ');
    const m = /^Envelope-to:[ \t]*(.*)$/im.exec(head);
    if (m) {
      for (const raw of m[1].split(',')) {
        const addr = raw.trim().replace(/^<|>$/g, '').toLowerCase();
        if (!domRe.test(addr)) continue;
        const lp = addr.slice(0, addr.lastIndexOf('@'));
        if (cfg.aliasRe.test(lp)) { a = lp; break; }
      }
    }
  } catch { return ''; } finally { if (fh) await fh.close().catch(() => {}); }
  aliasCache.set(file, a);
  if (aliasCache.size > 20000) aliasCache.delete(aliasCache.keys().next().value);
  return a;
}

// Collect {alias, file, full, mtime, size} for messages in new/ and cur/.
// alias: null = all aliases.
async function collectMail(alias = null) {
  const out = [];
  for (const sub of ['new', 'cur']) {
    const dir = path.join(MAIL_DIR, sub);
    for (const file of await listDir(dir)) {
      if (!FILE_RE.test(file)) continue;
      const full = path.join(dir, file);
      try {
        const st = await fsp.stat(full);
        if (!st.isFile()) continue;
        const a = await aliasOf(full, file);
        if (alias !== null && a !== alias) continue;
        out.push({ alias: a, file, full, mtime: st.mtimeMs, size: st.size });
      } catch { /* raced with delete */ }
    }
  }
  return out;
}

// Small parse cache keyed by path+mtime+size.
const parseCache = new Map();
async function parsed(m) {
  const k = `${m.full}|${m.mtime}|${m.size}`;
  let v = parseCache.get(k);
  if (v) { parseCache.delete(k); parseCache.set(k, v); return v; }
  v = parseMessage(await fsp.readFile(m.full));
  parseCache.set(k, v);
  if (parseCache.size > 300) parseCache.delete(parseCache.keys().next().value);
  return v;
}

// ---------- mail ----------
async function mailList(req, res, url) {
  let alias = null;
  const a = url.searchParams.get('alias');
  if (a != null && a !== '') {
    alias = a.trim().toLowerCase().replace(domRe, '');
    if (!cfg.aliasRe.test(alias)) return sendText(req, res, 400, 'bad alias');
  }
  const since = parseSince(url.searchParams.get('since'));
  if (Number.isNaN(since)) return sendText(req, res, 400, 'bad since');
  const cutoff = Math.max(since, Date.now() - cfg.mailTtlMs);
  const msgs = (await collectMail(alias)).filter((m) => m.mtime >= cutoff);
  msgs.sort((x, y) => y.mtime - x.mtime);
  const out = [];
  for (const m of msgs.slice(0, cfg.mailListMax)) {
    let p;
    try { p = await parsed(m); } catch { continue; }
    const date = p.date && Number.isFinite(p.date) ? p.date : m.mtime;
    out.push({
      id: b64u(m.file),
      alias: m.alias,
      to: p.to || `${m.alias}@${cfg.mailDomain}`,
      from: p.from || '',
      subject: p.subject || '',
      date: new Date(date).toISOString(),
      received: new Date(m.mtime).toISOString(),
      text: p.text || '',
      html: p.html || null,
      links: p.links || [],
    });
  }
  stats.mailListed += out.length;
  sendJson(req, res, 200, out);
}

async function mailDelete(req, res, id) {
  const d = mailIdDecode(id);
  if (!d) return sendText(req, res, 404, 'not found');
  let gone = false;
  for (const sub of ['new', 'cur']) {
    try { await fsp.unlink(path.join(MAIL_DIR, sub, d.file)); gone = true; } catch { /* try next */ }
  }
  if (!gone) return sendText(req, res, 404, 'not found');
  aliasCache.delete(d.file);
  stats.mailDeleted++;
  send(req, res, 204);
}

// ---------- tabs ----------
const tabPath = (id) => path.join(TAB_DIR, id + '.bin');

function readBody(req, max) {
  return new Promise((resolve, reject) => {
    const cl = req.headers['content-length'];
    if (cl != null && (!/^\d+$/.test(cl) || Number(cl) > max)) return reject(Object.assign(new Error('too large'), { status: 413 }));
    const chunks = []; let n = 0; let done = false;
    req.on('data', (c) => {
      if (done) return;
      n += c.length;
      if (n > max) { done = true; reject(Object.assign(new Error('too large'), { status: 413 })); req.resume(); return; }
      chunks.push(c);
    });
    req.on('end', () => { if (!done) { done = true; resolve(Buffer.concat(chunks, n)); } });
    req.on('error', (e) => { if (!done) { done = true; reject(e); } });
  });
}

async function tabPut(req, res, id) {
  let body;
  try { body = await readBody(req, cfg.tabMaxBytes); }
  catch (e) { return sendText(req, res, e.status || 400, e.status === 413 ? 'payload too large (max 524288 bytes)' : 'bad body', { Connection: 'close' }); }
  if (body.length < cfg.tabMinBytes) return sendText(req, res, 400, 'body must be iv(12) || ciphertext+tag');
  const tmp = path.join(TAB_DIR, `.${id}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`);
  await fsp.writeFile(tmp, body, { mode: 0o600 });
  await fsp.rename(tmp, tabPath(id));
  stats.tabPut++;
  send(req, res, 204);
}

// ?wait=<s>&since=<mtimeMs>: hold the request until the blob changes (long poll), 304 when it did not.
async function tabGet(req, res, id) {
  let st;
  const q = new URL(req.url, 'http://x').searchParams;
  const wait = Math.min(25, Math.max(0, Number(q.get('wait')) || 0));
  const since = Number(q.get('since')) || 0;
  const until = Date.now() + wait * 1000;
  for (;;) {
    try { st = await fsp.stat(tabPath(id)); } catch { st = null; }
    if (!wait || (st && Math.floor(st.mtimeMs) > since) || Date.now() >= until || req.destroyed) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!st) return sendText(req, res, 404, 'not found');
  if (wait && Math.floor(st.mtimeMs) <= since) return send(req, res, 304);
  if (Date.now() - st.mtimeMs > cfg.tabTtlMs) {
    fsp.unlink(tabPath(id)).catch(() => {});
    return sendText(req, res, 404, 'not found');
  }
  const buf = await fsp.readFile(tabPath(id));
  stats.tabGet++;
  send(req, res, 200, buf, {
    'Content-Type': 'application/octet-stream',
    'Cache-Control': 'no-store',
    'Last-Modified': new Date(st.mtimeMs).toUTCString(),
    'X-Mtime': String(Math.floor(st.mtimeMs)),
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Resource-Policy': 'same-origin',
  });
}

async function tabDelete(req, res, id) {
  try { await fsp.unlink(tabPath(id)); } catch { return sendText(req, res, 404, 'not found'); }
  stats.tabDeleted++;
  send(req, res, 204);
}

// ---------- aliases ----------
// One shared list per token, so every browser on the account sees every hidden address.
const ALIAS_FILE = path.join(cfg.dataDir, 'aliases.json');
const ALIAS_MAX = 500;
let aliasList = null;
let aliasWrite = Promise.resolve();

async function loadAliases() {
  if (aliasList) return aliasList;
  try { const v = JSON.parse(await fsp.readFile(ALIAS_FILE, 'utf8')); aliasList = Array.isArray(v) ? v.filter((x) => x && typeof x === 'object' && typeof x.address === 'string').map((x) => ({ ...x, created: Number(x.created) || 0 })) : []; }
  catch { aliasList = []; }
  return aliasList;
}

function saveAliases() {
  const data = JSON.stringify(aliasList);
  aliasWrite = aliasWrite.then(async () => {
    const tmp = `${ALIAS_FILE}.${process.pid}.tmp`;
    await fsp.writeFile(tmp, data, { mode: 0o600 });
    await fsp.rename(tmp, ALIAS_FILE);
  }).catch(() => {});
  return aliasWrite;
}

const localOf = (addr) => String(addr || '').trim().toLowerCase().replace(domRe, '');

async function aliasesGet(req, res) {
  sendJson(req, res, 200, await loadAliases());
}

// Body: one {address, site, created} or an array of them. Existing entries are kept (merge by address).
async function aliasesPost(req, res) {
  let body;
  try { body = JSON.parse((await readBody(req, 64 * 1024)).toString('utf8')); }
  catch (e) { return sendText(req, res, e.status || 400, 'bad body', { Connection: 'close' }); }
  const items = Array.isArray(body) ? body : [body];
  const list = await loadAliases();
  for (const it of items) {
    if (!it || typeof it !== 'object') continue;
    const local = localOf(it.address);
    if (!cfg.aliasRe.test(local)) continue;
    const entry = {
      address: `${local}@${cfg.mailDomain}`,
      site: typeof it.site === 'string' ? it.site.slice(0, 200) : '',
      created: Number.isFinite(it.created) ? it.created : Date.now(),
    };
    if (typeof it.own === 'string' && it.own.length <= 200) entry.own = it.own;
    const i = list.findIndex((x) => localOf(x.address) === local);
    if (i >= 0) list[i] = Object.assign(list[i], entry, { site: entry.site || list[i].site }); else list.push(entry);
  }
  list.sort((x, y) => y.created - x.created);
  if (list.length > ALIAS_MAX) list.length = ALIAS_MAX;
  await saveAliases();
  sendJson(req, res, 200, list);
}

/** decodeURIComponent that returns '' for a malformed escape instead of throwing (a throw becomes a 500). */
const unescapePart = (v) => native ? native.unescapePart(v) : (() => { try { return decodeURIComponent(v); } catch { return ''; } })();

async function aliasesDelete(req, res, id) {
  const local = localOf(unescapePart(id));
  const list = await loadAliases();
  const i = list.findIndex((x) => localOf(x.address) === local);
  if (i < 0) return sendText(req, res, 404, 'not found');
  list.splice(i, 1);
  await saveAliases();
  send(req, res, 204);
}

// ---------- custom theme ----------
// One user-made theme per token, newest write wins, so every browser on the account shows the same colours.
const THEME_FILE = path.join(cfg.dataDir, 'theme.json');

async function themeGet(req, res) {
  let v = null;
  try { v = JSON.parse(await fsp.readFile(THEME_FILE, 'utf8')); } catch { /* none saved yet */ }
  sendJson(req, res, 200, v);
}

async function themePut(req, res) {
  let b;
  try { b = JSON.parse((await readBody(req, 4 * 1024)).toString('utf8')); }
  catch (e) { return sendText(req, res, e.status || 400, 'bad body', { Connection: 'close' }); }
  const out = cleanTheme(b);
  if (!out) return sendText(req, res, 400, 'bad theme');
  const tmp = `${THEME_FILE}.${process.pid}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(out), { mode: 0o600 });
  await fsp.rename(tmp, THEME_FILE);
  sendJson(req, res, 200, out);
}

// ---------- custom emojis ----------
// Shared sticker-style emojis for every browser on this token. Entries merge by name, newest `at` wins, `del` is a tombstone.
const EMOJI_FILE = path.join(cfg.dataDir, 'emojis.json');
const EMOJI_MAX = 200;
const EMOJI_IMG_MAX = 96 * 1024;
let emojiList = null;

async function loadEmojis() {
  if (emojiList) return emojiList;
  try { emojiList = JSON.parse(await fsp.readFile(EMOJI_FILE, 'utf8')); } catch { emojiList = []; }
  if (!Array.isArray(emojiList)) emojiList = [];
  emojiList = emojiList.filter((x) => x && typeof x === 'object' && typeof x.name === 'string');
  return emojiList;
}

async function emojisGet(req, res) {
  sendJson(req, res, 200, await loadEmojis());
}

async function emojisPost(req, res) {
  let b;
  try { b = JSON.parse((await readBody(req, 160 * 1024)).toString('utf8')); }
  catch (e) { return sendText(req, res, e.status || 400, 'bad body', { Connection: 'close' }); }
  const name = b && typeof b.name === 'string' ? b.name : '';
  if (!/^[a-z0-9_]{1,32}$/.test(name)) return sendText(req, res, 400, 'bad name');
  const del = b.del === true;
  const png = typeof b.png === 'string' ? b.png : '';
  if (!del && (!png || png.length > EMOJI_IMG_MAX || !/^[A-Za-z0-9+/=]+$/.test(png))) return sendText(req, res, 400, 'bad image');
  const entry = { name, png: del ? '' : png, del, at: Number.isFinite(b.at) ? Math.min(b.at, Date.now() + 864e5) : Date.now() };
  const list = await loadEmojis();
  const i = list.findIndex((x) => x.name === name);
  if (i >= 0) { if (list[i].at > entry.at) return sendJson(req, res, 200, list[i]); list[i] = entry; }
  else {
    if (del) return sendJson(req, res, 200, entry); // deleting an unknown name stores nothing
    if (list.filter((x) => !x.del).length >= EMOJI_MAX) return sendText(req, res, 409, 'emoji limit reached');
    list.push(entry);
  }
  // Keep at most EMOJI_MAX tombstones: drop the oldest.
  const dead = list.filter((x) => x.del).sort((a, c) => a.at - c.at).slice(0, Math.max(0, list.filter((x) => x.del).length - EMOJI_MAX));
  for (const d of dead) list.splice(list.indexOf(d), 1);
  const tmp = `${EMOJI_FILE}.${process.pid}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(list), { mode: 0o600 });
  await fsp.rename(tmp, EMOJI_FILE);
  sendJson(req, res, 200, entry);
}

// ---------- device pairing codes ----------
// A short code that hands the (already end-to-end encrypted) link secret to another device on the same token. 10 minutes, single use.
const pairCodes = new Map();
const PAIR_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
async function pairPost(req, res) {
  let b;
  try { b = JSON.parse((await readBody(req, 2048)).toString('utf8')); }
  catch (e) { return sendText(req, res, e.status || 400, 'bad body', { Connection: 'close' }); }
  const link = b && typeof b.link === 'string' ? b.link : '';
  if (!(native ? native.pairLink(link) : /^[A-Za-z0-9_-]{22}#[A-Za-z0-9_-]{43}$/.test(link.split('/').pop()))) return sendText(req, res, 400, 'bad link');
  const now = Date.now();
  for (const [c, e] of pairCodes) if (now - e.at > 600e3) pairCodes.delete(c);
  if (pairCodes.size > 200) return sendText(req, res, 429, 'too many codes');
  let code;
  do { const r = require('crypto').randomBytes(6); code = native ? native.pairCode(r) : ''; if (!native) for (let i = 0; i < 6; i++) code += PAIR_ALPHA[r[i] & 31]; } while (pairCodes.has(code));
  pairCodes.set(code, { link: link.split('/').pop(), at: now });
  sendJson(req, res, 200, { code, expires: now + 600e3 });
}
async function pairGet(req, res, code) {
  const k = String(code).toUpperCase();
  const e = pairCodes.get(k);
  if (!e || Date.now() - e.at > 600e3) return sendText(req, res, 404, 'unknown or expired code');
  pairCodes.delete(k);
  sendJson(req, res, 200, { link: e.link });
}

// ---------- router ----------
async function route(req, res) {
  stats.requests++;
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch { return sendText(req, res, 400, 'bad request'); }
  const p = url.pathname;
  const m = req.method === 'HEAD' ? 'GET' : req.method;
  const not = (allow) => sendText(req, res, 405, 'method not allowed', { Allow: allow });

  if (p === '/api/health') return m === 'GET' ? sendText(req, res, 200, 'ok') : not('GET, HEAD');

  if (p === '/api/mail') {
    if (m !== 'GET') return not('GET, HEAD');
    if (!authed(req, res)) return;
    return mailList(req, res, url);
  }
  let r;
  if ((r = /^\/api\/mail\/([^/]+)$/.exec(p))) {
    if (m !== 'DELETE') return not('DELETE');
    if (!authed(req, res)) return;
    return mailDelete(req, res, r[1]);
  }
  if (p === '/api/support') {
    if (m !== 'POST') return not('POST');
    if (!authed(req, res)) return;
    return support.create(req, res, clientIp(req), { sendJson, sendText, readBody });
  }
  if ((r = /^\/api\/support\/link\/(start|verify|remove)$/.exec(p))) {
    if (m !== 'POST') return not('POST');
    if (!authed(req, res)) return;
    return support.link(req, res, r[1], clientIp(req), { sendJson, sendText, readBody });
  }
  if (p === '/api/support/test/unlock') {
    if (m !== 'POST') return not('POST');
    if (!authed(req, res)) return;
    return testsession.unlock(req, res, clientIp(req), { sendJson, sendText, readBody });
  }
  if (p === '/api/support/test') {
    if (m !== 'POST') return not('POST');
    if (!authed(req, res)) return;
    return testsession.start(req, res, clientIp(req), { sendJson, sendText, readBody });
  }
  if ((r = /^\/api\/support\/test\/([0-9a-f]{16})$/.exec(p))) {
    if (m !== 'GET' && m !== 'POST') return not('GET, HEAD, POST');
    if (!authed(req, res)) return;
    const h = { sendJson, sendText, readBody };
    return m === 'GET' ? testsession.clientGet(req, res, r[1], h) : testsession.clientPost(req, res, r[1], h);
  }
  if (p === '/api/support/admin/test/join') {
    if (m !== 'POST') return not('POST');
    if (!support.adminOk(req)) return sendText(req, res, 401, 'unauthorized');
    return testsession.join(req, res, { sendJson, sendText, readBody });
  }
  if (p === '/api/support/admin/test') {
    if (m !== 'GET') return not('GET, HEAD');
    if (!support.adminOk(req)) return sendText(req, res, 401, 'unauthorized');
    return testsession.adminList(req, res, { sendJson, sendText, readBody });
  }
  if ((r = /^\/api\/support\/admin\/test\/([0-9a-f]{16})$/.exec(p))) {
    if (m !== 'GET' && m !== 'POST') return not('GET, HEAD, POST');
    if (!support.adminOk(req)) return sendText(req, res, 401, 'unauthorized');
    const h = { sendJson, sendText, readBody };
    return m === 'GET' ? testsession.adminGet(req, res, r[1], h) : testsession.command(req, res, r[1], h);
  }
  if (p === '/api/support/admin') {
    if (m !== 'GET') return not('GET, HEAD');
    return support.adminList(req, res, url, { sendJson, sendText, readBody });
  }
  if ((r = /^\/api\/support\/admin\/([0-9a-f]{16})$/.exec(p))) {
    if (m !== 'POST') return not('POST');
    return support.adminPost(req, res, r[1], { sendJson, sendText, readBody });
  }
  if ((r = /^\/api\/support\/admin\/([0-9a-f]{16})\/img\/([0-9a-f]{16}-[0-9a-f]{12}\.(?:jpg|png))$/.exec(p))) {
    if (m !== 'GET') return not('GET, HEAD');
    return support.image(req, res, r[1], r[2], true, { sendJson, sendText, readBody });
  }
  if ((r = /^\/api\/support\/([0-9a-f]{16})\/img\/([0-9a-f]{16}-[0-9a-f]{12}\.(?:jpg|png))$/.exec(p))) {
    if (m !== 'GET') return not('GET, HEAD');
    if (!authed(req, res)) return;
    return support.image(req, res, r[1], r[2], false, { sendJson, sendText, readBody });
  }
  if ((r = /^\/api\/support\/([0-9a-f]{16})\/push$/.exec(p))) {
    if (m !== 'POST') return not('POST');
    if (!authed(req, res)) return;
    return support.push(req, res, r[1], { sendJson, sendText, readBody });
  }
  if ((r = /^\/api\/support\/([0-9a-f]{16})$/.exec(p))) {
    if (m !== 'GET' && m !== 'POST') return not('GET, HEAD, POST');
    if (!authed(req, res)) return;
    const h = { sendJson, sendText, readBody };
    return m === 'GET' ? support.get(req, res, r[1], h) : support.reply(req, res, r[1], clientIp(req), h);
  }
  if (p === '/api/chat') {
    if (m !== 'GET' && m !== 'POST') return not('GET, HEAD, POST');
    if (!authed(req, res)) return;
    const h = { sendJson, sendText, readBody };
    return m === 'GET' ? chat.get(req, res, url, h) : chat.post(req, res, clientIp(req), h);
  }
  if (p === '/api/chat/file') {
    if (m !== 'POST') return not('POST');
    if (!authed(req, res)) return;
    return chat.postFile(req, res, clientIp(req), url, { sendJson, sendText, readBody });
  }
  if ((r = /^\/api\/chat\/file\/([0-9a-f]{24})$/.exec(p))) {
    if (m !== 'GET' && m !== 'HEAD') return not('GET, HEAD');
    if (!authed(req, res)) return;
    return chatfile.serve(req, res, r[1], url.searchParams.get('dl') === '1');
  }
  if (p === '/api/chat/rooms') {
    if (m !== 'GET') return not('GET, HEAD');
    if (!authed(req, res)) return;
    return chat.rooms(req, res, { sendJson, sendText, readBody }, url);
  }
  if (p === '/api/chat/group') {
    if (m !== 'GET' && m !== 'POST') return not('GET, HEAD, POST');
    if (!authed(req, res)) return;
    const h = { sendJson, sendText, readBody };
    return m === 'GET' ? chat.groupGet(req, res, url, h) : chat.groupSet(req, res, clientIp(req), h);
  }
  if (p === '/api/chat/invites') {
    if (m !== 'GET') return not('GET, HEAD');
    if (!authed(req, res)) return;
    return chat.invites(req, res, url, { sendJson, sendText, readBody });
  }
  if (p === '/api/chat/group/join' || p === '/api/chat/group/leave') {
    if (m !== 'POST') return not('POST');
    if (!authed(req, res)) return;
    const h = { sendJson, sendText, readBody };
    return p.endsWith('/join') ? chat.groupJoin(req, res, clientIp(req), h) : chat.groupLeave(req, res, clientIp(req), h);
  }
  if (p === '/api/chat/users') {
    if (m !== 'GET') return not('GET, HEAD');
    if (!authed(req, res)) return;
    return chat.users(req, res, url, { sendJson, sendText, readBody });
  }
  if (p === '/api/chat/read') {
    if (m !== 'POST') return not('POST');
    if (!authed(req, res)) return;
    return chat.read(req, res, { sendJson, sendText, readBody });
  }
  if (p === '/api/chat/face') {
    if (m !== 'POST') return not('POST');
    if (!authed(req, res)) return;
    return chat.face(req, res, { sendJson, sendText, readBody });
  }
  if (p === '/api/chat/reads') {
    if (m !== 'GET') return not('GET, HEAD');
    if (!authed(req, res)) return;
    return chat.readsOf(req, res, url, { sendJson, sendText, readBody });
  }
  if (p === '/api/chat/claim') {
    if (m !== 'GET') return not('GET, HEAD');
    if (!authed(req, res)) return;
    return chat.claim(req, res, url, { sendJson, sendText, readBody });
  }
  const lv = /^\/live\/([0-9a-f]{12})(\/frame|\/info)?$/.exec(p);
  if (lv) {
    if (m !== 'GET') return not('GET, HEAD');
    const h = { sendJson, sendText, readBody };
    if (lv[2] === '/frame') return live.publicFrame(req, res, h, lv[1]);
    if (lv[2] === '/info') return live.publicInfo(req, res, h, lv[1]);
    return send(req, res, 200, livePage, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob:; connect-src 'self'; base-uri 'none'; form-action 'none'",
      'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
    });
  }
  if (p === '/gate') {
    if (m !== 'GET') return not('GET, HEAD');
    return send(req, res, 200, gatePage, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'",
      'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
    });
  }
  if (p === '/gate/start') {
    if (m !== 'POST') return not('POST');
    return enroll.start(req, res, clientIp(req), { sendJson, sendText, readBody });
  }
  if ((r = /^\/gate\/state\/([^/]+)$/.exec(p))) {
    if (m !== 'GET') return not('GET, HEAD');
    return enroll.status(req, res, clientIp(req), unescapePart(r[1]).slice(0, 32), { sendJson, sendText, readBody });
  }
  if ((r = /^\/pending\/([^/]+)$/.exec(p))) {
    if (m !== 'GET') return not('GET, HEAD');
    if (!authed(req, res)) return;
    return enroll.take(req, res, clientIp(req), unescapePart(r[1]).slice(0, 32), { sendJson, sendText, readBody });
  }
  if (p === '/api/theme') {
    if (m !== 'GET' && m !== 'PUT') return not('GET, HEAD, PUT');
    if (!authed(req, res)) return;
    return m === 'GET' ? themeGet(req, res) : themePut(req, res);
  }
  if (p === '/api/notebook') {
    if (m !== 'GET' && m !== 'PUT' && m !== 'POST' && m !== 'DELETE') return not('GET, HEAD, PUT, POST, DELETE');
    if (!authed(req, res)) return;
    const h = { sendJson, sendText, readBody };
    if (m === 'POST') return notebook.create(req, res, h);
    if (m === 'DELETE') return notebook.remove(req, res, h);
    return m === 'GET' ? notebook.get(req, res, h) : notebook.put(req, res, h);
  }
  if (p === '/api/devices') {
    if (m !== 'GET' && m !== 'POST') return not('GET, HEAD, POST');
    if (!authed(req, res)) return;
    if (m === 'GET') return sendJson(req, res, 200, { devices: devices.list() });
    let b;
    try { b = JSON.parse((await readBody(req, 4096)).toString('utf8')); }
    catch (e) { return sendText(req, res, e.status || 400, 'bad body', { Connection: 'close' }); }
    const d = devices.register(b);
    return d ? sendJson(req, res, 200, d) : sendText(req, res, 400, 'bad device');
  }
  if ((r = /^\/api\/devices\/([A-Za-z0-9_-]{1,64})$/.exec(p))) {
    if (m !== 'DELETE') return not('DELETE');
    if (!authed(req, res)) return;
    return devices.remove(r[1]) ? send(req, res, 204, null) : sendText(req, res, 404, 'unknown device');
  }
  if (p === '/api/screen') {
    if (m !== 'GET' && m !== 'PUT' && m !== 'DELETE') return not('GET, HEAD, PUT, DELETE');
    if (!authed(req, res)) return;
    const h = { sendJson, sendText, readBody };
    if (m === 'DELETE') return screen.remove(req, res, h);
    return m === 'GET' ? screen.get(req, res, h) : screen.put(req, res, h);
  }
  if (p === '/api/screen/input') {
    if (m !== 'GET' && m !== 'POST') return not('GET, POST');
    if (!authed(req, res)) return;
    const h = { sendJson, sendText, readBody };
    return m === 'GET' ? screen.inputGet(req, res, h) : screen.inputPost(req, res, h);
  }
  if (p === '/api/live' || p === '/api/live/frame' || p === '/api/live/list' || p === '/api/live/info') {
    if (!authed(req, res)) return;
    const h = { sendJson, sendText, readBody };
    if (p === '/api/live') return m === 'POST' ? live.action(req, res, h) : not('POST');
    if (p === '/api/live/frame') return m === 'PUT' ? live.putFrame(req, res, h) : m === 'GET' ? live.getFrame(req, res, h) : not('GET, PUT');
    if (m !== 'GET') return not('GET, HEAD');
    return p === '/api/live/list' ? live.list(req, res, h) : live.info(req, res, h);
  }
  if (p === '/api/pcscreen') {
    if (m !== 'GET' && m !== 'PUT' && m !== 'DELETE') return not('GET, HEAD, PUT, DELETE');
    if (!authed(req, res)) return;
    const h = { sendJson, sendText, readBody };
    if (m === 'DELETE') return pcscreen.remove(req, res, h);
    return m === 'GET' ? pcscreen.get(req, res, h) : pcscreen.put(req, res, h);
  }
  if (p === '/api/pcscreen/input') {
    if (m !== 'GET' && m !== 'POST') return not('GET, POST');
    if (!authed(req, res)) return;
    const h = { sendJson, sendText, readBody };
    return m === 'GET' ? pcscreen.inputGet(req, res, h) : pcscreen.inputPost(req, res, h);
  }
  if (p === '/api/pcscreen/request') {
    if (m !== 'GET' && m !== 'POST' && m !== 'DELETE') return not('GET, POST, DELETE');
    if (!authed(req, res)) return;
    const h = { sendJson, sendText, readBody };
    if (m === 'GET') return pcscreen.requestGet(req, res, h);
    if (m === 'DELETE') return pcscreen.requestDelete(req, res);
    return pcscreen.requestPost(req, res, h);
  }
  if (p === '/api/pair') {
    if (m !== 'POST') return not('POST');
    if (!authed(req, res)) return;
    return pairPost(req, res);
  }
  if ((r = /^\/api\/pair\/([A-Za-z0-9]{6})$/.exec(p))) {
    if (m !== 'GET') return not('GET, HEAD');
    if (!authed(req, res)) return;
    return pairGet(req, res, r[1]);
  }
  // The host list itself, for browsers that block locally with the server's lists (no traffic through the server).
  if (p === '/api/adblock/hosts') {
    if (m !== 'GET') return not('GET, HEAD');
    if (!authed(req, res)) return;
    const l = adblock.hostList(url.searchParams.get('level') || 'standard');
    const etag = '"' + l.tag + '"';
    if (req.headers['if-none-match'] === etag) return send(req, res, 304, null, { ETag: etag });
    const zlib = require('zlib');
    if (/\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      if (!l.gz) l.gz = zlib.gzipSync(l.text); // kept with the cached list until it changes
      return send(req, res, 200, l.gz, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Encoding': 'gzip', ETag: etag, 'Cache-Control': 'private, max-age=3600' });
    }
    return send(req, res, 200, l.text, { 'Content-Type': 'text/plain; charset=utf-8', ETag: etag, 'Cache-Control': 'private, max-age=3600' });
  }
  if (p === '/api/adblock') {
    if (m !== 'GET') return not('GET, HEAD');
    if (!authed(req, res)) return;
    return sendJson(req, res, 200, adblock.status());
  }
  if (p === '/api/emojis') {
    if (m !== 'GET' && m !== 'POST') return not('GET, HEAD, POST');
    if (!authed(req, res)) return;
    return m === 'GET' ? emojisGet(req, res) : emojisPost(req, res);
  }
  if (p === '/api/aliases') {
    if (m !== 'GET' && m !== 'POST') return not('GET, HEAD, POST');
    if (!authed(req, res)) return;
    return m === 'GET' ? aliasesGet(req, res) : aliasesPost(req, res);
  }
  if ((r = /^\/api\/aliases\/([^/]+)$/.exec(p))) {
    if (m !== 'DELETE') return not('DELETE');
    if (!authed(req, res)) return;
    return aliasesDelete(req, res, r[1]);
  }
  if ((r = /^\/api\/tabs\/([^/]+)$/.exec(p))) {
    const id = r[1];
    if (!cfg.tabIdRe.test(id)) return sendText(req, res, 404, 'not found');
    if (m === 'GET') return tabGet(req, res, id);
    if (m === 'PUT') { if (!authed(req, res)) return; return tabPut(req, res, id); }
    if (m === 'DELETE') { if (!authed(req, res)) return; return tabDelete(req, res, id); }
    return not('GET, HEAD, PUT, DELETE');
  }
  if ((r = /^\/t\/([^/]+)$/.exec(p))) {
    if (m !== 'GET') return not('GET, HEAD');
    if (!cfg.tabIdRe.test(r[1])) return sendText(req, res, 404, 'not found');
    return send(req, res, 200, page.HTML, page.HEADERS);
  }
  if (p === '/api/search') {
    if (m !== 'GET') return not('GET, HEAD');
    if (!authed(req, res)) return;
    try { return sendJson(req, res, 200, await search.search(url)); } catch (e) {
      if (e.status) return sendText(req, res, e.status, e.message);
      throw e;
    }
  }
  if (p === '/api/shop') {
    if (m !== 'GET') return not('GET, HEAD');
    if (!authed(req, res)) return;
    try { return sendJson(req, res, 200, await shop.shop(url, search.imgUrl)); } catch (e) {
      if (e.status) return sendText(req, res, e.status, e.message);
      throw e;
    }
  }
  // Coupon codes for a shop host, for the checkout coupon finder (src/coupons.js).
  if (p === '/api/coupons') {
    if (m !== 'GET') return not('GET, HEAD');
    if (!authed(req, res)) return;
    const site = String(url.searchParams.get('site') || '').toLowerCase();
    if (!/^[a-z0-9.-]{3,253}$/.test(site)) return sendText(req, res, 400, 'bad site');
    return sendJson(req, res, 200, await coupons.find(site));
  }
  if (p === '/api/relay/update') {
    if (m !== 'GET' && m !== 'POST') return not('GET, HEAD, POST');
    if (!authed(req, res)) return;
    try { return sendJson(req, res, m === 'POST' ? 202 : 200, m === 'POST' ? await selfupdate.request() : await selfupdate.status()); } catch (e) {
      if (e.status) return sendText(req, res, e.status, e.message);
      throw e;
    }
  }
  if (p === '/api/update/check') {
    if (m !== 'GET') return not('GET, HEAD');
    if (!authed(req, res)) return;
    try { stats.updChecks++; return sendJson(req, res, 200, await updates.check(url, url.searchParams.get('force') === '1')); } catch (e) {
      if (e.status) return sendText(req, res, e.status, e.message);
      throw e;
    }
  }
  if (p === '/api/update/download') {
    if (m !== 'GET') return not('GET, HEAD');
    if (!authed(req, res)) return;
    let d;
    try { d = await updates.download(url); } catch (e) {
      if (e.status) return sendText(req, res, e.status, e.message);
      throw e;
    }
    stats.updDownloads++;
    const h = { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'attachment; filename="' + d.name.replace(/[^\w.-]/g, '_') + '"' };
    if (d.size) h['Content-Length'] = d.size;
    if (d.sha256) h['X-Sha256'] = d.sha256;
    res.writeHead(200, h);
    if (req.method === 'HEAD') { d.stream.destroy(); return res.end(); }
    d.stream.on('error', () => res.destroy());
    res.on('close', () => d.stream.destroy());
    d.stream.pipe(res);
    return;
  }
  if (p === '/api/img') {
    // No bearer token: <img> tags cannot send one. The HMAC signature from /api/search gates it instead.
    if (m !== 'GET') return not('GET, HEAD');
    let file;
    try { file = await search.image(url); } catch (e) {
      if (e.status) return sendText(req, res, e.status, e.message);
      throw e;
    }
    const buf = await fsp.readFile(file);
    return send(req, res, 200, buf, { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=604800, immutable' });
  }
  sendText(req, res, 404, 'not found');
}

// ---------- sweeper ----------
async function sweep(log) {
  const now = Date.now();
  let mailN = 0, tabN = 0;
  try {
    const byAlias = new Map();
    for (const m of await collectMail()) {
      if (now - m.mtime > cfg.mailTtlMs) {
        try { await fsp.unlink(m.full); mailN++; } catch {}
        aliasCache.delete(m.file);
        continue;
      }
      if (!byAlias.has(m.alias)) byAlias.set(m.alias, []);
      byAlias.get(m.alias).push(m);
    }
    // Cap per alias (unknown alias '' counts as one bucket).
    for (const keep of byAlias.values()) {
      if (keep.length <= cfg.mailMaxPerAlias) continue;
      keep.sort((x, y) => y.mtime - x.mtime);
      for (const m of keep.slice(cfg.mailMaxPerAlias)) {
        try { await fsp.unlink(m.full); mailN++; } catch {}
        aliasCache.delete(m.file);
      }
    }
    // Stale partial deliveries.
    const tmpDir = path.join(MAIL_DIR, 'tmp');
    for (const f of await listDir(tmpDir)) {
      try { const st = await fsp.stat(path.join(tmpDir, f)); if (now - st.mtimeMs > 864e5) await fsp.unlink(path.join(tmpDir, f)); } catch {}
    }
    for (const f of await listDir(TAB_DIR)) {
      const full = path.join(TAB_DIR, f);
      try {
        const st = await fsp.stat(full);
        const ttl = f.endsWith('.tmp') ? 36e5 : cfg.tabTtlMs;
        if (now - st.mtimeMs > ttl) { await fsp.unlink(full); tabN++; }
      } catch {}
    }
  } catch (e) { log('sweep error: ' + e.message); }
  let imgN = 0;
  try { imgN = await search.sweep(); } catch (e) { log('sweep error: ' + e.message); }
  stats.sweptMail += mailN; stats.sweptTabs += tabN;
  if (mailN || tabN || imgN) log(`sweep: removed ${mailN} mail, ${tabN} tabs, ${imgN} images`);
}

function start(log) {
  fs.mkdirSync(TAB_DIR, { recursive: true, mode: 0o700 });
  fs.mkdirSync(MAIL_DIR, { recursive: true, mode: 0o700 });
  search.start();
  const handler = (req, res) => {
    route(req, res).catch((e) => {
      stats.errors++;
      log('api error: ' + (e && e.code ? e.code : 'internal'));
      if (!res.headersSent) sendText(req, res, 500, 'internal error'); else res.destroy();
    });
  };
  const tune = (server) => {
    server.headersTimeout = 20e3;
    server.requestTimeout = 0;            // multi-GB chat uploads; the idle timeout below ends stalled bodies
    server.timeout = 120e3;
    server.keepAliveTimeout = 30e3;
    server.on('tlsClientError', () => {});
    return server;
  };
  const server = tune(https.createServer({
    cert: fs.readFileSync(cfg.apiTlsCert), key: fs.readFileSync(cfg.apiTlsKey),
    minVersion: 'TLSv1.2', ALPNProtocols: ['http/1.1'], handshakeTimeout: 15e3,
  }, handler));
  server.listen({ host: cfg.apiHost, port: cfg.apiPort, ipv6Only: false }, () => log(`api: listening on [${cfg.apiHost}]:${cfg.apiPort}`));
  // Cert renewals: reload hourly when the files change.
  let st = [fs.statSync(cfg.apiTlsCert).mtimeMs, fs.statSync(cfg.apiTlsKey).mtimeMs].join('/');
  setInterval(() => {
    try {
      const n = [fs.statSync(cfg.apiTlsCert).mtimeMs, fs.statSync(cfg.apiTlsKey).mtimeMs].join('/');
      if (n === st) return;
      server.setSecureContext({ cert: fs.readFileSync(cfg.apiTlsCert), key: fs.readFileSync(cfg.apiTlsKey), minVersion: 'TLSv1.2' });
      st = n; log('api: TLS cert reloaded');
    } catch (e) { log('api: cert reload failed: ' + e.message); }
  }, cfg.certCheckMs).unref();
  if (cfg.apiLocalPort) {
    tune(http.createServer(handler)).listen(cfg.apiLocalPort, '127.0.0.1', () => log(`api: loopback http on 127.0.0.1:${cfg.apiLocalPort}`));
  }
  support.load();
  const runSweep = () => { support.sweep(); sweep(log); };
  setTimeout(runSweep, 10e3).unref();
  setInterval(runSweep, cfg.sweepMs).unref();
  return server;
}

module.exports = { start, stats, sweep, mailIdDecode };
