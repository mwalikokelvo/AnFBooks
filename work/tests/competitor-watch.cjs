'use strict';
// Competitor-watch slices: smart-highlight re-anchoring, Author Notes,
// Libby catalogue route + borrow tracker, granular content controls,
// year review. Pure Node against the shipped vendor file; also asserts
// the shipped app actually loads and wires the panel.
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..', '..');
const CW = require(path.join(root, 'outputs/ThingsBook/vendor/competitor-watch.js'));
const index = fs.readFileSync(path.join(root, 'outputs/ThingsBook/index.html'), 'utf8');
assert.ok(!index.includes('vendor/competitor-watch.js'), 'competitor-watch is lazy, not eager');
const openers = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/tool-openers.js'), 'utf8');
assert.ok(openers.includes("sc.src='vendor/competitor-watch.js'"), 'tool-openers loads competitor-watch on first use');
const src = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/competitor-watch.js'), 'utf8');
assert.ok(src.includes("competitor-watch-open"), 'panel is wired into the sidebar');
// Wiring into the real paths (review BLOCK): reader render + narration
// source + highlight anchor capture in reader.js; cover decorate +
// year-review aggregator over the live library in app.js.
const reader = fs.readFileSync(path.join(root, 'outputs/ThingsBook/reader.js'), 'utf8');
const app = fs.readFileSync(path.join(root, 'outputs/ThingsBook/app.js'), 'utf8');
assert.ok(reader.includes('CompetitorWatch?.readerRendered(current,nodes,scheduleSave)'),
  'reader chapter render migrates highlights + applies controls/notes');
assert.ok(reader.includes('CompetitorWatch?.audioSource(selectionNarration,node)'),
  'narration source passes through audio controls');
assert.ok(reader.includes('CompetitorWatch?.audioText(t)'),
  'pre-synthesis/download/export text passes through audio controls');
assert.ok(reader.includes('CompetitorWatch.anchorFor(node,span,text)'),
  'new highlights capture a quote+context anchor');
assert.ok(reader.includes('tags:book.tags||[]'), 'reader session carries book tags');
assert.ok(app.includes('CompetitorWatch?.decorateBook(button,book)'),
  'library covers pass through image controls');
assert.ok(app.includes('window.yearReviewData') && app.includes('CompetitorWatch?.yearReview(books)'),
  'yearReview aggregator runs over the live library');
assert.ok(src.includes("store('anfbooks.authorNotes')") || src.includes('loadNotes()'),
  'saved author notes load on panel open');
assert.ok(src.includes('cw-author-note'), 'author notes surface in the reader');
assert.ok(src.includes('cw-borrows') && src.includes("lDue.type = 'date'"),
  'borrow tracker UI takes a due date');
assert.ok(!/\.innerHTML\s*=/.test(src), 'no innerHTML assignment with user text');

// 1. Re-anchor: exact, context disambiguation, normalized, fuzzy, orphan.
const chapter = 'Intro. the river bends west. Later, the river bends west again. End.';
const anchor = CW.captureAnchor(chapter, chapter.lastIndexOf('the river'), chapter.lastIndexOf('the river') + 19);
let hit = CW.reanchor(anchor, chapter);
assert.equal(hit.method, 'exact-context');
assert.equal(chapter.slice(hit.start, hit.end), 'the river bends wes'.slice(0, 19));
const reflowed = 'Intro.\n\nTHE RIVER   bends west! Later text.';
hit = CW.reanchor({ quote: 'the river bends west' }, reflowed);
assert.ok(hit && hit.method === 'normalized', 're-flowed quote re-anchors');
assert.match(reflowed.slice(hit.start, hit.end), /RIVER/i);
hit = CW.reanchor({ quote: 'the quick brown fox jumps' },
  'the quick brown fox leaps over the fence');
assert.ok(hit && hit.method === 'fuzzy' && hit.confidence >= 0.8, 'one-word edition change');
assert.equal(CW.reanchor({ quote: 'absent words entirely here' }, chapter), null, 'orphan is honest null');
const batch = CW.reanchorHighlights(
  [{ id: 'a', text: 'the river bends west' }, { id: 'b', text: 'gone phrase here now' }], chapter);
