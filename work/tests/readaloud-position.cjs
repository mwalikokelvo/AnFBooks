'use strict';
// Free read-aloud pipeline, round 1: durable reading position.
// Loads the real ListeningCore in a vm context, exactly as the reader does.
const assert = require('assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = {window: {}};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/vendor/listening.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-position.js'), 'utf8'), ctx);
const Position = vm.runInContext('ThingsReadAloudPosition', ctx);

function memoryStore() {
  let saved = null;
  return {get: () => saved, set: value => { saved = value; }};
}

const text = 'The garden was quiet. A blackbird sang once, then stopped. Rain had fallen in the night.';
const chunks = ['The garden was quiet.', 'A blackbird sang once, then stopped.', 'Rain had fallen in the night.'];

// Save and load round-trips the exact chunk and character.
const store = memoryStore();
const positions = Position.createPositionStore(store);
const saved = positions.save({location: 2, paragraph: 1, chunk: 1, character: 5}, text);
assert.ok(saved && saved.version === 1, 'a checkpoint is saved');
assert.equal(saved.location, 2);
assert.equal(saved.paragraph, 1);
assert.equal(saved.chunk, 1);
assert.equal(saved.character, 5);
const loaded = positions.load({location: 2, paragraph: 1}, text, chunks);
assert.equal(loaded.valid, true);
assert.equal(loaded.chunk, 1);
assert.equal(loaded.character, 5);

// The pipeline's own chunks are objects, not strings: save/load/remap must
// work with groupSentences output, which is what the reader hands over.
// (ListeningCore works on plain strings; passing objects through used to
// resume to a NaN character offset and make remap throw.)
const Chunker = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-chunker.js'));
const objectChunks = Chunker.groupSentences([
  {text: 'The garden was quiet.', offset: 0},
  {text: 'A blackbird sang once, then stopped.', offset: 23},
  {text: 'Rain had fallen in the night.', offset: 61},
], {maxSentences: 1});
assert.equal(objectChunks.length, 3, 'one chunk per sentence');
assert.deepEqual(objectChunks.map(c => c.text), chunks);
const store4 = memoryStore();
const positions4 = Position.createPositionStore(store4);
positions4.save({location: 2, paragraph: 1, chunk: 1, character: 5}, text);
const loaded4 = positions4.load({location: 2, paragraph: 1}, text, objectChunks);
assert.equal(loaded4.valid, true, 'object chunks resume');
assert.equal(loaded4.chunk, 1);
assert.equal(loaded4.character, 5, 'object chunks give a real character offset, not NaN');

// A store that fails to write does not throw out of save(): it reports null.
const throwing = {get: () => null, set: () => { throw new Error('disk is full'); }};
const positions6 = Position.createPositionStore(throwing);
assert.equal(positions6.save({location: 0, paragraph: 0, chunk: 0, character: 0}, text), null);

// A checkpoint for different text is stale: narration restarts at the top.
const stale = positions.load({location: 2, paragraph: 1}, 'A completely different passage.', chunks);
assert.equal(stale.valid, false);
assert.equal(stale.chunk, 0);
assert.equal(stale.character, 0);

// A checkpoint for a different place in the same book is stale too.
const elsewhere = positions.load({location: 3, paragraph: 0}, text, chunks);
assert.equal(elsewhere.valid, false);

// Corrupt saved data never throws and never resumes mid-sentence.
for (const bad of [{version: 99}, {version: 1}, 'garbage', 42, {version: 1, location: 'x', paragraph: null, chunk: -1, character: 'NaN', fingerprint: 'nope'}]) {
  const broken = memoryStore();
  broken.set(bad);
  const store2 = Position.createPositionStore(broken);
  const result = store2.load({location: 2, paragraph: 1}, text, chunks);
  assert.equal(result.valid, false, 'corrupt checkpoint is invalid, not a crash: ' + JSON.stringify(bad));
  assert.equal(result.chunk, 0);
}

// Remapping across a chunk-size change keeps the reader on the same words.
const oldChunks = ['The garden was quiet. A blackbird sang once, then stopped.', 'Rain had fallen in the night.'];
const store3 = memoryStore();
const positions3 = Position.createPositionStore(store3);
positions3.save({location: 0, paragraph: 0, chunk: 1, character: 4}, text);
const remapped = positions3.remap(store3.get(), {location: 0, paragraph: 0}, text, oldChunks, chunks);
assert.equal(remapped.chunk, 2, 'the second old chunk maps to the third new chunk');
assert.equal(remapped.character, 4);

// Remapping works with the pipeline's object chunks too, not only strings.
const store5 = memoryStore();
const positions5 = Position.createPositionStore(store5);
positions5.save({location: 0, paragraph: 0, chunk: 1, character: 4}, text);
const remappedObjects = positions5.remap(store5.get(), {location: 0, paragraph: 0}, text, oldChunks, objectChunks);
assert.equal(remappedObjects.chunk, 2, 'object chunks remap across a chunk-size change');
assert.equal(remappedObjects.character, 4);

// Clearing forgets the place.
positions.clear();
assert.equal(positions.load({location: 2, paragraph: 1}, text, chunks).valid, false);

// A store without get/set is a loud error at construction, not a silent gap.
assert.throws(() => Position.createPositionStore({}), /needs a store with get and set/);

console.log('PASS: read-aloud position saves and resumes exactly, rejects stale or corrupt checkpoints, and remaps across chunk changes.');
