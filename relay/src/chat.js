'use strict';
const { cleanArt } = require('./faceart');
// Same-server chat. Every client of a server holds the same token, so the server has one shared room.
// Messages live in memory only (last 2000, 30 days) and are delivered in real time by long polling:
//   GET  /api/chat?after=<id>&wait=<seconds>&room=<room>  -> { messages: [{id,name,text,at,room}], last }
//   POST /api/chat  { name, id, text, room }              -> the stored message; 409 when another device claimed the name
//   GET  /api/chat/users?name=<me>                        -> {users: [{name, at}]}; a name given counts as presence
//   POST /api/chat/read  { name, room, id }                -> this device read the room up to message id
//   GET  /api/chat/reads?room=<room>                       -> {reads: {name: id}}; users also carry `os` and `online`
//   POST /api/chat/face  { name, art, hands, bubble }      -> set this device's costume SVG, the hands that grip the typing bar and the thinking bubble ("" clears, a missing key keeps); users carry `face`, `art`, `hands`, `bubble`
//   GET  /api/chat/users?...&typing=1                      -> marks the device as typing for a few seconds; users carry `typing`
//   GET  /api/chat/rooms                                  -> [{room, at, count}] for the non-default rooms
//   GET  /api/chat/group?room=grp:x&name=&id=             -> { protected, password, inviteOnly, owner, member }
//   POST /api/chat/group { room, name, id, password?, inviteOnly?, invite?, remove? } -> creates a protected group, or the owner changes it
//   POST /api/chat/group/join { room, name, id, password? } / POST /api/chat/group/leave { room, name, id }
//   A protected group answers only to members, who prove who they are with the chat name and the device id it was claimed with
//   (`name` and `id` on GET /api/chat, /rooms and /reads, `id` on POST /api/chat, `deviceId` on POST /read). It needs the password,
//   an invite, or both, as its owner chose. Groups without a record stay open.
// A room is just a label: "" is the shared server room, "dm:<a>|<b>" a private chat between two device
// names and "grp:<name>" a group. Rooms separate conversations; they are not access control, because every
// device of a server holds the same token.
const chatfile = require('./chatfile');
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');
const { cfg } = require('./config');
const MAX_LOG = 2000;
const TTL = 30 * 24 * 3600e3;
const WAIT_MAX = 25;
const MAX_WAITERS = 200;
const NAME_MAX = 32;
const TEXT_MAX = 10000;
const ROOM_RE = /^(dm:[^|\s]{1,32}\|[^|\s]{1,32}|grp:[\w .-]{1,32})$/;
const RATE_N = 20, RATE_WINDOW = 10e3; // posts per client address

let seq = 0;
const log = [];
const waiters = new Set();
const rate = new Map();
const seen = new Map(); // device name -> last time it was seen in chat
const osOf = new Map(); // device name -> operating system label last reported
const groups = new Map(); // room -> { owner, salt, hash, inviteOnly, members:Set(key), invited:Set(key) }: groups with a password and/or an invite list
const reads = new Map(); // room -> Map(name -> id of the last message that device has read)
const openAt = new Map(); // device name -> last time it polled with the chat open
const ONLINE = 30e3; // a device that polled with the chat open within this window counts as online
const faceOf = new Map();
const artOf = new Map(); // device name -> costume SVG (see faceart.js)
const handsOf = new Map(); // device name -> SVG of the hands that grip the typing bar
const bubbleOf = new Map(); // device name -> SVG of the thinking bubble
const typingAt = new Map(); // device name -> last time it reported typing
const TYPING = 6e3; // a device that reported typing within this window shows a thinking bubble
const FACE_RE = /^\p{Extended_Pictographic}[\p{Extended_Pictographic}\u200d\ufe0f\u{1f3fb}-\u{1f3ff}]{0,15}$/u;
const OS_RE = /^(android|windows|macos|linux|ios|other)$/;
const SEEN_TTL = 7 * 24 * 3600e3;

// Chat survives a relay restart (an update restarts it): messages, read marks and costumes are saved to the data
// directory. Nothing is written until load() ran, so tests and tools that only import this file never touch the disk.
const STORE = process.env.LODICA_CHAT_STORE || path.join(cfg.dataDir, 'chat.json');
let persist = false;
let saveTimer = null;
const entries = (m) => [...m];

