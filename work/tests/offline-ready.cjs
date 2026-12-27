'use strict';
// Offline-ready check: download tonight, verify before you need it, gaps named.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const m = require(path.join(root, 'outputs/ThingsBook/vendor/offline-ready.js'));

const ready = { title: 'Dune', size: 5242880, pages: 688, excerpt: 'Arrakis.' };
assert.deepEqual(m.gapsFor(ready), []);
assert.deepEqual(m.gapsFor({ title: 'Manual', size: 0, pages: 0, excerpt: '' }),
  ['no local file size recorded', 'no page count recorded', 'no excerpt saved for read-aloud']);
assert.deepEqual(m.gapsFor(null), ['no title recorded', 'no local file size recorded',
  'no page count recorded', 'no excerpt saved for read-aloud']);

let r = m.check([ready]);
assert.equal(r.ready.length, 1); assert.equal(r.totalBytes, 5242880);
assert.equal(r.verdict, 'Ready offline: 1 of 1 book (5.0 MB on this device). Test it once with Wi-Fi off before you rely on it.');

r = m.check([ready, { title: 'Field Manual', size: 0, pages: 120, excerpt: '' }]);
assert.match(r.verdict, /^Ready offline: 1 of 2 books \(5\.0 MB on this device\)\. Gaps to fix while you still have internet: Field Manual \(no local file size recorded, no excerpt saved for read-aloud\)\. Then test once with Wi-Fi off\.$/);

assert.match(m.check([]).verdict, /library is empty/);
assert.match(m.check(null).verdict, /library is empty/);
// More than three gapped books: three named, the rest counted, never hidden.
r = m.check([1, 2, 3, 4, 5].map(n => ({ title: 'Book ' + n })));
assert.match(r.verdict, /and 2 more/);

// Wired into the shipped app, lazy-loaded on first use (eager-JS budget):
// the module is NOT an eager script tag, and app.js loads it on demand.
const shell = read('outputs/ThingsBook/index.html');
assert.ok(!shell.includes('vendor/offline-ready.js'), 'module must not load eagerly');
const app = read('outputs/ThingsBook/app.js');
assert.match(app, /sc\.src = 'vendor\/offline-ready\.js'/);
assert.match(app, /window\.OfflineReady\.check\(books\)\.verdict/);
assert.match(app, /window\.offlineReadyCheck = offlineReadyCheck;/);

console.log('offline-ready: ok');
