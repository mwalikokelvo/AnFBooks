'use strict';
// Free read-aloud pipeline, round 4: Character Voices — speaker detection,
// casting and one-speaker-per-chunk splitting.
const assert = require('assert/strict');
const path = require('path');
const Characters = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-characters.js'));
const Chunker = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-chunker.js'));

// The reader's chunkOffsets, in the same shape the reader passes in.
const offsetsFor = (text, sentences) => { const offsets = []; let from = 0; for (const s of sentences) { const at = text.indexOf(s.slice(0, 40), from); offsets.push(at >= 0 ? at : from); from = (at >= 0 ? at : from) + Math.max(1, s.length - 2); } return offsets; };
// Sentences are already split in the fixtures, so the splitter just returns
// them whole; the module never re-splits text itself.
const splitSentences = text => [text].filter(Boolean);
const groupSentences = items => Chunker.groupSentences(items);
const voiceChunks = (text, options) => Characters.voiceChunks(text, {sentenceSplit: splitSentences, groupSentences, offsetsFor, ...(options || {})});

(async () => {
  // Quoted speech is detected with its speaker, from either side of the
  // quote, and the surrounding narration stays the narrator's.
  const said = Characters.detectSegments('Elizabeth walked in. "It is a fine morning," she said. "Shall we walk?"');
  assert.deepEqual(said.map(s => s.speaker), [null, 'she', null, 'she'], 'she said, then an unattributed quote keeps the speaker');
  assert.equal(said[1].text, '"It is a fine morning,"');
  assert.equal(said[0].text, 'Elizabeth walked in. ');
  const before = Characters.detectSegments('He whispered: "Do not tell anyone." Then he left.');
  assert.equal(before[1].speaker, 'he', 'a name before the quote attributes it');
  const titled = Characters.detectSegments('"I cannot agree," said Mr. Darcy. "You must be mistaken."');
  assert.deepEqual(titled.map(s => s.speaker), ['Mr. Darcy', null, 'Mr. Darcy'], 'a titled name attributes, and the next quote continues');
  const curly = Characters.detectSegments('“Hello,” said Elizabeth. “How are you?” Darcy smiled. “Very well.”');
  assert.deepEqual(curly.map(s => s.speaker), ['Elizabeth', null, 'Elizabeth', null, 'Darcy'], 'curly quotes work, and an action before a quote names its speaker');
  const action = Characters.detectSegments('Darcy frowned. "Indeed."');
  assert.equal(action[1].speaker, 'Darcy', 'a named character acting before a quote speaks it');
  const plain = Characters.detectSegments('The garden was quiet. No one spoke at all.');
  assert.deepEqual(plain.map(s => s.speaker), [null], 'text with no dialogue is all narration');
  assert.deepEqual(plain[0], {text: 'The garden was quiet. No one spoke at all.', start: 0, end: 'The garden was quiet. No one spoke at all.'.length, speaker: null});
  const unnamed = Characters.detectSegments('"Hello there."');
  assert.equal(unnamed[0].speaker, Characters.UNNAMED_SPEAKER, 'a quote with no speaker at all is the unnamed speaker, not the narrator');
  const unclosed = Characters.detectSegments('She said "hello and walked on.');
  assert.deepEqual(unclosed.map(s => s.speaker), [null], 'an unclosed quote is prose, not dialogue');
  // A sentence-ending word is not mistaken for a name: "In London,
  // Elizabeth said" attributes to Elizabeth, not "London Elizabeth".
  const sentenceStart = Characters.detectSegments('In London, Elizabeth said, "We shall go."');
  assert.equal(sentenceStart[1].speaker, 'Elizabeth');
  // An action verb is not an attribution: "she smiled" hands nothing over.
  const smile = Characters.detectSegments('"Hello." Elizabeth smiled. "Goodbye," she said.');
  assert.deepEqual(smile.map(s => s.speaker), [Characters.UNNAMED_SPEAKER, null, 'she', null], 'a smile is not an attribution; the later quote is hers');
  // Segments exactly partition the text: no gaps, no overlaps.
  for (const text of ['Elizabeth walked in. "Hello," she said.', '"One." "Two," said Darcy. "Three."']) {
    const segments = Characters.detectSegments(text);
    assert.equal(segments.map(s => s.text).join(''), text, 'segments rejoin to the text');
    let at = 0;
    for (const segment of segments) { assert.equal(segment.start, at); at = segment.end; }
    assert.equal(at, text.length);
  }

  // Casting: the first characters heard take the catalogue voices in order,
  // a saved per-book assignment wins, and more characters than voices cycle.
  const speakers = ['she', 'Mr. Darcy', 'Elizabeth'];
  const cast = Characters.assignVoices(speakers, {});
  assert.equal(cast.narrator, 'piper:en_US-lessac-medium', 'narration keeps the round-1 narrator voice');
  assert.equal(cast.voices.she, 'piper:en_US-amy-medium', 'the first character gets the first voice');
  assert.equal(cast.voices['Mr. Darcy'], 'piper:en_US-ryan-medium', 'the second character gets the second voice');
  assert.notEqual(cast.voices.Elizabeth, cast.voices.she, 'two characters never share a voice while voices remain');
  const saved = Characters.assignVoices(speakers, {saved: {Elizabeth: 'piper:en_US-joe-medium'}});
  assert.equal(saved.voices.Elizabeth, 'piper:en_US-joe-medium', 'a saved assignment wins');
  assert.equal(saved.voices.she, 'piper:en_US-amy-medium', 'the other characters are unaffected');
  const savedNarrator = Characters.assignVoices(speakers, {saved: {Elizabeth: 'piper:en_US-lessac-medium'}});
  assert.equal(savedNarrator.voices.Elizabeth, 'piper:en_US-lessac-medium', 'a character may deliberately take the narrator voice');
  // Casting runs per passage, so a voice saved for a character who does not
  // speak in this passage still counts as taken: the next character gets
  // the next voice, not the first one again.
  const laterPassage = Characters.assignVoices(['Mr. Darcy'], {saved: {she: 'piper:en_US-amy-medium'}});
  assert.equal(laterPassage.voices['Mr. Darcy'], 'piper:en_US-ryan-medium', 'a saved voice for an absent speaker is still taken');
  const savedBogus = Characters.assignVoices(speakers, {saved: {Elizabeth: 'piper:en_US-not-a-voice'}});
  assert.notEqual(savedBogus.voices.Elizabeth, 'piper:en_US-not-a-voice', 'a saved voice outside the catalogue is ignored, never used');
  const many = Characters.assignVoices(Array.from({length: 10}, (_, i) => 'Speaker' + i), {});
  assert.equal(new Set(Object.values(many.voices)).size, 8, 'eight voices cover ten characters by cycling, not by inventing a ninth');
  assert.deepEqual(Characters.assignVoices(speakers, {}), cast, 'casting is deterministic');
  // Stored assignments are cleaned on the way in, never guessed at.
  assert.deepEqual(Characters.normalizeAssignments({Elizabeth: 'piper:en_US-amy-medium', '': 'piper:en_US-ryan-medium', Darcy: 'not-a-voice', she: 42}, {}), {Elizabeth: 'piper:en_US-amy-medium'}, 'only a named speaker with a catalogue voice survives');
  assert.deepEqual(Characters.normalizeAssignments(null, {}), {}, 'no stored assignments is an empty casting');
  assert.equal(Characters.voiceFor(null, cast), 'piper:en_US-lessac-medium', 'narration always gets the narrator voice');
  assert.equal(Characters.voiceFor('she', cast), 'piper:en_US-amy-medium');
  assert.equal(Characters.displayName(Characters.UNNAMED_SPEAKER), 'Unnamed speaker');

  // One speaker per chunk: narration and dialogue never share a chunk, and
  // each chunk carries its voice — while text with no dialogue groups
  // exactly as the round-1 chunker did.
  const mixed = voiceChunks('Elizabeth walked into the garden. "It is a fine morning," she said. "Shall we walk?" The garden was quiet.');
  assert.deepEqual(mixed.chunks.map(c => [c.speaker, c.voiceId]), [
    [null, 'piper:en_US-lessac-medium'],
    ['she', 'piper:en_US-amy-medium'],
    [null, 'piper:en_US-lessac-medium'],
    ['she', 'piper:en_US-amy-medium'],
    [null, 'piper:en_US-lessac-medium'],
  ], 'each chunk has one speaker and that speaker’s voice');
  assert.deepEqual(mixed.speakers, ['she'], 'only the speakers are listed, not the narrator');
  assert.ok(mixed.chunks.every((c, i) => c.index === i), 'chunk indexes run in order');
  // Chunks still partition the spoken text in order, with exact offsets, so
  // the reading position and the highlight keep working.
  let at = 0;
  for (const chunk of mixed.chunks) { assert.ok(chunk.charOffset >= at, 'chunks stay in order'); at = chunk.charOffset + chunk.charLength; }
  const narrated = voiceChunks('The garden was quiet. No one spoke at all.');
  assert.equal(narrated.chunks.length, 1, 'a passage with no dialogue is one chunk, as before');
  assert.equal(narrated.chunks[0].voiceId, 'piper:en_US-lessac-medium');
  assert.equal(narrated.chunks[0].text, 'The garden was quiet. No one spoke at all.');
  // A saved assignment changes the chunk's voice, and a new speaker is cast
  // from the next free voice, not from the saved speaker's voice.
  const reassigned = voiceChunks('"Hello," said Elizabeth. "Good day," said Darcy.', {saved: {Elizabeth: 'piper:en_US-joe-medium'}});
  assert.deepEqual(reassigned.chunks.filter(c => c.speaker).map(c => [c.speaker, c.voiceId]), [['Elizabeth', 'piper:en_US-joe-medium'], ['Darcy', 'piper:en_US-amy-medium']]);
  // The pipeline pieces are required, with a plain message, never a raw TypeError.
  assert.throws(() => Characters.voiceChunks('Hello.', {}), /narration pipeline/);

  console.log('PASS: character voices detect speakers and attributions, cast them to distinct free voices, and split narration into one-speaker chunks.');
})().catch(error => { console.error(error); process.exit(1); });
