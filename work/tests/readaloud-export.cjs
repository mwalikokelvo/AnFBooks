'use strict';
// Free read-aloud pipeline: export the cached narration audio as one WAV.
const assert = require('assert/strict');
const path = require('path');
const Export = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-export.js'));
const Cache = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-cache.js'));
const Chunker = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-chunker.js'));

// A minimal valid WAV: RIFF header + a few samples. The sample bytes carry
// the chunk's index, so the joined file's order can be read back.
function wav(fill = 0, bytes = 100, sampleRate = 22050) {
  const out = Buffer.alloc(44 + bytes);
  out.write('RIFF'); out.writeUInt32LE(36 + bytes, 4); out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
  out.writeUInt32LE(sampleRate, 24); out.writeUInt32LE(sampleRate * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34);
  out.write('data', 36); out.writeUInt32LE(bytes, 40);
  out.fill(fill, 44);
  return out;
}
// A WAV with an extra LIST chunk between fmt and data: the join must skip it.
function wavWithList(fill = 0, bytes = 100) {
  const list = Buffer.alloc(8 + 4); list.write('LIST'); list.writeUInt32LE(4, 4); list.write('INFO', 8);
  const base = wav(fill, bytes);
  const out = Buffer.alloc(base.length + list.length);
  base.copy(out, 0, 0, 44); list.copy(out, 44); base.copy(out, 44 + list.length, 44);
  out.writeUInt32LE(out.length - 8, 4);
  return out;
}
function readWav(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = at => String.fromCharCode(view.getUint8(at), view.getUint8(at + 1), view.getUint8(at + 2), view.getUint8(at + 3));
  return {riff: ascii(0), wave: ascii(8), riffSize: view.getUint32(4, true), dataSize: view.getUint32(40, true), data: bytes.subarray(44)};
}
function memoryStore() {
  const data = new Map();
  return {
    async get(key) { return data.has(key) ? data.get(key) : null; },
    async put(key, bytes) { data.set(key, Buffer.from(bytes)); },
    async delete(key) { data.delete(key); },
    async keys() { return [...data.entries()].map(([key, bytes]) => ({key, bytes: bytes.length, mtimeMs: 0})); },
  };
}
const splitSentences = text => String(text).split(/(?<=[.!?])\s+/).filter(Boolean);
const offsetsFor = (text, sentences) => { const offsets = []; let from = 0; for (const s of sentences) { const at = text.indexOf(s, from); offsets.push(at >= 0 ? at : from); from = (at >= 0 ? at : from) + Math.max(1, s.length - 2); } return offsets; };

