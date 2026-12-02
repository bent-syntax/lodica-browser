'use strict';
// Own Wi-Fi + QR pairing for the phone controller. Commands are faked, so no radio, phone or adb is needed.
const assert = require('node:assert');
const storePath = require.resolve('../main/store');
require.cache[storePath] = { id: storePath, filename: storePath, loaded: true, exports: { load: (k, d) => d, save: () => true } };
const hs = require('../main/hotspot');
const adb = require('../main/adb');

(async () => {
  assert.strictEqual(hs.wifiPayload('Lodica-ab12', 'pass1234'), 'WIFI:T:WPA;S:Lodica-ab12;P:pass1234;;');
  const B = String.fromCharCode(92);
  assert.strictEqual(hs.wifiPayload('a;b', 'p:"' + B), 'WIFI:T:WPA;S:a' + B + ';b;P:p' + B + ':' + B + '"' + B + B + ';;');
  assert.strictEqual(hs.wifiDevice('lo:loopback\neth0:ethernet\nwlan0:wifi\n'), 'wlan0');
  assert.strictEqual(hs.wifiDevice('lo:loopback\n'), null);

  const calls = [];
  const linux = hs.create('linux', async (file, args, env) => { calls.push([file, ...args]); return file === 'nmcli' && args[0] === '-t' ? 'wlan0:wifi\n' : ''; });
  const r = await linux.start();
  assert.ok(r.ok && /^Lodica-[a-z0-9]{4}$/.test(r.ssid) && r.pass.length === 10, JSON.stringify(r));
  assert.strictEqual(r.payload, hs.wifiPayload(r.ssid, r.pass));
  assert.deepStrictEqual(calls[1].slice(0, 6), ['nmcli', 'device', 'wifi', 'hotspot', 'ifname', 'wlan0']);
  assert.ok((await linux.stop()).ok && linux.current === null);

  const noWifi = hs.create('linux', async () => 'lo:loopback\n');
  assert.strictEqual((await noWifi.start()).ok, false);
  const mac = hs.create('darwin', async () => '');
  assert.ok(!mac.supported && /not supported/.test((await mac.start()).error));

  const win = hs.create('win32', async (file, args, env) => { assert.strictEqual(file, 'powershell.exe'); assert.ok(env.LODICA_SSID && env.LODICA_PASS); assert.ok(args.join(' ').includes('StartTetheringAsync')); return 'ok'; });
  assert.ok((await win.start()).ok);
  const failing = hs.create('win32', async () => { throw new Error('Connect this computer to a network first'); });
  assert.match((await failing.start()).error, /network/);

  // QR pairing: the phone announces a pairing service with the invented name; the computer pairs with the invented password.
  const text = 'lodica-1234abcd _adb-tls-pairing._tcp. 192.168.137.20:37111\nother _adb-tls-pairing._tcp 10.0.0.2:4000\nx _adb-tls-connect._tcp 10.0.0.3:5555\n';
  assert.deepStrictEqual(adb.parseMdnsPairing(text), [{ name: 'lodica-1234abcd', address: '192.168.137.20:37111' }, { name: 'other', address: '10.0.0.2:4000' }]);
  const seen = [];
  const run = async (args) => {
    seen.push(args.join(' '));
    if (args[0] === 'mdns') return Buffer.from(text);
    if (args[0] === 'pair') return Buffer.from('Successfully paired to 192.168.137.20:37111 [guid=adb-ABC-xyz]');
    if (args[0] === 'devices') return Buffer.from('List of devices attached\nadb-ABC-xyz._adb-tls-connect._tcp\tdevice model:Phone\n');
    return Buffer.from('');
  };
  const api = adb.create(run, null, () => Promise.resolve());
  const q = api.newQrPairing();
  assert.ok(/^WIFI:T:ADB;S:lodica-[0-9a-f]{8};P:[0-9a-f]{16};;$/.test(q.payload), q.payload);
  const done = await api.waitQrPair('lodica-1234abcd', 'secret99', 2000);
  assert.ok(seen.includes('pair 192.168.137.20:37111 secret99'), seen.join('|'));
  assert.ok(done.ok, JSON.stringify(done));
  const nope = await api.waitQrPair('missing', 'x', 30);
  assert.strictEqual(nope.ok, false);
  console.log('hotspot ok');
})().catch((e) => { console.error(e); process.exit(1); });
