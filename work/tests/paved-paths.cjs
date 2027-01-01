'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const P = require('../../outputs/ThingsBook/vendor/paved-paths.js');
const NOW = 1767225600000, DAY = 86400000;

// Dirt path emerges only after repeated real use
let s = P.createState(null);
P.recordUse(s, 'open-reader', 'Open reader', NOW - DAY, 4);
P.recordUse(s, 'open-reader', 'Open reader', NOW, 4);
assert.deepStrictEqual(P.suggestions(s, NOW), [], '2 uses is not a path yet');
P.recordUse(s, 'open-reader', 'Open reader', NOW, 4);
assert.deepStrictEqual(P.suggestions(s, NOW).map(x => x.id), ['open-reader']);
// Old use does not count as a current dirt path
let old = P.createState(null);
for (let i = 0; i < 5; i++) P.recordUse(old, 'old-view', 'Old view', NOW - 40 * DAY);
assert.deepStrictEqual(P.suggestions(old, NOW), []);
// Unsafe destinations are never recorded or paved (hostile fence)
for (const [id, label] of [['delete-book','Delete'],['send-mail','Send'],
    ['pay-now','Pay'],['x','Delete everything'],['bad id!','Fine'],
    ['','Fine'],['update-app','Update']]) {
  assert.strictEqual(P.recordUse(s, id, label, NOW).recorded, false, id);
  assert.strictEqual(P.addManual(s, id, label).ok, false, id);
}
assert.ok(!s.paths['delete-book']);
// Dismiss suppresses until use doubles — no nagging
P.dismiss(s, 'open-reader');
assert.deepStrictEqual(P.suggestions(s, NOW), []);
for (let i = 0; i < 3; i++) P.recordUse(s, 'open-reader', 'Open reader', NOW, 4);
assert.deepStrictEqual(P.suggestions(s, NOW).map(x => x.id), ['open-reader'],
  'suggestion returns only after doubling');
// Pave, then steps-saved counts only post-pave walks
assert.strictEqual(P.pave(s, 'open-reader'), true);
assert.strictEqual(P.pavedList(s, NOW)[0].stepsSavedEstimate, 0);
P.recordUse(s, 'open-reader', 'Open reader', NOW, 4);
assert.strictEqual(P.pavedList(s, NOW)[0].stepsSavedEstimate, 3);
assert.strictEqual(P.pavedList(s, NOW)[0].manual, false);
// Manual paths are labelled manual
assert.strictEqual(P.addManual(s, 'settings', 'Settings').ok, true);
assert.strictEqual(P.pavedList(s, NOW).find(x => x.id === 'settings').manual, true);
// Recording off really stops counting; clear really wipes
P.setRecording(s, false);
const before = s.paths['open-reader'].total;
assert.strictEqual(P.recordUse(s, 'open-reader', 'Open reader', NOW).recorded, false);
assert.strictEqual(s.paths['open-reader'].total, before);
P.clearAll(s);
assert.deepStrictEqual(P.pavedList(s, NOW), []);
// Stale paved path flagged, never auto-removed
let st = P.createState(null);
for (let i = 0; i < 3; i++) P.recordUse(st, 'library', 'Library', NOW - 40 * DAY);
P.pave(st, 'library');
assert.strictEqual(P.pavedList(st, NOW)[0].stale, true);
assert.strictEqual(P.pavedList(st, NOW).length, 1);
// Export/import round-trip; hostile imports rejected, state untouched
const exported = P.exportData(st);
let st2 = P.createState(null);
assert.strictEqual(P.importData(st2, exported).ok, true);
assert.deepStrictEqual(P.pavedList(st2, NOW).map(x => x.id), ['library']);
for (const bad of ['not json', '{"kind":"other"}', '[]', '{"kind":"paved-paths","state":{"paths":{"delete-x":{"label":"Delete","paved":true}}}}']) {
  const r = P.importData(st2, bad);
  if (bad.includes('delete-x')) assert.deepStrictEqual(P.pavedList(st2, NOW), [],
    'unsafe imported path dropped');
  else assert.strictEqual(r.ok, false, bad);
}
// Corrupt stored state loads empty, labels truncated, XSS text stays text
assert.deepStrictEqual(P.createState('garbage').paths, {});
assert.deepStrictEqual(P.createState({paths:{a:{label:'<img src=x onerror=1>'}}}).paths.a.label,
  '<img src=x onerror=1>');
// Synthetic proof end-to-end
const proof = P.syntheticProof();
assert.deepStrictEqual(proof.suggestions, ['open-reader']);
assert.deepStrictEqual(proof.paved, ['open-reader']);
assert.strictEqual(proof.unsafeRecorded, false);
assert.strictEqual(proof.stepsSavedEstimate, 6);
// Tracker-free: shipped source makes no network calls
const src = fs.readFileSync(require.resolve('../../outputs/ThingsBook/vendor/paved-paths.js'), 'utf8');
for (const needle of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'http://', 'https://'])
  assert.ok(!src.includes(needle), 'no network: ' + needle);
console.log('paved-paths: all assertions passed');

// Lazy wiring (correction -> check): panel module is not eager; the
// eager recorder in vendor/tool-openers.js carries the same safety fence + storage key.
const path2 = require('node:path');
const read2 = n => fs.readFileSync(path2.join(__dirname,'../..',n),'utf8');
assert.doesNotMatch(read2('outputs/ThingsBook/index.html'), /<script src="vendor\/paved-paths\.js"/, 'paved-paths panel loads on first use');
assert.match(read2('outputs/ThingsBook/vendor/tool-openers.js'), /sc\.src='vendor\/paved-paths\.js'/, 'tool-openers lazy-loads the panel');
assert.match(read2('outputs/ThingsBook/vendor/tool-openers.js'), /anf-books-paved-paths-v1/, 'eager recorder uses the panel storage key');
assert.match(read2('outputs/ThingsBook/vendor/tool-openers.js'), /delete\|remove\|erase/, 'eager recorder keeps the unsafe-destination fence');
