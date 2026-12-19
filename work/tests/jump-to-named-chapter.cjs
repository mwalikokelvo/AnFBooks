'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
const start = source.indexOf('function jumpToNamedChapter(name)');
const end = source.indexOf('window.jumpToNamedChapter = jumpToNamedChapter;');
assert(start > 0 && end > start, 'jumpToNamedChapter is in app.js');
const code = source.slice(start, end);

function run(session) {
  const context = {ThingsReader: {context: () => session}};
  vm.createContext(context);
  vm.runInContext(code, context);
  return name => vm.runInContext(`jumpToNamedChapter(${JSON.stringify(name)})`, context);
}

const chapters = [{title: 'The Lantern'}, {title: 'The Garden'}];

// Unique match
let call = run({chapters});
assert.equal(call('Lantern'), 'Opened The Lantern.');

// No match
assert.equal(call('Missing'), 'No chapter matching "Missing" was found.');

// Ambiguous
assert(call('The').includes('Several chapters match'));

// No book
call = run(null);
assert.equal(call('anything'), 'No book is open, or it has no table of contents.');

console.log('jump-to-named-chapter.cjs: all checks passed');
