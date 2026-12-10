'use strict';
// Free read-aloud pipeline, round 3: offline downloads.
const assert = require('assert/strict');
const path = require('path');
const Download = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-download.js'));
const Cache = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-cache.js'));
const Scheduler = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-scheduler.js'));
const Chunker = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-chunker.js'));

// A minimal valid WAV: RIFF header + a few silent samples.
function wav(bytes = 100) {
  const out = Buffer.alloc(44 + bytes);
  out.write('RIFF'); out.writeUInt32LE(36 + bytes, 4); out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
  out.writeUInt32LE(22050, 24); out.writeUInt32LE(44100, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34);
  out.write('data', 36); out.writeUInt32LE(bytes, 40);
  return out;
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
// Sentences are already split in the fixture, so the splitter just returns
// them; offsets count single spaces, as the reader's chunkOffsets does.
const splitSentences = text => String(text).split(/(?<=[.!?])\s+/).filter(Boolean);
const offsetsFor = (text, sentences) => { const offsets = []; let from = 0; for (const s of sentences) { const at = text.indexOf(s, from); offsets.push(at >= 0 ? at : from); from = (at >= 0 ? at : from) + Math.max(1, s.length - 2); } return offsets; };

(async () => {
  const calls = [];
  const engine = {id: 'piper:en_US-lessac-medium', async synthesize(text) { calls.push(text); return wav(); }};
  const cache = Cache.createCache(memoryStore());
  const scheduler = Scheduler.createScheduler({engine, cache, lookahead: 2, onError: () => {}});
  const book = [
    [{text: 'The garden was quiet. A blackbird sang. Rain fell softly.', kind: 'prose'}],
    [{text: 'The garden was quiet. A blackbird sang. Rain fell softly.', kind: 'prose'}], // same words: cached, not re-made
    [{text: 'A new chapter opens here. The road runs on.', kind: 'prose'}],
    [], // a blank page: nothing to download
  ];
  const download = Download.createDownload({
    engine, cache, scheduler,
    pipelineText: text => ({spokenText: text}),
    splitSentences, groupSentences: sentences => Chunker.groupSentences(sentences),
    offsetsFor, textAt: async location => book[location] || [], count: book.length,
    voiceId: engine.id, onProgress: () => {},
  });
  const done = await download.start();
  assert.equal(done.complete, true);
  assert.equal(done.totalChunks, 3, 'one chunk per passage, three passages with text');
  assert.equal(done.alreadyCached, 1, 'the repeated passage was already cached');
  assert.equal(done.synthesized, 2, 'only the missing chunks were made');
  assert.equal(done.failed, 0);
  assert.equal(calls.length, 2, 'the engine was called once per missing chunk');
  // A second download finds everything cached and synthesises nothing.
  const callsBefore = calls.length;
  const again = await download.start();
  assert.equal(again.synthesized, 0, 'a second download re-downloads nothing');
  assert.equal(again.alreadyCached, 3);
  assert.equal(calls.length, callsBefore, 'the engine was not called again');

  // The pipeline text may be asynchronous (the reader's pipeline loads the
  // pronunciation dictionary): an async pipelineText is awaited, never
  // mistaken for an empty passage.
  const asyncDownload = Download.createDownload({
    engine, cache, scheduler,
    pipelineText: async text => ({spokenText: text}),
    splitSentences, groupSentences: sentences => Chunker.groupSentences(sentences),
    offsetsFor, textAt: async location => book[location] || [], count: 1,
    voiceId: engine.id, onProgress: () => {},
  });
  const asyncDone = await asyncDownload.start();
  assert.equal(asyncDone.synthesized, 0, 'an async pipeline still finds the cached chunks');
  assert.equal(asyncDone.alreadyCached, 1);

  // A chunk that fails is counted and skipped; the book still completes.
  const failing = {id: 'piper:en_US-lessac-medium', async synthesize(text) { if (text.includes('fails')) throw new Error('The free voice could not read this passage.'); return wav(); }};
  const cache2 = Cache.createCache(memoryStore());
  const scheduler2 = Scheduler.createScheduler({engine: failing, cache: cache2, lookahead: 0, onError: () => {}});
  const broken = Download.createDownload({
    engine: failing, cache: cache2, scheduler: scheduler2,
    pipelineText: text => ({spokenText: text}),
    splitSentences, groupSentences: sentences => Chunker.groupSentences(sentences),
    offsetsFor, textAt: async location => [[{text: 'This chunk fails here. The rest reads on. Another sentence follows. And one more here.', kind: 'prose'}]][location] || [], count: 1,
    voiceId: failing.id, onProgress: () => {},
  });
  const brokenDone = await broken.start();
  assert.equal(brokenDone.complete, true, 'a failed chunk does not abort the book');
  assert.equal(brokenDone.failed, 1);
  assert.equal(brokenDone.synthesized, 1, 'the good chunk still downloaded');

  // Cancelling stops the job and reports it as partial, not complete.
  const slow = {id: 'piper:en_US-lessac-medium', async synthesize() { await new Promise(r => setTimeout(r, 50)); return wav(); }};
  const cache3 = Cache.createCache(memoryStore());
  const scheduler3 = Scheduler.createScheduler({engine: slow, cache: cache3, lookahead: 0, onError: () => {}});
  const many = Array.from({length: 20}, (_, i) => [{text: `Passage ${i} has words to read aloud here.`, kind: 'prose'}]);
  const cancelling = Download.createDownload({
    engine: slow, cache: cache3, scheduler: scheduler3,
    pipelineText: text => ({spokenText: text}),
    splitSentences, groupSentences: sentences => Chunker.groupSentences(sentences),
    offsetsFor, textAt: async location => many[location] || [], count: many.length,
    voiceId: slow.id, onProgress: () => {},
  });
  const running = cancelling.start();
  await new Promise(r => setTimeout(r, 120));
  cancelling.cancel();
  const partial = await running;
  assert.equal(partial.complete, false, 'a cancelled download reports partial');
  assert(partial.totalChunks < 20, 'the job stopped before the whole book');
  assert.equal(partial.failed, 0, 'a chunk cancelled mid-synthesis is not counted as failed');

  // Character voices (round 4): when the pipeline hands back its own
  // chunks, the download caches them under each chunk's voice — dialogue
  // under the character's voice, narration under the narrator's — and never
  // re-makes what live narration already cached under that voice.
  const voiceCalls = [];
  const amyEngine = {id: 'piper:en_US-amy-medium', async synthesize(text) { voiceCalls.push(['amy', text]); return wav(); }};
  const narratorEngine = {id: 'piper:en_US-lessac-medium', async synthesize(text) { voiceCalls.push(['narrator', text]); return wav(); }};
  const engines = {'piper:en_US-lessac-medium': narratorEngine, 'piper:en_US-amy-medium': amyEngine};
  const cache4 = Cache.createCache(memoryStore());
  const scheduler4 = Scheduler.createScheduler({engine: narratorEngine, cache: cache4, engineFor: voiceId => engines[voiceId], lookahead: 0, onError: () => {}});
  const dialogue = [
    [{text: 'Elizabeth walked into the garden. "It is a fine morning," she said.', kind: 'prose'}],
  ];
  const voicedDownload = Download.createDownload({
    engine: narratorEngine, cache: cache4, scheduler: scheduler4,
    pipelineText: text => ({
      spokenText: text,
      chunks: [
        {index: 0, text: 'Elizabeth walked into the garden.', charOffset: 0, charLength: 35, sentences: 1, speaker: null, voiceId: 'piper:en_US-lessac-medium'},
        {index: 1, text: '"It is a fine morning,"', charOffset: 36, charLength: 23, sentences: 1, speaker: 'she', voiceId: 'piper:en_US-amy-medium'},
        {index: 2, text: 'she said.', charOffset: 60, charLength: 9, sentences: 1, speaker: null, voiceId: 'piper:en_US-lessac-medium'},
      ],
    }),
    splitSentences, groupSentences: sentences => Chunker.groupSentences(sentences),
    offsetsFor, textAt: async location => dialogue[location] || [], count: dialogue.length,
    voiceId: narratorEngine.id, onProgress: () => {},
  });
  const voicedDone = await voicedDownload.start();
  assert.equal(voicedDone.complete, true);
  assert.equal(voicedDone.totalChunks, 3, 'the pipeline’s own chunks are used, not re-chunked');
  assert.equal(voicedDone.synthesized, 3);
  assert.deepEqual(voiceCalls.map(([voice]) => voice).sort(), ['amy', 'narrator', 'narrator'], 'dialogue went to the character voice, narration to the narrator voice');
  const voicedAgain = await voicedDownload.start();
  assert.equal(voicedAgain.synthesized, 0, 'a second download finds every voice cached');
  assert.equal(voicedAgain.alreadyCached, 3);

  // The job needs its pieces: a missing engine, cache, scheduler, pipeline
  // or text provider fails with a plain message, never a raw TypeError.
  assert.throws(() => Download.createDownload({}), /voice engine/);
  assert.throws(() => Download.createDownload({engine, cache: null, scheduler, pipelineText: () => ({}), splitSentences, groupSentences: Chunker.groupSentences, offsetsFor, textAt: async () => [], count: 1, voiceId: 'v'}), /audio cache/);
  assert.throws(() => Download.createDownload({engine, cache, scheduler: null, pipelineText: () => ({}), splitSentences, groupSentences: Chunker.groupSentences, offsetsFor, textAt: async () => [], count: 1, voiceId: 'v'}), /scheduler/);
  assert.throws(() => Download.createDownload({engine, cache, scheduler, pipelineText: () => ({}), splitSentences, groupSentences: Chunker.groupSentences, offsetsFor, textAt: async () => [], count: 1, voiceId: ''}), /voice id/);

  console.log('PASS: offline download synthesises only what the cache lacks, never re-downloads, skips failures and cancels cleanly.');
})().catch(error => { console.error(error); process.exit(1); });
