'use strict';
// Vaultwarden login and two-way sync against an in-process mock server that speaks the Bitwarden protocol with real crypto.
const assert = require('node:assert');
const http = require('node:http');
const c = require('node:crypto');
const storePath = require.resolve('../main/store');
const secrets = {};
require.cache[storePath] = { id: storePath, filename: storePath, loaded: true, exports: { loadSecret: (k, d) => (secrets[k] || d), saveSecret: (k, v) => { secrets[k] = v; return true; } } };
const vw = require('../main/vaultwarden');

const EMAIL = 'test@example.com', PW = 'hunter2pass', IT = 5000;
const master = c.pbkdf2Sync(PW, EMAIL, IT, 32, 'sha256');
const hash = c.pbkdf2Sync(master, PW, 1, 32, 'sha256').toString('base64');
const userKey = c.randomBytes(64), uk = { enc: userKey.subarray(0, 32), mac: userKey.subarray(32) };
const { encrypt, decrypt, stretch } = vw.create({ exportAll: () => [], save() {} })._crypto;
const wrap = encrypt;
const ciphers = [{ id: 'c1', type: 1, deletedDate: null, revisionDate: '2026-01-01T00:00:00Z', name: wrap('github.com', uk), login: { username: wrap('octo', uk), password: wrap('remote-pass', uk), uris: [{ uri: wrap('https://github.com', uk) }] } }];
const log = [];

const server = http.createServer((q, r) => {
  let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => {
    const j = (o, code = 200) => { r.writeHead(code, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
    if (q.url.endsWith('/prelogin')) return j({ kdf: 0, kdfIterations: IT });
    if (q.url.endsWith('/connect/token')) {
      const p = new URLSearchParams(b);
      if (p.get('grant_type') === 'password') {
        if (p.get('password') !== hash) return j({ error: 'invalid_grant', error_description: 'invalid_username_or_password' }, 400);
        const iv = c.randomBytes(16), st = stretch(master);
        const ci = c.createCipheriv('aes-256-cbc', st.enc, iv), ct = Buffer.concat([ci.update(userKey), ci.final()]);
        const mac = c.createHmac('sha256', st.mac).update(Buffer.concat([iv, ct])).digest();
        return j({ access_token: 'AT', refresh_token: 'RT', Key: '2.' + [iv, ct, mac].map((x) => x.toString('base64')).join('|') });
      }
      return j({ access_token: 'AT2', refresh_token: 'RT2' });
    }
    if (!/^Bearer AT2?$/.test(q.headers.authorization || '')) return j({}, 401);
    if (q.url.startsWith('/api/sync')) return j({ ciphers });
    if (q.method === 'POST' && q.url === '/api/ciphers') { const o = JSON.parse(b); log.push(['create', decrypt(o.login.uris[0].uri, uk).toString(), decrypt(o.login.password, uk).toString()]); ciphers.push({ id: 'n' + ciphers.length, type: 1, deletedDate: null, revisionDate: new Date().toISOString(), ...o }); return j({}); }
    if (q.method === 'PUT' && q.url.endsWith('/delete')) { log.push(['delete', q.url]); return j({}); }
    if (q.method === 'PUT') { const o = JSON.parse(b); log.push(['update', decrypt(o.login.password, uk).toString()]); return j({}); }
    j({}, 404);
  });
});

(async () => {
  await new Promise((res) => server.listen(0, '127.0.0.1', res));
  const url = 'http://127.0.0.1:' + server.address().port;
  const local = [];
  const vault = {
    exportAll: () => local.map((e) => ({ ...e })),
    save: (origin, user, pass) => { const e = local.find((x) => x.origin === origin && x.user === user); if (e) { e.pass = pass; e.saved = Date.now(); } else local.push({ origin, user, pass, saved: Date.now() }); return true; },
  };
  const api = vw.create(vault);
  assert.strictEqual(api.state().connected, false);
  assert.match((await api.login(url, EMAIL, 'wrong', '')).error, /Wrong email or master password/);
  assert.strictEqual((await api.login(url, EMAIL, PW, '')).ok, true);
  await new Promise((r) => setTimeout(r, 300)); // the login starts a first sync by itself
  assert.strictEqual(api.state().connected, true);
  assert.deepStrictEqual(local.map((e) => [e.origin, e.user, e.pass]), [['https://github.com', 'octo', 'remote-pass']]);

  // A new local login goes up; a login changed here after the server copy goes up as an update.
  vault.save('https://example.org', 'me', 'local-pass');
  vault.save('https://github.com', 'octo', 'changed-here');
  const r = await api.sync();
  assert.ok(r.ok, JSON.stringify(r));
  assert.deepStrictEqual(log.filter((x) => x[0] !== 'delete'), [['update', 'changed-here'], ['create', 'https://example.org', 'local-pass']]);

  // A newer server copy wins over an older local one.
  ciphers[0].revisionDate = new Date(Date.now() + 60000).toISOString();
  ciphers[0].login.password = wrap('newer-remote', uk);
  await api.sync();
  assert.strictEqual(local.find((e) => e.origin === 'https://github.com').pass, 'newer-remote');

  assert.strictEqual(await api.forget('https://github.com', 'octo'), true);
  assert.ok(log.some((x) => x[0] === 'delete' && /\/api\/ciphers\/c1\/delete/.test(x[1])), JSON.stringify(log));
  // The same account twice on the server: the newest copy is kept locally, the older one goes to the trash.
  const dup = (id, pass, at) => ({ id, type: 1, deletedDate: null, revisionDate: at, name: wrap('dup.example', uk), login: { username: wrap('u', uk), password: wrap(pass, uk), uris: [{ uri: wrap('https://www.dup.example', uk) }] } });
  ciphers.push(dup('d1', 'old-copy', '2026-02-01T00:00:00Z'), dup('d2', 'new-copy', '2026-03-01T00:00:00Z'));
  assert.ok((await api.sync()).ok);
  assert.ok(log.some((x) => x[0] === 'delete' && /\/d1\/delete/.test(x[1])) && !log.some((x) => x[0] === 'delete' && /\/d2\/delete/.test(x[1])), JSON.stringify(log));
  assert.strictEqual(local.filter((e) => /dup\.example/.test(e.origin)).length, 1);
  assert.strictEqual(local.find((e) => /dup\.example/.test(e.origin)).pass, 'new-copy');
  api.logout();
  assert.strictEqual(api.state().connected, false);

  const argon = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify({ kdf: 1, kdfIterations: 3 })); });
  await new Promise((res) => argon.listen(0, '127.0.0.1', res));
  assert.match((await vw.create(vault).login('http://127.0.0.1:' + argon.address().port, EMAIL, PW, '')).error, /Argon2/);
  argon.close(); server.close();
  console.log('vaultwarden ok');
})().catch((e) => { console.error(e); process.exit(1); });
