// Tests for ThingsMetadata.rescan (vendor/metadata.js): the changes "Re-scan metadata" saves for a book
// already in the library. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const app = path.join(__dirname, '../../outputs/ThingsBook');
const context = {window: {}};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(app, 'vendor/metadata.js'), 'utf8').replace('window.ThingsMetadata', 'globalThis.ThingsMetadata'), context);
const {rescan} = context.ThingsMetadata;
assert.equal(typeof rescan, 'function', 'ThingsMetadata.rescan is exported');
const plain = value => JSON.parse(JSON.stringify(value));

// A book imported by an older version, before titles were tidied.
let book = {title:'One Nation Under Blackmail, Volume 2 (Whitney Webb)Trine Day 2022', author:'Unknown author', filename:'blackmail.epub', format:'EPUB', notes:'page 40', progress:{percent:35}, shelfId:'s1', rating:4};
let changes = plain(rescan(book, {title:'One Nation Under Blackmail, Volume 2 (Whitney Webb)Trine Day 2022', author:'', publisher:'Trine Day', year:2022, subjects:['Politics', 'Élite Networks']}));
assert.equal(changes.title, 'One Nation Under Blackmail, Volume 2');
assert.equal(changes.author, 'Whitney Webb');
assert.equal(changes.publisher, 'Trine Day');
assert.equal(changes.year, 2022);
assert.deepEqual(changes.tags, ['politics', 'elite-networks']);
for (const kept of ['notes', 'progress', 'shelfId', 'rating', 'status', 'highlights']) assert(!(kept in changes), `${kept} is never changed by a re-scan`);

// Catalogue-style author names are tidied as at import.
changes = plain(rescan({title:'Hearing', author:'Unknown author', filename:'h.epub'}, {title:'Hearing', author:'DeBona, Guerric, 1955-'}));
assert.equal(changes.author, 'Guerric DeBona');

// Details the book already has are kept: publisher, series, year, cover, tags.
changes = rescan({title:'Kept', author:'A. Writer', filename:'k.epub', publisher:'Mine', series:'Mine series', year:1999, cover:'data:image/jpeg;base64,AAAA', tags:['mine'], importedTitle:'Kept', importedAuthor:'A. Writer'},
  {title:'Kept', author:'A. Writer', publisher:'Other', series:'Other', year:2001, cover:'data:image/jpeg;base64,BBBB', subjects:['other']});
assert.equal(changes, null, 'nothing changes when the book already has its details');

// Missing cover and page count are filled in.
changes = plain(rescan({title:'Doc', author:'Someone', filename:'d.pdf', format:'PDF'}, {title:'Doc', author:'Someone', cover:'data:image/jpeg;base64,CCCC', pages:12}));
assert.equal(changes.cover, 'data:image/jpeg;base64,CCCC');
assert.equal(changes.pages, 12);

// After an earlier re-scan, a title or author the reader changed is kept.
book = {title:'My own title', author:'My own author', filename:'x.epub', importedTitle:'Old File Title', importedAuthor:'Old Author'};
changes = rescan(book, {title:'Old File Title', author:'Old Author', publisher:'P'});
assert.deepEqual(plain(changes), {publisher:'P'}, 'reader-edited title and author survive a later re-scan');

// After an earlier re-scan, an untouched title still picks up a changed embedded title.
book = {title:'Old File Title', author:'Old Author', filename:'x.epub', importedTitle:'Old File Title', importedAuthor:'Old Author'};
changes = plain(rescan(book, {title:'Corrected File Title', author:'Old Author'}));
assert.equal(changes.title, 'Corrected File Title');
assert.equal(changes.importedTitle, 'Corrected File Title');

// A title that came from the file name (no embedded title) is not treated as the reader's own.
book = {title:'my book', author:'Unknown author', filename:'my_book.epub', importedTitle:'my book'};
changes = plain(rescan(book, {title:'Real Title', author:'Real Author'}, 'my book'));
assert.equal(changes.title, 'Real Title');
assert.equal(changes.author, 'Real Author');

// Nothing embedded: nothing changes.
assert.equal(rescan({title:'Notes', author:'Unknown author', filename:'n.txt'}, {}), null);

// Wired in: the buttons exist and call the re-scan.
const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8'), source = fs.readFileSync(path.join(app, 'app.js'), 'utf8');
assert.match(html, /id="rescan-metadata"/);
assert.match(html, /id="mobile-rescan"/);
assert.match(source, /'Re-scan metadata'/);
assert.match(source, /\$\('rescan-metadata'\)\.onclick = rescanLibraryMetadata/);
assert.match(source, /window\.ThingsImport\.epub\(data = await \(await bookBlob\(id\)\)\.arrayBuffer\(\), makeCover\)/, 're-scan reuses the import EPUB reader');

console.log('PASS re-scan metadata: tidied titles/authors, blanks filled, existing details, covers and tags kept, reader edits after an earlier re-scan kept, buttons wired in.');

// Older import (no baseline): custom title and author are kept when embedded differs.
book = {title:'My annotated edition', author:'A. Reader', filename:'lantern.epub', format:'EPUB'};
changes = rescan(book, {title:'The Lantern Keeper', author:'Ana Ruiz'});
assert.equal(changes.title, undefined, 'custom title kept on older import');
assert.equal(changes.author, undefined, 'custom author kept on older import');
assert.equal(changes.importedTitle, 'The Lantern Keeper');
assert.equal(changes.importedAuthor, 'Ana Ruiz');

// Same custom title, unknown author: fill only the author.
book = {title:'My annotated edition', author:'Unknown author', filename:'lantern.epub'};
changes = plain(rescan(book, {title:'The Lantern Keeper', author:'Ana Ruiz'}));
assert.equal(changes.author, 'Ana Ruiz');
assert.equal(changes.title, undefined);
