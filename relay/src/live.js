'use strict';
// Share page live: two people look at the same page. The owner starts a session for the site they are on and keeps sending small JPEG
// frames of it; viewers join, watch the owner's frames and send frames of their own page back, so the owner sees what the viewer looks at.
// Nobody can click through the frames: a frame is only a picture. Everything is in memory; a session ends when its owner stops it or
// goes silent for a while.
//   POST /api/live            { action: "start", dev, name, url, title } -> { sid }
//                             { action: "join", sid, dev, name } | { action: "state", sid, dev, away, url?, title? } | { action: "stop", sid, dev }
//   PUT  /api/live/frame?sid=&dev=&plat=phone|desktop   body: one JPEG (the sender's own page; plat says what device it came from)
//   GET  /api/live/frame?sid=&of=    -> JPEG of that participant's page (X-Frame-Seq), 204 when there is none yet, 404 when the session is gone
//   GET  /api/live/list?dev=         (dev: the asker, whose own share is left out) -> { sessions: [{ sid, owner: { name, dev }, url, title, away, viewers }] }
//   GET  /api/live/info?sid=         -> { active, owner, url, title, away, viewers: [{ name, dev }] }
const crypto = require('crypto');
const FRAME_MAX = 512 * 1024;
const FRAME_MS = 12000;      // a participant with no frame for this long counts as away
const SESSION_MS = 60000;    // an owner who has not sent anything for this long ends the session
const MAX_SESSIONS = 50;
const MAX_VIEWERS = 20;
const MAX_FRAMES = 200;      // pictures of all shares together, at most 100 MB
const sessions = new Map();
// The device id proves who is sharing, so other devices only get this stand-in for it. It works as `of` when asking for a picture.
const salt = crypto.randomBytes(16);
const pub = (dev) => crypto.createHmac('sha256', salt).update(dev).digest('hex').slice(0, 16);
const devOf = (s, v) => (s.frames.has(v) ? v : [...s.frames.keys()].find((d) => pub(d) === v) || '');

