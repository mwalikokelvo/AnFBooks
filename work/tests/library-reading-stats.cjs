// Tests for window.readingStats and window.readingStatsByTag: one-sentence library
// reading stats from real book fields. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.readingStats = readingStats;'), 'readingStats is exported to window');
assert(source.includes('window.readingStatsByTag = readingStatsByTag;'), 'readingStatsByTag is exported to window');

const start = source.indexOf('\nfunction readingStats(');
const end = source.indexOf('\nwindow.readingStatsByTag = readingStatsByTag;');
assert(start > 0 && end > start, 'readingStats is in app.js');
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
assert(pluralLine, 'plural helper is in app.js');
const code = pluralLine + '\n' + source.slice(start, end);

const ask = (books, nowMs) => {
  const context = { books, window: {} };
  vm.createContext(context);
  vm.runInContext(code, context);
  return vm.runInContext(`readingStats(${nowMs})`, context);
};
const askTag = (books, tag) => {
  const context = { books, window: {} };
  vm.createContext(context);
  vm.runInContext(code, context);
  return vm.runInContext(`readingStatsByTag(${JSON.stringify(tag)})`, context);
};

// "now" is local noon Dec 15, 2026, pinned so week/month boundaries are exact
// in any timezone and on any run date.
const now = new Date(2026, 11, 15, 12, 0, 0, 0).getTime();
const dayMs = 86400000;
const noon = (y, m, d) => new Date(y, m, d, 12, 0, 0, 0).getTime();
const book = o => ({ title: 'T', author: 'Author', status: 'reading', progress: { percent: 10 }, ...o });

// Full sentence: totals, week/month, average, pages — with finishedAt preference.
assert.equal(
  ask([
    book({ title: 'A', status: 'finished', progress: { percent: 100 }, pages: 300, lastRead: now - 6 * dayMs, tags: ['Sci-Fi'] }),
    book({ title: 'B', status: 'finished', progress: { percent: 100 }, pages: 150, lastRead: now - 8 * dayMs, tags: [] }),
    book({ title: 'C', status: 'finished', progress: { percent: 100 }, pages: 100, lastRead: noon(2026, 10, 30), tags: [] }),
    book({ title: 'D', status: 'reading', progress: { percent: 60 }, pages: 200, lastRead: now, tags: ['sci-fi'] }),
    { title: 'E', author: 'Author', status: 'unread', pages: null, tags: ['History'] },
    book({ title: 'F', status: 'reading', progress: { percent: 40 }, pages: 100, lastRead: now - dayMs, tags: [] }),
    book({ title: 'G', status: 'finished', progress: { percent: 100 }, pages: 50, finishedAt: now - dayMs, lastRead: noon(2026, 10, 20), tags: [] }),
    book({ title: 'H', status: 'finished', progress: { percent: 100 }, pages: 80, finishedAt: noon(2026, 10, 20), lastRead: now, tags: [] }),
  ], now),
  'Library has 8 books, 5 finished, 2 in progress, about 980 pages total. You finished 2 books this week and 3 books this month. Average progress is 75 percent.'
);

// Week boundary: finished 6 days ago counts, 8 days ago does not.
assert.equal(
  ask([
    book({ status: 'finished', progress: { percent: 100 }, lastRead: now - 6 * dayMs }),
    book({ status: 'finished', progress: { percent: 100 }, lastRead: now - 8 * dayMs }),
  ], now),
  'Library has 2 books, 2 finished, 0 in progress, about 0 pages total. You finished 1 book this week and 2 books this month. Average progress is 100 percent.'
);

// Month boundary: finished on the last day of last month does not count this month.
assert.equal(
  ask([
    book({ status: 'finished', progress: { percent: 100 }, lastRead: noon(2026, 10, 30) }),
    book({ status: 'finished', progress: { percent: 100 }, lastRead: noon(2026, 11, 1) }),
  ], now),
  'Library has 2 books, 2 finished, 0 in progress, about 0 pages total. You finished 0 books this week and 1 book this month. Average progress is 100 percent.'
);

// finishedAt is preferred over lastRead when present, both ways round.
assert.equal(
  ask([
    book({ status: 'finished', progress: { percent: 100 }, finishedAt: now - dayMs, lastRead: noon(2026, 10, 20) }),
    book({ status: 'finished', progress: { percent: 100 }, finishedAt: noon(2026, 10, 20), lastRead: now }),
  ], now),
  'Library has 2 books, 2 finished, 0 in progress, about 0 pages total. You finished 1 book this week and 1 book this month. Average progress is 100 percent.'
);

