'use strict';
// STUDY table (Books): reading-handoff restore, import hygiene
// (strip invisible), source-link homograph guard, upload/import
// allowlist by type + content sniff with honest failure, and
// object authorisation for synced items (cross-account denial).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '../..');
const app = path.join(root, 'outputs/ThingsBook');
const S = require(path.join(app, 'vendor/safe-links.js'));
const A = require(path.join(app, 'vendor/account-sync.js'));

const ZW = '\u200b', BIDI = '\u202e', TAG = '\u{E0041}', VS = '\ufe0f';

// --- Import hygiene: invisible characters stripped -----------------
assert.equal(S.stripInvisible(`Du${ZW}ne${BIDI} ${TAG}title${VS}`), 'Dune title');
const article = S.extractArticle(
  `<title>Re${ZW}al title</title><p>A long enough opening paragraph&#8203; for the article body here.</p>`,
  'https://example.com/story');
assert.equal(article.ok, true);
assert.equal(article.title, 'Real title', 'zero-width stripped from article title');
assert.ok(!article.paragraphs[0].includes(ZW), 'numeric-entity zero-width stripped from body');

// --- Source-link homograph guard -----------------------------------
// Cyrillic small a inside a Latin label, raw and punycode-encoded.
assert.equal(S.cleanLink('https://аpple.example.com/story'), '', 'mixed-script host refused');
assert.equal(S.cleanLink('https://xn--pple-43d.example.com/story'), '', 'punycode look-alike refused');
assert.equal(S.inspectSourceLink('https://xn--pple-43d.example.com/').reason, 'suspicious-source');
assert.equal(S.cleanLink(`https://exa${ZW}mple.com/story`), '', 'invisible in host refused');
assert.equal(S.cleanLink('https://example.com@evil.example.net/story'), '', 'embedded credentials refused');
assert.equal(S.cleanLink('https://ｇoogle.example.com/story'), '', 'fullwidth host refused');
const lookalike = S.extractArticle('<p>A long enough paragraph for the article body here.</p>',
  'https://аpple.example.com/story');
assert.equal(lookalike.ok, false);
assert.equal(lookalike.reason, 'suspicious-source');
assert.match(lookalike.message, /not imported/);
// Legitimate hosts still pass: plain, single-script IDN raw + punycode.
assert.equal(S.cleanLink('https://example.com/story?utm_source=x&page=2'),
  'https://example.com/story?page=2');
assert.equal(S.inspectSourceLink('https://онлайн.example.com/story').ok, true, 'single-script IDN passes');
assert.equal(S.inspectSourceLink('https://xn--80asehdb.example.com/story').ok, true,
  'single-script punycode passes');
assert.equal(S.cleanLink('javascript:alert(1)'), '');

// --- Upload/import allowlist: type + content sniff, honest fail ----
const sandbox = { window: {}, TextDecoder, TextEncoder, console };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(app, 'vendor/import.js'), 'utf8'), sandbox);
const I = sandbox.window.ThingsImport;
const enc = t => new TextEncoder().encode(t);
assert.equal(I.clean(`Du${ZW}ne${BIDI}`), 'Dune', 'invisible stripped from imported metadata');
assert.equal(I.format('book.txt', enc('Chapter one\nIt was a bright day.')), 'TXT');
assert.equal(I.format('notes.md', enc('# Title\n\nSome *markdown* text.')), 'MD');
assert.equal(I.format('page.html', enc('<!doctype html><html><body><p>Hi</p></body></html>')), 'HTML');
assert.equal(I.format('harbour.txt', Buffer.from('Hi\n\nBye now.\n', 'utf16le')), 'TXT', 'UTF-16 text still imports');
assert.equal(I.format('book.pdf', enc('%PDF-1.7\nrest')), 'PDF', 'content sniff still wins for real books');
// Programs/scripts/binary renamed to book extensions fail honestly.
const mz = new Uint8Array([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0]);
assert.throws(() => I.format('book.txt', mz), /program, not a book/);
assert.throws(() => I.format('book.md', enc('#!/bin/sh\necho hi')), /script, not a book/);
assert.throws(() => I.format('book.txt', new Uint8Array([104, 105, 0, 1, 2, 3])),
  /binary data, not text/);
