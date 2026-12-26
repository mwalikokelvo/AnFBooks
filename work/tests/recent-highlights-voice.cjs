'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
const start = source.indexOf('function recentHighlightsByVoice()');
const end = source.indexOf('window.recentHighlightsByVoice = recentHighlightsByVoice;');
assert(start > 0 && end > start, 'recentHighlightsByVoice is in app.js');
const code = source.slice(start, end);

function run(books, session) {
  const context = {books, ThingsReader: {context: () => session}};
  vm.createContext(context);
  vm.runInContext(code, context);
  return () => vm.runInContext('recentHighlightsByVoice()', context);
}

const hl = (text, created) => ({text, created, note: ''});

// Three recent highlights
let runner = run(
  [{id: 'b1', title: 'Lantern', highlights: [hl('The lamp stayed lit', 3), hl('Old note', 1), hl('Middle', 2)]}],
  {id: 'b1'}
);
const reply = runner();
assert(reply.includes('The lamp stayed lit'));
assert(reply.includes('Middle'));
assert(reply.includes('Recent highlights in Lantern'));

// None
runner = run([{id: 'b1', title: 'Lantern', highlights: []}], {id: 'b1'});
assert.equal(runner(), 'No highlights in Lantern yet.');

console.log('recent-highlights-voice.cjs: all checks passed');
