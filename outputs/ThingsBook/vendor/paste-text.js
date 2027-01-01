'use strict';
/* Paste text / transcript to library (original, lazy-loaded on first
   Add-books open; zero eager bytes).
   The missing front door between "paste a link" (link-audiobook.js) and
   file import: text the user owns, public-domain text, or a transcript
   they may legally keep becomes a normal encrypted TXT book through the
   existing import queue, so the reader's Read & Listen (chunked
   narration, sentence highlight, checkpoint resume) works unchanged.
   Nothing is fetched and nothing leaves the device. Rights are asked
   plainly; "not sure" is refused, never guessed. Voice-pack rule is
   untouched: no substitute speaks under a pack name (Burt is the
   standard, pack narration stays preview/pre-render only until the
   user's ears pass it). */
(function (root) {
  var MAX_CHARS = 2000000; // ~2 MB of text; file import caps at 100 MB
  var CHUNK_CAP = 1800; // under common free-box limits (e.g. 2,000 chars)
  var RIGHTS = ['mine', 'public-domain', 'licensed'];

  // Strip transcript timestamps ([00:01], 00:01:23, 1:23) at line starts
  // and WebVTT cue timing lines; keep the words and paragraph breaks.
  function cleanTranscript(raw) {
    var stripped = 0;
    var rawLines = String(raw || '').replace(/\r\n?/g, '\n').split('\n');
    var lines = rawLines.map(function (line, i) {
      var t = line.trim();
      // A numeric line is a cue identifier only when a timing line
      // follows it; numeric dialogue ("42") is spoken text, kept.
      var next = (rawLines[i + 1] || '').trim();
      if (/^WEBVTT\b/.test(t) ||
          (/^\d+$/.test(t) && /^\d{1,2}:\d{2}(:\d{2})?([.,]\d+)?\s*-->/.test(next))) { stripped++; return ''; }
      if (/^\d{1,2}:\d{2}(:\d{2})?([.,]\d+)?\s*-->\s*\d{1,2}:\d{2}/.test(t)) { stripped++; return ''; }
      // Bracketed, HH:MM:SS, or MM:SS with a dash/colon separator only:
      // a prose line starting "3:45 was the time" is never eaten.
      var m = t.match(/^(?:\[\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?\]|\(\d{1,2}:\d{2}(?::\d{2})?\)|\d{1,2}:\d{2}:\d{2}(?:[.,]\d+)?|\d{1,2}:\d{2}\s*[-–—:])\s*(.*)$/);
      if (m && m[1]) { stripped++; return m[1]; }
      return line.replace(/\s+$/, '');
    });
    var text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    return { text: text, strippedTimestamps: stripped };
  }

  // Sentence-aware narration chunks: the queue the reader will speak,
  // counted before import so a long paste is never a surprise.
  function narrationChunks(text, cap) {
    cap = Math.max(200, Math.min(10000, Number(cap) || CHUNK_CAP));
    var clean = String(text || '').trim();
    if (!clean) return [];
    // Split lines first, then sentences per line: an unpunctuated line
    // is consumed whole by the second alternative, so preview stays
    // linear instead of rescanning the line at every position.
    var sentences = [];
    clean.split('\n').forEach(function (line) {
      if (!line.trim()) { sentences.push('\n'); return; }
      var parts = line.match(/[^.!?…]+[.!?…]+["')\]]*\s*|[^.!?…]+$/g);
      if (parts) sentences.push.apply(sentences, parts);
    });
    if (!sentences.length) sentences = [clean];
    var chunks = [], cur = '';
    function push() { if (cur.trim()) chunks.push(cur.trim()); cur = ''; }
    sentences.forEach(function (s) {
      if (s.length > cap) {
        push();
        var rest = s.trim();
        while (rest.length > cap) {
          var cut = rest.lastIndexOf(' ', cap);
          if (cut < cap * 0.5) cut = cap;
          chunks.push(rest.slice(0, cut).trim());
          rest = rest.slice(cut).trim();
        }
        cur = rest;
      } else if ((cur + s).length > cap) { push(); cur = s; }
      else cur += s;
    });
    push();
    return chunks;
  }

  function validate(input) {
    input = input || {};
    var errors = [];
    var cleaned = cleanTranscript(input.text);
    if (!cleaned.text) errors.push('Paste some text first.');
    if (cleaned.text.length > MAX_CHARS) errors.push('That paste is over ' + MAX_CHARS.toLocaleString() + ' characters. Import it as a TXT file instead.');
    if (RIGHTS.indexOf(input.rights) === -1)
      errors.push('Choose whose text this is: yours, public domain, or licensed to you. If you are not sure, do not add it here.');
    var title = String(input.title || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!title) title = (cleaned.text.split('\n').find(function (l) { return l.trim(); }) || 'Pasted text').trim().slice(0, 80);
    var chunks = narrationChunks(cleaned.text);
    return { ok: errors.length === 0, errors: errors, title: title, text: cleaned.text,
      strippedTimestamps: cleaned.strippedTimestamps, chunkCount: chunks.length,
      words: cleaned.text ? cleaned.text.split(/\s+/).length : 0 };
  }

  // The stored book: title first line (TXT import reads it), then text.
  function bookText(v) { return v.title + '\n\n' + v.text + '\n'; }
  function fileName(title) {
    var slug = String(title || 'pasted-text').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60);
    return (slug || 'pasted-text') + '.txt';
  }

  var api = { cleanTranscript: cleanTranscript, narrationChunks: narrationChunks,
    validate: validate, bookText: bookText, fileName: fileName, MAX_CHARS: MAX_CHARS, CHUNK_CAP: CHUNK_CAP };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.ThingsPasteText = api;

  /* Browser wiring: ids live in the upload dialog (index.html). Adding
     hands a real .txt File to the existing encrypted import queue. */
  function wire() {
    var btn = document.getElementById('paste-add');
    if (!btn || btn.dataset.wired) return;
    btn.dataset.wired = '1';
    var area = document.getElementById('paste-text');
    var rights = document.getElementById('paste-rights');
    var status = document.getElementById('paste-status');
    function preview() {
      var v = validate({ text: area.value, rights: rights.value, title: document.getElementById('book-title').value });
      status.textContent = !area.value.trim() ? '' :
        v.words.toLocaleString() + ' words · ' + v.chunkCount + ' narration chunk' + (v.chunkCount === 1 ? '' : 's') +
        (v.strippedTimestamps ? ' · ' + v.strippedTimestamps + ' timestamp line' + (v.strippedTimestamps === 1 ? '' : 's') + ' removed' : '') +
        '. Open it after import and press Read aloud: the sentence being spoken is highlighted and it resumes where you stopped.';
      return v;
    }
    area.addEventListener('input', preview);
    rights.addEventListener('change', preview);
    document.getElementById('upload-dialog').addEventListener('close', function () {
      area.value = ''; status.textContent = ''; // never leave pasted text sitting in the dialog
    });
    btn.addEventListener('click', function () {
      if (document.getElementById('save-book').disabled) {
        document.getElementById('upload-error').textContent = 'Wait for the current import to finish, then add the pasted text.';
        return;
      }
      var v = preview();
      var error = document.getElementById('upload-error');
      if (!v.ok) { error.textContent = v.errors.join(' '); return; }
      error.textContent = '';
      var file = new File([bookText(v)], fileName(v.title), { type: 'text/plain' });
      var transfer = new DataTransfer();
      transfer.items.add(file);
      var picker = document.getElementById('book-files');
      picker.files = transfer.files;
      picker.dispatchEvent(new Event('change'));
      if (!document.getElementById('book-title').value.trim())
        document.getElementById('book-title').value = v.title;
      area.value = ''; // pasted text now lives only in the encrypted book
      status.textContent = '';
      document.getElementById('upload-form').requestSubmit();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})(typeof window !== 'undefined' ? window : globalThis);
