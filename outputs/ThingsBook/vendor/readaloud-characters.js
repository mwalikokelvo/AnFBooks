'use strict';
// Free read-aloud pipeline, round 4: Character Voices.
//
// ElevenReader launched distinct-voice-per-character on 2026-12-01
// (auto-cast a voice per detected character, a separate narrator, the user
// able to change each character's voice). Rebuilt here for the free offline
// engine: quoted speech is detected with its speaker attribution ("said X",
// "X said"), each character gets a distinct installed Piper voice model,
// narration keeps the narrator voice, and the user can change any
// character's voice per book. No network, no key, no metering — Piper
// models are the same .onnx files round 1 already supports, and a voice
// whose model file is not installed falls back to the narrator voice (the
// scheduler retries with the fallback voice and caches under it, so the
// cache never holds one voice's audio under another voice's key).
//
// This module only shapes text and assignments. It never touches the
// filesystem, the bridge or the page: the reader passes in its sentence
// splitter and chunker, and gets back synthesis chunks tagged with a
// speaker and a voice id. Page text is never changed.
const ThingsReadAloudCharacters = (() => {
  const NARRATOR_VOICE_ID = 'piper:en_US-lessac-medium'; // round 1 default
  // Distinct Piper voice models from rhasspy/piper-voices (en_US), in the
  // order characters are cast: the first character heard gets Amy, the next
  // Ryan, and so on, cycling when a book has more characters than voices.
  // Only the model id is stored here — the files live in the user's Piper
  // folder, as round 1's default voice does; a voice with no files installed
  // falls back to the narrator voice at synthesis time.
  const CHARACTER_VOICES = Object.freeze([
    {model: 'en_US-amy-medium', name: 'Amy'},
    {model: 'en_US-ryan-medium', name: 'Ryan'},
    {model: 'en_US-joe-medium', name: 'Joe'},
    {model: 'en_US-kristin-medium', name: 'Kristin'},
    {model: 'en_US-bryce-medium', name: 'Bryce'},
    {model: 'en_US-kathleen-low', name: 'Kathleen'},
    {model: 'en_US-hfc_female-medium', name: 'HFC female'},
    {model: 'en_US-hfc_male-medium', name: 'HFC male'},
  ]);
  const UNNAMED_SPEAKER = '__unnamed__';
  const MAX_SPEAKERS = 50;
  const MAX_NAME_LENGTH = 80;

  function voiceIdForModel(model) {
    return 'piper:' + model;
  }

  function characterVoiceIds() {
    return CHARACTER_VOICES.map(v => voiceIdForModel(v.model));
  }

  function displayName(speaker) {
    if (speaker === UNNAMED_SPEAKER) return 'Unnamed speaker';
    return speaker;
  }

  // Speech verbs that attribute a quote to a speaker. "Smiled", "nodded"
  // and other action verbs are deliberately absent here: "she smiled" is
  // not an attribution, and treating it as one would hand the line to the
  // wrong voice. A short action-verb list is used only as a last resort,
  // before a quote, when no speech verb attributes it either side
  // ("Darcy frowned. 'Indeed.'" is Darcy's line in ordinary prose).
  const VERBS = ['said', 'asked', 'replied', 'answered', 'whispered', 'shouted', 'cried', 'murmured', 'called', 'exclaimed', 'muttered', 'added', 'observed', 'remarked', 'returned', 'continued', 'began', 'went on', 'hissed', 'snapped', 'sighed', 'laughed', 'pleaded', 'insisted', 'agreed', 'announced', 'declared', 'interrupted', 'suggested', 'warned', 'promised', 'admitted', 'explained', 'repeated', 'echoed'];
  const ACTION_VERBS = ['frowned', 'smiled', 'nodded', 'turned', 'looked', 'glanced', 'paused', 'shrugged', 'gestured', 'beckoned', 'waved', 'stared', 'blinked', 'hesitated'];
  const PRONOUNS = ['he', 'she', 'they', 'i', 'we', 'you'];
  const TITLES = ['Mr', 'Mrs', 'Miss', 'Ms', 'Dr', 'Captain', 'Professor', 'Aunt', 'Uncle', 'Father', 'Mother', 'Brother', 'Sister', 'Sir', 'Madam'];
  // Words that start a sentence but are not part of a name: when two
  // capitalised words precede the verb and the first is one of these, only
  // the second is the name ("In London Elizabeth said" -> Elizabeth).
  const NON_NAMES = new Set(['The', 'A', 'An', 'In', 'On', 'At', 'But', 'And', 'Then', 'When', 'After', 'Before', 'As', 'While', 'For', 'With', 'From', 'To', 'Of', 'By', 'It', 'This', 'That', 'There', 'Here']);
  const WORD = '[\\p{L}’\'\\-]*';
  const TITLE_PATTERN = '(?:(?:' + TITLES.join('|') + ')\\.?\\s+)?';
  const NAME_PATTERN = TITLE_PATTERN + '\\p{Lu}' + WORD + '(?:\\s+\\p{Lu}' + WORD + ')?'; // \p{Lu}: accented capitals too (Élodie)
  // Case-sensitive throughout, so \p{Lu} really means a capital letter: the
  // verb and pronoun alternatives carry both cases instead of an "i" flag,
  // which would make it match lowercase too.
  const capitalised = word => word.charAt(0).toUpperCase() + word.slice(1);
  const eitherCase = words => words.map(w => w + '|' + capitalised(w)).join('|');
  const VERB_PATTERN = '(?:' + eitherCase(VERBS) + ')';
  const ACTION_PATTERN = '(?:' + eitherCase(ACTION_VERBS) + ')';
  const PRONOUN_PATTERN = '(?:' + eitherCase(PRONOUNS) + ')';
  // Attribution after the quote: "…," said Elizabeth. / "…" Elizabeth said.
  const THE = '(?:[Tt]he\\s+)?';
  const AFTER_VERB_FIRST = new RegExp('^\\s*[,;]?\\s*(?:—\\s*)?' + VERB_PATTERN + '\\s+' + THE + '(' + NAME_PATTERN + '|' + PRONOUN_PATTERN + ')\\b', 'u');
  const AFTER_NAME_FIRST = new RegExp('^\\s*[,;]?\\s*(?:—\\s*)?(' + NAME_PATTERN + '|' + PRONOUN_PATTERN + ')\\s+' + VERB_PATTERN + '\\b', 'u');
  // Attribution before the quote: Elizabeth said, "…" / He whispered: "…"
  const BEFORE = new RegExp(THE + '(' + NAME_PATTERN + '|' + PRONOUN_PATTERN + ')\\s+' + VERB_PATTERN + '\\s*[:,]?\\s*$', 'u');
  const BEFORE_ACTION = new RegExp('(' + NAME_PATTERN + ')\\s+' + ACTION_PATTERN + '\\s*[.!?]?\\s*$', 'u');

  function cleanName(raw) {
    if (typeof raw !== 'string') return null;
    let name = raw.trim().replace(/\s+/g, ' ').replace(/[.,;:!?]+$/, '');
    if (!name || name.length > MAX_NAME_LENGTH) return null;
    const lower = name.toLowerCase();
    if (PRONOUNS.includes(lower)) return lower === 'i' ? 'I' : lower;
    // A two-word match whose first word cannot be a name keeps only the
    // second word; a title stays attached ("Mr. Darcy", not "Darcy").
    const parts = name.split(' ');
    if (parts.length === 2 && NON_NAMES.has(parts[0])) name = parts[1];
    if (parts.length === 2 && parts[0].toLowerCase() === 'the') name = parts[1];
    if (parts.length > 2) {
      // A title plus two words ("Captain Mary Bennet") is not a name we can
      // trust; keep the last two words.
      name = parts.slice(-2).join(' ');
      if (NON_NAMES.has(name.split(' ')[0])) name = name.split(' ')[1];
    }
    return name || null;
  }

  // Two named speakers joined by "and" on either side of the quote: nobody single to cast, so narration.
  const JOINT_AFTER = new RegExp('^\\s*[,;]?\\s*(?:' + NAME_PATTERN + '\\s+and\\s+' + NAME_PATTERN + '\\s+' + VERB_PATTERN + '|' + VERB_PATTERN + '\\s+' + NAME_PATTERN + '\\s+and\\s+' + NAME_PATTERN + ')\\b', 'u');
  const JOINT_BEFORE = new RegExp(NAME_PATTERN + '\\s+and\\s+' + NAME_PATTERN + '\\s+' + VERB_PATTERN + '\\s*[:,]?\\s*$', 'u');
  function jointSpeakers(afterText, beforeText) {
    return JOINT_BEFORE.test(String(beforeText || '')) || JOINT_AFTER.test(String(afterText || ''));
  }
  // A speech verb right beside the quote, with or without a name it can read.
  const VERB_NEXT_AFTER = new RegExp('^\\s*[,;:.!?]?\\s*(?:—\\s*)?(?:' + VERB_PATTERN + '\\b|(?:' + PRONOUN_PATTERN + '|' + NAME_PATTERN + ')\\s+' + VERB_PATTERN + '\\b)', 'u');
  const VERB_NEXT_BEFORE = new RegExp('\\b' + VERB_PATTERN + '\\s*[:,]?\\s*$', 'u');
  const INNER_PUNCTUATION = /[.,!?;:…]/;
  // Kelvin approved Dec 13 2026: a quote is dialogue only next to a speech verb or with sentence
  // punctuation inside it, so a quoted title such as "Emma" stays narration.
  function isDialogue(inner, afterText, beforeText) {
    return INNER_PUNCTUATION.test(inner) || VERB_NEXT_AFTER.test(String(afterText || '')) || VERB_NEXT_BEFORE.test(String(beforeText || ''));
  }

  function speakerFromAttribution(afterText, beforeText) {
    const after = String(afterText || '');
    const before = String(beforeText || '');
    // A lead-in right before the quote ("Jane said, "…"") wins: text after
    // the quote may be the next quote's lead-in ("… He said, "Hi."").
    let hit = BEFORE.exec(before);
    if (hit) return cleanName(hit[1]);
    hit = AFTER_VERB_FIRST.exec(after) || AFTER_NAME_FIRST.exec(after);
    if (hit) return cleanName(hit[1]);
    // Last resort only: a character doing something right before the quote
    // ("Darcy frowned. 'Indeed.'"). The name may be a pronoun ("He
    // paused. 'Hello.'"), which is still the best guess available.
    hit = BEFORE_ACTION.exec(before);
    if (hit) return cleanName(hit[1]);
    return null;
  }

  // Split text into segments that exactly partition it: narration
  // (speaker null) and quoted speech (speaker a name, a pronoun, or the
  // unnamed marker). A quote with no attribution keeps the most recent
  // attributed speaker in this passage — the usual fiction convention that
  // a speaker carries on until another one speaks — and a quote with no
  // speaker at all yet is the unnamed speaker, who still gets a voice of
  // their own so dialogue never sounds like narration.
  function detectSegments(input) {
    const text = String(input ?? '');
    const segments = [];
    let cursor = 0;
    let scan = 0;
    let lastSpeaker = null;
    const push = (start, end, speaker) => {
      if (end <= start) return;
      segments.push({text: text.slice(start, end), start, end, speaker});
    };
    const isLetter = ch => ch !== undefined && /[\p{L}\p{N}]/u.test(ch);
    const findOpen = from => {
      let best = null;
      for (let i = from; i < text.length; i++) {
        const ch = text[i];
        let close = null, single = false;
        if (ch === '"') close = '"';
        else if (ch === '“') close = '”';
        else if ((ch === "'" || ch === '‘') && !isLetter(text[i - 1])) { close = ch === "'" ? "'" : '’'; single = true; }
        if (!close) continue;
        // A closing single quote is not an apostrophe inside a word (Darcy's), except a plural possessive (Jones').
        let at = text.indexOf(close, i + 1);
        while (single && at > 0 && isLetter(text[at + 1])) at = text.indexOf(close, at + 1);
        if (at < 0) { if (single) continue; return null; }
        best = {at: i, close, end: at};
        break;
      }
      return best;
    };
    while (cursor < text.length) {
      const openAt = findOpen(scan);
      if (!openAt || openAt.end < 0) break;
      const closeAt = openAt.end;
      const inner = text.slice(openAt.at + 1, closeAt);
      const after = text.slice(closeAt + 1, closeAt + 121);
      const before = text.slice(Math.max(0, openAt.at - 121), openAt.at);
      if (!isDialogue(inner, after, before)) {
        // Not dialogue: leave it inside the narration around it.
        scan = closeAt + 1;
        continue;
      }
      push(cursor, openAt.at, null);
      if (jointSpeakers(after, before)) {
        push(openAt.at, closeAt + 1, null);
        cursor = closeAt + 1;
        scan = cursor;
        continue;
      }
      const named = speakerFromAttribution(after, before);
      const speaker = named || lastSpeaker || UNNAMED_SPEAKER;
      if (named) lastSpeaker = named;
      push(openAt.at, closeAt + 1, speaker);
      cursor = closeAt + 1;
      scan = cursor;
    }
    push(cursor, text.length, null);
    return segments;
  }

  function collectSpeakers(segments) {
    const seen = [];
    for (const segment of Array.isArray(segments) ? segments : []) {
      if (segment && typeof segment.speaker === 'string' && segment.speaker && !seen.includes(segment.speaker)) seen.push(segment.speaker);
    }
    return seen;
  }

  function isKnownVoice(voiceId, voices, narratorVoiceId) {
    return voiceId === narratorVoiceId || (Array.isArray(voices) && voices.includes(voiceId));
  }

  // Cast every speaker to a voice: a saved per-book assignment wins when it
  // names a voice from the catalogue (or the narrator voice, deliberately);
  // the rest take the next free catalogue voice in order, cycling when a
  // book has more characters than voices. Deterministic: the same speakers
  // in the same order always cast the same way.
  function assignVoices(speakers, options) {
    const voices = (options && Array.isArray(options.voices) && options.voices.length ? options.voices : characterVoiceIds());
    const narratorVoiceId = (options && options.narratorVoiceId) || NARRATOR_VOICE_ID;
    const saved = (options && options.saved) || {};
    const assigned = {};
    const used = new Set();
    // Every saved voice is taken, even for a speaker who does not speak in
    // this passage: casting runs per passage, and without this two passages
    // would give the first voice to two different characters.
    for (const voiceId of Object.values(saved)) {
      if (typeof voiceId === 'string' && isKnownVoice(voiceId, voices, narratorVoiceId)) used.add(voiceId);
    }
    for (const speaker of Array.isArray(speakers) ? speakers : []) {
      if (typeof speaker !== 'string' || !speaker) continue;
      const wanted = saved[speaker];
      if (typeof wanted === 'string' && isKnownVoice(wanted, voices, narratorVoiceId)) {
        assigned[speaker] = wanted;
      }
    }
    let next = 0;
    for (const speaker of Array.isArray(speakers) ? speakers : []) {
      if (typeof speaker !== 'string' || !speaker || assigned[speaker]) continue;
      let pick = null;
      for (let i = 0; i < voices.length; i++) {
        const candidate = voices[(next + i) % voices.length];
        if (!used.has(candidate)) { pick = candidate; next = (next + i + 1) % voices.length; break; }
      }
      if (!pick) { pick = voices[next % voices.length]; next = (next + 1) % voices.length; }
      assigned[speaker] = pick;
      used.add(pick);
    }
    return {narrator: narratorVoiceId, voices: assigned};
  }

  function voiceFor(speaker, assignment) {
    if (!assignment) return NARRATOR_VOICE_ID;
    if (typeof speaker !== 'string' || !speaker) return assignment.narrator || NARRATOR_VOICE_ID;
    return assignment.voices[speaker] || assignment.narrator || NARRATOR_VOICE_ID;
  }

  // Keep only usable stored assignments: a named speaker, a voice from the
  // catalogue or the narrator voice, at most 50 speakers. Anything else is
  // dropped, never guessed at.
  function normalizeAssignments(saved, options) {
    const voices = (options && Array.isArray(options.voices) && options.voices.length ? options.voices : characterVoiceIds());
    const narratorVoiceId = (options && options.narratorVoiceId) || NARRATOR_VOICE_ID;
    const out = {};
    if (!saved || typeof saved !== 'object') return out;
    for (const [speaker, voiceId] of Object.entries(saved)) {
      if (Object.keys(out).length >= MAX_SPEAKERS) break;
      const name = typeof speaker === 'string' ? speaker.trim() : '';
      if (!name || name.length > MAX_NAME_LENGTH) continue;
      if (typeof voiceId !== 'string' || !isKnownVoice(voiceId, voices, narratorVoiceId)) continue;
      out[name] = voiceId;
    }
    return out;
  }

  // Split spoken text into synthesis chunks, one speaker per chunk: the
  // text is segmented by speaker, each segment is split into sentences,
  // and sentences are grouped into chunks per unbroken run of the same
  // speaker — so a chunk never mixes the narrator with a character, or two
  // characters. Text with no dialogue groups exactly as the round-1
  // pipeline did (one run, same chunker call). Every chunk carries its
  // speaker and voice id; offsets stay in spoken-text coordinates, so the
  // reading position, the word highlight and bookmarks keep working.
  function voiceChunks(spokenText, options) {
    const text = String(spokenText ?? '');
    const sentenceSplit = options && options.sentenceSplit;
    const groupSentences = options && options.groupSentences;
    const offsetsFor = options && options.offsetsFor;
    if (typeof sentenceSplit !== 'function' || typeof groupSentences !== 'function' || typeof offsetsFor !== 'function') {
      throw new Error('Character voices need the narration pipeline (split, chunk, offsets).');
    }
    const narratorVoiceId = (options && options.narratorVoiceId) || NARRATOR_VOICE_ID;
    const voices = (options && Array.isArray(options.voices) && options.voices.length ? options.voices : characterVoiceIds());
    const segments = detectSegments(text);
    const speakers = collectSpeakers(segments);
    const assignment = assignVoices(speakers, {voices, narratorVoiceId, saved: (options && options.saved) || {}});
    const tagged = [];
    for (const segment of segments) {
      const sentences = sentenceSplit(segment.text).filter(s => typeof s === 'string' && s.trim());
      if (!sentences.length) continue;
      const offsets = offsetsFor(segment.text, sentences);
      for (let i = 0; i < sentences.length; i++) {
        tagged.push({text: sentences[i], offset: segment.start + (Number.isInteger(offsets[i]) ? offsets[i] : 0), speaker: segment.speaker});
      }
    }
    const chunks = [];
    let run = null;
    const flush = () => {
      if (!run || !run.length) return;
      const grouped = groupSentences(run.map(item => ({text: item.text, offset: item.offset})));
      for (const chunk of grouped) {
        chunk.speaker = run[0].speaker;
        chunk.voiceId = voiceFor(run[0].speaker, assignment);
        chunk.index = chunks.length;
        chunks.push(chunk);
      }
      run = null;
    };
    for (const item of tagged) {
      if (run && run[0].speaker !== item.speaker) flush();
      if (!run) run = [];
      run.push(item);
    }
    flush();
    return {chunks, speakers, assignment, segments};
  }

  return Object.freeze({
    NARRATOR_VOICE_ID, CHARACTER_VOICES, UNNAMED_SPEAKER,
    voiceIdForModel, characterVoiceIds, displayName,
    detectSegments, collectSpeakers, assignVoices, voiceFor,
    normalizeAssignments, voiceChunks,
  });
})();
if (typeof module !== 'undefined') module.exports = ThingsReadAloudCharacters;