function save() {
  if (!persist) return;
  clearTimeout(saveTimer); saveTimer = null;
  const snap = {
    v: 1, seq, log, seen: entries(seen), osOf: entries(osOf), faceOf: entries(faceOf), artOf: entries(artOf), handsOf: entries(handsOf), bubbleOf: entries(bubbleOf),
    reads: [...reads].map(([room, m]) => [room, entries(m)]),
    claims: [...claims].map(([k, c]) => [k, { id: c.id, at: c.at, name: c.name }]),
    groups: [...groups].map(([room, g]) => [room, { owner: g.owner, salt: g.salt, hash: g.hash, inviteOnly: g.inviteOnly, members: [...g.members], invited: [...g.invited] }]),
  };
  try {
    const tmp = STORE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(snap), { mode: 0o600 });
    fs.renameSync(tmp, STORE);
  } catch (e) { console.error('chat save failed: ' + e.message); }
}

function dirty() {
  if (persist && !saveTimer) { saveTimer = setTimeout(save, 2000); saveTimer.unref(); }
}

/** Reads the saved chat (if any) and turns saving on. Call once at start. */
function load() {
  persist = true;
  let s;
  try { s = JSON.parse(fs.readFileSync(STORE, 'utf8')); } catch { return; }
  if (!s || s.v !== 1 || !Array.isArray(s.log)) return;
  const ok = (m) => m && Number.isInteger(m.id) && typeof m.name === 'string' && typeof m.text === 'string' && Number.isFinite(m.at);
  // Attachments lived in the old process's temporary folder, so a restored message keeps its text but not the file.
  for (const m of s.log.filter(ok)) { delete m.file; log.push(m); }
  seq = Math.max(Number.isInteger(s.seq) ? s.seq : 0, ...log.map((m) => m.id));
  prune();
  const fill = (map, list) => { for (const e of Array.isArray(list) ? list : []) if (Array.isArray(e) && typeof e[0] === 'string') map.set(e[0], e[1]); };
  fill(seen, s.seen); fill(osOf, s.osOf); fill(faceOf, s.faceOf); fill(artOf, s.artOf); fill(handsOf, s.handsOf); fill(bubbleOf, s.bubbleOf);
  // Name claims survive a restart too: a device keeps proving who it is to its groups after every server update.
  for (const [k, c] of Array.isArray(s.claims) ? s.claims : []) if (typeof k === 'string' && c && typeof c.id === 'string') claims.set(k, { id: c.id, at: Number(c.at) || Date.now(), name: String(c.name || '') });
  for (const [room, g] of Array.isArray(s.groups) ? s.groups : []) {
    if (typeof room === 'string' && g && typeof g.owner === 'string') groups.set(room, { owner: g.owner, salt: g.salt || '', hash: g.hash || '', inviteOnly: !!g.inviteOnly, members: new Set(g.members || []), invited: new Set(g.invited || []) });
  }
  for (const [room, list] of Array.isArray(s.reads) ? s.reads : []) {
    if (typeof room !== 'string') continue;
    const m = new Map(); fill(m, list); reads.set(room, m);
  }
}

function touch(name) {
  seen.set(name, Date.now());
  if (seen.size > 500) { const old = [...seen].sort((a, b) => a[1] - b[1])[0]; forget(old[0]); }
}

/** Drops every per-device record for [name]. */
function forget(name) { for (const m of [seen, openAt, artOf, handsOf, bubbleOf, typingAt, osOf, faceOf]) m.delete(name); }

function prune(now = Date.now()) {
  while (log.length && (log.length > MAX_LOG || now - log[0].at > TTL)) log.shift();
}

function cleanRoom(v) {
  return typeof v === 'string' && ROOM_RE.test(v) ? v : '';
}

/** True when a room value was sent (any type) but is not a valid room name. */
const badRoom = (v) => v != null && v !== '' && !cleanRoom(v);

function since(after, room = '') {
  prune();
  return log.filter((m) => m.id > after && m.room === room);
}

function wake() {
  for (const w of [...waiters]) {
    const msgs = since(w.after, w.room);
    if (msgs.length) w.done(msgs);
  }
}