const id = (v) => { const s = String(v == null ? '' : v).trim(); return /^[A-Za-z0-9_-]{1,64}$/.test(s) ? s : ''; };
const text = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '');
const webUrl = (v) => { const s = text(v, 2000); return /^https?:\/\//i.test(s) ? s : ''; };

function prune(now = Date.now()) {
  for (const [sid, s] of sessions) if (now - s.owner.at > SESSION_MS) sessions.delete(sid);
  for (const s of sessions.values()) for (const [dev, f] of s.frames) if (now - f.at > FRAME_MS * 2) s.frames.delete(dev);
}
setInterval(prune, 30000).unref();
const get = (sid) => { prune(); return sessions.get(id(sid)) || null; };
const view = (s) => ({ sid: s.sid, owner: { name: s.owner.name, dev: pub(s.owner.dev), plat: s.frames.get(s.owner.dev)?.plat || '' }, url: s.url, title: s.title, away: !!s.away || Date.now() - (s.frames.get(s.owner.dev)?.at || 0) > FRAME_MS, viewers: s.viewers.size });

async function action(req, res, h) {
  let b;
  try { b = JSON.parse((await h.readBody(req, 4096)).toString('utf8')); }
  catch (e) { return h.sendText(req, res, e.status || 400, 'bad body', { Connection: 'close' }); }
  const dev = id(b && b.dev), name = text(b && b.name, 32) || 'Someone';
  if (!dev) return h.sendText(req, res, 400, 'bad device');
  prune();
  if (b.action === 'start') {
    const url = webUrl(b.url);
    if (!url) return h.sendText(req, res, 400, 'only web pages can be shared');
    for (const [sid, s] of sessions) if (s.owner.dev === dev) sessions.delete(sid); // one share per device
    if (sessions.size >= MAX_SESSIONS) return h.sendText(req, res, 503, 'too many live shares');
    const sid = crypto.randomBytes(6).toString('hex');
    sessions.set(sid, { sid, owner: { dev, name, at: Date.now() }, url, title: text(b.title, 200), away: false, frames: new Map(), viewers: new Map() });
    return h.sendJson(req, res, 200, { sid });
  }
  const s = get(b.sid);
  if (!s) return h.sendJson(req, res, 404, { error: 'gone' });
  if (b.action === 'join') {
    if (dev !== s.owner.dev) {
      if (!s.viewers.has(dev) && s.viewers.size >= MAX_VIEWERS) return h.sendText(req, res, 503, 'too many viewers');
      s.viewers.set(dev, { name, at: Date.now() });
    }
    return h.sendJson(req, res, 200, view(s));
  }
  if (b.action === 'state' && dev === s.owner.dev) {
    s.owner.at = Date.now();
    s.away = !!b.away;
    const u = webUrl(b.url); if (u) s.url = u;
    if (typeof b.title === 'string') s.title = text(b.title, 200);
    return h.sendJson(req, res, 200, view(s));
  }
  if (b.action === 'stop') {
    if (dev === s.owner.dev) sessions.delete(s.sid); else { s.viewers.delete(dev); s.frames.delete(dev); }
    return h.sendJson(req, res, 200, { ok: true });
  }
  h.sendText(req, res, 400, 'bad action');
}

async function putFrame(req, res, h) {
  const q = new URL(req.url, 'http://x').searchParams;
  const s = get(q.get('sid')), dev = id(q.get('dev'));
  if (!s) return h.sendJson(req, res, 404, { error: 'gone' });
  if (dev !== s.owner.dev && !s.viewers.has(dev)) return h.sendJson(req, res, 403, { error: 'not in this session' });
  let b;
  try { b = await h.readBody(req, FRAME_MAX); }
  catch (e) { return h.sendText(req, res, e.status || 400, 'bad body', { Connection: 'close' }); }
  if (!b || b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return h.sendText(req, res, 400, 'not a jpeg');
  const prev = s.frames.get(dev);
  if (!prev && [...sessions.values()].reduce((n, x) => n + x.frames.size, 0) >= MAX_FRAMES) return h.sendText(req, res, 503, 'too many live shares');
  const plat = q.get('plat') === 'phone' ? 'phone' : q.get('plat') === 'desktop' ? 'desktop' : (prev ? prev.plat : '');
  s.frames.set(dev, { seq: (prev ? prev.seq : 0) + 1, at: Date.now(), data: b, plat });
  if (dev === s.owner.dev) { s.owner.at = Date.now(); s.away = false; } else s.viewers.get(dev).at = Date.now();
  h.sendJson(req, res, 200, { ok: true });
}

function getFrame(req, res, h) {
  const q = new URL(req.url, 'http://x').searchParams;
  const s = get(q.get('sid'));
  if (!s) return h.sendJson(req, res, 404, { error: 'gone' });
  const of = id(q.get('of'));
  const f = s.frames.get(of ? devOf(s, of) : s.owner.dev);
  if (!f || Date.now() - f.at > FRAME_MS * 2) { res.writeHead(204); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': f.data.length, 'X-Frame-Seq': String(f.seq), 'Cache-Control': 'no-store' });
  res.end(f.data);
}

function list(req, res, h) {
  prune();
  const me = id(new URL(req.url, 'http://x').searchParams.get('dev'));
  h.sendJson(req, res, 200, { sessions: [...sessions.values()].filter((s) => s.owner.dev !== me).map(view) });
}

function info(req, res, h) {
  const q = new URL(req.url, 'http://x').searchParams;
  const s = get(q.get('sid'));
  if (!s) return h.sendJson(req, res, 200, { active: false });
  h.sendJson(req, res, 200, { active: true, ...view(s), viewers: [...s.viewers].map(([dev, v]) => ({ dev: pub(dev), name: v.name, plat: s.frames.get(dev)?.plat || '' })) });
}

/** Public read-only view for a browser without Lodica (GET /live/<sid>/frame and /info): the session id is the only secret, and it dies with the share. */
function publicFrame(req, res, h, sid) {
  const s = get(sid);
  if (!s) return h.sendJson(req, res, 404, { error: 'gone' });
  const f = s.frames.get(s.owner.dev);
  if (!f || Date.now() - f.at > FRAME_MS * 2) { res.writeHead(204); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': f.data.length, 'Cache-Control': 'no-store' });
  res.end(f.data);
}
function publicInfo(req, res, h, sid) {
  const s = get(sid);
  if (!s) return h.sendJson(req, res, 200, { active: false });
  const v = view(s);
  h.sendJson(req, res, 200, { active: true, title: v.title, url: v.url, away: v.away, plat: v.owner.plat });
}

function reset() { sessions.clear(); }

module.exports = { action, putFrame, getFrame, list, info, publicFrame, publicInfo, reset };
