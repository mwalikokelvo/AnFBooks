// Tests for the daily reading ritual (vendor/reading-ritual.js): rotating
// field suggestion, completion rule, honest counts with rest days (gaps
// never punished), pending order, corrupt-storage fallback, export/import
// round-trip with dedupe, and the app wiring (section, sealed store
// bridge, lazy load, lock reset). Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');

const ritual = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/reading-ritual.js'));
const { FIELDS, MAX_ENTRIES, suggestedField, cleanEntries, isComplete, isSampleAbstract, sampleFlagFor, stats, pending, assertEntryFits, upsert, remove, exportJSON, importJSON, sampleEntry } = ritual;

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
assert.deepEqual(s, { completed: 2, waiting: 2, run: 0, restDays: 0, sample: 0, future: 0 }, 'two done, two waiting entries, no fake run');
s = stats([done('2026-12-25'), done('2026-12-26')], '2026-12-27');
assert.equal(s.run, 2, 'run ending yesterday survives an open today');
s = stats([done('2026-12-22'), done('2026-12-25')], '2026-12-25');
assert.deepEqual([s.completed, s.run, s.restDays], [2, 1, 2], 'gap counted as rest days, neutrally');
assert.deepEqual(stats([], '2026-12-27'), { completed: 0, waiting: 0, run: 0, restDays: 0, sample: 0, future: 0 }, 'empty install counts zero');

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
assert.deepEqual([again.added, again.skipped, again.conflicts, again.dropped], [0, 2, 0, 0], 're-import dedupes by id, nothing dropped');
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
assert.ok(source.includes('ThingsRitualStore'), 'sealed store bridge in lazy module');
assert.ok(!app.includes('ThingsRitualStore'), 'bridge not eager in app.js');
assert.ok(source.includes('ritualSealed'), 'entries sealed, never plaintext storage');
assert.ok(app.includes("vendor/reading-ritual.js"), 'module lazy-loaded from render');
assert.ok(app.includes('window.ThingsReadingRitual?.reset?.()'), 'lock drops ritual entries from memory');

// --- Hostile-review fixes ---

// (4) Future-dated entries can never complete: stats, pending, isComplete.
const futureDone = done('2026-12-28');
assert.equal(isComplete(futureDone, '2026-12-27'), false, 'future entry not complete');
assert.equal(isComplete(futureDone, '2026-12-28'), true, 'same entry completes when its day arrives');
s = stats([done('2026-12-27'), futureDone], '2026-12-27');
assert.deepEqual([s.completed, s.waiting, s.run, s.future], [1, 0, 1, 1],
  'future counted separately, never completed or waiting');
assert.deepEqual(pending([futureDone], '2026-12-27').map(e => e.date), ['2026-12-28'],
  'future entry stays visible in pending, labelled in UI');
assert.ok(source.includes('date.max = today'), 'date picker capped at today');
assert.ok(source.includes("entry.date > today"), 'save refuses future-dated completion');

// (5) Import receipt accounts for every file entry: added/skipped/conflicts/dropped.
const current = [done('2026-12-22'), done('2026-12-23')];
const mixed = JSON.stringify({ kind: 'anfbooks-reading-ritual', version: 1, entries: [
  done('2026-12-24'),                                            // added
  done('2026-12-22'),                                            // skipped, identical
  done('2026-12-23', { summary: 'Different sentence.' }),        // skipped, conflict
  { date: 'not-a-date' }, 42,                                    // dropped invalid x2
  done('2026-12-24'),                                            // dropped duplicate in file
]});
const mixedResult = importJSON(current, mixed);
assert.equal(mixedResult.ok, true);
assert.deepEqual([mixedResult.added, mixedResult.skipped, mixedResult.conflicts, mixedResult.dropped],
  [1, 2, 1, 3], 'receipt: 1 added, 2 skipped (1 conflict), 3 dropped');
assert.equal(mixedResult.added + mixedResult.skipped + mixedResult.dropped, 6, 'receipt sums to file count');
assert.equal(mixedResult.entries.find(e => e.date === '2026-12-23').summary, 'One sentence.',
  'same-id-different-content keeps the existing entry');
assert.ok(source.includes('await file.text()') && source.includes('Could not read that file'),
  'file.text() failure reported, nothing imported');
