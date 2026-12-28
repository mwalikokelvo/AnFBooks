'use strict';
/* Orbit shelves: smart scopes, series gaps, editions over synthetic
   owned-book records; rule sanitising; lazy load; sealed store;
   blanked on lock. No network, no plaintext storage. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..', '..');
const sandbox = { console };
vm.createContext(sandbox);
vm.runInNewContext(fs.readFileSync(
  path.join(root, 'outputs/ThingsBook/vendor/orbit-shelves.js'), 'utf8'), sandbox);
const O = sandbox.ThingsOrbitShelves;
assert.ok(O && O.presetScopes && O.seriesGaps && O.editions, 'module exposes orbit logic');

const DAY = 86400000, now = Date.UTC(2026, 11, 27, 12);
const books = [
  { id: 'a', title: 'Dune', author: 'Frank Herbert', series: 'Dune', seriesNumber: 1,
    status: 'finished', progress: { percent: 100 }, pages: 688, rating: 5,
    language: 'English', year: 1965, format: 'EPUB', tags: ['sf'] },
  { id: 'b', title: 'Dune Messiah', author: 'Frank Herbert', series: 'Dune', seriesNumber: 2,
    status: 'reading', progress: { percent: 40 }, pages: 256, rating: 4,
    language: 'English', year: 1969, format: 'EPUB', tags: ['sf'], lastRead: now - 20 * DAY },
  { id: 'c', title: 'Children of Dune', author: 'Frank Herbert', series: 'Dune', seriesNumber: 4,
    status: 'unread', progress: { percent: 0 }, pages: 444, rating: 5,
    language: 'English', year: 1976, format: 'PDF', tags: ['sf'] },
  { id: 'd', title: 'Dune', author: 'Frank Herbert', status: 'unread',
    progress: { percent: 0 }, pages: 700, format: 'PDF' },
  { id: 'e', title: 'Short Stories', author: '', status: 'unread',
    progress: { percent: 0 }, pages: 120, rating: 4, tags: ['evening'] },
  null, { title: 'No id' }
];

const scopes = Object.fromEntries(O.presetScopes(books, now).map(s => [s.id, s]));
assert.equal(scopes.stalled.count, 1, 'stalled reading book');
assert.equal(scopes.stalled.items[0].id, 'b');
assert.equal(scopes['short-unfinished'].count, 1, 'short unfinished (e only; b is 256pp)');
assert.equal(scopes['rated-unread'].count, 2, 'rated unread c+e');
assert.equal(scopes['needs-metadata'].count, 2, 'd+e missing details');
assert.equal(scopes['series-books'].count, 3);
for (const s of Object.values(scopes)) assert.ok(s.why, 'reason stated: ' + s.id);

const gaps = O.seriesGaps(books);
assert.equal(gaps.length, 1);
assert.deepEqual([...gaps[0].owned], [1, 2, 4]);
assert.deepEqual([...gaps[0].missing], [3], 'gap named from own shelf only');
assert.equal(gaps[0].complete, false);

const eds = O.editions(books);
assert.equal(eds.length, 1, 'Dune x2 editions grouped');
assert.equal(eds[0].length, 2);

/* Rules: match all set fields; unknown fields cannot widen. */
assert.deepEqual(O.applyRule(books, { status: 'unread', tag: 'sf' }).map(b => b.id), ['c']);
assert.deepEqual(O.applyRule(books, { minRating: 5 }).map(b => b.id), ['a', 'c']);
assert.deepEqual({ ...O.sanitizeRule({ status: 'bogus', evil: 'x', minRating: 99 }) }, {});
assert.deepEqual(O.sanitizeScopes([{ name: ' SF ', rule: { tag: 'sf' } }, { name: '', rule: { tag: 'x' } }, 'junk'])
  .map(s => s.name), ['SF']);
assert.deepEqual([...O.presetScopes([], now).map(s => s.count)], [0, 0, 0, 0, 0],
  'empty scopes reported, not hidden');

const src = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/orbit-shelves.js'), 'utf8');
assert.doesNotMatch(src, /fetch\(|XMLHttpRequest|localStorage|indexedDB|innerHTML/);
assert.match(src, /Nothing is moved/);
assert.match(src, /Confirm: open details/);
const index = fs.readFileSync(path.join(root, 'outputs/ThingsBook/index.html'), 'utf8');
assert.match(index, /id="orbit-shelves"/);
assert.doesNotMatch(index, /orbit-shelves\.js/, 'orbit loads lazily (eager-JS budget)');
const app = fs.readFileSync(path.join(root, 'outputs/ThingsBook/app.js'), 'utf8');
assert.match(app, /vendor\/orbit-shelves\.js/);
assert.match(src, /orbitScopesSealed/, 'saved scopes sealed in lazy module, never plaintext');
assert.doesNotMatch(app, /ThingsOrbitStore/, 'bridge not eager in app.js');
assert.match(app, /ThingsOrbitShelves\?\.reset\(\)/, 'blanked on lock');

assert.match(src, /api\._sig/, 'refresh does not wipe builder on re-render');
console.log('orbit-shelves: PASS (scopes, gaps, editions, rules, sealed+lazy wiring)');