assert.throws(() => I.format('page.html', enc('just some plain words, no markup at all')),
  /no web-page markup/);
assert.throws(() => I.format('book.docx', enc('plain words pretending to be a document')),
  /named like a Word/);
assert.throws(() => I.format('cover.svg', enc('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>')),
  /SVG images are not imported/);
assert.throws(() => I.format('book.txt', new Uint8Array()), /empty/);
assert.equal(I.format('frag.html', enc('<span>A saved fragment.</span>')), 'HTML');
assert.throws(() => I.format('book.exe', enc('plain words')), /contents were not recognized/,
  'unknown extension stays off the allowlist');

// --- Reading handoff restore ---------------------------------------
const local = [{ id: 'b1', shelfId: 's1', fingerprint: 'c1:x',
  progress: { location: 5, paragraph: 12, percent: 40, updated: 2000, theme: 'sepia', fontSize: 22 } }];
const shelves = [{ id: 's1', name: 'Mine' }];
// Newer place from another device restores exactly; local prefs stay.
let plan = A.planBooksApply({ 'book:b1': { fingerprint: 'c1:x',
  progress: { location: 9, paragraph: 3, percent: 71, scroll: 120, updated: 3000, theme: 'dark' } } },
  local, shelves);
let patch = plan.patches.find(p => p.bookId === 'b1').patch;
assert.equal(patch.progress.location, 9, 'handoff location restored');
assert.equal(patch.progress.paragraph, 3, 'handoff paragraph restored');
assert.equal(patch.progress.percent, 71);
assert.equal(patch.progress.theme, 'sepia', 'device-local theme not clobbered');
assert.equal(patch.progress.fontSize, 22, 'device-local font size kept');
// Older synced place never drags this device backwards.
plan = A.planBooksApply({ 'book:b1': { fingerprint: 'c1:x',
  progress: { location: 1, paragraph: 0, percent: 5, updated: 1000 } } }, local, shelves);
patch = (plan.patches.find(p => p.bookId === 'b1') || {}).patch || {};
assert.ok(!patch.progress || patch.progress.location === 5, 'older place does not regress reading');
// Deliberate re-read (newer, lower percent) is honoured.
plan = A.planBooksApply({ 'book:b1': { fingerprint: 'c1:x',
  progress: { location: 0, paragraph: 0, percent: 2, updated: 4000 } } }, local, shelves);
patch = plan.patches.find(p => p.bookId === 'b1').patch;
assert.equal(patch.progress.location, 0, 'newer re-read place wins over higher percent');
// Malformed synced progress is sanitised; local place stands.
plan = A.planBooksApply({ 'book:b1': { fingerprint: 'c1:x',
  progress: { location: 'nine', paragraph: -3, percent: 999, updated: 'soon' } } }, local, shelves);
patch = (plan.patches.find(p => p.bookId === 'b1') || {}).patch || {};
assert.ok(!patch.progress || patch.progress.location === 5, 'malformed progress cannot move the place');
assert.equal(A.sanitiseProgress({ location: 2, percent: 50, evil: 'x' }).evil, undefined);

// Handoff on reopen: exact place + note + next reads + failed imports.
{
  const handoff = S.readingHandoff([
    { title: 'Dune', author: 'Frank Herbert', lastRead: 5, status: 'reading',
      progress: { percent: 62, location: 9, paragraph: 3 },
      notes: 'The spice must flow.\nWhy does Paul fear the water?' },
    { title: 'Next One', lastRead: 4, status: 'reading', progress: { percent: 10 } },
    { title: 'Queued', added: 9, status: 'unread', progress: { percent: 0 } },
    { title: 'Done', lastRead: 9, status: 'finished', progress: { percent: 100 } },
  ], [{ name: 'evil.txt', message: 'This file is a program, not a book' }]);
  assert.match(handoff, /chapter 10, passage 4/, 'exact place restored: ' + handoff);
  assert.match(handoff, /Open questions: Why does Paul fear the water\?/, 'note restored');
  assert.match(handoff, /Next reads: Next One; Queued\./, 'next reads named, finished excluded');
  assert.match(handoff, /Failed imports: evil\.txt — This file is a program/, 'failed import and why');
  const appSource = fs.readFileSync(path.join(app, 'app.js'), 'utf8');
  assert.ok(appSource.includes('toast(window.readingHandoff())'),
    'handoff wired to the What was I reading button surface');
  assert.ok(appSource.includes('window.lastFailedImports=window.ThingsSafeLinks?.failedImports(failed)||[]'),
    'failed imports recorded with why');
}
// Synced note + place restore together (close mid-book, reopen fresh).
plan = A.planBooksApply({ 'book:b1': { fingerprint: 'c1:x', notes: 'Remember the map.',
  progress: { location: 9, paragraph: 3, percent: 71, updated: 3000 } } }, local, shelves);
