'use strict';
// Groups with a password and/or an invite list. Run: node test/chatgroups.test.js (in-process, loopback only)
const http = require('http');
const assert = require('assert');
process.env.LODICA_CHAT_STORE = require('path').join(require('os').tmpdir(), 'lodica-chatgroups-store-' + process.pid + '.json');
process.env.LODICA_CHATFILE_DIR = require('path').join(require('os').tmpdir(), 'lodica-chatgroups-test-' + process.pid);
const chat = require('../src/chat');

const send = (req, res, status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(typeof body === 'string' ? JSON.stringify(body) : JSON.stringify(body)); };
const h = {
  sendJson: (req, res, s, o) => send(req, res, s, o),
  sendText: (req, res, s, t) => send(req, res, s, { text: t }),
  readBody: (req) => new Promise((ok) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => ok(Buffer.concat(c))); }),
};
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  if (p === '/api/chat/claim') return chat.claim(req, res, url, h);
  if (p === '/api/chat/group') return req.method === 'GET' ? chat.groupGet(req, res, url, h) : chat.groupSet(req, res, '9.9.9.9', h);
  if (p === '/api/chat/group/join') return chat.groupJoin(req, res, '9.9.9.8', h);
  if (p === '/api/chat/group/leave') return chat.groupLeave(req, res, '9.9.9.7', h);
  if (p === '/api/chat/invites') return chat.invites(req, res, url, h);
  if (p === '/api/chat/rooms') return chat.rooms(req, res, h, url);
  if (p === '/api/chat/reads') return chat.readsOf(req, res, url, h);
  if (req.method === 'POST') return chat.post(req, res, '9.9.9.6', h);
  chat.get(req, res, url, h);
});
const call = (port, method, path, body) => new Promise((ok, bad) => {
  const r = http.request({ port, method, path, headers: body ? { 'content-type': 'application/json' } : {} }, (res) => {
    let d = ''; res.on('data', (c) => (d += c)); res.on('end', () => ok({ status: res.statusCode, json: d ? JSON.parse(d) : null }));
  });
  r.on('error', bad); r.end(body && JSON.stringify(body));
});