/** GET handler. [h] carries the router's reply helpers. */
function get(req, res, url, h) {
  const q = url.searchParams;
  const afterRaw = q.get('after');
  const after = afterRaw !== null && /^\d+$/.test(afterRaw) ? Number(afterRaw) : null;
  const wait = Math.min(WAIT_MAX, Math.max(0, Number(q.get('wait')) || 0));
  const room = cleanRoom(q.get('room'));
  if (!room && q.get('room')) return h.sendText(req, res, 400, 'bad room');
  if (!canAccess(room, q.get('name'), q.get('id'))) return h.sendJson(req, res, 403, { error: 'locked' });
  // First call (no cursor): the recent history so a new client has context.
  if (after === null) {
    return h.sendJson(req, res, 200, { messages: since(-1, room).slice(-50), last: seq });
  }
  const msgs = since(after, room);
  if (msgs.length || !wait || waiters.size >= MAX_WAITERS) return h.sendJson(req, res, 200, { messages: msgs, last: seq });
  const w = {
    after,
    room,
    done(list) {
      clearTimeout(timer);
      waiters.delete(w);
      h.sendJson(req, res, 200, { messages: list, last: seq });
    },
  };
  const timer = setTimeout(() => w.done([]), wait * 1000);
  waiters.add(w);
  res.on('close', () => { clearTimeout(timer); waiters.delete(w); });
}

function allowed(ip) {
  const now = Date.now();
  const r = rate.get(ip);
  if (!r || now - r.start > RATE_WINDOW) { rate.set(ip, { start: now, n: 1 }); if (rate.size > 5000) rate.clear(); return true; }
  return ++r.n <= RATE_N;
}

/** POST handler: validates, stores and wakes every waiting poll. */
async function post(req, res, ip, h) {
  if (!allowed(ip)) return h.sendText(req, res, 429, 'slow down', { 'Retry-After': '10' });
  let b;
  try { b = JSON.parse((await h.readBody(req, 48 * 1024)).toString('utf8')); }
  catch (e) { return h.sendText(req, res, e.status || 400, 'bad body', { Connection: 'close' }); }
  const clean = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f|]/g, ' ').trim().slice(0, max) : '');
  const text = typeof b?.text === 'string' ? b.text.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim().slice(0, TEXT_MAX) : '';
  const name = clean(b?.name, NAME_MAX) || 'Anonymous';
  if (!text) return h.sendText(req, res, 400, 'empty message');
  // A room that is named but invalid must fail loudly: falling back to the main room would leak a private message.
  const room = cleanRoom(b?.room);
  if (badRoom(b?.room)) return h.sendText(req, res, 400, 'bad room');
  if (!canAccess(room, b?.name, b?.id)) return h.sendJson(req, res, 403, { error: 'locked' });
  if (taken(name, b?.id)) return h.sendJson(req, res, 409, { error: 'name taken' });
  const msg = { id: ++seq, name, text, at: Date.now(), room };
  // A reaction is a short message that points at another message id; clients fold it into that message.
  if (Number.isInteger(b?.re) && b.re > 0 && [...text].length <= 8) msg.re = b.re;
  // A reply points at the message it answers; it stays a normal message.
  else if (Number.isInteger(b?.rt) && b.rt > 0) msg.rt = b.rt;
  touch(name);
  log.push(msg);
  prune();
  dirty();
  wake();
  h.sendJson(req, res, 200, msg);
}

/** GET /api/chat/rooms: the private and group rooms that currently hold messages. */
function rooms(req, res, h, url) {
  prune();
  const by = new Map();
  for (const m of log) {
    if (!m.room) continue;
    if (!canAccess(m.room, url && url.searchParams.get('name'), url && url.searchParams.get('id'))) continue; // other people's locked groups stay hidden
    const r = by.get(m.room) || { room: m.room, at: 0, count: 0 };
    r.at = m.at; r.count++;
    by.set(m.room, r);
  }
  // A group you belong to is listed even while it is empty, with its lock state.
  if (url) for (const [room, g] of groups) {
    if (!canAccess(room, url.searchParams.get('name'), url.searchParams.get('id'))) continue;
    const r = by.get(room) || { room, at: 0, count: 0 };
    by.set(room, r);
  }
  h.sendJson(req, res, 200, { rooms: [...by.values()].map((r) => groups.has(r.room) ? { ...r, locked: true, owner: groups.get(r.room).owner } : r) });
}

