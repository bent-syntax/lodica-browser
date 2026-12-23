'use strict';
// Hostile servers, mails and clients must not crash, stall or take over the relay. Everything runs on 127.0.0.1 with throwaway data.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), https = require('https'), net = require('net'), crypto = require('crypto');
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'lodica-hard-'));
const tok = crypto.randomBytes(24).toString('hex');
fs.writeFileSync(path.join(data, 'tok'), tok); fs.writeFileSync(path.join(data, 'pem'), 'x');
Object.assign(process.env, {
  LODICA_DATA_DIR: data, LODICA_TOKEN_PATH: path.join(data, 'tok'), LODICA_TLS_CERT: path.join(data, 'pem'), LODICA_TLS_KEY: path.join(data, 'pem'),
  LODICA_API_HOST: '127.0.0.1', LODICA_API_PORT: '0', LODICA_MAIL_DOMAIN: 'x.test',
  LODICA_SUPPORT_ADMIN_TOKEN_PATH: path.join(data, 'none'), LODICA_FCM_SERVICE_ACCOUNT: path.join(data, 'none'),
});
https.createServer = (o, h) => http.createServer(h); // plain connections, same handlers
const { cfg, loadToken, limited } = require('../src/config');
loadToken();
require('../src/ssrf').resolveSafe = async () => ['127.0.0.1']; // lets the hostile server be on this machine
const { parseMessage } = require('../src/mime');

let srv, proxy, port;
const listening = (s) => new Promise((ok) => (s.listening ? ok() : s.once('listening', ok)));
before(async () => {
  srv = require('../src/api').start(() => {});
  cfg.proxyHost = '127.0.0.1'; cfg.proxyPort = 0;
  proxy = require('../src/proxy').start(() => {});
  await listening(srv); await listening(proxy);
  port = srv.address().port;
});
after(() => { srv.closeAllConnections(); srv.close(); proxy.closeAllConnections(); proxy.close(); fs.rmSync(data, { recursive: true, force: true }); });

const call = (method, p, body, headers = {}) => new Promise((ok, bad) => {
  const r = http.request({ host: '127.0.0.1', port, method, path: p, headers: { Authorization: 'Bearer ' + tok, ...headers } }, (res) => {
    let s = ''; res.on('data', (c) => { s += c; }); res.on('end', () => { let json; try { json = JSON.parse(s); } catch { /* text */ } ok({ status: res.statusCode, text: s, json }); });
  });
  r.on('error', bad); r.end(body && typeof body === 'object' && !Buffer.isBuffer(body) ? JSON.stringify(body) : body);
});

test('a hostile web server cannot crash the proxy', async () => {
  for (const [line, want] of [['200 OK\x01', 502], ['099 OK', 502], ['200 OK', 200]]) {
    const evil = net.createServer((s) => { s.on('error', () => {}); s.once('data', () => s.end(Buffer.from('HTTP/1.1 ' + line + '\r\nContent-Length: 2\r\n\r\nhi', 'latin1'))); });
    await new Promise((ok) => evil.listen(0, '127.0.0.1', ok));
    const status = await new Promise((ok, bad) => {
      http.get({ host: '127.0.0.1', port: proxy.address().port, path: `http://evil.test:${evil.address().port}/`, agent: false, headers: { 'Proxy-Authorization': 'Basic ' + Buffer.from('lodica:' + tok).toString('base64') } }, (r) => { r.resume(); ok(r.statusCode); }).on('error', bad);
    });
    evil.close();
    assert.strictEqual(status, want, JSON.stringify(line));
  }
});