assert.equal(batch.moved, 1); assert.deepEqual(batch.orphaned, ['b']);
assert.equal(batch.highlights[1].orphaned, true);

// 2. Author Notes: parse, drop incomplete, contextual match, bad JSON.
const pack = CW.parseAuthorNotes(JSON.stringify({ title: 'Notes', notes: [
  { quote: 'the river bends west', note: 'Written after the flood.', author: 'A. Writer' },
  { quote: '', note: 'incomplete' }, { note: 'no quote' }] }));
assert.equal(pack.ok, true); assert.equal(pack.notes.length, 1); assert.equal(pack.dropped, 2);
assert.equal(CW.notesForPassage(pack.notes, '…the river bends west again…').length, 1);
assert.equal(CW.notesForPassage(pack.notes, 'unrelated passage').length, 0);
assert.equal(CW.parseAuthorNotes('{nope').ok, false);
assert.equal(CW.parseAuthorNotes('x'.repeat(CW.MAX_JSON + 1)).reason, 'too-large',
  'author-notes JSON is size-capped before parsing');

// 3. Libby: slug deep-link, junk slug rejected, exact phrase, no DRM claim.
let route = CW.libbyRoute({ title: 'Dune', author: 'Frank Herbert', librarySlug: 'ncdigital' });
assert.equal(route.url, 'https://libbyapp.com/library/ncdigital');
assert.equal(route.searchPhrase, '"Dune" Frank Herbert');
assert.match(route.steps.join(' '), /never copied or DRM-stripped/);
route = CW.libbyRoute({ title: 'Dune', librarySlug: 'evil.example/x' });
assert.equal(route.url, 'https://libbyapp.com/', 'junk slug never becomes a link');
assert.equal(CW.borrowStatus({ dueAt: Date.now() + 5 * 86400000 }).state, 'borrowed');
assert.equal(CW.borrowStatus({ dueAt: Date.now() - 86400000 }).state, 'overdue');
assert.equal(CW.borrowStatus({}).state, 'hold');
// Borrow tracker: enter, track by due date, junk cleaned, title required.
let borrows = CW.addBorrow([], { title: 'Dune', author: 'Frank Herbert',
  librarySlug: 'ncdigital', dueAt: Date.now() + 5 * 86400000 });
assert.equal(borrows.ok, true);
borrows = CW.addBorrow(borrows.borrows, { title: 'Hold Book' });
assert.equal(CW.addBorrow([], { title: '  ' }).ok, false);
const tracked = CW.borrowList(borrows.borrows);
assert.equal(tracked[0].title, 'Dune', 'soonest due first');
assert.equal(tracked[0].status.state, 'borrowed');
assert.equal(tracked[1].status.state, 'hold');
assert.deepEqual(CW.cleanBorrows([{ title: '' }, null, { title: 'X', dueAt: 'junk' }])
  .map(b => b.dueAt), [0], 'junk borrows cleaned');

// 4. Content controls: granular text/audio/images/AI-label, custom words.
const controls = CW.cleanControls({ text: { profanity: 'mask' },
  audio: { profanity: 'skip' }, images: { sexual: 'blur' }, customWords: ['spoiler'] });
let applied = CW.applyTextControls('Damn, a spoiler!', controls);
assert.equal(applied.masked, 2); assert.ok(!/damn|spoiler/i.test(applied.text));
applied = CW.applyTextControls('damn', { text: { profanity: 'hide' } });
assert.equal(applied.hidden, true); assert.equal(applied.text, '');
assert.equal(CW.mediaAction('audio', ['profanity'], controls), 'skip');
assert.equal(CW.mediaAction('images', ['sexual'], controls), 'blur');
assert.equal(CW.mediaAction('images', ['aiGenerated'], controls), 'label');
assert.equal(CW.mediaAction('audio', [], controls), 'play');
assert.equal(CW.filterCatalogue([{ tags: [] }, { tags: ['aiGenerated'] }],
  { text: { aiGenerated: 'hide' } }).length, 1);

