'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const R = require('../../outputs/ThingsBook/vendor/reading-sources.js');

// Catalogue: all four sources, honest cost/terms, no bundled content.
assert.deepEqual(R.SOURCES.map(s => s.id), ['aeon', 'substack', 'gutenberg', 'instapaper']);
for (const source of R.SOURCES) {
  assert.ok(source.what && source.cost && source.feed && source.terms, source.id);
}
assert.match(R.SOURCES[1].terms, /never bypassed/);

// Feed derivation: https only, no credentials, trackers stripped.
assert.equal(R.deriveFeedUrl('https://example.substack.com'), 'https://example.substack.com/feed');
assert.equal(R.deriveFeedUrl('https://aeon.co/essays/x'), 'https://aeon.co/feed.rss');
assert.equal(R.deriveFeedUrl('https://blog.example/feed?utm_source=x'), 'https://blog.example/feed');
assert.equal(R.deriveFeedUrl('http://blog.example/feed'), '');
assert.equal(R.deriveFeedUrl('https://user:pass@blog.example/feed'), '');
assert.equal(R.deriveFeedUrl('javascript:alert(1)'), '');

// RSS: free post whole excerpt, paid post preview-only, dedupe, https only.
const rss = `<?xml version="1.0"?><rss><channel>
<item><title>Free &amp; open</title><link>https://pub.example/p/free?utm_medium=x</link>
<dc:creator>Writer One</dc:creator><pubDate>Wed, 16 Dec 2026</pubDate>
<description><![CDATA[<p>A standfirst worth reading.</p>]]></description></item>
<item><title>Paid post</title><link>https://pub.example/p/paid</link>
<description>Preview text. Subscribe to continue reading.</description></item>
<item><title>Dupe</title><link>https://pub.example/p/free</link><description>x</description></item>
<item><title>Insecure</title><link>http://pub.example/p/http</link><description>x</description></item>
</channel></rss>`;
const parsed = R.parseFeed(rss, 'https://pub.example/feed');
assert.equal(parsed.ok, true);
assert.equal(parsed.items.length, 2);
assert.equal(parsed.items[0].title, 'Free & open');
assert.equal(parsed.items[0].url, 'https://pub.example/p/free');
assert.equal(parsed.items[0].previewOnly, false);
assert.equal(parsed.items[1].previewOnly, true);