assert.ok(source.includes('dropped as invalid, duplicate in the file, or over the'), 'receipt names dropped count incl. cap overflow');

// (6) Sample can never fake completion; flag preserved until abstract replaced.
const filledSample = { ...sample, summary: 'One sentence.', transfer: 'Applies.' };
assert.equal(isComplete(filledSample, '2026-12-27'), false, 'sample + summary/transfer still not complete');
assert.equal(isComplete({ ...filledSample, sample: false }, '2026-12-27'), false,
  'abstract starting SAMPLE cannot complete even without the flag');
assert.equal(isSampleAbstract('  SAMPLE — replace me'), true);
assert.equal(isSampleAbstract('Sampling theory, an abstract.'), false, 'real abstract starting Sampling is fine');
assert.equal(sampleFlagFor(sample, sample.abstract), true, 'flag preserved when abstract untouched');
assert.equal(sampleFlagFor(sample, 'SAMPLE — edited but still sample'), true, 'flag preserved while SAMPLE remains');
assert.equal(sampleFlagFor(sample, 'A real abstract I pasted.'), false, 'flag clears when abstract replaced');
assert.equal(sampleFlagFor(done('2026-12-27'), 'SAMPLE x'), false, 'non-sample entry gains no flag');
s = stats([sample, done('2026-12-26', { summary: '' })], '2026-12-27');
assert.deepEqual([s.completed, s.waiting, s.sample], [0, 1, 1], 'sample excluded from waiting count, counted apart');
assert.ok(source.includes("status(host, 'Sample added"), 'sample status re-set after render');

// (1) Load state machine wiring: states, error honesty, disabled until ready.
for (const needle of ["loadState = 'idle'", "loadState = 'loading'", "loadState = 'ready'", "loadState = 'error'",
  "couldn't load saved entries — saving off until this loads",
  'loadedOnce = false', 'if (loadState === \'loading\' && loadPromise) return loadPromise',
  "loadState !== 'ready'", 'syncButtons(host)']) {
  assert.ok(source.includes(needle), `load state machine: ${needle}`);
}
assert.ok(source.indexOf('Loading your saved entries') < source.indexOf('installs start empty'),
  'no empty-install claim before a successful load');

// (2) Owner fence is real and mandatory on both sides of the bridge.
assert.ok(source.includes('store().load(owner)'), 'module passes captured owner to load');
assert.ok(source.includes('store().save(computed, owner)'), 'module passes captured owner to save');
assert.ok(source.includes('store().owner()'), 'module captures owner at action start');
const ritualBridge = source.slice(source.indexOf('root.ThingsRitualStore'), source.indexOf('const store ='));
assert.ok(ritualBridge.includes('o !== k'), 'bridge owner check present');
assert.equal(ritualBridge.includes('(o&&o!==k)'), false, 'bridge owner check is mandatory, not optional');

// (3) Concurrent persists compose inside the queue and buttons disable.
assert.ok(source.includes('makeNext(entries)'), 'next computed inside queued job from current entries');
assert.ok(source.includes('persisting++; syncButtons(host)'), 'action buttons disabled during persist');
assert.ok(source.includes('current => remove(current, e.id)'), 'delete recomputes from current entries');
assert.ok(source.includes('importJSON(current, text)'), 'import recomputes from current entries');

// (7) Honest units and save label for non-today dates.
assert.ok(source.includes('waiting entr'), 'waiting labelled as entries, completed/run as days');
assert.ok(source.includes('Save entry for this day'), 'save button does not say today for other dates');

// --- Residual fixes: cap phantom-add, sample/future double-count,
// non-array decrypted payload ---

// (1a) Save at cap: new id refused with honest validation error inside
// makeNext; editing an existing entry at the cap still works.
assert.equal(MAX_ENTRIES, 2000, 'cap is 2000');
const full = Array.from({ length: MAX_ENTRIES }, (_, i) => done('2026-12-22', { id: `ritual-cap-${i}` }));
assert.equal(cleanEntries(full).length, MAX_ENTRIES, 'fixture is exactly at cap');
assert.throws(
  () => assertEntryFits(full, done('2026-12-27', { id: 'ritual-cap-new' })),
  err => err.ritualValidation === true && /full \(2000 entries\)/.test(err.message) && /Nothing was saved/.test(err.message),
  'new id at cap refused honestly, not silently dropped');