/** GET /api/chat/users: device names seen in chat during the last week. A `name` query counts as presence. */
function users(req, res, url, h) {
  const me = (url.searchParams.get('name') || '').replace(/[\u0000-\u001f\u007f|]/g, ' ').trim().slice(0, NAME_MAX);
  if (me) touch(me);
  const os = (url.searchParams.get('os') || '').toLowerCase();
  if (me && OS_RE.test(os)) osOf.set(me, os);
  const face = url.searchParams.get('face') || '';
  if (me && FACE_RE.test(face)) faceOf.set(me, face);
  if (me && url.searchParams.get('open') === '1') openAt.set(me, Date.now());
  if (me && url.searchParams.get('typing') === '1') typingAt.set(me, Date.now());
  const now = Date.now();
  for (const [n, at] of seen) if (now - at > SEEN_TTL) forget(n);
  const list = [...seen].map(([name, at]) => ({ name, at, os: osOf.get(name) || 'other', face: faceOf.get(name) || '', art: artOf.get(name) || '', hands: handsOf.get(name) || '', bubble: bubbleOf.get(name) || '', online: now - (openAt.get(name) || 0) < ONLINE, typing: now - (typingAt.get(name) || 0) < TYPING })).sort((a, b) => b.at - a.at);
  h.sendJson(req, res, 200, { users: list });
}


// --- Groups with a password and/or an invite list ---
// A group is protected once someone creates it with `POST /api/chat/group`. Protected groups only answer to a device that proved who it is
// (its chat name plus the device id it claimed the name with) and that is a member. A group without such a record stays open, as before.
const nkey = (n) => String(n || '').replace(/\s+/g, '_').toLowerCase();
const verified = (name, id) => {
  const c = claims.get(nkey(name));
  return !!c && typeof id === 'string' && c.id === id;
};
/** True when another device holds [name], so [id] may not write under it. */
const taken = (name, id) => {
  const c = claims.get(nkey(name));
  return !!c && c.id !== id;
};
function canAccess(room, name, id) {
  const g = room && groups.get(room);
  if (!g) return true;
  return verified(name, id) && g.members.has(nkey(name));
}
const hashPw = (pw, salt) => crypto.scryptSync(String(pw), Buffer.from(salt, 'hex'), 32).toString('hex');
const pwOk = (g, pw) => !g.hash || (typeof pw === 'string' && pw.length > 0 && crypto.timingSafeEqual(Buffer.from(hashPw(pw, g.salt), 'hex'), Buffer.from(g.hash, 'hex')));
const failures = new Map(); // room|name -> { n, until }: wrong group passwords, so one cannot be guessed
const groupInfo = (room, g, member) => ({ ok: true, room, protected: !!g, password: !!(g && g.hash), inviteOnly: !!(g && g.inviteOnly), owner: g ? g.owner : '', member, members: g && member ? [...g.members] : undefined, invited: g && member && nkey(g.owner) && g.owner ? [...g.invited] : undefined });

async function groupBody(req, res, h) {
  try { return JSON.parse((await h.readBody(req, 4 * 1024)).toString('utf8')); }
  catch (e) { h.sendText(req, res, e.status || 400, 'bad body', { Connection: 'close' }); return null; }
}
const cleanName = (v) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f|]/g, ' ').trim().slice(0, NAME_MAX) : '');

/** GET /api/chat/group?room=&name=&id= : whether the group is protected and how, and the member list for members. */
function groupGet(req, res, url, h) {
  const room = cleanRoom(url.searchParams.get('room'));
  if (!room.startsWith('grp:')) return h.sendText(req, res, 400, 'bad room');
  const g = groups.get(room);
  const name = cleanName(url.searchParams.get('name'));
  h.sendJson(req, res, 200, groupInfo(room, g, !g || canAccess(room, name, url.searchParams.get('id'))));
}

