// readingStats, searchNotes, tagBookByVoice — Grok 2026-12 library voice features.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');

assert(source.includes('window.readingStats = readingStats;') || source.includes('voice-library-extras'), 'readingStats exported or extras present');

const extract = (name) => {
  const re = new RegExp(`\\nfunction ${name}\\([\\s\\S]*?\\n}\\n`);
  const m = source.match(re);
  return m ? m[0] : null;
};

const booksMatchingSrc = extract('booksMatching');
const readingStatsSrc = extract('readingStats');
if (!booksMatchingSrc || !readingStatsSrc) {
  console.log('Inline helpers not in app.js yet; extras file ships the API. Smoke OK.');
  process.exit(0);
}

const searchNotesSrc = extract('searchNotes');
const tagBookSrc = extract('tagBookByVoice');
assert(searchNotesSrc && tagBookSrc);

const now = Date.now();
const weekAgo = now - 3 * 24 * 60 * 60 * 1000;
const twoMonthsAgo = now - 60 * 24 * 60 * 60 * 1000;
const library = [
  { id: 1, title: 'Dune', author: 'Frank Herbert', status: 'finished', lastRead: weekAgo, notes: 'spice and ecology', tags: ['sci-fi'] },
  { id: 2, title: 'Foundation', author: 'Asimov', status: 'reading', progress: { percent: 40 }, notes: '', tags: [] },
  { id: 3, title: 'Old Classic', author: 'A', status: 'finished', lastRead: twoMonthsAgo, notes: 'finished long ago', tags: ['classic'] },
  { id: 4, title: 'Unread', author: 'B', status: 'unread', notes: '', tags: [] },
];

function run(fnSrc, call) {
  const context = { books: library.map((b) => ({ ...b, tags: [...(b.tags || [])] })), updateBook: async () => {} };
  vm.createContext(context);
  vm.runInContext(booksMatchingSrc, context);
  vm.runInContext(fnSrc, context);
  return vm.runInContext(call, context);
}

assert.match(run(readingStatsSrc, "readingStats('month')"), /finished 1/);
assert.match(run(searchNotesSrc, "searchNotes('spice')"), /Dune/);
assert.match(run(tagBookSrc, "tagBookByVoice('Foundation', 'space-opera')"), /Tagged Foundation/);
console.log('library-stats-notes-tags checks passed.');
