'use strict';
/* Paste text/transcript -> library: rights gate, timestamp stripping,
   narration chunk queue, lazy wiring into the existing import. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', '..');
const P = require(path.join(root, 'outputs/ThingsBook/vendor/paste-text.js'));

// Transcript timestamps (bracket, plain, VTT) are removed, words kept.
const vtt = 'WEBVTT\n\n1\n00:00:01.000 --> 00:00:04.000\nHello world.\n\n2\n00:00:05.000 --> 00:00:08.000\nSecond line here.';
const cleaned = P.cleanTranscript(vtt);
assert(!/-->|WEBVTT/.test(cleaned.text) && cleaned.text.includes('Hello world.'));
assert(cleaned.strippedTimestamps >= 3);
const plain = P.cleanTranscript('[00:12] First sentence.\n01:23 - Second sentence.\nA normal line 3:45 stays.');
assert.strictEqual(plain.text, 'First sentence.\nSecond sentence.\nA normal line 3:45 stays.');
assert.strictEqual(P.cleanTranscript('3:45 was the time we left.').text, '3:45 was the time we left.', 'prose time not eaten');

// Numeric dialogue is spoken text, not a cue identifier (review P2).
const numeric = P.cleanTranscript('1\n00:00:01.000 --> 00:00:02.000\n42\n\n2\n00:00:03.000 --> 00:00:04.000\nThat is the answer.');
assert.strictEqual(numeric.text, '42\n\nThat is the answer.', 'numeric dialogue kept, cue ids stripped');

// Preview stays linear on a long unpunctuated line (review P2).
const t0 = Date.now();
const unpunctuated = P.narrationChunks('word '.repeat(40000).trim() + '\nA short closing line.');
assert(Date.now() - t0 < 1000, 'unpunctuated preview linear, took ' + (Date.now() - t0) + 'ms');
assert(unpunctuated.every(c => c.length <= P.CHUNK_CAP));
assert(unpunctuated.join(' ').includes('A short closing line.'));

// Rights gate: not-sure / missing refused, owned/PD/licensed pass.
for (const rights of ['', 'not-sure', 'youtube']) {
  const v = P.validate({ text: 'Some owned words here.', rights });
  assert(!v.ok && /whose text/i.test(v.errors.join(' ')), rights + ' refused');
}
for (const rights of ['mine', 'public-domain', 'licensed'])
  assert(P.validate({ text: 'Some owned words here.', rights }).ok, rights + ' passes');
assert(!P.validate({ text: '   ', rights: 'mine' }).ok, 'empty refused');

// Title falls back to first line; book text leads with the title.
const v = P.validate({ text: 'My Chapter\n\nBody text follows here.', rights: 'mine' });
assert.strictEqual(v.title, 'My Chapter');
assert(P.bookText(v).startsWith('My Chapter\n\n'));
assert.strictEqual(P.fileName('My Chapter!'), 'my-chapter.txt');

// Narration queue: sentence-aware chunks, none over the cap.
const long = Array.from({ length: 60 }, (_, i) => 'Sentence number ' + i + ' carries enough words to matter here.').join(' ');
const chunks = P.narrationChunks(long);
assert(chunks.length > 1 && chunks.every(c => c.length <= P.CHUNK_CAP));
assert(chunks.join(' ').includes('Sentence number 59'));
const huge = P.narrationChunks('word '.repeat(2000).trim());
assert(huge.every(c => c.length <= P.CHUNK_CAP), 'oversize sentence split');

// Wiring: dialog fields exist, module lazy (not eager), pack rule stated.
const index = fs.readFileSync(path.join(root, 'outputs/ThingsBook/index.html'), 'utf8');
for (const id of ['paste-box', 'paste-text', 'paste-rights', 'paste-add', 'paste-status'])
  assert(index.includes('id="' + id + '"'), id + ' in upload dialog');
assert(!index.includes('src="vendor/paste-text.js"'), 'paste-text not eager');
assert(/never substituted/.test(index), 'pack no-substitute rule in UI');
const app = fs.readFileSync(path.join(root, 'outputs/ThingsBook/app.js'), 'utf8');
assert(app.includes("sc.src='vendor/paste-text.js'"), 'lazy load on Add-books open');
const mod = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/paste-text.js'), 'utf8');
assert(mod.includes("getElementById('upload-form').requestSubmit()"), 'reuses encrypted import queue');
assert(!/fetch\(|XMLHttpRequest/.test(mod), 'nothing fetched or uploaded');

console.log('paste-text: rights gate, timestamps, chunks=' + chunks.length + ', lazy wiring ok');
