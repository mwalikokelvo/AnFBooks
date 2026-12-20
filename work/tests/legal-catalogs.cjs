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
  { key: '/works/OL1W', title: 'Old Book', author_name: ['A'], cover_i: 123, ia: ['oldbook00auth'], ebook_access: 'public', language: ['eng'], first_publish_year: 1890, subject: ['Fiction'] },
  { key: '/works/OL2W', title: 'New Book', author_name: ['B'], ia: ['newbook'], ebook_access: 'borrowable', language: ['eng'], subject: ['Science fiction', 'Science fiction'],
    availability: { status: 'borrow_available' } },
  { key: '/works/OL3W', title: 'No Ebook', author_name: ['C'], ebook_access: 'no_ebook' }
]});
assert.equal(ol.books[0].downloadUrl, 'https://archive.org/download/oldbook00auth/oldbook00auth_djvu.txt');
assert.match(ol.books[0].coverUrl, /covers\.openlibrary\.org\/b\/id\/123-M\.jpg$/);
assert.equal(ol.books[1].downloadUrl, '', 'borrowable never gets a download URL');
assert.equal(ol.books[1].borrowUrl, 'https://openlibrary.org/works/OL2W');
assert.match(ol.books[1].note, /borrow available/);
assert.deepEqual(ol.books[1].subjects, ['Science fiction']);
assert.equal(ol.books[0].borrowUrl, '', 'public scan downloads instead of borrowing');
assert.equal(ol.books[2].downloadUrl, '');
assert.equal(ol.books[2].borrowUrl, '', 'no-ebook title gets no Borrow button');
assert.equal(L.parseOpenLibrary({ numFound: 45, docs: ol.books }, 2).more, true);
assert.equal(L.parseOpenLibrary({ numFound: 45, docs: ol.books }, 3).more, false);
assert.equal(L.parseOpenLibrary({ numFound: 45, docs: [] }, 3).more, false);

// Trending shelf fixture: works shape, authors objects, waitlist label,
// borrow deep-link only, junk work keys yield no link.
const trend = L.parseOpenLibraryTrending({ works: [
  { key: '/works/OL10W', title: 'Hot Book', authors: [{ name: 'D' }], cover_id: 9, ebook_access: 'borrowable',
    subject: ['Fantasy'], availability: { status: 'borrow_unavailable', num_waitlist: '3', available_to_waitlist: true } },
  { key: 'https://evil.example/works/OL11W', title: 'Junk Key', ebook_access: 'borrowable' },
  { key: '/works/OL12W', title: 'Free Scan', ia: 'freescan', ebook_access: 'public' }
]});
assert.equal(trend.books.length, 3);
assert.equal(trend.books[0].author, 'D');
assert.match(trend.books[0].coverUrl, /\/b\/id\/9-M\.jpg$/);
assert.match(trend.books[0].note, /checked out.*3 people on the waitlist/);
assert.equal(trend.books[0].borrowUrl, 'https://openlibrary.org/works/OL10W');
assert.equal(trend.books[0].downloadUrl, '');
assert.equal(trend.books[1].borrowUrl, '', 'junk key never becomes a link');
assert.equal(trend.books[2].downloadUrl, 'https://archive.org/download/freescan/freescan_djvu.txt');
assert.equal(L.openLibraryTrendingUrl('weekly'), 'https://openlibrary.org/trending/weekly.json?limit=20');
assert.equal(L.openLibraryTrendingUrl('forever'), 'https://openlibrary.org/trending/daily.json?limit=20');
assert.equal(L.openLibraryWorkUrl('OL123W'), 'https://openlibrary.org/works/OL123W');
assert.equal(L.openLibraryWorkUrl('/works/OL123M'), '');
assert.match(L.openLibrarySearchUrl('pride', 1), /fields=key,title,author_name,cover_i,ia,ebook_access,language,first_publish_year,subject,availability/);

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
  'https://openlibrary.org/search.json?q=pride&page=1&limit=20&fields=key,title,author_name,cover_i,ia,ebook_access,language,first_publish_year,subject,availability',
  'https://openlibrary.org/trending/daily.json?limit=20',
  'https://openlibrary.org/trending/weekly.json?limit=20',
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
  'https://openlibrary.org/trending/forever.json?limit=20',
  'https://openlibrary.org/trending/daily.json?limit=100',
  'https://openlibrary.org/subjects/science_fiction.json?limit=20', // chips re-run search; subject endpoint not allowlisted
  'https://openlibrary.org/trending/monthly.json?limit=20',
  'https://openlibrary.org/works/OL1W', // work pages are browser deep-links, never proxied
  'https://openlibrary.org/account/login',
  'http://gutendex.com/books?copyright=false',
  'https://gutendex.com.evil.example/books?copyright=false',
  'https://evil.example/book.epub'
]) assert(!allowed(u), u);

