// Tests for Grok-added library voice helpers.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
const start = source.lastIndexOf('function readingProgressSummary');
assert(start > 0, 'helpers are present');
const code = source.slice(start);

const books = [
  { id: '1', title: 'Dune', author: 'Frank Herbert', status: 'reading', lastRead: 10, progress: { percent: 40 }, rating: 5 },
  { id: '2', title: 'Neuromancer', author: 'William Gibson', status: 'unread', lastRead: 2, progress: { percent: 0 }, rating: 4 },
  { id: '3', title: 'Finished One', status: 'finished', progress: { percent: 100 } },
];

function run(fnCall) {
  const context = { books, window: {} };
  vm.createContext(context);
  vm.runInContext(code, context);
  return vm.runInContext(fnCall, context);
}

assert.match(run('readingProgressSummary()'), /1 book/);
assert.match(run('readingProgressSummary()'), /40 percent/);
assert.match(run('whatWasIReading()'), /Dune/);
assert.match(run('recommendFromShelf()'), /Dune|Neuromancer/);
console.log('grok library helpers tests passed');
