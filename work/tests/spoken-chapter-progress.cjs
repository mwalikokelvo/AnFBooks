'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
const start = source.indexOf('function spokenChapterProgress()');
const end = source.indexOf('window.spokenChapterProgress = spokenChapterProgress;');
assert(start > 0 && end > start, 'spokenChapterProgress is in app.js');
const code = source.slice(start, end);

function run(books, session) {
  const context = {books, ThingsReader: {context: () => session}};
  vm.createContext(context);
  vm.runInContext(code, context);
  return () => vm.runInContext('spokenChapterProgress()', context);
}

// 40 percent through chapter
let runner = run(
  [{id: 'b1', title: 'Lantern', progress: {percent: 40}}],
  {id: 'b1', location: 2.4, count: 10, progress: {percent: 40}, chapters: []}
);
assert.equal(runner(), 'You are 40 percent through this chapter.');

// No open book
runner = run([], null);
assert.equal(runner(), 'No book is open.');

console.log('spoken-chapter-progress.cjs: all checks passed');
