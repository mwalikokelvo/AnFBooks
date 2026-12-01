// Grok 2026-12 library voice extras. Expects books, booksMatching, updateBook from app.js scope.
// Prefer inlining into app.js next to booksByAuthor (see BRANCH_NOTES.md).
(function () {
  if (typeof window === 'undefined') return;

  function readingStats(period) {
    const list = typeof books !== 'undefined' ? books : (window.__tbBooks || []);
    const now = Date.now();
    const p = String(period || 'month').toLowerCase();
    let since = now - 30 * 24 * 60 * 60 * 1000;
    let label = 'the last 30 days';
    if (p.includes('week')) { since = now - 7 * 24 * 60 * 60 * 1000; label = 'the last 7 days'; }
    if (p.includes('year')) { since = now - 365 * 24 * 60 * 60 * 1000; label = 'the last year'; }
    const finished = list.filter(b => b.status === 'finished' && (b.lastRead || b.added || 0) >= since);
    const reading = list.filter(b => b.status === 'reading' || (b.progress && b.progress.percent > 0 && b.progress.percent < 100 && b.status !== 'finished'));
    const unread = list.filter(b => !(b.progress && b.progress.percent) && b.status !== 'finished');
    const titles = finished.slice(0, 3).map(b => b.title).join(', ');
    const more = finished.length > 3 ? ` and ${finished.length - 3} more` : '';
    if (!finished.length) {
      return `In ${label} you finished no books. You have ${reading.length} in progress and ${unread.length} unread.`;
    }
    return `In ${label} you finished ${finished.length}: ${titles}${more}. You still have ${reading.length} in progress.`;
  }

  function searchNotes(query) {
    const list = typeof books !== 'undefined' ? books : (window.__tbBooks || []);
    const q = String(query || '').toLowerCase().trim();
    if (!q) return 'Say what to search for in your notes.';
    const hits = list.filter(b => {
      const notes = (b.notes || '').toLowerCase();
      const tags = (b.tags || []).join(' ').toLowerCase();
      return notes.includes(q) || tags.includes(q);
    });
    if (!hits.length) return 'No notes or tags match "' + query + '".';
    const sample = hits.slice(0, 3).map(b => {
      const snippet = (b.notes || '').trim().slice(0, 60);
      return snippet ? b.title + ' (' + snippet + ((b.notes || '').length > 60 ? '\u2026' : '') + ')' : b.title;
    }).join('; ');
    const more = hits.length > 3 ? ' and ' + (hits.length - 3) + ' more' : '';
    return 'Found in ' + hits.length + ' book' + (hits.length === 1 ? '' : 's') + ': ' + sample + more + '.';
  }

  function tagBookByVoice(titleQuery, tag) {
    const list = typeof books !== 'undefined' ? books : (window.__tbBooks || []);
    const q = String(titleQuery || '').trim();
    const t = String(tag || '').trim().toLowerCase();
    if (!q) return 'Say which book to tag.';
    if (!t) return 'Say the tag to add.';
    let book = null;
    if (typeof booksMatching === 'function') book = booksMatching(q)[0];
    else {
      const ql = q.toLowerCase();
      book = list.find(b => (b.title || '').toLowerCase().includes(ql));
    }
    if (!book) return 'I found no book matching "' + q + '".';
    if (!Array.isArray(book.tags)) book.tags = [];
    if (!book.tags.map(function (x) { return String(x).toLowerCase(); }).includes(t)) book.tags.push(tag.trim());
    if (typeof updateBook === 'function') updateBook(book.id, { tags: book.tags }).catch(function () {});
    return 'Tagged ' + book.title + ' with ' + tag.trim() + '.';
  }

  window.readingStats = readingStats;
  window.searchNotes = searchNotes;
  window.tagBookByVoice = tagBookByVoice;
})();
