'use strict';
// VPN glue: starts the bundled qvpn, waits for its local proxy, hands the proxy rules to the sessions, and reports failures.
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const storePath = require.resolve('../main/store');
const secrets = {};
require.cache[storePath] = { id: storePath, filename: storePath, loaded: true, exports: { loadSecret: (k, d) => (k in secrets ? secrets[k] : d), saveSecret: (k, v) => { secrets[k] = v; return true; } } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vpn-test-'));
process.resourcesPath = dir;
const fake = path.join(dir, process.platform === 'win32' ? 'qvpn.exe' : 'qvpn');
// A stand-in for qvpn: opens the --listen port when the link looks right, else says why it cannot.
fs.writeFileSync(fake, `#!${process.execPath}
const net = require('net');
const i = process.argv.indexOf('--listen');
const port = Number(process.argv[i + 1].split(':')[1]);
if (!/^qvpn:\\/\\/.+@/.test(process.env.QVPN_LINK || '') || process.argv.join(' ').includes('qvpn://')) { console.error('link is not allowed here'); process.exit(2); }
if (process.env.QVPN_LINK.includes('down')) { console.error('cannot reach the server'); process.exit(1); }
net.createServer((c) => c.end()).listen(port, '127.0.0.1');
`, { mode: 0o755 });
const vpn = require('../main/vpn');

(async () => {
  let applied = 0, changes = 0;
  vpn.init({ apply: () => { applied++; }, change: () => { changes++; } });
  const good = 'qvpn://abcdef0123@vps.example.net:443?pin=0123456789abcdef0123';
  assert.ok(vpn.linkOk(good));
  assert.ok(!vpn.linkOk('https://example.com') && !vpn.linkOk(''));
  assert.strictEqual((await vpn.connect('not a link')).status, 'error');
  assert.strictEqual(vpn.proxyRules(), null);

  const up = await vpn.connect(good);
  assert.strictEqual(up.status, 'on', JSON.stringify(up));
  assert.ok(/^socks5:\/\/127\.0\.0\.1:\d+$/.test(vpn.proxyRules()), vpn.proxyRules());
  assert.ok(applied >= 1 && changes >= 1);
  assert.ok(!JSON.stringify(vpn.state()).includes('abcdef0123'), 'the token never shows in the state');
  assert.strictEqual(secrets.vpnLink, good, 'the link is kept in the secret store');

  assert.strictEqual(vpn.disconnect().status, 'off');
  assert.strictEqual(vpn.proxyRules(), null);

  const bad = await vpn.connect('qvpn://abcdef0123@down.example.net:443?pin=0123456789abcdef0123');
  assert.strictEqual(bad.status, 'error');
  assert.match(bad.error, /cannot reach the server/);
  assert.strictEqual(vpn.clear().hasLink, false);
  console.log('vpn ok');
})().catch((e) => { console.error(e); process.exit(1); });
