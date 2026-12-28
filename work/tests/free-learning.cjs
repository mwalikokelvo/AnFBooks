'use strict';
/* Borrow, find & study: LibriVox borrow shelf (in-app chapter download
   with pause/resume), manual library-card routes, mood/pace/length
   finder, extractive chapter summary, Anki/Quizlet flashcard import.
   Fixtures mirror the live LibriVox API/RSS and Open Library search
   shapes verified Dec 28, 2026; no network here. */
const assert = require('node:assert');
const crypto = require('node:crypto');
const F = require('../../outputs/ThingsBook/vendor/free-learning.js');
const catalog = require('../thingsbook-desktop/catalog.cjs');

(async () => {
  /* LibriVox search URL + proxy allowlist agree exactly. */
  const url = F.librivoxSearchUrl('Pride and Prejudice');
  assert.ok(catalog.allowed(url), 'desktop proxy allows borrow-shelf search: ' + url);
  assert.ok(catalog.allowed(F.librivoxRssUrl(253)), 'proxy allows chapter RSS');
  assert.ok(!catalog.allowed('https://librivox.org/rss/253?x=1'), 'RSS query refused');
  assert.ok(!catalog.allowed('https://librivox.org/api/feed/audiobooks/?title=x&format=json&limit=20&fields={id}'),
    'unlisted field set refused');
  assert.ok(catalog.allowed(F.openLibraryFinderUrl({ mood: 'cozy' })), 'proxy allows finder search');

  const books = F.parseLibrivox({ books: [
    { id: '253', title: 'Pride and Prejudice', language: 'English', totaltime: '13:06:44',
      num_sections: '37', url_rss: 'https://librivox.org/rss/253',
      authors: [{ first_name: 'Jane', last_name: 'Austen' }] },
    { id: '999', title: 'Evil twin', url_rss: 'https://evil.example/rss/999', authors: [] },
    { id: '253', title: 'Duplicate', url_rss: 'https://librivox.org/rss/253', authors: [] }
  ] });
  assert.equal(books.length, 1, 'foreign RSS and duplicates dropped');
  assert.equal(books[0].author, 'Jane Austen');
  assert.equal(books[0].sections, 37);

  const chapters = F.parseRssChapters(`<rss><channel>
    <item><title>Chapter 1 &amp; 2</title><enclosure url="https://www.archive.org/download/pride_librivox/ch01_64kb.mp3" length="0" type="audio/mpeg"/></item>
    <item><title>Hostile</title><enclosure url="https://evil.example/ch.mp3" type="audio/mpeg"/></item>
    <item><title>Not audio</title><enclosure url="https://archive.org/download/x/book.epub" type="application/epub+zip"/></item>
  </channel></rss>`);
  assert.deepEqual(chapters, [{ title: 'Chapter 1 & 2', url: 'https://www.archive.org/download/pride_librivox/ch01_64kb.mp3' }]);
  assert.throws(() => F.parseRssChapters('<!DOCTYPE x [<!ENTITY e "x">]>'), /unavailable/);

  /* In-app download: progress, pause mid-way, resume from the byte. */
  const payload = crypto.randomBytes(2.5 * 1024 * 1024);
  const ranges = [];
  const fetchImpl = async (route, opts) => {
    assert.ok(route.startsWith('/link-media?url='), 'same-origin route, never a site reroute');
    const m = opts.headers.Range.match(/bytes=(\d+)-(\d+)/);
    ranges.push([Number(m[1]), Number(m[2])]);
    const slice = payload.subarray(Number(m[1]), Number(m[2]) + 1);
    return { status: 206, headers: { get: h => h === 'content-range' ? `bytes ${m[1]}-${m[1] + slice.length - 1}/${payload.length}` : null },
      arrayBuffer: async () => slice.buffer.slice(slice.byteOffset, slice.byteOffset + slice.length) };
  };
  let progress = 0, pauses = 0;
  const first = await F.downloadChapter({ url: chapters[0].url, fetchImpl,
    onProgress: p => { progress = p.received; },
    shouldPause: () => ++pauses > 1 });
  assert.equal(first.done, false, 'pauses between chunks');
  assert.equal(first.state.received, 1024 * 1024);
  assert.equal(progress, 1024 * 1024);
  const resumed = await F.downloadChapter({ url: chapters[0].url, fetchImpl, state: first.state });
  assert.equal(resumed.done, true);
  assert.ok(Buffer.from(resumed.bytes).equals(payload), 'resumed bytes are exact');
  assert.equal(ranges[1][0], 1024 * 1024, 'resume starts where it paused');
  const sha = await F.sha256Hex(resumed.bytes, crypto.webcrypto.subtle);
  assert.equal(sha, crypto.createHash('sha256').update(payload).digest('hex'));
  await assert.rejects(F.downloadChapter({ url: 'https://evil.example/x.mp3', fetchImpl }), /not a supported/);

  /* Manual routes are labelled data with steps, never automation. */
  assert.deepEqual(F.MANUAL_ROUTES.map(r => r.id), ['palace', 'libby', 'hoopla', 'cloudlibrary']);
  for (const r of F.MANUAL_ROUTES) assert.ok(r.steps.length >= 3 && /^https:\/\//.test(r.url));

  /* Finder: own shelf scoring + Open Library parsing. */
  const shelf = [
    { title: 'The Cozy Village Tea Shop', author: 'A', pages: 180, tags: ['cozy'], status: 'unread' },
    { title: 'A Vast History of Everything', author: 'B', pages: 900, tags: ['history'], status: 'unread' },
    { title: 'Finished Cozy', author: 'C', pages: 150, tags: ['cozy'], status: 'finished' }
  ];
  const found = F.findOnShelf(shelf, { mood: 'cozy', pace: 'gentle', length: 'short' });
  assert.equal(found[0].book.title, 'The Cozy Village Tea Shop');
  assert.ok(found[0].reasons.length >= 2);
  assert.ok(!found.some(r => r.book.title === 'Finished Cozy'), 'finished books excluded');
  const ol = F.parseFinderResults({ docs: [
    { title: 'Short Cozy', author_name: ['X'], number_of_pages_median: 190, subject: ['cozy mysteries'], ebook_access: 'borrowable', first_publish_year: 2020 },
    { title: '', author_name: [] }
  ] }, { mood: 'cozy', length: 'short' });
  assert.equal(ol.length, 1);
  assert.equal(ol[0].book.pages, 190);

  /* Extractive summary: offline, labelled not AI, chapter order kept. */
  const chapter = [
    'Elizabeth walked to Netherfield through the muddy fields to see her sister Jane.',
    'The rain had fallen all night and the roads were deep with mud everywhere.',
    'Jane was ill with a cold and Elizabeth stayed to nurse her at Netherfield.',
    'Mr Darcy watched Elizabeth with growing admiration despite his pride.',
    'The Bingley sisters mocked Elizabeth for her muddy petticoat and wild hair.',
    'Elizabeth cared little for their mockery because Jane needed her care.',
    'Darcy found his pride challenged by Elizabeth and her lively wit daily.'
  ].join(' ');
  const sum = F.summarizeExtractive(chapter, { sentences: 3 });
  assert.equal(sum.summary.length, 3);
  assert.match(sum.label, /not AI/);
  const order = sum.summary.map(s => chapter.indexOf(s));
  assert.deepEqual(order, [...order].sort((a, b) => a - b), 'sentences stay in chapter order');
  assert.deepEqual(F.summarizeExtractive('Too short.').summary, []);

  /* Flashcard import: Anki text, Quizlet paste, CSV, cloze, .apkg. */
  const anki = F.parseFlashcards(
    '#separator:tab\n#html:true\nWhat is <b>hope</b>?\tTrust in what is unseen\tfaith hope\n' +
    '{{c1::Grace}} builds on nature\t\t theology\nBroken row only front\n', 'deck.txt');
  assert.equal(anki.format, 'anki-text');
  assert.equal(anki.cards.length, 2);
  assert.equal(anki.cards[0].front, 'What is hope?');
  assert.deepEqual(anki.cards[0].tags, ['faith', 'hope']);
  assert.equal(anki.cards[1].front, '{{Grace}} builds on nature');
  assert.equal(anki.cards[1].back, 'Grace');
  assert.equal(anki.skipped, 1);

  const quizlet = F.parseFlashcards('agape\tunconditional love\nlogos\tword, reason\n', 'pasted.txt');
  assert.equal(quizlet.cards.length, 2);
  assert.equal(quizlet.cards[1].back, 'word, reason');

  const csv = F.parseFlashcards('"front, with comma","back ""quoted"""\nplain,simple\n', 'cards.csv');
  assert.equal(csv.cards[0].front, 'front, with comma');
  assert.equal(csv.cards[0].back, 'back "quoted"');

  assert.throws(() => F.parseFlashcards('PK\x03\x04junk', 'deck.apkg'), /Manual step/);

  const dedup = F.dedupeImport(
    [{ front: 'Agape' }, { front: 'logos' }],
    [...quizlet.cards, { front: 'new card', back: 'x' }, { front: 'new card', back: 'y' }],
    1000);
  assert.equal(dedup.added.length, 1, 'existing + in-file duplicates skipped');
  assert.equal(dedup.duplicates, 3);
  const capped = F.dedupeImport([{ front: 'a' }], [{ front: 'b', back: 'x' }], 1);
  assert.equal(capped.overCap, 1);

  console.log('free-learning: OK');
})().catch(e => { console.error(e); process.exit(1); });
