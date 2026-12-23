'use strict';
// Share page live: sessions, frames both ways, away state, stop. Run: node test/live.test.js
const http = require('http');
const assert = require('assert');
const live = require('../src/live');
const send = (req, res, status, body, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...headers }); res.end(typeof body === 'string' ? body : JSON.stringify(body)); };
const h = {
  sendJson: (req, res, s, o) => send(req, res, s, o),
  sendText: (req, res, s, t) => send(req, res, s, { text: t }),
  readBody: (req, max) => new Promise((ok, bad) => { const c = []; let n = 0; req.on('data', (d) => { n += d.length; if (n > max) { const e = new Error('big'); e.status = 413; bad(e); } else c.push(d); }); req.on('end', () => ok(Buffer.concat(c))); }),
};
const server = http.createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  if (p === '/api/live') return live.action(req, res, h);
  if (p === '/api/live/frame') return req.method === 'PUT' ? live.putFrame(req, res, h) : live.getFrame(req, res, h);
  const pub = /^\/live\/([0-9a-f]+)\/(frame|info)$/.exec(p);
  if (pub) return pub[2] === 'frame' ? live.publicFrame(req, res, h, pub[1]) : live.publicInfo(req, res, h, pub[1]);
  if (p === '/api/live/list') return live.list(req, res, h);
  return live.info(req, res, h);
});
const call = (port, method, path, body, raw) => new Promise((ok, bad) => {
  const r = http.request({ port, method, path, headers: raw ? { 'content-type': 'image/jpeg' } : body ? { 'content-type': 'application/json' } : {} }, (res) => {
    const c = []; res.on('data', (d) => c.push(d)); res.on('end', () => { const b = Buffer.concat(c); ok({ status: res.statusCode, headers: res.headers, buf: b, json: res.headers['content-type'] === 'application/json' && b.length ? JSON.parse(b) : null }); });
  });
  r.on('error', bad); r.end(raw || (body && JSON.stringify(body)));
});
const jpeg = (n) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(n, 7)]);

server.listen(0, '127.0.0.1', async () => {
  const port = server.address().port;
  try {
    assert.strictEqual((await call(port, 'POST', '/api/live', { action: 'start', dev: 'ann00001', name: 'Ann', url: 'ftp://x' })).status, 400);
    const sid = (await call(port, 'POST', '/api/live', { action: 'start', dev: 'ann00001', name: 'Ann', url: 'https://example.com/a', title: 'Example' })).json.sid;
    assert.ok(/^[0-9a-f]{12}$/.test(sid));
    // The list shows it; nothing to see before the first frame.
    assert.deepStrictEqual((await call(port, 'GET', '/api/live/list')).json.sessions.map((s) => [s.owner.name, s.url, s.viewers]), [['Ann', 'https://example.com/a', 0]]);
    assert.strictEqual((await call(port, 'GET', '/api/live/list?dev=ann00001')).json.sessions.length, 0); // not your own share
    assert.strictEqual((await call(port, 'GET', '/api/live/list?dev=bob00002')).json.sessions.length, 1);
    assert.strictEqual((await call(port, 'GET', `/api/live/frame?sid=${sid}`)).status, 204);
    // Only members send frames; a stranger is refused, a bad body is not a picture.
    assert.strictEqual((await call(port, 'PUT', `/api/live/frame?sid=${sid}&dev=bob00002`, null, jpeg(10))).status, 403);
    assert.strictEqual((await call(port, 'PUT', `/api/live/frame?sid=${sid}&dev=ann00001`, null, Buffer.from('nope'))).status, 400);
    assert.strictEqual((await call(port, 'PUT', `/api/live/frame?sid=${sid}&dev=ann00001`, null, jpeg(100))).status, 200);
    const f = await call(port, 'GET', `/api/live/frame?sid=${sid}`);
    assert.strictEqual(f.status, 200); assert.strictEqual(f.headers['x-frame-seq'], '1'); assert.strictEqual(f.buf.length, 104);
    // Bob joins, sends his page back, and Ann can fetch it by his device id.
    assert.strictEqual((await call(port, 'POST', '/api/live', { action: 'join', sid, dev: 'bob00002', name: 'Bob' })).json.viewers, 1);
    assert.strictEqual((await call(port, 'PUT', `/api/live/frame?sid=${sid}&dev=bob00002&plat=phone`, null, jpeg(50))).status, 200);
    assert.strictEqual((await call(port, 'GET', `/api/live/frame?sid=${sid}&of=bob00002`)).buf.length, 54);
    // Anyone with the link sees the owner's page without a token: only the id is secret.
    const pubInfo = await call(port, 'GET', `/live/${sid}/info`);
    assert.ok(pubInfo.json.active && !('viewers' in pubInfo.json));
    assert.strictEqual((await call(port, 'GET', `/live/${sid}/frame`)).status, 200);
    assert.strictEqual((await call(port, 'GET', `/live/aaaaaaaaaaaa/info`)).json.active, false);
    assert.deepStrictEqual((await call(port, 'GET', `/api/live/info?sid=${sid}`)).json.viewers.map(({ dev, ...v }) => [/^[0-9a-f]{16}$/.test(dev), v]), [[true, { name: 'Bob', plat: 'phone' }]]);
    // The owner leaving the site marks the session away; only the owner can say so.
    await call(port, 'POST', '/api/live', { action: 'state', sid, dev: 'bob00002', away: true });
    assert.strictEqual((await call(port, 'GET', `/api/live/info?sid=${sid}`)).json.away, false);
    await call(port, 'POST', '/api/live', { action: 'state', sid, dev: 'ann00001', away: true });
    assert.strictEqual((await call(port, 'GET', `/api/live/info?sid=${sid}`)).json.away, true);
    // A viewer leaving keeps the session; the owner stopping ends it for everyone.
    await call(port, 'POST', '/api/live', { action: 'stop', sid, dev: 'bob00002' });
    assert.strictEqual((await call(port, 'GET', `/api/live/info?sid=${sid}`)).json.viewers.length, 0);
    await call(port, 'POST', '/api/live', { action: 'stop', sid, dev: 'ann00001' });
    assert.strictEqual((await call(port, 'GET', `/api/live/frame?sid=${sid}`)).status, 404);
    assert.strictEqual((await call(port, 'GET', `/api/live/info?sid=${sid}`)).json.active, false);
    assert.deepStrictEqual((await call(port, 'GET', '/api/live/list')).json.sessions, []);
    console.log('live ok');
  } catch (e) { console.error(e); process.exitCode = 1; }
  server.close();
});
