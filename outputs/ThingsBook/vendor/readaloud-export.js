'use strict';
// Free read-aloud pipeline: export the cached narration audio as one file.
//
// The audio you generated is a file you own. The export walks the book
// through the same pipeline the offline download uses, reads each chunk's
// cached WAV — never synthesising, never recognising a page — and joins
// the data payloads into a single WAV file. A chunk with no cached audio
// is skipped and counted, never failing the export, so a half-downloaded
// book still exports what it has; the reader says how many passages were
// missing. MP3 encoding is not attempted here — the file is WAV, and a
// later round can encode it.
//
// WAV joining: every chunk must be a valid PCM WAV in the same format
// (channels, sample rate, bits per sample). The first chunk's fmt chunk is
// kept verbatim and the data payloads are joined; the RIFF and data sizes
// are rewritten. Extra chunks (LIST, fact) are skipped on read and dropped
// on write. A chunk that is not a WAV, or not in the first chunk's format,
// fails a direct join with a plain message; the export job instead counts
// it as missing and carries on — the cache only ever holds Piper WAVs, so
// that should not happen in the app.
const ThingsReadAloudExport = (() => {
  function asBytes(audio) {
    if (audio instanceof Uint8Array) return audio;
    if (audio && typeof audio === 'object' && typeof audio.length === 'number') return Uint8Array.from(audio);
    throw new Error('The narration audio is not a sound file.');
  }

  function ascii(view, offset) {
    return String.fromCharCode(view.getUint8(offset), view.getUint8(offset + 1), view.getUint8(offset + 2), view.getUint8(offset + 3));
  }

  // Reads one RIFF chunk header at offset; returns null past the end.
  function chunkAt(view, offset) {
    if (offset + 8 > view.byteLength) return null;
    const size = view.getUint32(offset + 4, true);
    return {id: ascii(view, offset), size, data: offset + 8};
  }

  function parseWav(audio) {
    const bytes = asBytes(audio);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.length < 12 || ascii(view, 0) !== 'RIFF' || ascii(view, 8) !== 'WAVE') {
      throw new Error('The narration audio is not a sound file.');
    }
    let fmt = null, data = null, offset = 12;
    for (;;) {
      const chunk = chunkAt(view, offset);
      if (!chunk) break;
      if (chunk.id === 'fmt ') {
        if (chunk.size < 16 || chunk.data + chunk.size > view.byteLength) throw new Error('The narration audio has a damaged header.');
        const fmtView = new DataView(bytes.buffer, bytes.byteOffset + chunk.data, chunk.size);
        fmt = {
          audioFormat: fmtView.getUint16(0, true), channels: fmtView.getUint16(2, true),
          sampleRate: fmtView.getUint32(4, true), byteRate: fmtView.getUint32(8, true),
          blockAlign: fmtView.getUint16(12, true), bitsPerSample: fmtView.getUint16(14, true),
          raw: bytes.subarray(chunk.data - 8, chunk.data + chunk.size),
        };
      } else if (chunk.id === 'data') {
        if (chunk.data + chunk.size > view.byteLength) throw new Error('The narration audio is cut short.');
        data = bytes.subarray(chunk.data, chunk.data + chunk.size);
      }
      offset = chunk.data + chunk.size + (chunk.size % 2);
    }
    if (!fmt) throw new Error('The narration audio has no sound format.');
    if (fmt.audioFormat !== 1) throw new Error('The narration audio is not plain WAV sound.');
    if (!data) throw new Error('The narration audio has no sound in it.');
    return {format: fmt, data};
  }

  function sameFormat(a, b) {
    return a.audioFormat === b.audioFormat && a.channels === b.channels && a.sampleRate === b.sampleRate
      && a.byteRate === b.byteRate && a.blockAlign === b.blockAlign && a.bitsPerSample === b.bitsPerSample;
  }

  function joinParsed(parts) {
    const first = parts[0];
    const fmtSize = first.format.raw.length - 8;
    let totalData = 0;
    for (const part of parts) {
      if (!sameFormat(part.format, first.format)) throw new Error('The cached narration audio is not all in the same format, so it cannot be joined into one file.');
      totalData += part.data.length;
    }
    // RIFF size counts everything after itself: 'WAVE' + fmt chunk + data chunk.
    const riffSize = 4 + (8 + fmtSize + (fmtSize % 2)) + (8 + totalData);
    if (riffSize > 0xffffffff) throw new Error('The narration audio is too large for one WAV file.');
    const out = new Uint8Array(12 + (8 + fmtSize + (fmtSize % 2)) + 8 + totalData);
    const view = new DataView(out.buffer);
    const writeAscii = (at, text) => { for (let i = 0; i < text.length; i++) view.setUint8(at + i, text.charCodeAt(i)); };
    writeAscii(0, 'RIFF'); view.setUint32(4, riffSize, true); writeAscii(8, 'WAVE');
    let at = 12;
    out.set(first.format.raw, at); at += first.format.raw.length;
    if (fmtSize % 2) view.setUint8(at++, 0);
    writeAscii(at, 'data'); view.setUint32(at + 4, totalData, true); at += 8;
    for (const part of parts) { out.set(part.data, at); at += part.data.length; }
    return typeof Buffer !== 'undefined' ? Buffer.from(out) : out;
  }

  function concatenateWav(chunks) {
    if (!Array.isArray(chunks) || !chunks.length) throw new Error('Nothing to export — no narration audio was given.');
    return joinParsed(chunks.map(parseWav));
  }

  function createExport(options) {
    const cache = options && options.cache;
    const pipelineText = options && options.pipelineText;
    const splitSentences = options && options.splitSentences;
    const groupSentences = options && options.groupSentences;
    const offsetsFor = options && options.offsetsFor;
    const textAt = options && options.textAt;
    const count = options && options.count;
    const voiceId = options && options.voiceId;
    const onProgress = (options && options.onProgress) || (() => {});
    if (!cache || typeof cache.get !== 'function') throw new Error('An export needs the narration audio cache.');
    if (typeof pipelineText !== 'function' || typeof splitSentences !== 'function' || typeof groupSentences !== 'function' || typeof offsetsFor !== 'function') throw new Error('An export needs the narration pipeline (clean, split, chunk).');
    if (typeof textAt !== 'function' || !Number.isInteger(count) || count < 0) throw new Error('An export needs the book text, location by location.');
    if (typeof voiceId !== 'string' || !voiceId) throw new Error('An export needs a voice id to read the cache under.');

    async function start() {
      const state = {totalChunks: 0, exportedChunks: 0, missingChunks: 0, complete: false};
      const parts = [];
      let format = null;
      for (let location = 0; location < count; location++) {
        const rows = (await textAt(location)) || [];
        state.locations = location + 1;
        for (const row of rows) {
          const pipeline = await pipelineText(row.text || '');
          const spoken = (pipeline && pipeline.spokenText) || '';
          if (!spoken.trim()) continue;
          // The reader's pipeline may hand back its own chunks (one
          // speaker per chunk, each with its voice id) — use them so the
          // export reads exactly the audio live narration plays. A pipeline
          // that only returns spoken text chunks the old way.
          const chunks = (pipeline && Array.isArray(pipeline.chunks) && pipeline.chunks.length)
            ? pipeline.chunks
            : (() => { const sentences = splitSentences(spoken); const offsets = offsetsFor(spoken, sentences); return groupSentences(sentences.map((text, i) => ({text, offset: offsets[i]}))); })();
          for (const chunk of chunks) {
            state.totalChunks++;
            const audio = await cache.get(chunk.voiceId || voiceId, chunk.text);
            if (!audio) { state.missingChunks++; continue; }
            let parsed;
            try { parsed = parseWav(audio); } catch { state.missingChunks++; continue; }
            if (!format) format = parsed.format;
            else if (!sameFormat(parsed.format, format)) { state.missingChunks++; continue; }
            parts.push(parsed);
            state.exportedChunks++;
          }
        }
        onProgress({...state, location, done: false});
      }
      state.complete = true;
      onProgress({...state, done: true});
      return {...state, wav: parts.length ? joinParsed(parts) : null};
    }

    return Object.freeze({start});
  }

  return Object.freeze({concatenateWav, createExport});
})();
if (typeof module !== 'undefined') module.exports = ThingsReadAloudExport;
