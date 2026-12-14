// Edge cases for ThingsMetadata.rescan (vendor/metadata.js, "Re-scan metadata", 6f53183): tags only fill an
// empty tag list (deduped, accents folded, at most 12), filled details are never replaced, a second re-scan
// changes nothing, and a book with no embedded details is left alone. Node only. (Grok, Test Writer, Dec 14)
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const app = path.join(__dirname, '../../outputs/ThingsBook');
const context = {window: {}};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(app, 'vendor/metadata.js'), 'utf8').replace('window.ThingsMetadata', 'globalThis.ThingsMetadata'), context);
const {rescan} = context.ThingsMetadata;
const plain = value => JSON.parse(JSON.stringify(value));
const tracked = extra => ({title:'Tide Tables', author:'Ana Ruiz', filename:'tide.epub', format:'EPUB', importedTitle:'Tide Tables', importedAuthor:'Ana Ruiz', ...extra});
const file = extra => ({title:'Tide Tables', author:'Ana Ruiz', ...extra});

// Subjects become tags only when the book has none: deduped after folding accents and case, blanks dropped, 12 at most.
const many = Array.from({length:15}, (_, i) => `Topic ${i}`);
assert.deepEqual(plain(rescan(tracked(), file({subjects:['Política', 'politica', '  ', 'Élite & Networks', ...many]}))),
  {tags:['politica', 'elite-networks', 'topic-0', 'topic-1', 'topic-2', 'topic-3', 'topic-4', 'topic-5', 'topic-6', 'topic-7', 'topic-8', 'topic-9']});
assert.equal(rescan(tracked({tags:['mine']}), file({subjects:['Sea']})), null, 'the reader\'s own tags are kept');

// Embedded details only fill blanks: a language already set stays, a missing ISBN is filled.
assert.deepEqual(plain(rescan(tracked({language:'es'}), file({language:'en', isbn:'9780000000002'}))), {isbn:'9780000000002'});
// Series number 0 is not a detail worth storing; the series name is.
assert.deepEqual(plain(rescan(tracked(), file({series:'Harbours', seriesNumber:0}))), {series:'Harbours'});

// A second re-scan of the same file changes nothing.
const first = tracked({title:'Old Import Title', importedTitle:undefined, importedAuthor:undefined, publisher:''});
const changes = rescan(first, file({publisher:'Quay Press', year:2021}));
assert.ok(changes, 'the first re-scan brings the book up to date');
const after = {...first, ...plain(changes)};
assert.equal(rescan(after, file({publisher:'Quay Press', year:2021})), null, 'nothing left to change on a second re-scan');

// No embedded details at all (a TXT, or a file that gave nothing): nothing changes.
assert.equal(rescan(tracked(), {}), null);
assert.equal(rescan({title:'Notes', author:'Unknown author', filename:'notes.txt'}), null);

// Progress, notes, highlights, shelves, status and rating are never part of a re-scan.
const busy = tracked({title:'Wrong', importedTitle:'Wrong', progress:{percent:60}, notes:'p. 4', highlights:[{id:'h'}], shelfId:'s', status:'reading', rating:5, readingNote:'calm'});
const result = plain(rescan(busy, file({publisher:'Quay Press'})));
for (const kept of ['progress', 'notes', 'highlights', 'shelfId', 'status', 'rating', 'readingNote']) assert.ok(!(kept in result), kept);
assert.equal(result.title, 'Tide Tables', 'a title the reader did not change follows the file');

console.log('PASS re-scan metadata edges: tags fill only an empty list, details fill only blanks, a second re-scan is a no-op, nothing else is touched');