assert.doesNotThrow(() => assertEntryFits(full, done('2026-12-22', { id: 'ritual-cap-0' })),
  'editing existing entry at cap is allowed');
assert.doesNotThrow(() => assertEntryFits(full.slice(0, MAX_ENTRIES - 1), done('2026-12-27', { id: 'ritual-cap-new' })),
  'new id below cap is allowed');
const editedAtCap = upsert(full, done('2026-12-22', { id: 'ritual-cap-0', summary: 'Revised at cap.' }));
assert.equal(editedAtCap.length, MAX_ENTRIES, 'edit at cap keeps count');
assert.equal(editedAtCap.find(e => e.id === 'ritual-cap-0').summary, 'Revised at cap.', 'edit at cap actually lands');
assert.ok(source.includes('assertEntryFits(current, saved)'),
  'cap check runs inside makeNext against then-current entries');

// (1b) Import receipt at/over combined cap: overflow is dropped, added
// counts only entries actually present, receipt still sums to file count.
const capFile = JSON.stringify({ kind: 'anfbooks-reading-ritual', version: 1, entries: [
  done('2026-12-24', { id: 'ritual-import-new-1' }),
  done('2026-12-25', { id: 'ritual-import-new-2' }),
]});
const atCap = importJSON(full, capFile);
assert.deepEqual([atCap.added, atCap.skipped, atCap.conflicts, atCap.dropped], [0, 0, 0, 2],
  'import into full ritual: nothing phantom-added, both dropped over cap');
assert.equal(atCap.entries.length, MAX_ENTRIES);
assert.equal(atCap.entries.some(e => e.id.startsWith('ritual-import-new-')), false, 'overflow entries absent');
assert.equal(atCap.added + atCap.skipped + atCap.dropped, 2, 'receipt sums to file count at cap');
const nearCap = importJSON(full.slice(0, MAX_ENTRIES - 1), JSON.stringify({
  kind: 'anfbooks-reading-ritual', version: 1, entries: [
    done('2026-12-24', { id: 'ritual-import-new-1' }),
    done('2026-12-25', { id: 'ritual-import-new-2' }),
    done('2026-12-26', { id: 'ritual-import-new-3' }),
  ],
}));
assert.deepEqual([nearCap.added, nearCap.skipped, nearCap.dropped], [1, 0, 2],
  'one slot free: exactly one added, rest dropped over cap');
assert.equal(nearCap.entries.length, MAX_ENTRIES);
assert.equal(nearCap.entries.filter(e => e.id.startsWith('ritual-import-new-')).length, nearCap.added,
  'added count equals new entries actually present');
assert.equal(nearCap.added + nearCap.skipped + nearCap.dropped, 3, 'receipt sums to file count near cap');

// (2) Imported future-dated sample counted once, sample precedence.
const futureSampleImport = importJSON([], JSON.stringify({
  kind: 'anfbooks-reading-ritual', version: 1, entries: [sampleEntry('2026-12-28')],
}));
assert.equal(futureSampleImport.added, 1);
s = stats(futureSampleImport.entries, '2026-12-27');
assert.deepEqual([s.completed, s.waiting, s.sample, s.future], [0, 0, 1, 0],
  'future sample counted once as sample, not again as future');
s = stats([sampleEntry('2026-12-28'), futureDone], '2026-12-27');
assert.deepEqual([s.sample, s.future], [1, 1], 'non-sample future entry still counted as future');

// (3) Non-array decrypted payload on load -> error state, never
// ready-empty (which would let a save overwrite the payload).
assert.ok(source.includes('if (!Array.isArray(payload)) throw'),
  'load validates decrypted payload is an array');
assert.ok(source.indexOf('if (!Array.isArray(payload)) throw') < source.indexOf("loadState = 'ready'"),
  'non-array payload throws before ready, landing in the error state');
assert.equal(source.includes('cleanEntries(await store().load(owner))'), false,
  'load no longer cleans a non-array payload into ready-empty');

console.log('reading-ritual: all assertions passed');
