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
const saved = positions.save({location: 2, paragraph: 1, chunk: 1, character: 5}, text, chunks);
assert.ok(saved && saved.version === 1, 'a checkpoint is saved');
assert.equal(saved.location, 2);
assert.equal(saved.paragraph, 1);
assert.equal(saved.chunk, 1);
assert.equal(saved.character, 5);
const loaded = positions.load({location: 2, paragraph: 1}, text, chunks);
assert.equal(loaded.valid, true);
assert.equal(loaded.chunk, 1);
assert.equal(loaded.character, 5);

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
positions3.save({location: 0, paragraph: 0, chunk: 1, character: 4}, text, oldChunks);
const remapped = positions3.remap(store3.get(), {location: 0, paragraph: 0}, text, oldChunks, chunks);
assert.equal(remapped.chunk, 2, 'the second old chunk maps to the third new chunk');
assert.equal(remapped.character, 4);

// Clearing forgets the place.
positions.clear();
assert.equal(positions.load({location: 2, paragraph: 1}, text, chunks).valid, false);

// A store without get/set is a loud error at construction, not a silent gap.
assert.throws(() => Position.createPositionStore({}), /needs a store with get and set/);

console.log('PASS: read-aloud position saves and resumes exactly, rejects stale or corrupt checkpoints, and remaps across chunk changes.');