// Atom entries with href links.
const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Essay</title>
<link href="https://aeon.co/essays/one"/><author><name>Thinker</name></author>
<summary>Deep and slow.</summary><published>2026-12-16</published></entry></feed>`;
const atomParsed = R.parseFeed(atom, 'https://aeon.co/feed.rss');
assert.equal(atomParsed.ok, true);
assert.equal(atomParsed.items[0].author, 'Thinker');

// Guards: entities/doctype and oversized feeds refused, empty feed honest.
assert.equal(R.parseFeed('<!DOCTYPE x [<!ENTITY e "x">]><rss></rss>', '').ok, false);
assert.equal(R.parseFeed('<rss><channel></channel></rss>', '').reason, 'no-items');

// OPML round-trip, dedupe, https only.
const opml = R.exportOPML([
  { title: 'Aeon & co', url: 'https://aeon.co/feed.rss' },
  { title: 'Pub', url: 'https://pub.example' },
  { title: 'Bad', url: 'http://bad.example/feed' },
]);
const feeds = R.parseOPML(opml);
assert.deepEqual(feeds.map(f => f.url), ['https://aeon.co/feed.rss', 'https://pub.example/feed']);
assert.equal(feeds[0].title, 'Aeon & co');
assert.equal(R.parseOPML(opml + opml).length, 2);

// Instapaper CSV: quoted commas, folder kept, dedupe, https only.
const csv = 'URL,Title,Selection,Folder,Timestamp\n' +
  'https://example.com/a,"Hello, world",,Reading,1700000000\n' +
  'https://example.com/a,Again,,Reading,1700000001\n' +
  'http://example.com/b,Insecure,,Reading,1700000002\n';
const saved = R.parseInstapaperCSV(csv);
assert.equal(saved.length, 1);
assert.equal(saved[0].title, 'Hello, world');
assert.equal(saved[0].folder, 'Reading');

// Queue: dedupe by cleaned URL, archive flag, full-text search.
let queue = [];
let result = R.addToQueue(queue, { title: 'On attention', url: 'https://example.com/a?utm_source=x', excerpt: 'Focus and prayer', tags: ['mind'] });
assert.equal(result.added, true); queue = result.queue;
result = R.addToQueue(queue, { title: 'Again', url: 'https://example.com/a' });
assert.equal(result.added, false);
result = R.addToQueue(queue, { title: 'Bad', url: 'javascript:alert(1)' });
assert.equal(result.added, false);
assert.equal(R.searchQueue(queue, 'attention prayer').length, 1);
assert.equal(R.searchQueue(queue, 'mind').length, 1);
assert.equal(R.searchQueue(queue, 'absent').length, 0);

// Review fixes: private hosts/ports refused, bad entities don't crash,
// Atom alternate link wins over self, feed proxy guard mirrors.
assert.equal(R.deriveFeedUrl('https://127.0.0.1/feed'), '');
assert.equal(R.deriveFeedUrl('https://192.168.1.1/feed'), '');
assert.equal(R.deriveFeedUrl('https://[::1]/feed'), '');
assert.equal(R.deriveFeedUrl('https://localhost/feed'), '');
assert.equal(R.deriveFeedUrl('https://pub.example:8443/feed'), '');
const weird = R.parseFeed('<rss><channel><item><title>Hi &#x110000; there</title>' +
  '<link>https://pub.example/p/x</link><description>Body text here.</description></item></channel></rss>', '');
assert.equal(weird.ok, true);
const atomSelf = R.parseFeed('<feed><entry><title>E</title>' +
  '<link rel="self" href="https://pub.example/feed"/>' +
  '<link rel="alternate" href="https://pub.example/p/essay"/>' +
  '<summary>S</summary></entry></feed>', '');
assert.equal(atomSelf.items[0].url, 'https://pub.example/p/essay');
const catalog = require('../thingsbook-desktop/catalog.cjs');
assert.equal(catalog.allowedFeed('https://pub.example/feed'), true);
assert.equal(catalog.allowedFeed('https://aeon.co/feed.rss'), true);
assert.equal(catalog.allowedFeed('https://127.0.0.1/feed'), false);
assert.equal(catalog.allowedFeed('https://evil.example/book'), false);
assert.equal(catalog.allowedFeed('https://pub.example:8443/feed'), false);
assert.equal(catalog.allowedFeed('https://127.1/feed'), false);
assert.equal(catalog.allowedFeed('https://0x7f.1/feed'), false);
assert.equal(R.deriveFeedUrl('https://127.1/feed'), '');
assert.equal(catalog.privateAddress('fd00::1'), true);
assert.equal(catalog.privateAddress('fe80::1'), true);
assert.equal(catalog.privateAddress('::ffff:172.16.0.1'), true);
assert.equal(catalog.privateAddress('::ffff:ac10:1'), true);
assert.equal(catalog.privateAddress('::ffff:100.64.0.1'), true);
assert.equal(catalog.privateAddress('2606:4700:4700::1111'), false);
assert.equal(catalog.allowedFeed('https://feed.cafe/feed'), true);
// DNS resolve-and-reject: public name resolving private is blocked pre-fetch.
(async () => {
  const req = u => new Request('https://app.local/catalog?url=' + encodeURIComponent(u));
  let calls = 0;
  const fetcher = async () => { calls++; return new Response('<rss/>'); };
  let r = await catalog.handle(req('https://rebind.example/feed'), fetcher,
    async () => [{ address: '192.168.1.5', family: 4 }]);
  assert.equal(r.status, 502); assert.equal(calls, 0);
  r = await catalog.handle(req('https://pub.example/feed'), fetcher,
    async () => [{ address: '93.184.216.34', family: 4 }]);
  assert.equal(r.status, 200); assert.equal(calls, 1);
})().catch(error => { console.error(error); process.exit(1); });

// Wiring: shipped in index, cleared on lock, sealed before storing.
const root = path.join(__dirname, '..', '..', 'outputs', 'ThingsBook');
assert.match(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), /vendor\/reading-sources\.js/);
assert.match(fs.readFileSync(path.join(root, 'app.js'), 'utf8'), /ThingsReadingSources\?\.clear\(\)/);
const source = fs.readFileSync(path.join(root, 'vendor', 'reading-sources.js'), 'utf8');
assert.match(source, /sealJSON\(state\)/);
assert.match(source, /credentials: 'omit'/);
assert.match(source, /\/catalog\?url=/);
assert.doesNotMatch(source, /localStorage/);
console.log('reading-sources ok');
