'use strict';
/* Legal catalogs: fixture parsing, allowlist, plain-language errors.
   No live network. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const L = require('../../outputs/ThingsBook/vendor/legal-catalogs.js');
const { allowed, handle } = require('../thingsbook-desktop/catalog.cjs');

// Gutendex fixture: public-domain only, EPUB preferred, cover kept.
const gut = L.parseGutendex({ next: 'x', results: [
  { id: 1342, title: 'Pride and Prejudice', copyright: false, authors: [{ name: 'Austen, Jane' }], languages: ['en'],
    formats: { 'application/epub+zip': 'https://www.gutenberg.org/cache/epub/1342/pg1342.epub', 'image/jpeg': 'https://www.gutenberg.org/cache/epub/1342/pg1342.cover.medium.jpg' } },
  { id: 99999, title: 'Still In Copyright', copyright: true, authors: [], languages: ['en'],
    formats: { 'application/epub+zip': 'https://www.gutenberg.org/cache/epub/99999/pg99999.epub' } },
  { id: 7, title: 'Evil Host', copyright: false, authors: [], languages: [],
    formats: { 'application/epub+zip': 'https://evil.example/book.epub' } }
]});
assert.equal(gut.books.length, 1);
assert.equal(gut.books[0].format, 'EPUB');
assert.match(gut.books[0].coverUrl, /cover\.medium\.jpg$/);
assert.equal(gut.more, true);
assert.match(L.gutendexSearchUrl('pride prejudice', 2), /copyright=false.*page=2/);

// Standard Ebooks: download URL built from entry id, query filters.
assert.equal(L.standardEbooksDownloadUrl('https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice'),
  'https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice/downloads/jane-austen_pride-and-prejudice.epub?source=download');
assert.equal(L.standardEbooksDownloadUrl('https://evil.example/ebooks/a/b'), '');
const se = L.parseStandardEbooks([
  { id: 'https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice', title: 'Pride and Prejudice', author: 'Jane Austen' },
  { id: 'https://standardebooks.org/ebooks/david-hume/an-enquiry', title: 'An Enquiry', author: 'David Hume' }
], 'austen');
assert.equal(se.books.length, 1);
assert.equal(se.books[0].source, 'standard-ebooks');

// Open Library: only public scans get a download; borrowable is honest.
const ol = L.parseOpenLibrary({ numFound: 3, docs: [
  { title: 'Old Book', author_name: ['A'], cover_i: 123, ia: ['oldbook00auth'], ebook_access: 'public', language: ['eng'], first_publish_year: 1890 },
  { title: 'New Book', author_name: ['B'], ia: ['newbook'], ebook_access: 'borrowable', language: ['eng'] },
  { title: 'No Ebook', author_name: ['C'], ebook_access: 'no_ebook' }
]});
assert.equal(ol.books[0].downloadUrl, 'https://archive.org/download/oldbook00auth/oldbook00auth_djvu.txt');
assert.match(ol.books[0].coverUrl, /covers\.openlibrary\.org\/b\/id\/123-M\.jpg$/);
assert.equal(ol.books[1].downloadUrl, '');
assert.match(ol.books[1].note, /borrowable/);
assert.equal(ol.books[2].downloadUrl, '');
assert.equal(L.parseOpenLibrary({ numFound: 45, docs: ol.books }, 2).more, true);
assert.equal(L.parseOpenLibrary({ numFound: 45, docs: ol.books }, 3).more, false);
assert.equal(L.parseOpenLibrary({ numFound: 45, docs: [] }, 3).more, false);

// Plain-language errors: no raw host/provider text reaches the user.
for (const raw of ['download host not supported by this release', 'HTTP 502 from dln1.example', 'fetch failed']) {
  const msg = L.plainError(new Error(raw));
  assert(!/host|dln1|502|fetch/i.test(msg), msg);
}
assert.match(L.plainError(new Error('429')), /busy/);

// Allowlist: legal hosts in, everything else out.
for (const u of [
  'https://gutendex.com/books?copyright=false&search=pride&page=1',
  'https://www.gutenberg.org/cache/epub/1342/pg1342.epub',
  'https://www.gutenberg.org/cache/epub/1342/pg1342.cover.medium.jpg',
  'https://standardebooks.org/feeds/atom/new-releases',
  'https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice/downloads/jane-austen_pride-and-prejudice.epub?source=download',
  'https://openlibrary.org/search.json?q=pride&page=1&limit=20&fields=title,author_name,cover_i,ia,ebook_access,language,first_publish_year',
  'https://covers.openlibrary.org/b/id/123-M.jpg',
  'https://archive.org/download/oldbook00auth/oldbook00auth_djvu.txt'
]) assert(allowed(u), u);
for (const u of [
  'https://gutendex.com/books?search=pride', // copyright filter required
  'https://gutendex.com/books?copyright=true&search=pride',
  'https://standardebooks.org/feeds/opds', // Patrons-only feed not used
  'https://standardebooks.org/ebooks/a/b/downloads/a_b.epub', // needs source=download
  'https://archive.org/download/oldbook/other_djvu.txt', // id mismatch
  'https://archive.org/download/oldbook/oldbook.pdf',
  'https://openlibrary.org/search.json?q=x&fields=*',
  'http://gutendex.com/books?copyright=false',
  'https://gutendex.com.evil.example/books?copyright=false',
  'https://evil.example/book.epub'
]) assert(!allowed(u), u);

// Proxy: JSON content type, credentials omitted, blocked host never fetched.
(async () => {
  const req = u => new Request('https://app.local/catalog?url=' + encodeURIComponent(u));
  let calls = 0;
  let r = await handle(req('https://evil.example/book'), () => { calls++; });
  assert.equal(r.status, 403); assert.equal(calls, 0);
  r = await handle(req(L.gutendexSearchUrl('pride', 1)), async (u, o) => {
    assert.equal(o.credentials, 'omit'); assert(!o.headers.Cookie && !o.headers.Authorization);
    return new Response('{"results":[]}');
  });
  assert.match(r.headers.get('content-type'), /application\/json/);
  assert.equal(await r.text(), '{"results":[]}');

  // The old provider is gone from the shipped UI and wiring.
  const root = path.resolve(__dirname, '../..');
  for (const rel of ['outputs/ThingsBook/vendor/providers.js', 'work/thingsbook-desktop/main.cjs',
                     'work/thingsbook-desktop/preload.cjs',
                     'outputs/ThingsBook/android/java/com/thingsbook/library/MainActivity.java']) {
    assert(!/z-?library/i.test(fs.readFileSync(path.join(root, rel), 'utf8')), rel);
  }
  for (const rel of ['work/thingsbook-desktop/zlibrary.cjs',
                     'outputs/ThingsBook/android/java/com/thingsbook/library/ZLibraryProvider.java',
                     'outputs/ThingsBook/android/java/com/thingsbook/library/ProviderSecrets.java']) {
    assert(!fs.existsSync(path.join(root, rel)), rel + ' should be deleted');
  }
  console.log('PASS: legal catalog parsing, allowlist, plain errors, provider removed.');
})().catch(e => { console.error(e); process.exit(1); });