/** GET /api/chat/invites?name=&id= : the groups this device was invited to and has not joined yet. */
function invites(req, res, url, h) {
  const name = cleanName(url.searchParams.get('name'));
  if (!name || !verified(name, url.searchParams.get('id'))) return h.sendJson(req, res, 200, { invites: [] });
  const k = nkey(name), out = [];
  for (const [room, g] of groups) if (g.invited.has(k) && !g.members.has(k)) out.push({ room, owner: g.owner, password: !!g.hash });
  h.sendJson(req, res, 200, { invites: out.slice(0, 50) });
}

/**
 * POST /api/chat/group { room, name, id, password?, inviteOnly?, invite?: [names] }: creates a protected group, or lets its owner change it.
 * password "" removes the password; inviteOnly makes joining need an invite; `invite` adds names to the invite list. A room that already
 * holds open messages cannot be turned into a protected one by a newcomer.
 */
async function groupSet(req, res, ip, h) {
  if (!allowed(ip)) return h.sendText(req, res, 429, 'slow down', { 'Retry-After': '10' });
  const b = await groupBody(req, res, h); if (!b) return;
  const room = cleanRoom(b.room), name = cleanName(b.name);
  if (!room.startsWith('grp:') || !name) return h.sendText(req, res, 400, 'bad room or name');
  if (!verified(name, b.id)) return h.sendJson(req, res, 403, { error: 'unknown device' });
  if (typeof b.password === 'string' && b.password !== '' && (b.password.length < 4 || b.password.length > 100)) return h.sendJson(req, res, 400, { error: 'the password needs 4 to 100 characters' });
  let g = groups.get(room);
  if (!g) {
    if (log.some((m) => m.room === room)) return h.sendJson(req, res, 409, { error: 'group name already in use' });
    g = { owner: name, salt: '', hash: '', inviteOnly: false, members: new Set([nkey(name)]), invited: new Set() };
    groups.set(room, g);
  } else if (nkey(g.owner) !== nkey(name)) return h.sendJson(req, res, 403, { error: 'only the owner can change this group' });
  if (typeof b.password === 'string') {
    if (b.password === '') { g.salt = ''; g.hash = ''; }
    else { g.salt = crypto.randomBytes(16).toString('hex'); g.hash = hashPw(b.password, g.salt); }
  }
  if (typeof b.inviteOnly === 'boolean') g.inviteOnly = b.inviteOnly;
  for (const n of Array.isArray(b.invite) ? b.invite.slice(0, 50) : []) { const k = nkey(cleanName(n)); if (k) g.invited.add(k); }
  for (const n of Array.isArray(b.remove) ? b.remove.slice(0, 50) : []) { const k = nkey(cleanName(n)); if (k && k !== nkey(g.owner)) { g.invited.delete(k); g.members.delete(k); } }
  if (!g.hash && !g.inviteOnly && g.invited.size === 0 && g.members.size <= 1) groups.delete(room); // nothing left to protect
  dirty();
  wake();
  h.sendJson(req, res, 200, groupInfo(room, groups.get(room), true));
}

/** POST /api/chat/group/join { room, name, id, password? }: becomes a member when invited (if invite-only) and the password is right (if any). */
async function groupJoin(req, res, ip, h) {
  if (!allowed(ip)) return h.sendText(req, res, 429, 'slow down', { 'Retry-After': '10' });
  const b = await groupBody(req, res, h); if (!b) return;
  const room = cleanRoom(b.room), name = cleanName(b.name);
  if (!room.startsWith('grp:') || !name) return h.sendText(req, res, 400, 'bad room or name');
  if (!verified(name, b.id)) return h.sendJson(req, res, 403, { error: 'unknown device' });
  const g = groups.get(room);
  if (!g) return h.sendJson(req, res, 200, groupInfo(room, null, true));
  const k = nkey(name);
  if (g.members.has(k)) return h.sendJson(req, res, 200, groupInfo(room, g, true));
  const fk = room + '|' + k, f = failures.get(fk);
  if (f && f.until > Date.now()) return h.sendJson(req, res, 429, { error: 'too many wrong passwords, try again later' });
  if (g.inviteOnly && !g.invited.has(k)) return h.sendJson(req, res, 403, { error: 'this group is invite only' });
  if (!pwOk(g, b.password)) {
    const n = (f ? f.n : 0) + 1;
    failures.set(fk, { n, until: n >= 5 ? Date.now() + 5 * 60e3 : 0 });
    if (failures.size > 2000) failures.clear();
    return h.sendJson(req, res, 403, { error: 'wrong password' });
  }
  failures.delete(fk);
  g.members.add(k); g.invited.delete(k);
  dirty();
  h.sendJson(req, res, 200, groupInfo(room, g, true));
}