// 5. Year review over real fields, same finish-date convention as main.
const y = new Date().getFullYear();
const review = CW.yearReview([
  { title: 'A', author: 'X', status: 'finished', finishedAt: new Date(y, 1, 2).getTime(),
    pages: 300, highlights: [{}, {}] },
  { title: 'B', author: 'X', progress: { percent: 100 }, lastRead: new Date(y, 5, 2).getTime(), pages: 200 },
  { title: 'C', author: 'Y', status: 'finished', finishedAt: new Date(y - 1, 5, 2).getTime(), pages: 999 },
  { title: 'D', status: 'reading', lastRead: Date.now(), pages: 100 },
], y);
assert.equal(review.finished, 2); assert.equal(review.pages, 500);
assert.equal(review.topAuthor, 'X'); assert.equal(review.highlights, 2);
assert.equal(review.months[1], 1); assert.equal(review.months[5], 1);

// 1b. Stored-highlight migration across a re-flowed chapter.
const reflow = ['Opening passage.', 'Now the river bends west here.', 'Closing.'];
let mig = CW.migrateHighlights([
  { id: 'm1', location: 2, paragraph: 0, text: 'the river bends west', start: 0, end: 19 },
  { id: 'm2', location: 2, paragraph: 1, text: 'gone phrase entirely now' },
  { id: 'm3', location: 9, paragraph: 0, text: 'the river bends west' },
  { id: 'm4', location: 2, paragraph: 2, text: 'Closing.' },
], reflow, 2);
assert.equal(mig.moved, 1, 'one stored highlight moved to its quote');
assert.equal(mig.highlights[0].paragraph, 1);
assert.equal(reflow[1].slice(mig.highlights[0].start, mig.highlights[0].end),
  'the river bends west');
assert.ok(mig.highlights[0].anchor.quote, 'migration captures an anchor');
assert.deepEqual(mig.orphaned, ['m2']);
assert.equal(mig.highlights[1].orphaned, true, 'orphan kept, not guessed');
assert.equal(mig.highlights[2].paragraph, 0, 'other chapters untouched');
assert.ok(mig.highlights[3].anchor, 'in-place highlight gains an anchor');
assert.equal(mig.changed, true);
mig = CW.migrateHighlights(mig.highlights, reflow, 2);
assert.equal(mig.moved, 0, 'migration is stable on re-render');

// 4b. Audio controls, tag mapping, image action, reader plan, validation.
let audio = CW.applyAudioControls('Damn, a spoiler!', controls);
assert.equal(audio.muted, 2); assert.ok(!/damn|spoiler/i.test(audio.text));
audio = CW.applyAudioControls('damn this', { audio: { profanity: 'skip' } });
assert.equal(audio.skipped, true); assert.equal(audio.text, '',
  'skip empties the narration source so narration advances');
assert.equal(CW.cleanControls({ text: { profanity: 'bogus' } }).text.profanity, 'show',
  'invalid control values are rejected, not stored');
assert.deepEqual(CW.tagsForBook(['ai-generated', 'Violence', 'history']),
  ['aiGenerated', 'violence']);
assert.equal(CW.imageAction(['ai-generated'], '', {}), 'label');
assert.equal(CW.imageAction([], 'an erotic cover', { images: { sexual: 'blur' } }), 'blur');
assert.equal(CW.imageAction(['violence'], '', { images: { violence: 'hide' } }), 'hide');
const plan = CW.readerPlan(['Damn the river bends west', 'A bloodbath scene'],
  { text: { profanity: 'mask', violence: 'hide' } },
  [{ quote: 'the river bends west', note: 'After the flood.', author: 'A. Writer' }], []);
assert.equal(plan[0].masked, 1); assert.equal(plan[0].text.length, 25,
  'masking is same-length so offsets stay valid');
assert.equal(plan[0].notes.length, 1, 'saved note surfaces on its passage');
assert.equal(plan[1].hidden, true);
const taggedPlan = CW.readerPlan(['Plain passage'], { text: { aiGenerated: 'hide' } },
  [], ['ai-generated']);
assert.equal(taggedPlan[0].hidden, true, 'AI-tagged book hides under text hide');

console.log('PASS competitor-watch: re-anchor exact/context/normalized/fuzzy/orphan, ' +
  'author notes import+cap+reader surface, Libby route+borrow tracker, ' +
  'granular text/audio/image/AI controls wired into reader/TTS/covers, ' +
  'stored-highlight migration, year review over live library; no innerHTML.');