test('hostile mails parse quickly and normal ones the same as before', () => {
  const mail = (type, body) => Buffer.from('From: a@b\r\nContent-Type: text/' + type + '\r\n\r\n' + body, 'latin1');
  const n = 200000, t = Date.now();
  parseMessage(mail('plain', 'https://a.b/' + ')'.repeat(n)));
  for (const x of ['<', '<!--', '<script>', '<li ', '</head']) parseMessage(mail('html', x.repeat(n / x.length)));
  parseMessage(Buffer.from('From: a@b\r\nSubject: =?' + '*'.repeat(n) + '\r\n\r\nhi', 'latin1'));
  assert.ok(Date.now() - t < 5000, 'took ' + (Date.now() - t) + ' ms');
  const s = parseMessage(mail('html', '<head><title>T</title><style>p{}</style></head><!-- x --><p>One</p><ul><li class="a">Two</ul><script>bad()</script>3 < 4')).text;
  assert.ok(s.includes('One') && s.includes('• Two') && s.includes('3 < 4') && !/bad\(|p\{\}| x |<p>/.test(s), s);
  const l = JSON.stringify(parseMessage(mail('plain', '(see https://x.test/a). https://x.test/b_(c), https://x.test/d))')));
  assert.ok(l.includes('"https://x.test/a"') && l.includes('"https://x.test/b_(c)"') && l.includes('"https://x.test/d"'), l);
});

test('a protected group cannot be taken over by claiming the name of its owner', async () => {
  await call('GET', '/api/chat/claim?name=Owner&id=ownerdevice1');
  assert.strictEqual((await call('POST', '/api/chat/group', { room: 'grp:short', name: 'Owner', id: 'ownerdevice1', password: 'abc' })).status, 400);
  assert.ok(!(await call('GET', '/api/chat/group?room=grp:short&name=Owner&id=ownerdevice1')).text.includes('"owner":"Owner"'));
  assert.strictEqual((await call('POST', '/api/chat/group', { room: 'grp:secret', name: 'Owner', id: 'ownerdevice1', password: 'correct horse' })).status, 200);
  for (let i = 0; i < 2001; i++) await call('GET', `/api/chat/claim?name=n${i}&id=flooddev${i}`);
  assert.strictEqual((await call('GET', '/api/chat/claim?name=Owner&id=attacker1')).status, 409);
  await call('GET', '/api/chat/claim?name=Renamed&id=ownerdevice1');
  assert.strictEqual((await call('GET', '/api/chat/claim?name=Owner&id=attacker1')).status, 409);
  assert.strictEqual((await call('GET', '/api/chat/claim?name=Owner&id=ownerdevice1')).status, 200);
});

test('announcing large uploads does not push out stored files, and a cut emoji name still downloads', async () => {
  const id = (await call('POST', '/api/chat/file?name=a.txt', 'hello', { 'Content-Length': 5 })).json.file.id;
  const socks = [];
  for (let i = 0; i < 4; i++) {
    const s = net.connect(port, '127.0.0.1'); s.on('error', () => {}); socks.push(s);
    s.write(`POST /api/chat/file?name=b.txt HTTP/1.1\r\nHost: x\r\nAuthorization: Bearer ${tok}\r\nContent-Length: 5368709120\r\n\r\n`);
  }
  await new Promise((r) => setTimeout(r, 300));
  assert.strictEqual((await call('GET', '/api/chat/file/' + id)).text, 'hello');
  const cut = await call('POST', '/api/chat/file?name=' + encodeURIComponent('a'.repeat(79) + '\u{1F600}'), 'hello', { 'Content-Length': 5 });
  for (const s of socks) s.destroy();
  assert.strictEqual((await call('GET', '/api/chat/file/' + cut.json.file.id)).status, 200);
});

test('only the sharer controls a live share', async () => {
  const { sid } = (await call('POST', '/api/live', { action: 'start', dev: 'ownerdev', name: 'O', url: 'https://good.test/' })).json;
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(20)]);
  assert.strictEqual((await call('PUT', `/api/live/frame?sid=${sid}&dev=ownerdev`, jpeg)).status, 200);
  const shown = (await call('GET', '/api/live/list')).json.sessions[0].owner.dev;
  assert.notStrictEqual(shown, 'ownerdev');
  assert.strictEqual((await call('GET', `/api/live/frame?sid=${sid}&of=${shown}`)).status, 200);
  await call('POST', '/api/live', { action: 'state', sid, dev: shown, url: 'https://evil.test/' });
  await call('POST', '/api/live', { action: 'stop', sid, dev: shown });
  assert.strictEqual((await call('GET', `/api/live/info?sid=${sid}`)).json.url, 'https://good.test/');
});

test('a client of the port 443 door is known by its own address', async () => {
  cfg.edgePort = 0; cfg.edgeFallbackPort = port; // plain HTTP has no server name, so it takes the fallback route
  const edge = require('../src/edge').start(() => {});
  await listening(edge);
  for (let i = 0; i < 20; i++) {
    await new Promise((ok, bad) => http.get({ host: '127.0.0.1', port: edge.address().port, localAddress: '127.0.0.2', agent: false, path: '/api/mail', headers: { Authorization: 'Bearer wrong' } }, (r) => { r.resume(); r.on('end', ok); }).on('error', bad));
  }
  edge.close();
  assert.ok(limited('::ffff:127.0.0.2'));
});

test('a forged address header cannot lock somebody else out', async () => {
  for (let i = 0; i < 25; i++) await call('GET', '/api/mail', undefined, { Authorization: 'Bearer wrong', 'X-Forwarded-For': '203.0.113.9' });
  assert.ok(!limited('203.0.113.9'));
});
