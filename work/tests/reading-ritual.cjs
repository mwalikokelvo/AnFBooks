// Tests for the daily reading ritual (vendor/reading-ritual.js): rotating
// field suggestion, completion rule, honest counts with rest days (gaps
// never punished), pending order, corrupt-storage fallback, export/import
// round-trip with dedupe, and the app wiring (section, sealed store
// bridge, lazy load, lock reset). Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');

const ritual = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/reading-ritual.js'));
const { FIELDS, suggestedField, cleanEntries, isComplete, stats, pending, upsert, remove, exportJSON, importJSON, sampleEntry } = ritual;

const done = (date, extra) => ({
  id: `ritual-${date}`, date, field: 'memory', abstract: 'An abstract.',
  source: 'A source', words: [{ word: 'recall', definition: 'Bringing back to mind.' }],
  summary: 'One sentence.', transfer: 'Applies to my reading.', updatedAt: 1, ...extra,
});

// Field suggestion rotates through all five and is stable per day.
assert.equal(new Set([0, 1, 2, 3, 4].map(n => suggestedField(`2026-12-${22 + n}`))).size, 5, 'five fields take turns');
assert.equal(suggestedField('2026-12-27'), suggestedField('2026-12-27'), 'suggestion stable for a day');
assert.ok(FIELDS.includes(suggestedField('not-a-date')), 'bad date still suggests a real field');

// Completion needs abstract + summary + transfer; words may be none.
assert.equal(isComplete(done('2026-12-22')), true);
assert.equal(isComplete(done('2026-12-22', { words: [] })), true, 'no unclear words is honest, not incomplete');
assert.equal(isComplete(done('2026-12-22', { summary: ' ' })), false);
assert.equal(isComplete(done('2026-12-22', { transfer: '' })), false);

// Honest counts: gaps are rest days; an open today breaks nothing.
const entries = [done('2026-12-22'), done('2026-12-23'), done('2026-12-26', { summary: '' }), done('2026-12-27', { transfer: '' })];
let s = stats(entries, '2026-12-27');
assert.deepEqual(s, { completed: 2, waiting: 2, run: 0, restDays: 0 }, 'two done, two waiting, no fake run');
s = stats([done('2026-12-25'), done('2026-12-26')], '2026-12-27');
assert.equal(s.run, 2, 'run ending yesterday survives an open today');
s = stats([done('2026-12-22'), done('2026-12-25')], '2026-12-25');
assert.deepEqual([s.completed, s.run, s.restDays], [2, 1, 2], 'gap counted as rest days, neutrally');
assert.deepEqual(stats([], '2026-12-27'), { completed: 0, waiting: 0, run: 0, restDays: 0 }, 'empty install counts zero');

// Pending waits oldest first, gently.
assert.deepEqual(pending(entries).map(e => e.date), ['2026-12-26', '2026-12-27'], 'pending oldest first');

// Corrupt storage falls back to empty / clean, never crashes or invents.
assert.deepEqual(cleanEntries(null), []);
assert.deepEqual(cleanEntries('garbage'), []);
assert.deepEqual(cleanEntries([{ date: 'nope' }, 42, null]), []);
const cleaned = cleanEntries([done('2026-12-22', { field: 'bogus', words: [{ word: ' x ', definition: ' y ' }, { word: '' }, 'junk'], extra: 'drop me' })]);
assert.equal(cleaned[0].field, suggestedField('2026-12-22'), 'bogus field replaced by suggestion');
assert.deepEqual(cleaned[0].words, [{ word: 'x', definition: 'y' }], 'words cleaned');
assert.equal('extra' in cleaned[0], false, 'unknown fields dropped');
assert.equal(cleanEntries([done('2026-12-22'), done('2026-12-22')]).length, 1, 'duplicate ids deduped');

// Persist shape: upsert replaces by id, remove deletes, order newest first.
let list = upsert([], done('2026-12-22'));
list = upsert(list, done('2026-12-23'));
list = upsert(list, done('2026-12-22', { summary: 'Revised sentence.' }));
assert.equal(list.length, 2, 'upsert by id, no duplicate day entry');
assert.equal(list.find(e => e.date === '2026-12-22').summary, 'Revised sentence.');
assert.equal(list[0].date, '2026-12-23', 'newest first');
assert.equal(remove(list, 'ritual-2026-12-22').length, 1);

// Export/import round-trip; re-import adds nothing; foreign files refused.
const exported = exportJSON(list, Date.UTC(2026, 11, 27));
const parsed = JSON.parse(exported);
assert.equal(parsed.kind, 'anfbooks-reading-ritual');
assert.equal(parsed.count, 2);
const roundTrip = importJSON([], exported);
assert.equal(roundTrip.ok, true);
assert.deepEqual(roundTrip.entries, cleanEntries(list), 'round-trip preserves entries');
const again = importJSON(roundTrip.entries, exported);
assert.deepEqual([again.added, again.skipped], [0, 2], 're-import dedupes by id');
assert.equal(importJSON([], '{"kind":"other","entries":[]}').ok, false, 'foreign JSON refused');
assert.equal(importJSON([], 'not json').ok, false, 'unreadable file refused');

// Sample is labelled, deletable, and never a completed day as shipped.
const sample = sampleEntry('2026-12-27');
assert.equal(sample.sample, true);
assert.match(sample.abstract, /^SAMPLE/);
assert.equal(isComplete(sample), false, 'sample does not fake a completed day');
assert.equal(remove([sample], sample.id).length, 0, 'sample deletable');

// No guilt language anywhere in the module UI strings.
const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/vendor/reading-ritual.js'), 'utf8');
for (const banned of ['streak broken', 'you missed', 'falling behind', 'shame', 'overdue']) {
  assert.equal(source.toLowerCase().includes(banned), false, `no guilt wording: ${banned}`);
}
assert.ok(source.includes("waiting when you're ready"), 'pending days labelled gently');
assert.ok(source.includes('does not fetch, choose, or write'), 'manual-work honesty label present');

// App wiring: section in index, sealed bridge + lazy load + lock reset.
const index = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/index.html'), 'utf8');
assert.ok(index.includes('<section id="reading-ritual"'), 'ritual section in index.html');
const app = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
assert.ok(app.includes('window.ThingsRitualStore='), 'sealed store bridge in app.js');
assert.ok(app.includes('ritualSealed'), 'entries sealed, never plaintext storage');
assert.ok(app.includes("vendor/reading-ritual.js"), 'module lazy-loaded from render');
assert.ok(app.includes('window.ThingsReadingRitual?.reset?.()'), 'lock drops ritual entries from memory');

console.log('reading-ritual: all assertions passed');