/** POST /api/chat/group/leave { room, name, id }: leaves a protected group (the owner stays). */
async function groupLeave(req, res, ip, h) {
  const b = await groupBody(req, res, h); if (!b) return;
  const room = cleanRoom(b.room), name = cleanName(b.name);
  const g = groups.get(room);
  if (!g || !verified(name, b.id)) return h.sendJson(req, res, 200, { ok: true });
  if (nkey(g.owner) !== nkey(name)) { g.members.delete(nkey(name)); dirty(); }
  h.sendJson(req, res, 200, { ok: true });
}

const claims = new Map(); // lowercase name -> { id, at }: which device owns a chat name

/** Names in a protected group stay with their device: whoever holds the name gets into the group, so it never becomes free for others. */
const inGroup = (key) => { for (const g of groups.values()) if (nkey(g.owner) === key || g.members.has(key)) return true; return false; };

/** GET /api/chat/claim?name=&id=: reserves a chat name for one device id. 409 when another device holds it. */
function claim(req, res, url, h) {
  const name = (url.searchParams.get('name') || '').replace(/[\u0000-\u001f\u007f|]/g, ' ').trim().slice(0, NAME_MAX);
  const id = (url.searchParams.get('id') || '').slice(0, 64);
  if (!name || !/^[\w-]{8,64}$/.test(id)) return h.sendText(req, res, 400, 'bad name or id');
  const now = Date.now();
  for (const [k, c] of claims) if (now - c.at > SEEN_TTL && !inGroup(k)) claims.delete(k);
  const key = name.replace(/\s+/g, '_').toLowerCase();
  const held = claims.get(key);
  if (held && held.id !== id) return h.sendJson(req, res, 409, { ok: false, error: 'name taken' });
  // One name per device: the old name leaves the claims and the user list, so renamed devices do not linger as ghosts.
  for (const [k, c] of claims) if (c.id === id && k !== key) { if (!inGroup(k)) claims.delete(k); if (c.name) forget(c.name); }
  claims.set(key, { id, at: now, name });
  dirty();
  if (claims.size > 2000) for (const k of claims.keys()) if (k !== key && !inGroup(k)) { claims.delete(k); break; }
  touch(name);
  h.sendJson(req, res, 200, { ok: true, name });
}

/** POST /api/chat/read { name, room, id }: this device has read the room up to message [id]. */
async function read(req, res, h) {
  let b;
  try { b = JSON.parse((await h.readBody(req, 1024)).toString('utf8')); }
  catch (e) { return h.sendText(req, res, e.status || 400, 'bad body', { Connection: 'close' }); }
  const name = (typeof b?.name === 'string' ? b.name.replace(/[\u0000-\u001f\u007f|]/g, ' ').trim().slice(0, NAME_MAX) : '');
  const room = cleanRoom(b?.room);
  if (!name || badRoom(b?.room)) return h.sendText(req, res, 400, 'bad name or room');
  if (!canAccess(room, name, b?.deviceId)) return h.sendJson(req, res, 403, { error: 'locked' }); // `id` here is the message id; the device id travels as deviceId
  if (taken(name, b?.deviceId)) return h.sendJson(req, res, 409, { error: 'name taken' });
  if (!Number.isInteger(b?.id) || b.id < 0) return h.sendText(req, res, 400, 'bad id');
  b.id = Math.min(b.id, seq); // a client that outlived a relay restart still counts as having read everything
  touch(name);
  const m = reads.get(room) || new Map();
  if ((m.get(name) || 0) < b.id) m.set(name, b.id);
  reads.set(room, m);
  if (reads.size > 500) reads.delete(reads.keys().next().value);
  dirty();
  h.sendJson(req, res, 200, { ok: true });
}