// Empty library.
assert.equal(ask([], now), 'Your library is empty.');

// By tag: case-insensitive, finished / in-progress counts, pages for that tag.
const tagged = [
  book({ title: 'A', status: 'finished', progress: { percent: 100 }, pages: 300, lastRead: now, tags: ['Sci-Fi'] }),
  book({ title: 'D', status: 'reading', progress: { percent: 60 }, pages: 200, lastRead: now, tags: ['sci-fi'] }),
  book({ title: 'E', status: 'unread', pages: null, tags: ['History'] }),
];
assert.equal(
  askTag(tagged, 'sci-fi'),
  '2 books tagged sci-fi: 1 finished, 1 in progress, about 500 pages total.'
);
assert.equal(
  askTag(tagged, 'SCI-FI'),
  '2 books tagged sci-fi: 1 finished, 1 in progress, about 500 pages total.'
);
assert.equal(
  askTag(tagged, 'history'),
  '1 book tagged history: 0 finished, 0 in progress, about 0 pages total.'
);
assert.equal(askTag(tagged, 'Romance'), 'No books tagged romance.');
assert.equal(askTag(tagged, ''), 'Tell me a tag to look up.');
assert.equal(askTag([], 'sci-fi'), 'No books tagged sci-fi.');

// --- finishedAt stamp guard: updateBook stamps ONLY when a book BECOMES finished ---
// Extract the real updateBook from app.js (same vm pattern as above) and run it
// against stubbed vault functions, so the guard itself is under test, not a copy.
const updateStart = source.indexOf('async function updateBook');
const updateEnd = source.indexOf('\n', updateStart);
assert(updateStart > 0 && updateEnd > updateStart, 'updateBook is in app.js');
const updateCode = source.slice(updateStart, updateEnd);

const runUpdate = async (initialBooks, id, changes) => {
  const context = {
    window: {},
    books: initialBooks,
    key: 'k',
    metadataQueue: Promise.resolve(),
    getRecord: async () => ({ meta: null }),
    seal: async () => new Uint8Array(0),
    encoder: { encode: s => s },
    transaction: async (_stores, fn) => fn({ objectStore: () => ({ put: async () => {} }) }),
    refreshLibrary: () => {},
  };
  vm.createContext(context);
  vm.runInContext(updateCode, context);
  return vm.runInContext(`updateBook(${JSON.stringify(id)}, ${JSON.stringify(changes)})`, context);
};

(async () => {
  // 1. Legacy finished book edited later: must NOT be stamped.
  const edited = await runUpdate(
    [{ id: '1', title: 'Old', status: 'finished', progress: { percent: 100 } }],
    '1', { title: 'Old (revised)' });
  assert.equal(edited.finishedAt, undefined, 'edit on a legacy finished book must not stamp finishedAt');

  // 1b. Legacy finished book moved to another shelf: must NOT be stamped.
  const moved = await runUpdate(
    [{ id: '1', title: 'Old', status: 'finished', progress: { percent: 100 } }],
    '1', { shelfId: 's2' });
  assert.equal(moved.finishedAt, undefined, 'shelf move on a legacy finished book must not stamp finishedAt');

  // 2. Genuine finish via status patch (the markAsFinished path): MUST be stamped.
  const finished = await runUpdate(
    [{ id: '2', title: 'New', status: 'reading', progress: { percent: 60 } }],
    '2', { status: 'finished', progress: { percent: 100 } });
  assert.equal(typeof finished.finishedAt, 'number', 'genuine finish must stamp finishedAt');

  // 3. Genuine finish via 100 percent progress only (status derived): MUST be stamped.
  const viaProgress = await runUpdate(
    [{ id: '3', title: 'P', status: 'reading', progress: { percent: 60 } }],
    '3', { progress: { percent: 100 } });
  assert.equal(typeof viaProgress.finishedAt, 'number', 'finish via 100 percent must stamp finishedAt');

  // 4. An already-stamped book keeps its original stamp on later edits.
  const stamped = await runUpdate(
    [{ id: '4', title: 'S', status: 'finished', progress: { percent: 100 }, finishedAt: 1000 }],
    '4', { title: 'S2' });
  assert.equal(stamped.finishedAt, 1000, 'existing finishedAt must be preserved');

  console.log('library-reading-stats finishedAt stamp test passed');
})().catch(e => { console.error(e); process.exit(1); });

console.log('library-reading-stats test passed');