// OpenStax: live openly licensed textbooks only, own asset host only.
const osFixture = { books: [
  { id: 873, slug: 'books/additive-manufacturing-essentials', book_state: 'live', title: 'Additive Manufacturing Essentials',
    subjects: ['Science', 'Business'], pdf_url: 'https://assets.openstax.org/oscms-prodcms/media/documents/Additive_Manufacturing_Essentials_-_WEB.pdf' },
  { id: 2, slug: 'books/old', book_state: 'retired', title: 'Retired Book', subjects: [],
    pdf_url: 'https://assets.openstax.org/oscms-prodcms/media/documents/Old.pdf' },
  { id: 3, slug: 'books/evil', book_state: 'live', title: 'Evil Host', subjects: [],
    pdf_url: 'https://evil.example/oscms-prodcms/media/documents/Evil.pdf' },
  { id: 4, slug: 'books/escape', book_state: 'live', title: 'Path Escape', subjects: [],
    pdf_url: 'https://assets.openstax.org/oscms-prodcms/media/documents/../secret.pdf' }
]};
const os = L.parseOpenStax(osFixture, '');
assert.equal(os.books.length, 1, 'retired, foreign-host and path-escape titles dropped');
assert.equal(os.books[0].format, 'PDF');
assert.equal(os.books[0].id, 'additive-manufacturing-essentials');
assert.match(os.books[0].note, /openly licensed textbook/);
assert.equal(L.parseOpenStax(osFixture, 'science').books.length, 1, 'subject search');
assert.equal(L.parseOpenStax(osFixture, 'zzzz').books.length, 0);
assert(allowed(L.OPENSTAX_BOOKS));
assert(allowed('https://openstax.org/apps/cms/api/v2/pages/30/'), 'official redirect target');
assert(allowed(os.books[0].downloadUrl));
for (const u of ['https://openstax.org/apps/cms/api/books/?format=html',
  'https://openstax.org/apps/cms/api/v2/pages/31/',
  'https://openstax.org/account/',
  'https://assets.openstax.org/oscms-prodcms/media/documents/Book.pdf?token=x',
  'https://assets.openstax.org/oscms-prodcms/media/images/cover.pdf',
  'https://assets.openstax.org.evil.example/oscms-prodcms/media/documents/Book.pdf'])
  assert(!allowed(u), u);
// Android allowlist stays in step with the desktop one.
{
  const java = fs.readFileSync(path.resolve(__dirname, '../../outputs/ThingsBook/android/java/com/thingsbook/library/BookCatalog.java'), 'utf8');
  assert(java.includes('openstax.org') && java.includes('assets.openstax.org') && java.includes('/apps/cms/api/v2/pages/30/'));
}

// Proxy: JSON content type, credentials omitted, blocked host never fetched.
(async () => {
  const req = u => new Request('https://app.local/catalog?url=' + encodeURIComponent(u));
  let calls = 0;
  let r = await handle(req('https://evil.example/book'), () => { calls++; });
  assert.equal(r.status, 403); assert.equal(calls, 0);
  r = await handle(req(L.gutendexSearchUrl('pride', 1)), async (u, o) => {
    assert.equal(o.credentials, 'omit'); assert(!o.headers.Cookie && !o.headers.Authorization);
    assert.match(o.headers['User-Agent'], /ThingsBook\/[\d.]+ \(user-initiated free catalog reader; contact alwaysnforeverapps@gmail\.com\)/, 'identified UA with apps contact');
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
