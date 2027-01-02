// Cut by words: keep word ranges, captions re-timed onto a timeline
// derived fresh from the kept words (positions are never stored).
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const CutByWords = require(path.join(root, 'outputs/ThingsBook/vendor/cut-by-words.js'));

// Transcript parsing: plain words, one per line, and timed lines.
assert.deepEqual(
  CutByWords.parseTranscript('hello brave new world').map(w => w.word),
  ['hello', 'brave', 'new', 'world']);
assert.deepEqual(
  CutByWords.parseTranscript('hello\nbrave\nworld').map(w => [w.n, w.word]),
  [[1, 'hello'], [2, 'brave'], [3, 'world']]);
const timed = CutByWords.parseTranscript('hello 0.00 0.40\n0.40 brave\n1.00 1.50 world');
assert.deepEqual(timed.map(w => [w.word, w.start, w.end]), [
  ['hello', 0, 0.4], ['brave', 0.4, null], ['world', 1, 1.5],
]);
assert.throws(() => CutByWords.parseTranscript('   '), /Paste some transcript/);
assert.throws(() => CutByWords.parseTranscript('hello brave 1.0'), /one word with its times/);
assert.throws(() => CutByWords.parseTranscript('hello 2.0 1.0'), /end time must be after/);

// Range parsing: singles, lists, sorting, overlap and touching merges.
assert.deepEqual(CutByWords.parseRanges('212-240', 300).ranges, [{ start: 212, end: 240 }]);
assert.deepEqual(CutByWords.parseRanges('9, 2-4 7', 20).ranges,
  [{ start: 2, end: 4 }, { start: 7, end: 7 }, { start: 9, end: 9 }]);
const overlapped = CutByWords.parseRanges('2-6, 5-9, 10-11', 20);
assert.deepEqual(overlapped.ranges, [{ start: 2, end: 11 }]);
assert.equal(overlapped.overlapsMerged, 1, 'only the true overlap counts, touching just joins');
assert.throws(() => CutByWords.parseRanges('', 20), /Type the word ranges/);
assert.throws(() => CutByWords.parseRanges('0-3', 20), /outside the transcript/);
assert.throws(() => CutByWords.parseRanges('18-21', 20), /outside the transcript/);
assert.throws(() => CutByWords.parseRanges('9-4', 20), /ends before it starts/);
assert.throws(() => CutByWords.parseRanges('soon', 20), /not a word range/);

// Re-timing: dropped words and the gap between ranges take no time on
// the derived timeline; each kept word keeps its own duration.
const transcript = [
  'one 0.00 0.50', 'two 0.50 1.00', 'three 1.00 2.00',
  'four 5.00 5.25', 'five 5.25 5.75', 'six 9.00 10.00',
].join('\n');
const result = CutByWords.cut(transcript, '2-3, 5');
assert.deepEqual(result.kept.map(w => [w.n, w.word, w.newStart, w.newEnd]), [
  [2, 'two', 0, 0.5], [3, 'three', 0.5, 1.5], [5, 'five', 1.5, 2],
]);
assert.equal(result.durationSeconds, 2);
assert.equal(result.estimatedTimes, false);
assert.deepEqual(result.cues, [
  { start: 0, end: 1.5, text: 'two three' },
  { start: 1.5, end: 2, text: 'five' },
], 'a new range starts a new caption cue');

// SRT export is numbered, comma-timed, and carries the kept words only.
assert.equal(result.srt,
  '1\n00:00:00,000 --> 00:00:01,500\ntwo three\n\n2\n00:00:01,500 --> 00:00:02,000\nfive\n');
assert.equal(CutByWords.srtTime(3661.25), '01:01:01,250');

// Receipt counts kept and dropped and names the merged ranges.
assert.equal(result.receipt.totalWords, 6);
assert.equal(result.receipt.keptWords, 3);
assert.equal(result.receipt.droppedWords, 3);
assert.deepEqual(result.receipt.keepRanges, ['2-3', '5-5']);
assert.equal(result.receipt.derivedDurationSeconds, 2);
assert.equal(result.receipt.captionCues, 2);
assert.equal(result.receipt.words.length, 3);

// Derived, never stored: building again from changed ranges recomputes
// positions, and the parsed transcript is not mutated by a build.
const words = CutByWords.parseTranscript(transcript);
const snapshot = JSON.stringify(words);
const again = CutByWords.buildCut(words, [{ start: 6, end: 6 }]);
assert.deepEqual(again.kept.map(w => [w.word, w.newStart, w.newEnd]), [['six', 0, 1]]);
assert.equal(JSON.stringify(words), snapshot, 'inputs are not mutated');

// Untimed words get an estimated beat and the receipt says so.
const plain = CutByWords.cut('alpha beta gamma delta', '2-3');
assert.deepEqual(plain.kept.map(w => [w.word, w.newStart, w.newEnd]),
  [['beta', 0, 0.4], ['gamma', 0.4, 0.8]]);
assert.equal(plain.receipt.estimatedTimes, true);

// Long keeps split into readable cues at sentence ends.
const sentence = CutByWords.cut('Wait. Then we walked home slowly together today friend', '1-9');
assert.equal(sentence.cues[0].text, 'Wait.');
assert.ok(sentence.cues.every(cue => cue.text.split(' ').length <= 7));

// Surface: collapsed labelled section beside narration, script loaded,
// downloads wired in the module (Blob, in-app, no reroute).
const index = fs.readFileSync(path.join(root, 'outputs/ThingsBook/index.html'), 'utf8');
assert.match(index, /<details class="reader-narration" id="cut-by-words"><summary>Cut by words/);
assert.ok(!/<details class="reader-narration" id="cut-by-words" open/.test(index), 'starts collapsed');
assert.ok(!/<script src="vendor\/cut-by-words\.js"/.test(index), 'module loads on first use, not eagerly');
const openers = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/tool-openers.js'), 'utf8');
assert.match(openers, /cut-by-words/, 'first open of the section loads the module');
assert.match(index, /id="cut-words-transcript"/);
assert.match(index, /id="cut-words-ranges"/);
const source = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/cut-by-words.js'), 'utf8');
assert.match(source, /cut-by-words\.srt/);
assert.match(source, /cut-by-words-receipt\.json/);
assert.ok(!/innerHTML/.test(source), 'pasted words are never injected as HTML');
assert.match(source, /ThingsDownloadBlob\(/, 'exports use the app save path');

console.log('cut-by-words: range parsing, overlap merge, derived re-timing, SRT and receipt counts pass');
