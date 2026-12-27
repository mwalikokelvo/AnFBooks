/* Offline-ready check: download tonight, verify before you need it.
   Lesson adopted Dec 26, 2026 from a Lastbook video study: an offline
   library only helps if it was downloaded and checked while the internet
   still worked, and its curators name their gaps instead of hiding them.
   This applies the same rule to this library, originally: check every
   book's local record on this device, name what is missing in plain
   words, and give one honest verdict. No network, nothing sent anywhere.
   Loaded on first use only, so it costs nothing on app start. */
(function (root) {
  'use strict';
  function gapsFor(book) {
    var gaps = [];
    if (!book || typeof book.title !== 'string' || !book.title.trim()) gaps.push('no title recorded');
    if (!book || typeof book.id !== 'string' || !book.id.trim()) gaps.push('no book ID recorded');
    if (!Number.isFinite(book && book.size) || book.size <= 0) gaps.push('no local file size recorded');
    if (!book || typeof book.filename !== 'string' || !book.filename.trim()) gaps.push('no file name recorded');
    if (!book || typeof book.format !== 'string' || !book.format.trim()) gaps.push('no format recorded');
    else if (!['PDF', 'EPUB', 'TXT'].includes(book.format)) gaps.push('unrecognized stored format');
    return gaps;
  }
  function check(books) {
    var list = Array.isArray(books) ? books : [];
    var ready = [], gaps = [], totalBytes = 0;
    list.forEach(function (book) {
      var found = gapsFor(book);
      if (Number.isFinite(book && book.size) && book.size > 0) totalBytes += book.size;
      if (found.length) gaps.push({ title: String((book && book.title) || 'Untitled'), gaps: found });
      else ready.push(String(book.title));
    });
    return { total: list.length, ready: ready, gaps: gaps, totalBytes: totalBytes,
      verdict: verdict(list.length, ready.length, gaps, totalBytes) };
  }
  function mb(bytes) { return bytes < 1024 ? bytes + ' B' : bytes < 1048576 ? Math.round(bytes / 1024) + ' KB'
    : (bytes / 1048576).toFixed(1) + ' MB'; }
  function verdict(total, readyCount, gaps, totalBytes) {
    if (!total) return 'Your library is empty. Add a book before going offline.';
    var head = 'Basic reader records complete: ' + readyCount + ' of ' + total +
      (total === 1 ? ' book' : ' books') + ' (' + mb(totalBytes) + ' recorded file sizes).';
    if (!gaps.length) return head + ' File contents and narration not checked. Open your books and test read-aloud with Wi-Fi off before relying on them.';
    var named = gaps.slice(0, 3).map(function (g) {
      return g.title + ' (' + g.gaps.join(', ') + ')'; }).join('; ');
    return head + ' Record gaps: ' + named +
      (gaps.length > 3 ? '; and ' + (gaps.length - 3) + ' more' : '') +
      '. File contents and narration not checked. Open your books and test read-aloud with Wi-Fi off before relying on them.';
  }
  var api = { check: check, gapsFor: gapsFor };
  root.OfflineReady = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