(async () => {
  // One chunk round-trips: same format, same samples, correct sizes.
  const one = Export.concatenateWav([wav(7, 100)]);
  const readOne = readWav(one);
  assert.equal(readOne.riff, 'RIFF'); assert.equal(readOne.wave, 'WAVE');
  assert.equal(readOne.riffSize, one.length - 8, 'the RIFF size matches the file');
  assert.equal(readOne.dataSize, 100);
  assert(one.subarray(44).every(b => b === 7), 'the samples survive the join');

  // Two chunks join in order, data sizes add up, header stays 44 bytes.
  const two = Export.concatenateWav([wav(1, 100), wav(2, 50)]);
  const readTwo = readWav(two);
  assert.equal(readTwo.dataSize, 150);
  assert.equal(two.length, 44 + 150);
  assert(two.subarray(44, 144).every(b => b === 1), 'the first chunk comes first');
  assert(two.subarray(144).every(b => b === 2), 'the second chunk follows it');

  // An extra chunk in the source is dropped, not copied into the output.
  const listed = Export.concatenateWav([wavWithList(3, 100)]);
  assert.equal(listed.length, 44 + 100, 'the LIST chunk is skipped');

  // A join refuses what it cannot join honestly.
  assert.throws(() => Export.concatenateWav([]), /Nothing to export/);
  assert.throws(() => Export.concatenateWav([Buffer.from('not sound')]), /not a sound file/);
  assert.throws(() => Export.concatenateWav([wav(1, 100), wav(2, 100, 44100)]), /same format/);
  assert.throws(() => Export.concatenateWav([wav(1, 100).subarray(0, 30)]), /damaged header|cut short|sound file/);

  // The export walk: cached chunks are joined in book order, a repeated
  // passage is exported twice (it is heard twice), and nothing is made.
  const cache = Cache.createCache(memoryStore());
  const voiceId = 'piper:en_US-lessac-medium';
  await cache.put(voiceId, 'The garden was quiet. A blackbird sang. Rain fell softly.', wav(1, 100));
  await cache.put(voiceId, 'A new chapter opens here. The road runs on.', wav(2, 50));
  const book = [
    [{text: 'The garden was quiet. A blackbird sang. Rain fell softly.', kind: 'prose'}],
    [{text: 'The garden was quiet. A blackbird sang. Rain fell softly.', kind: 'prose'}], // heard twice: exported twice
    [{text: 'A new chapter opens here. The road runs on.', kind: 'prose'}],
    [], // a blank page: nothing to export
  ];
  const job = Export.createExport({
    cache, pipelineText: text => ({spokenText: text}),
    splitSentences, groupSentences: sentences => Chunker.groupSentences(sentences),
    offsetsFor, textAt: async location => book[location] || [], count: book.length,
    voiceId, onProgress: () => {},
  });
  const done = await job.start();
  assert.equal(done.complete, true);
  assert.equal(done.totalChunks, 3, 'one chunk per passage, three passages with text');
  assert.equal(done.exportedChunks, 3);
  assert.equal(done.missingChunks, 0);
  assert(done.wav, 'a file is produced');
  const readDone = readWav(done.wav);
  assert.equal(readDone.dataSize, 250, 'the repeated passage is in the file twice');
  assert(done.wav.subarray(44, 144).every(b => b === 1), 'the book order is kept');

  // A passage with no cached audio is skipped and counted, never failing
  // the book; an empty book exports no file at all.
  const sparse = Export.createExport({
    cache, pipelineText: text => ({spokenText: text}),
    splitSentences, groupSentences: sentences => Chunker.groupSentences(sentences),
    offsetsFor, textAt: async () => [{text: 'No audio was ever made for this passage here.', kind: 'prose'}], count: 1,
    voiceId, onProgress: () => {},
  });
  const sparseDone = await sparse.start();
  assert.equal(sparseDone.exportedChunks, 0);
  assert.equal(sparseDone.missingChunks, 1);
  assert.equal(sparseDone.wav, null, 'nothing cached means no file');
  const empty = Export.createExport({
    cache, pipelineText: text => ({spokenText: text}),
    splitSentences, groupSentences: sentences => Chunker.groupSentences(sentences),
    offsetsFor, textAt: async () => [], count: 2,
    voiceId, onProgress: () => {},
  });
  assert.equal((await empty.start()).wav, null, 'an empty book exports no file');

  // The pipeline text may be asynchronous, and the pipeline's own chunks
  // (one speaker per chunk, each with its voice id) are read under the
  // voice that read them — dialogue under the character's voice.
  const cache2 = Cache.createCache(memoryStore());
  await cache2.put('piper:en_US-lessac-medium', 'Elizabeth walked into the garden.', wav(1, 100));
  await cache2.put('piper:en_US-amy-medium', '"It is a fine morning,"', wav(2, 50));
  const voiced = Export.createExport({
    cache: cache2,
    pipelineText: async text => ({
      spokenText: text,
      chunks: [
        {index: 0, text: 'Elizabeth walked into the garden.', charOffset: 0, charLength: 35, sentences: 1, speaker: null, voiceId: 'piper:en_US-lessac-medium'},
        {index: 1, text: '"It is a fine morning,"', charOffset: 36, charLength: 23, sentences: 1, speaker: 'she', voiceId: 'piper:en_US-amy-medium'},
      ],
    }),
    splitSentences, groupSentences: sentences => Chunker.groupSentences(sentences),
    offsetsFor, textAt: async () => [{text: 'Elizabeth walked into the garden. "It is a fine morning," she said.', kind: 'prose'}], count: 1,
    voiceId: 'piper:en_US-lessac-medium', onProgress: () => {},
  });
  const voicedDone = await voiced.start();
  assert.equal(voicedDone.exportedChunks, 2, 'both voices were read from the cache');
  assert.equal(readWav(voicedDone.wav).dataSize, 150);

  // The job needs its pieces: a missing cache, pipeline or text provider
  // fails with a plain message, never a raw TypeError.
  assert.throws(() => Export.createExport({}), /audio cache/);
  assert.throws(() => Export.createExport({cache, pipelineText: () => ({}), splitSentences, groupSentences: Chunker.groupSentences, offsetsFor, textAt: async () => [], count: 1, voiceId: ''}), /voice id/);
  assert.throws(() => Export.createExport({cache, pipelineText: () => ({}), splitSentences, groupSentences: Chunker.groupSentences, offsetsFor, textAt: null, count: 1, voiceId}), /book text/);

  console.log('PASS: the export joins cached narration audio into one WAV in book order, skips what is not cached, and never synthesises.');
})().catch(error => { console.error(error); process.exit(1); });