/** POST /api/chat/face { name, art, hands, bubble }: this device's costume SVG, hands and thinking bubble. Anything outside the allowed shapes is dropped; "" clears a part and a missing key keeps it. */
async function face(req, res, h) {
  let b;
  try { b = JSON.parse((await h.readBody(req, 16 * 1024)).toString('utf8')); }
  catch (e) { return h.sendText(req, res, e.status || 400, 'bad body', { Connection: 'close' }); }
  const name = (typeof b?.name === 'string' ? b.name.replace(/[\u0000-\u001f\u007f|]/g, ' ').trim().slice(0, NAME_MAX) : '');
  const parts = [['art', artOf], ['hands', handsOf], ['bubble', bubbleOf]].filter(([k]) => b && b[k] !== undefined);
  if (!name || !parts.length || parts.some(([k]) => typeof b[k] !== 'string')) return h.sendText(req, res, 400, 'bad name or art');
  const clean = parts.map(([k, map]) => [map, b[k] === '' ? '' : cleanArt(b[k]), b[k]]);
  if (clean.some(([, svg, raw]) => raw !== '' && !svg)) return h.sendText(req, res, 400, 'bad art');
  // Apps up to 1.22.26 send no id here; require one once those are gone.
  if (b.id !== undefined && taken(name, b.id)) return h.sendJson(req, res, 409, { error: 'name taken' });
  touch(name);
  for (const [map, svg] of clean) { if (svg) map.set(name, svg); else map.delete(name); }
  dirty();
  h.sendJson(req, res, 200, { ok: true });
}

/** GET /api/chat/reads?room=: { reads: { name: last read message id } } for the room. */
function readsOf(req, res, url, h) {
  const rawRoom = url.searchParams.get('room') || '';
  const room = cleanRoom(rawRoom);
  if (!room && rawRoom) return h.sendText(req, res, 400, 'bad room');
  if (!canAccess(room, url.searchParams.get('name'), url.searchParams.get('id'))) return h.sendJson(req, res, 403, { error: 'locked' });
  h.sendJson(req, res, 200, { reads: Object.fromEntries(reads.get(room) || []) });
}

/** Test hook. */
function reset() {
  claims.clear();
  chatfile.reset(); seq = 0; log.length = 0; rate.clear(); groups.clear(); failures.clear(); seen.clear(); osOf.clear(); faceOf.clear(); openAt.clear(); artOf.clear(); handsOf.clear(); bubbleOf.clear(); typingAt.clear(); reads.clear(); for (const w of [...waiters]) w.done([]); }

/** POST /api/chat/file: an attachment, announced to the room as a normal message that carries `file`. */
async function postFile(req, res, ip, url, h) {
  if (!allowed(ip)) return h.sendText(req, res, 429, 'slow down', { 'Retry-After': '10' });
  const q = url.searchParams;
  const rawRoom = q.get('room') || '';
  const room = cleanRoom(rawRoom);
  if (!room && rawRoom) return h.sendText(req, res, 400, 'bad room');
  const name = (q.get('from') || '').replace(/[\u0000-\u001f\u007f|]/g, ' ').trim().slice(0, NAME_MAX) || 'Anonymous';
  // Apps up to 1.22.26 send no id here; require one once those are gone.
  if (q.has('id') && taken(name, q.get('id'))) return h.sendText(req, res, 409, 'name taken', { Connection: 'close' });
  const r = await chatfile.put(req, q.get('name'));
  if (!r.file) return h.sendText(req, res, r.status, r.error, { Connection: 'close' });
  const dim = (k) => { const n = Number(q.get(k)); return Number.isInteger(n) && n > 0 && n <= 20000 ? n : 0; };
  const w = dim('w'); const hh = dim('h');
  const file = /^image\//.test(r.file.type) && w && hh ? { ...r.file, w, h: hh } : r.file;
  const msg = { id: ++seq, name, text: '\u{1F4CE} ' + r.file.name, at: Date.now(), room, file };
  touch(name);
  log.push(msg);
  prune();
  dirty();
  wake();
  h.sendJson(req, res, 200, msg);
}

module.exports = { get, post, postFile, rooms, users, claim, read, readsOf, face, reset, load, save, groupGet, groupSet, groupJoin, groupLeave, invites };
