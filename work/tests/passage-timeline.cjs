'use strict';
// Passage timeline replay: latest-at alignment across text/highlight/audio/
// state tracks, blueprint presets separate from passage data, voice truth
// (pack preview only, no substitute narration). Synthetic only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/passage-timeline.js'), 'utf8'), sandbox);
const T = sandbox.window.PassageTimeline;

const text = 'The lantern shone over the harbour every night. The ledger listed every boat that came home. In spring the keeper painted the door blue.';
const timeline = T.build({
  text,
  highlights: [
    { text: 'The ledger listed every boat that came home.', note: 'homecoming' },
    { text: 'not in this passage at all' },
    { text: '', note: 'note only' },
  ],
  savedPosition: { offset: text.length - 5 },
  audio: { kind: 'device', label: 'Microsoft Aria' },
});
assert.equal(timeline.tracks.text.length, 3);
assert.equal(timeline.unplacedHighlights, 1, 'unlocatable highlight counted, not guessed');
assert.equal(timeline.tracks.highlight.length, 1);
assert.equal(timeline.estimated, true, 'no real duration means estimated seconds');

// Latest-at: before the highlight, at it, and after it.
const hlStart = timeline.tracks.highlight[0].start;
assert.equal(T.snapshotAt(timeline, 0).highlight, null);
assert.equal(T.snapshotAt(timeline, hlStart).highlight.note, 'homecoming');
assert.equal(T.snapshotAt(timeline, timeline.length).highlight.note, 'homecoming');
// Aligned: one position, every track answers for the same place.
const snap = T.snapshotAt(timeline, hlStart + 5);
assert.equal(snap.text.index, 1);
assert.equal(snap.audio.index, 1);
assert.equal(snap.state.label, 'Passage start');
assert.equal(T.snapshotAt(timeline, timeline.length).state.label, 'Saved listening place');
assert.equal(T.latestAt(timeline.tracks.text, -5), null);
assert.equal(T.snapshotAt(timeline, 99999).position, timeline.length, 'scrub clamps');

// Voice truth: pack preview never narrates; device named as device;
// pre-rendered named only with a receipt.
const pack = T.build({ text, audio: { kind: 'pack-preview', label: 'Burt (Deep, Smooth & Clear)' } });
assert.equal(pack.truth.canNarrate, false);
assert.match(pack.truth.label, /preview only/);
assert.match(pack.truth.label, /no substitute/);
assert.match(timeline.truth.label, /Device voice: Microsoft Aria \(not a pack voice\)/);
assert.match(T.audioTruth('prerendered', 'Burt', true).label, /receipt verified/);
assert.match(T.audioTruth('prerendered', 'Burt', false).label, /narrator unknown/);
assert.equal(T.audioTruth('none').canNarrate, false);
const real = T.build({ text, audio: { kind: 'prerendered', label: 'Burt', receipt: true, durationSeconds: 30 } });
assert.equal(real.estimated, false);
assert.equal(real.totalSeconds, 30);

// Blueprint presets are layout only, separate from data: applying one does
// not mutate the timeline, and malformed presets fall back safely.
const before = JSON.stringify(timeline.tracks);
const study = T.applyBlueprint(timeline, { preset: 'study' });
assert.deepEqual([...study.tracks.map(t => t.name)], ['text', 'highlight', 'state']);
assert.deepEqual([...T.applyBlueprint(timeline, { preset: 'listening' }).tracks.map(t => t.name)], ['audio', 'text', 'highlight']);
assert.deepEqual({...T.sanitizeBlueprint({ preset: 'bogus', tracks: ['audio', 'audio', 'nope'] }), tracks: [...T.sanitizeBlueprint({ tracks: ['audio'] }).tracks]}, { preset: 'custom', tracks: ['audio'] });
assert.deepEqual(T.sanitizeBlueprint(null).preset, 'all');
assert.deepEqual([...T.sanitizeBlueprint('compact').tracks], ['text', 'audio']);
assert.equal(JSON.stringify(timeline.tracks), before, 'preset never mutates passage data');
assert.ok(Object.isFrozen(timeline) && Object.isFrozen(timeline.tracks.text));

// Wiring pins: scripts shipped, panel mounted in reader notes, blueprint
// stored apart from book data, replay seeks existing audio only.
const index = fs.readFileSync(path.join(root, 'outputs/ThingsBook/index.html'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/passage-timeline-ui.js'), 'utf8');
assert.doesNotMatch(index, /passage-timeline/, 'timeline loads on first reader open, not eagerly');
const listeningUi = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/listening-ui.js'), 'utf8');
assert.match(listeningUi, /reader-note-tools\.mjs/);
const noteTools = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/reader-note-tools.mjs'), 'utf8');
assert.match(noteTools, /loadPair\('passage-timeline\.js', 'passage-timeline-ui\.js'\)/);
assert.match(ui, /reader-notes/);
assert.match(ui, /anfbooks\.timeline-blueprint/);
assert.match(ui, /seekPassageAudio/);
assert.doesNotMatch(ui, /resumeAt|playPause|togglePlayback/);
assert.match(ui, /MutationObserver/);
assert.doesNotMatch(ui, /seekFraction/, 'replay translates to a narration chunk, never seeks by passage fraction');
assert.doesNotMatch(ui, /speechSynthesis|SpeechSynthesisUtterance/, 'replay never synthesizes a substitute voice');
assert.doesNotMatch(ui, /audioState\(\)/, 'current-chunk duration is never presented as whole-passage timing');
// Repeated words: saved offsets place the highlight at the occurrence
// actually highlighted, not the first match.
const repeated = T.build({ text: 'Never again. The road was long. Never again.', highlights: [{ text: 'Never again.', start: 32, end: 44, note: 'second' }] });
assert.equal(repeated.tracks.highlight[0].start, 32);
assert.equal(T.snapshotAt(repeated, 20).highlight, null);
assert.equal(T.snapshotAt(repeated, 40).highlight.note, 'second');
const audio = {duration:10,seekable:{length:1,start:()=>0,end:()=>10}};
const active = {text:'First chunk. Second chunk.',chunks:['First chunk.','Second chunk.'],chunk:1,character:0};
assert.equal(T.existingAudioTime(active,19.5,audio),5);
assert.equal(T.existingAudioTime(active,12,audio),null);
assert.equal(T.existingAudioTime(active,26,audio),null);
assert.equal(T.existingAudioTime({...active,character:2},20.5,audio),5);
assert.equal(T.existingAudioTime({...active,text:'First chunk. missing Second chunk.'},22,audio),null);
assert.equal(T.existingAudioTime(active,19.5,{...audio,seekable:{length:0}}),null);
console.log('passage-timeline ok');
