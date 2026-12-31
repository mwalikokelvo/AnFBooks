'use strict';
// Reading wiki folder export: synthetic books only, never the user's.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

const sandbox = {window: {}, TextEncoder, console};
vm.runInNewContext(read('outputs/ThingsBook/vendor/book-wiki.js'), sandbox);
const wiki = sandbox.window.ThingsBookWiki;
assert.ok(wiki, 'ThingsBookWiki exported');

// Wired into the shipped app, not only its test.
assert.doesNotMatch(read('outputs/ThingsBook/index.html'), /<script src="vendor\/book-wiki\.js"/, 'book-wiki must load on first use, not eagerly (eager-JS budget)');
assert.match(read('outputs/ThingsBook/app.js'), /sc\.src='vendor\/book-wiki\.js'/, 'app.js lazy-loads book-wiki on first use');
assert.match(read('outputs/ThingsBook/index.html'), /id="book-wiki"/);
assert.match(read('outputs/ThingsBook/app.js'), /ThingsBookWiki\.build\(books/);
assert.match(read('outputs/ThingsBook/app.js'), /\$\('book-wiki'\)\.onclick = exportBookWiki/);

const books = [
  {title: 'The Lamp Keeper', author: 'A. Example', year: 2001, tags: ['fiction'],
   rating: 4, status: 'finished', notes: 'Slow start, strong ending.',
   highlights: [{text: 'The keeper lit the old lamp.', note: 'Theme: duty.', location: 'ch. 1'},
                {text: '', note: ''}]},
  {title: 'The Lamp Keeper', author: 'B. Other', notes: '', highlights: []},
];
const built = wiki.build(books, '2026-12-28');
assert.equal(built.books, 2);
assert.equal(built.highlights, 1);
const paths = built.files.map((f) => f.path);
for (const req of ['AGENTS.md', 'index.md', 'log.md', 'examples/good.md',
                   'examples/bad.md', 'checks/checklist.md', 'raw/README.md',
                   'books/the-lamp-keeper.md', 'books/the-lamp-keeper-2.md']) {
  assert.ok(paths.includes(req), req);
}
const agents = built.files.find((f) => f.path === 'AGENTS.md').text;
for (const sec of ['Outcome', 'Rules', 'Why', 'Judgment', 'Steps', 'Checks', 'Stop']) {
  assert.match(agents, new RegExp(`^## ${sec}$`, 'm'), sec);
}
const page = built.files.find((f) => f.path === 'books/the-lamp-keeper.md').text;
assert.match(page, /> The keeper lit the old lamp\./);
assert.match(page, /My note: Theme: duty\./);
assert.match(page, /Slow start, strong ending\./);
const bundle = built.files.map((f) => f.text).join('\n');
assert.ok(!new RegExp([107,101,108,118,105,110].map(c=>String.fromCharCode(c)).join('')+'|'+[109,119,97,108,105,107,111].map(c=>String.fromCharCode(c)).join('')+'|saint meinrad','i').test(bundle), 'no personal data in template');

// Empty library still exports an honest empty wiki.
const empty = wiki.build([], '2026-12-28');
assert.equal(empty.books, 0);
assert.match(empty.files.find((f) => f.path === 'index.md').text, /0 book\(s\)/);

// Zip is a real store-only archive, deterministic, crc correct.
assert.equal(wiki.crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
const a = wiki.zip('reading-wiki', built.files);
const b = wiki.zip('reading-wiki', built.files);
assert.deepEqual(a, b);
assert.equal(new DataView(a.buffer).getUint32(0, true), 0x04034b50);
assert.ok(new TextDecoder().decode(a).includes('reading-wiki/books/the-lamp-keeper.md'));
console.log('book-wiki: ok');
