'use strict';
// Experimental site preference: a typed word opens the most visited site that has it as a name label.
const assert = require('node:assert');
const storePath = require.resolve('../main/store');
require.cache[storePath] = { id: storePath, filename: storePath, loaded: true, exports: { load: (k, d) => d, save: () => true, saveLater: () => true } };
const history = require('../main/history');
for (let i = 0; i < 10; i++) history.add('https://www.amazon.de/dp/x' + i, 'Amazon');
history.add('https://www.amazon.fr/', 'Amazon FR');
for (let i = 0; i < 4; i++) history.add('https://my.contabo.com/account/p' + i, 'Contabo account');
history.add('https://contabo.com/', 'Contabo');
history.add('https://example.org/', 'Example');
assert.strictEqual(history.preferredHost('amazon'), 'https://www.amazon.de/');
assert.strictEqual(history.preferredHost('contabo'), 'https://my.contabo.com/');
assert.strictEqual(history.preferredHost('example'), null, 'one visit is not enough');
assert.strictEqual(history.preferredHost('de'), null, 'too short and a TLD only');
assert.strictEqual(history.preferredHost('goog'), null);
console.log('sitepref ok');
