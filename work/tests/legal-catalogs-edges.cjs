'use strict';
/* Edge tests for the legal free catalogs (#119), beyond legal-catalogs.cjs:
   the proxy's redirect, upstream-error, size and request-shape rules; parser
   edges (TXT fallback, id-bound files, junk records, limits); every URL the
   search builders produce passes the proxy allowlist; and the user keeps the
   app's own guidance ("Finish the current save first.") instead of a generic
   catalog error. No live network: every fetch is a local fake.
   (Grok, Test Writer, Dec 13 2026) */
const assert = require('node:assert/strict');
const L = require('../../outputs/ThingsBook/vendor/legal-catalogs.js');
const { allowed, handle } = require('../thingsbook-desktop/catalog.cjs');

const BOOK = 'https://www.gutenberg.org/cache/epub/84/pg84.epub';
const proxied = (u, init) => new Request('https://app.local/catalog?url=' + encodeURIComponent(u), init);
const bytesOf = n => new Uint8Array(n).fill(0x41);

(async () => {
  // --- Proxy request shape ---------------------------------------------------
  let fetched = [];
  const never = u => { fetched.push(u); throw Error('must not fetch'); };
  assert.equal((await handle(proxied(BOOK, { method: 'POST', body: 'x' }), never)).status, 403, 'only GET');
  assert.equal((await handle(new Request('https://app.local/catalog?url=' + encodeURIComponent(BOOK) + '&extra=1'), never)).status, 403, 'one parameter only');
  assert.equal((await handle(new Request('https://app.local/catalog'), never)).status, 403, 'url parameter required');
  assert.equal((await handle(new Request('https://app.local/catalog?u=' + encodeURIComponent(BOOK)), never)).status, 403, 'wrong parameter name');
  assert.deepEqual(fetched, [], 'a refused request never reaches the network');

  // --- Redirects: followed only while every hop stays on the allowlist -------
  const hops = [];
  let r = await handle(proxied('https://www.gutenberg.org/ebooks/84.epub.images'), async u => {
    hops.push(u);
    if (hops.length === 1) return new Response(null, { status: 302, headers: { location: BOOK } });
    return new Response(new Uint8Array([0x50, 0x4b, 3, 4]));
  });
  assert.equal(r.status, 200);
  assert.deepEqual(hops, ['https://www.gutenberg.org/ebooks/84.epub.images', BOOK]);
  assert.equal(r.headers.get('content-type'), 'application/octet-stream');
  assert.deepEqual([...new Uint8Array(await r.arrayBuffer())], [0x50, 0x4b, 3, 4]);

  for (const target of ['https://evil.example/pg84.epub', 'http://www.gutenberg.org/cache/epub/84/pg84.epub', '//mirror.example/pg84.epub']) {
    const seen = [];
    r = await handle(proxied(BOOK), async u => { seen.push(u); return new Response(null, { status: 301, headers: { location: target } }); });
    assert.equal(r.status, 502, 'redirect off the allowlist is refused: ' + target);
    assert.deepEqual(seen, [BOOK], 'the off-list target is never fetched: ' + target);
    assert.doesNotMatch(await r.text(), /evil|mirror|http:/, 'no host text reaches the user');
  }

  let loops = 0;
  r = await handle(proxied(BOOK), async () => { loops++; return new Response(null, { status: 307, headers: { location: BOOK } }); });
  assert.equal(r.status, 502, 'a redirect loop ends');
  assert.equal(loops, 5, 'at most five hops');

  // --- Upstream errors never pass through as content ---------------------------
  for (const status of [404, 429, 500, 503]) {
    r = await handle(proxied(BOOK), async () => new Response('<html>upstream says ' + status + ' at dln.example</html>', { status }));
    assert.equal(r.status, 502, 'upstream ' + status);
    const text = await r.text();
    assert.doesNotMatch(text, /upstream|dln\.example|<html>/, 'upstream body is not shown');
    assert.match(text, /unavailable/);
  }
  r = await handle(proxied(BOOK), async () => { throw Error('ECONNRESET'); });
  assert.equal(r.status, 502, 'a dropped connection is a plain failure');
  assert.match(await r.text(), /library was not changed/);

  // --- Size limits: 32 MB for books, 2 MB for searches, declared or streamed ---
  r = await handle(proxied(BOOK), async () => new Response(bytesOf(16), { headers: { 'content-length': String(32 * 1024 * 1024 + 1) } }));
  assert.equal(r.status, 502, 'a declared 32 MB + 1 byte book is refused');
  const search = L.gutendexSearchUrl('frankenstein', 1);
  r = await handle(proxied(search), async () => new Response(bytesOf(2 * 1024 * 1024 + 1)));
  assert.equal(r.status, 502, 'an over-2 MB search reply is refused even without content-length');
  r = await handle(proxied(search), async () => new Response(bytesOf(2 * 1024 * 1024)));
  assert.equal(r.status, 200, 'exactly 2 MB is still fine');
  assert.match(r.headers.get('content-type'), /application\/json/);
  r = await handle(proxied(L.SE_FEED), async () => new Response('<feed/>'));
  assert.equal(r.headers.get('content-type'), 'application/atom+xml');
  r = await handle(proxied('https://covers.openlibrary.org/b/id/8-M.jpg'), async () => new Response(bytesOf(10)));
  assert.equal(r.headers.get('content-type'), 'image/jpeg');
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');

  // --- Every URL the search builders make passes the allowlist ---------------
  const queries = ['pride', 'Мастер и Маргарита', '推理小説', 'Les Misérables & co. #1?', 'x'.repeat(500), '  spaced\n\tout  '];
  for (const q of queries) {
    for (const page of [1, 2, 1000, 0, -3, 1.5, 1001, undefined]) {
      const g = L.gutendexSearchUrl(q, page), o = L.openLibrarySearchUrl(q, page);
      assert(allowed(g), 'gutendex url refused by the proxy: ' + g.slice(0, 120));
      assert(allowed(o), 'open library url refused by the proxy: ' + o.slice(0, 120));
      if (!(Number.isInteger(page) && page >= 1 && page <= 1000)) {
        assert.match(g, /&page=1$/, 'out-of-range page falls back to 1: ' + page);
      }
    }
  }
  assert.equal(new URL(L.gutendexSearchUrl('x'.repeat(500))).searchParams.get('search').length, 160, 'query capped at 160');
  assert.equal(new URL(L.gutendexSearchUrl('  spaced\n\tout  ')).searchParams.get('search'), 'spaced out');
  for (const blank of ['', '   ', null, undefined]) {
    assert.throws(() => L.gutendexSearchUrl(blank), /Enter a title or author/);
    assert.throws(() => L.openLibrarySearchUrl(blank), /Enter a title or author/);
  }

  // --- Gutendex parser edges --------------------------------------------------
  const g = L.parseGutendex({ next: null, results: [
    { id: 84, title: 'Frankenstein', copyright: false, authors: [], languages: ['en', 'xx'],
      formats: { 'text/plain; charset=us-ascii': 'https://www.gutenberg.org/ebooks/84.txt.utf-8' } },
    { id: 85, title: 'Wrong id', copyright: false, authors: [{ name: 'A' }], languages: ['en'],
      formats: { 'application/epub+zip': 'https://www.gutenberg.org/cache/epub/1/pg1.epub' } },
    { id: 86, title: 'Unknown copyright', copyright: null, authors: [], languages: [],
      formats: { 'application/epub+zip': 'https://www.gutenberg.org/cache/epub/86/pg86.epub' } },
    { id: '87', title: 'String id', copyright: false, authors: [], languages: [],
      formats: { 'application/epub+zip': 'https://www.gutenberg.org/cache/epub/87/pg87.epub' } },
    { id: 88, title: 'Prefix id trap', copyright: false, authors: [], languages: [],
      formats: { 'application/epub+zip': 'https://www.gutenberg.org/cache/epub/888/pg888.epub' } },
    { id: 89, title: '', copyright: false, authors: [{ name: '' }, null], languages: [],
      formats: { 'application/epub+zip': 'https://www.gutenberg.org/cache/epub/89/pg89.epub', 'image/jpeg': 'https://evil.example/c.jpg' } },
    null,
  ] });
  assert.deepEqual(g.books.map(b => b.id), ['84', '89'], 'only public-domain, id-bound files survive');
  assert.equal(g.books[0].format, 'TXT', 'plain text is the fallback when there is no EPUB');
  assert.equal(g.books[0].author, 'Unknown author');
  assert.equal(g.books[0].language, 'English, xx', 'an unknown language code is shown as-is, not dropped');
  assert.equal(g.books[1].title, 'Untitled');
  assert.equal(g.books[1].coverUrl, '', 'a cover from another host is dropped');
  assert.equal(g.more, false);
  for (const b of g.books) assert(allowed(b.downloadUrl), 'parsed download must pass the proxy: ' + b.downloadUrl);
  const many = { results: Array.from({ length: 40 }, (_, i) => ({ id: i + 1, title: 'T' + i, copyright: false, authors: [], languages: [],
    formats: { 'application/epub+zip': `https://www.gutenberg.org/cache/epub/${i + 1}/pg${i + 1}.epub` } })) };
  assert.equal(L.parseGutendex(many).books.length, 32, 'at most 32 results');
  for (const junk of [null, undefined, {}, { results: 'nope' }, [], 'text']) assert.deepEqual(L.parseGutendex(junk), { books: [], more: false });

  // --- Standard Ebooks edges --------------------------------------------------
  const tr = 'https://standardebooks.org/ebooks/leo-tolstoy/war-and-peace/louise-maude_aylmer-maude';
  assert.equal(L.standardEbooksDownloadUrl('https://standardebooks.org/ebooks/leo-tolstoy/war-and-peace/louise-maude'),
    'https://standardebooks.org/ebooks/leo-tolstoy/war-and-peace/louise-maude/downloads/leo-tolstoy_war-and-peace_louise-maude.epub?source=download',
    'translated editions keep the translator segment');
  assert.equal(L.standardEbooksDownloadUrl(tr), '', 'an underscore is not a valid id segment');
  for (const bad of ['https://standardebooks.org/ebooks/Jane-Austen/emma', 'https://standardebooks.org/ebooks/jane-austen/emma?x=1',
    'https://standardebooks.org/ebooks/jane-austen', 'http://standardebooks.org/ebooks/jane-austen/emma', 'https://standardebooks.org/ebooks/a/b/c/d', null]) {
    assert.equal(L.standardEbooksDownloadUrl(bad), '', String(bad));
  }
  const feed = Array.from({ length: 60 }, (_, i) => ({ id: `https://standardebooks.org/ebooks/author-${i}/book-${i}`, title: 'Book ' + i, author: 'Author ' + i }));
  assert.equal(L.parseStandardEbooks(feed, '').books.length, 50, 'blank search browses, at most 50');
  assert.deepEqual(L.parseStandardEbooks(feed, 'AUTHOR 7').books.map(b => b.title), ['Book 7'], 'search is case-insensitive, author too');
  for (const b of L.parseStandardEbooks(feed, '').books) assert(allowed(b.downloadUrl), b.downloadUrl);
  assert.deepEqual(L.parseStandardEbooks(null, 'x'), { books: [], more: false });

  // --- Open Library edges -----------------------------------------------------
  const ol = L.parseOpenLibrary({ docs: [
    { title: 'Traversal', ebook_access: 'public', ia: ['../etc/passwd', 'good_id-1.2'] },
    { title: 'Public, no scan', ebook_access: 'public' },
    { title: 'Bad ids only', ebook_access: 'public', ia: ['a/b', ''] },
    { title: 'Zero cover', cover_i: 0, first_publish_year: '1890', ebook_access: 'printdisabled' },
    { author_name: ['No title'] },
  ] }, 1);
  assert.equal(ol.books.length, 4, 'a record with no title is skipped');
  assert.equal(ol.books[0].downloadUrl, 'https://archive.org/download/good_id-1.2/good_id-1.2_djvu.txt', 'the first safe scan id is used');
  assert(allowed(ol.books[0].downloadUrl));
  assert.equal(ol.books[1].downloadUrl, '', 'public with no scan id is not downloadable');
  assert.equal(ol.books[2].downloadUrl, '', 'no safe scan id, no download');
  assert.equal(ol.books[3].coverUrl, '');
  assert.equal(ol.books[3].year, '', 'a non-integer year is not shown');
  assert.match(ol.books[3].note, /no free download/, 'print-disabled is not offered as a download');
  assert.equal(ol.more, false, 'no numFound means no "More results"');
  assert.equal(L.parseOpenLibrary({ numFound: '45', docs: [{ title: 'a' }] }, 1).more, true, 'numFound as text still pages');

  // --- Plain errors: the app's own guidance survives --------------------------
  for (const own of ['Finish the current save first.', 'Another save started; please try the download again.', 'Enter a title or author.']) {
    assert.equal(L.plainError(new Error(own)), own, 'own guidance must reach the user: ' + own);
  }
  assert.match(L.plainError(new Error('catalog unavailable 429')), /busy/, 'a proxied 429 is "busy", not "unreachable"');
  assert.match(L.plainError(new Error('catalog unavailable 502')), /Could not reach this catalog/);
  assert.match(L.plainError(new Error('download exceeds 32 MB')), /too large/);
  const abort = new Error('This operation was aborted'); abort.name = 'AbortError';
  assert.match(L.plainError(abort), /cancelled/);
  for (const v of [null, undefined, '', {}]) assert.match(L.plainError(v), /Something went wrong/, 'unknown errors stay generic');

  console.log('PASS: legal catalog edges — proxy shape, redirects, upstream errors, size caps, builder/allowlist agreement, parser edges, own guidance kept.');
})().catch(e => { console.error(e); process.exit(1); });
