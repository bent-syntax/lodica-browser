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
const totpLog = [];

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
    if (q.method === 'POST' && q.url === '/api/ciphers') { const o = JSON.parse(b); if (!o.login.password) { totpLog.push(['create', decrypt(o.name, uk).toString(), decrypt(o.login.totp, uk).toString()]); ciphers.push({ id: 't' + ciphers.length, type: 1, deletedDate: null, revisionDate: new Date().toISOString(), ...o }); return j({}); } log.push(['create', decrypt(o.login.uris[0].uri, uk).toString(), decrypt(o.login.password, uk).toString()]); ciphers.push({ id: 'n' + ciphers.length, type: 1, deletedDate: null, revisionDate: new Date().toISOString(), ...o }); return j({}); }
    if (q.method === 'PUT' && q.url.endsWith('/delete')) { log.push(['delete', q.url]); return j({}); }
    if (q.method === 'PUT') { const o = JSON.parse(b); if (o.login.totp) { const t = decrypt(o.login.totp, uk).toString(); if (/Mine2/.test(t)) { totpLog.push(['put', t]); if (!o.login.password || o.login.password === ciphers.find((x) => x.id === q.url.split('/').pop()).login.password) return j({}); } } log.push(['update', decrypt(o.login.password, uk).toString()]); return j({}); }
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
  // Authenticator keys: a fake local store with the same surface as main/totp.js.
  const otpLocal = [{ id: 'l1', label: 'Mine', issuer: '', name: '', secret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', digits: 6, period: 30, algo: 'SHA1', host: 'unknown-site.test' }];
  const otp = {
    exportAll: () => otpLocal.map((x) => ({ ...x })),
    importMany: (l) => { otpLocal.push(...l); return true; },
    fromText: (t) => { const m = /secret=([A-Z2-7]+)/.exec(t); const bareSecret = /^[A-Z2-7]{16,}$/.test(t) ? t : null; const sec = m ? m[1] : bareSecret; return sec ? { label: 'Account', issuer: '', name: '', secret: sec, digits: 6, period: 30, algo: 'SHA1' } : null; },
  };
  ciphers[0].login.totp = wrap('otpauth://totp/GitHub:octo?secret=JBSWY3DPEHPK3PXP&issuer=GitHub', uk);
  ciphers.push({ id: 't1', type: 1, deletedDate: null, revisionDate: '2026-01-01T00:00:00Z', name: wrap('Bank', uk), login: { username: null, password: null, totp: wrap('JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', uk) } });
  const api = vw.create(vault, undefined, otp);
  assert.strictEqual(api.state().connected, false);
  assert.match((await api.login(url, EMAIL, 'wrong', '')).error, /Wrong email or master password/);
  assert.strictEqual((await api.login(url, EMAIL, PW, '')).ok, true);
  await new Promise((r) => setTimeout(r, 300)); // the login starts a first sync by itself
  assert.strictEqual(api.state().connected, true);
  assert.deepStrictEqual(local.map((e) => [e.origin, e.user, e.pass]), [['https://github.com', 'octo', 'remote-pass']]);

  assert.ok(otpLocal.some((x) => x.secret === 'JBSWY3DPEHPK3PXP' && x.host === 'github.com'), JSON.stringify(otpLocal));
  assert.ok(otpLocal.some((x) => x.secret === 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP' && x.label === 'Bank'), JSON.stringify(otpLocal));
  assert.ok(totpLog.some((x) => x[0] === 'create' && /^otpauth:\/\/totp\/Mine\?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ/.test(x[2])), JSON.stringify(totpLog));

  // A new local login goes up; a login changed here after the server copy goes up as an update.
  vault.save('https://example.org', 'me', 'local-pass');
  vault.save('https://github.com', 'octo', 'changed-here');
  const r = await api.sync();
  assert.ok(r.ok, JSON.stringify(r));
  assert.deepStrictEqual(log.filter((x) => x[0] !== 'delete'), [['update', 'changed-here'], ['create', 'https://example.org', 'local-pass']]);

  // A local authenticator key for a site that already has a login on the server is attached to that login.
  otpLocal.push({ id: 'l2', label: 'Mine2', issuer: '', name: '', secret: 'MFRGGZDFMZTWQ2LKMFRGGZDFMZTWQ2LK', digits: 6, period: 30, algo: 'SHA1', host: 'example.org' });
  assert.ok((await api.sync()).ok);
  assert.ok(totpLog.some((x) => x[0] === 'put' && /Mine2\?secret=MFRGGZDFMZTWQ2LKMFRGGZDFMZTWQ2LK/.test(x[1])), JSON.stringify(totpLog));

  // A newer server copy wins over an older local one.
  ciphers[0].revisionDate = new Date(Date.now() + 60000).toISOString();
  ciphers[0].login.password = wrap('newer-remote', uk);
  await api.sync();
  assert.strictEqual(local.find((e) => e.origin === 'https://github.com').pass, 'newer-remote');

  // Export is push only: this computer's copy wins over a newer server copy and nothing is pulled.
  local.find((e) => e.origin === 'https://github.com').pass = 'mine-wins'; local.find((e) => e.origin === 'https://github.com').saved = 1;
  const before = log.length;
  assert.ok((await api.sync(true)).ok);
  assert.ok(log.slice(before).some((x) => x[0] === 'update' && x[1] === 'mine-wins'), JSON.stringify(log.slice(before)));
  assert.strictEqual(local.find((e) => e.origin === 'https://github.com').pass, 'mine-wins');

  // Bitwarden file export: unencrypted JSON, authenticator keys inside the matching login.
  const exp = JSON.parse(api.exportJson());
  assert.strictEqual(exp.encrypted, false);
  assert.ok(Array.isArray(exp.folders) && Array.isArray(exp.items) && exp.items.every((i) => i.type === 1 && i.login && typeof i.name === 'string'));
  const gh = exp.items.find((i) => i.login.uris[0] && i.login.uris[0].uri === 'https://github.com');
  assert.strictEqual(gh.login.password, 'mine-wins');
  assert.ok(exp.items.some((i) => i.login.totp && /secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ/.test(i.login.totp)));

  assert.strictEqual(await api.forget('https://github.com', 'octo'), true);
  assert.ok(log.some((x) => x[0] === 'delete' && /\/api\/ciphers\/c1\/delete/.test(x[1])), JSON.stringify(log));
  // The same account twice on the server: the newest copy is kept locally, the older one goes to the trash.
  const dup = (id, pass, at) => ({ id, type: 1, deletedDate: null, revisionDate: at, name: wrap('dup.example', uk), login: { username: wrap('u', uk), password: wrap(pass, uk), uris: [{ uri: wrap('https://www.dup.example', uk) }] } });
  ciphers.push(dup('d1', 'old-copy', '2026-02-01T00:00:00Z'), dup('d2', 'new-copy', '2026-03-01T00:00:00Z'));
  assert.ok((await api.sync()).ok);
  assert.ok(log.some((x) => x[0] === 'delete' && /\/d1\/delete/.test(x[1])) && !log.some((x) => x[0] === 'delete' && /\/d2\/delete/.test(x[1])), JSON.stringify(log));
  assert.strictEqual(local.filter((e) => /dup\.example/.test(e.origin)).length, 1);
  assert.strictEqual(local.find((e) => /dup\.example/.test(e.origin)).pass, 'new-copy');
  // Two services on one address but another port are different accounts: neither copy is trashed.
  const port = (id, n) => { const d = dup(id, 'pw-' + n, '2026-04-01T00:00:00Z'); d.login.uris[0].uri = wrap('http://home.test:' + n, uk); return d; };
  ciphers.push(port('p1', 8080), port('p2', 9090));
  assert.ok((await api.sync()).ok);
  assert.ok(!log.some((x) => x[0] === 'delete' && /\/p[12]\/delete/.test(x[1])), JSON.stringify(log));
  assert.strictEqual(local.filter((e) => /home\.test/.test(e.origin)).length, 2);
  api.logout();
  assert.strictEqual(api.state().connected, false);

  const argon = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify({ kdf: 1, kdfIterations: 3 })); });
  await new Promise((res) => argon.listen(0, '127.0.0.1', res));
  assert.match((await vw.create(vault).login('http://127.0.0.1:' + argon.address().port, EMAIL, PW, '')).error, /Argon2/);
  argon.close(); server.close();
  console.log('vaultwarden ok');
})().catch((e) => { console.error(e); process.exit(1); });