patch = plan.patches.find(p => p.bookId === 'b1').patch;
assert.equal(patch.notes, 'Remember the map.', 'note restored with the place');
assert.equal(patch.progress.location, 9);

// --- Object authorisation: cross-account denial --------------------
const mine = [{ id: 'b1', shelfId: 's1', fingerprint: 'c1:x', title: 'Mine' }];
// Item stamped for another account: denied, nothing patched/deleted.
plan = A.planBooksApply({
  shelves: { shelves: [{ id: 's9', name: 'Theirs' }], accountTag: 'acct-other' },
  'book:b1': { title: 'Hijacked', fingerprint: 'c1:x', accountTag: 'acct-other' },
}, mine, shelves, { expectedAccountTag: 'acct-mine',
  tombstones: [{ id: 'book:b1', value: { fingerprint: 'c1:x', accountTag: 'acct-other' } }] });
assert.deepEqual(plan.patches, [], 'foreign item patches nothing');
assert.deepEqual(plan.deletions, [], 'foreign tombstone deletes nothing');
assert.equal(plan.shelves, null, 'foreign shelves do not replace local shelves');
assert.ok(plan.denied.includes('book:b1') && plan.denied.includes('shelves'),
  'denied items are named: ' + plan.denied.join(','));
// Same account applies; legacy unstamped still applies (migration).
plan = A.planBooksApply({ 'book:b1': { title: 'Synced', fingerprint: 'c1:x', accountTag: 'acct-mine' } },
  mine, shelves, { expectedAccountTag: 'acct-mine' });
assert.equal(plan.patches[0].patch.title, 'Synced', 'same-account item applies');
plan = A.planBooksApply({ 'book:b1': { title: 'Legacy', fingerprint: 'c1:x' } },
  mine, shelves, { expectedAccountTag: 'acct-mine' });
assert.equal(plan.patches[0].patch.title, 'Legacy', 'unstamped legacy item still applies');
// Invisible characters in synced strings are stripped on apply.
plan = A.planBooksApply({ 'book:b1': { title: `Du${ZW}ne`, fingerprint: 'c1:x' } }, mine, shelves);
assert.equal(plan.patches[0].patch.title, 'Dune');

// runSyncRound stamps outgoing items and hands apply the expected tag.
(async () => {
  const put = [], removed = [];
  let seenContext = null;
  const engine = {
    identity: 'acct-mine',
    async put(id, value) { put.push([id, value]); },
    async remove(id, value) { removed.push([id, value]); },
    async sync() { return { receipts: [] }; },
    async decrypted() { return {}; },
    async tombstones() { return []; },
    addReceipt() {},
    persist() {},
    queue: [],
  };
  await A.runSyncRound({
    engine,
    collect: async () => ({ records: { 'book:b1': { title: 'T' } },
      remove: [{ id: 'book:old', value: { fingerprint: 'c1:old' } }],
      owner: 'lib', isCurrent: () => true }),
    apply: async (_records, _owner, _tombstones, context) => { seenContext = context; return 'ok'; },
  });
  assert.equal(put[0][1].accountTag, 'acct-mine', 'outgoing item stamped with account identity');
  assert.equal(removed[0][1].accountTag, 'acct-mine', 'outgoing tombstone stamped');
  assert.equal(seenContext.expectedAccountTag, 'acct-mine', 'apply told which account to authorise');
  console.log('study-guards ok');
})().catch(error => { console.error(error); process.exit(1); });