server.listen(0, '127.0.0.1', async () => {
  const port = server.address().port;
  const ID = { Ann: 'idann0001', Bob: 'idbob0002', Cy: 'idcy00003', Dee: 'iddee0004' };
  try {
    for (const [n, id] of Object.entries(ID)) assert.strictEqual((await call(port, 'GET', `/api/chat/claim?name=${n}&id=${id}`)).status, 200);
    const G = 'grp:secret';
    const as = (n) => `name=${n}&id=${ID[n]}`;

    // Only a device that proved its name can create or change a group.
    assert.strictEqual((await call(port, 'POST', '/api/chat/group', { room: G, name: 'Ann', id: 'wrong-id-xx', password: 'hunter2' })).status, 403);
    // Ann creates it: password AND invite-only, Bob is invited.
    const made = await call(port, 'POST', '/api/chat/group', { room: G, name: 'Ann', id: ID.Ann, password: 'hunter2', inviteOnly: true, invite: ['Bob'] });
    assert.strictEqual(made.status, 200); assert.ok(made.json.protected && made.json.password && made.json.inviteOnly);
    assert.deepStrictEqual(made.json.members, ['ann']);

    // Bob sees his invitation (and only his); Cy sees none.
    assert.deepStrictEqual((await call(port, 'GET', `/api/chat/invites?${as('Bob')}`)).json.invites, [{ room: G, owner: 'Ann', password: true }]);
    assert.deepStrictEqual((await call(port, 'GET', `/api/chat/invites?${as('Cy')}`)).json.invites, []);

    // Nobody outside can read, write, list or read the read marks.
    assert.strictEqual((await call(port, 'GET', `/api/chat?room=${G}`)).status, 403);
    assert.strictEqual((await call(port, 'GET', `/api/chat?room=${G}&${as('Cy')}`)).status, 403);
    assert.strictEqual((await call(port, 'POST', '/api/chat', { name: 'Cy', id: ID.Cy, text: 'hi', room: G })).status, 403);
    assert.strictEqual((await call(port, 'GET', `/api/chat/reads?room=${G}&${as('Cy')}`)).status, 403);

    // Ann posts; Bob is invited but must still know the password ("both").
    assert.strictEqual((await call(port, 'POST', '/api/chat', { name: 'Ann', id: ID.Ann, text: 'welcome', room: G })).status, 200);
    assert.strictEqual((await call(port, 'POST', '/api/chat/group/join', { room: G, name: 'Bob', id: ID.Bob, password: 'nope' })).json.error, 'wrong password');
    assert.strictEqual((await call(port, 'POST', '/api/chat/group/join', { room: G, name: 'Cy', id: ID.Cy, password: 'hunter2' })).json.error, 'this group is invite only');
    const joined = await call(port, 'POST', '/api/chat/group/join', { room: G, name: 'Bob', id: ID.Bob, password: 'hunter2' });
    assert.strictEqual(joined.status, 200); assert.ok(joined.json.member);
    const seen = await call(port, 'GET', `/api/chat?room=${G}&${as('Bob')}`);
    assert.strictEqual(seen.json.messages[0].text, 'welcome');
    assert.ok((await call(port, 'GET', `/api/chat/rooms?${as('Bob')}`)).json.rooms.some((r) => r.room === G && r.locked));
    assert.ok(!(await call(port, 'GET', `/api/chat/rooms?${as('Cy')}`)).json.rooms.some((r) => r.room === G));

    // A device cannot pose as a member with someone else's name.
    assert.strictEqual((await call(port, 'GET', `/api/chat?room=${G}&name=Bob&id=${ID.Cy}`)).status, 403);

    // Only the owner changes the group; invite Cy, drop the password: invite only is enough now.
    assert.strictEqual((await call(port, 'POST', '/api/chat/group', { room: G, name: 'Bob', id: ID.Bob, password: '' })).status, 403);
    assert.strictEqual((await call(port, 'POST', '/api/chat/group', { room: G, name: 'Ann', id: ID.Ann, password: '', invite: ['Cy'] })).json.password, false);
    assert.strictEqual((await call(port, 'POST', '/api/chat/group/join', { room: G, name: 'Cy', id: ID.Cy })).status, 200);
    assert.strictEqual((await call(port, 'POST', '/api/chat/group/join', { room: G, name: 'Dee', id: ID.Dee })).status, 403);

    // A relay restart keeps groups and name claims: after it, members still get in and strangers still do not.
    chat.load(); chat.save(); chat.reset(); chat.load();
    assert.strictEqual((await call(port, 'GET', `/api/chat?room=${G}&${as('Bob')}`)).status, 200);
    assert.strictEqual((await call(port, 'GET', `/api/chat?room=${G}&name=Bob&id=${ID.Cy}`)).status, 403);
    assert.strictEqual((await call(port, 'GET', `/api/chat?room=${G}&${as('Dee')}`)).status, 403);

    // Password only: no invite needed, five wrong guesses lock the guesser out for a while.
    const P = 'grp:pw only';
    assert.strictEqual((await call(port, 'POST', '/api/chat/group', { room: P, name: 'Ann', id: ID.Ann, password: 'letmein' })).status, 200);
    for (let i = 0; i < 5; i++) assert.strictEqual((await call(port, 'POST', '/api/chat/group/join', { room: P, name: 'Dee', id: ID.Dee, password: 'bad' + i })).status, 403);
    assert.strictEqual((await call(port, 'POST', '/api/chat/group/join', { room: P, name: 'Dee', id: ID.Dee, password: 'letmein' })).status, 429);
    assert.strictEqual((await call(port, 'POST', '/api/chat/group/join', { room: P, name: 'Bob', id: ID.Bob, password: 'letmein' })).status, 200);
    assert.strictEqual((await call(port, 'POST', '/api/chat/group', { room: P, name: 'Ann', id: ID.Ann, password: 'x' })).status, 400);

    // A group that already holds open messages cannot be taken over, and open groups stay open.
    await call(port, 'POST', '/api/chat', { name: 'Dee', id: ID.Dee, text: 'open hello', room: 'grp:open' });
    assert.strictEqual((await call(port, 'POST', '/api/chat/group', { room: 'grp:open', name: 'Ann', id: ID.Ann, password: 'takeover' })).status, 409);
    assert.strictEqual((await call(port, 'GET', '/api/chat?room=grp:open')).json.messages.length, 1);
    // Leaving removes access; the owner stays.
    await call(port, 'POST', '/api/chat/group/leave', { room: P, name: 'Bob', id: ID.Bob });
    assert.strictEqual((await call(port, 'GET', `/api/chat?room=${encodeURIComponent(P)}&${as('Bob')}`)).status, 403);
    console.log('chat groups ok');
  } catch (e) { console.error(e); process.exitCode = 1; }
  server.close();
});
