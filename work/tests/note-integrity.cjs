'use strict';
// Note & source integrity: sentence evidence for notes/quotes, missing
// page/source, invented-looking reference formats. Never a verdict.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/note-integrity.js'), 'utf8'), sandbox);
const N = sandbox.window.NoteIntegrity;

const QUOTE = '“The harbour lantern shone over the water every single night of the long winter” — copied into my note.';
let r = N.checkNote(QUOTE, {}, '');
assert.ok(r.flags.some(f => f.kind === 'uncited-quote' && f.sentence === 1), JSON.stringify(r.flags));
assert.ok(r.flags.some(f => f.kind === 'missing-source'));

r = N.checkNote(QUOTE, { title: 'Harbour Lights — A. Keeper' }, '');
assert.ok(r.flags.some(f => f.kind === 'missing-page'), 'source without page still flags the quote');
assert.ok(!r.flags.some(f => f.kind === 'missing-source'));

r = N.checkNote(QUOTE, { title: 'Harbour Lights — A. Keeper', page: '42' }, '');
assert.equal(r.flags.length, 0, 'quote + source + page: no flags');

r = N.checkNote('Research shows that 80% of readers remember stories better.', {}, '');
assert.ok(r.flags.some(f => f.kind === 'uncited-claim'));
r = N.checkNote('Recall rose by 12% in the trial (Okafor, 2021).', { title: 'Trial report', page: '7' }, '');
assert.equal(r.flags.length, 0, 'cited claim with source+page: no flags');

r = N.checkNote(QUOTE.slice(0, -1) + ' (Keeper, 2024).', { title: 'Synthetic source' }, '');
assert.ok(r.flags.some(f => f.kind === 'missing-page'), 'an author/year citation is not a page');
r = N.checkNote(QUOTE.slice(0, -1) + ' (Keeper, 2024, p. 8).', { title: 'Synthetic source' }, '');
assert.ok(!r.flags.some(f => f.kind === 'missing-page'), 'real page cue accepted');
r = N.checkNote('Research shows 80% of readers remember stories. A different trial mentions sunlight (Keeper, 2024).', {}, '');
assert.ok(r.flags.some(f => f.kind === 'uncited-claim' && f.sentence === 1), 'unrelated next citation cannot clear first evidence');
r = N.checkNote('“A long synthetic quotation has two separate sentences. The final sentence contains the closing quote.”', {}, '');
assert.ok(r.flags.some(f => f.kind === 'uncited-quote' && f.evidence.includes('closing quote')), 'multi-sentence quotation retained');
assert.doesNotMatch(N.checkReference('doi:10.12/synthetic').reason, /invented|fabricated/i);
assert.equal(N.checkReference('doi:10.1234/abcd.2021').ok, true);
for (const ref of [
  'DOI: missing-id 2024', 'https://doi.org/not-an-id 2024', 'DOI:',
  'doi:10.1234/valid doi:bad', '10.1234/valid 10.12/bad',
  'arXiv: https://arxiv.org/abs/2413.01234',
  'doi:10.1234/valid; arXiv:2413.01234', 'arXiv:2401.01234 arXiv:2400.01234',
  'arXiv: bad 2024', 'arXiv:'
]) assert.equal(N.checkReference(ref).ok, false, ref);
for (const ref of [
  'doi: https://doi.org/10.1234/valid', 'doi:10.1234/one doi:10.9999/two',
  'arXiv:2401.01234v2', 'https://arxiv.org/pdf/2401.01234.pdf',
  'doi:10.1234/valid; arXiv:2412.01234'
]) assert.equal(N.checkReference(ref).ok, true, ref);
const legacy = N.checkReference('arXiv:hep-th/9901001');
assert.equal(legacy.ok, false);
assert.equal(legacy.unsupported, true);
assert.match(legacy.reason, /not an invalid-ID finding/);
const report = N.checkNote('Synthetic note.', {title:'Synthetic source'},
  'doi:10.1234/valid doi:bad\narXiv:hep-th/9901001\narXiv:2401.01234');
assert.equal(report.referencesOk.length,1);
assert.ok(report.flags.some(f=>f.kind==='reference-format'));
assert.ok(report.flags.some(f=>f.kind==='reference-unsupported'&&f.confidence==='low'));

assert.equal(N.checkReference('doi:10.12/invented').ok, false);
assert.equal(N.checkReference('arXiv:2401.01234').ok, true);
assert.equal(N.checkReference('arXiv:2413.01234').ok, false, 'month 13 does not exist');
assert.equal(N.checkReference('Smith, J. A book with no year').ok, false);
assert.match(N.checkReference('doi:10.1234/abcd.2021').reason, /Existence not checked/);

const md = N.receipt(N.checkNote(QUOTE, {}, 'doi:10.12/nope'), '2026-12-23');
assert.match(md, /Not proof of anything/);
assert.match(md, /English cues only/);
assert.match(md, /reference-format/);
assert.doesNotMatch(md, /AI-generated|human-written|plagiar/i);
assert.match(N.receipt(N.checkNote('The cat sat.', { title: 'Notes', page: '1' }, ''), '2026-12-23'),
  /not that the note is proven clean/);

// Wiring pins: scripts shipped after citation.js, panel mounts in
// reader notes, no network in either file.
const index = fs.readFileSync(path.join(root, 'outputs/ThingsBook/index.html'), 'utf8');
assert.doesNotMatch(index, /note-integrity/, 'integrity loads on first reader open, not eagerly (eager-JS budget)');
const listeningUi = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/listening-ui.js'), 'utf8');
assert.match(listeningUi, /reader-note-tools\.mjs/);
const lazy = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/reader-note-tools.mjs'), 'utf8');
assert.match(lazy, /loadPair\('note-integrity\.js', 'note-integrity-ui\.js'\)/);
const ui = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/note-integrity-ui.js'), 'utf8');
assert.match(ui, /reader-notes/);
assert.match(ui, /Use this book’s saved notes/);
assert.doesNotMatch(ui + fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/note-integrity.js'), 'utf8'),
  /fetch\(|XMLHttpRequest/, 'local only, no network');
console.log('note-integrity ok');
