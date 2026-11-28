/** Library voice extras for AnF Books: search, streaks, and "what was I reading" enhancements. */

(function (global) {
  'use strict';

  /** Voice-friendly library search summary. */
  function voiceSearchLibrary(query, books) {
    const q = (query || '').toLowerCase().trim();
    if (!q) return 'Say a title, author or series to search the library.';
    const hits = (books || []).filter(b =>
      (b.title || '').toLowerCase().includes(q) ||
      (b.author || '').toLowerCase().includes(q) ||
      (b.series || '').toLowerCase().includes(q)
    ).slice(0, 3);
    if (!hits.length) return `No books matched "${query}".`;
    return `Found ${hits.length}: ${hits.map(b => `${b.title} by ${b.author || 'unknown'}`).join('; ')}.`;
  }

  /** Simple reading streak counter from last-read dates. */
  function readingStreak(books) {
    const dates = (books || [])
      .map(b => b.lastRead)
      .filter(Boolean)
      .map(d => new Date(d).toDateString())
      .sort();
    if (!dates.length) return 0;
    let streak = 1;
    for (let i = dates.length - 1; i > 0; i--) {
      const curr = new Date(dates[i]);
      const prev = new Date(dates[i - 1]);
      const diff = (curr - prev) / (1000 * 60 * 60 * 24);
      if (diff <= 1.5) streak++;
      else break;
    }
    return streak;
  }

  /** Enhanced "what was I reading" with progress. */
  function whatWasIReadingWithProgress(continueBook) {
    if (!continueBook) return 'You have no book currently in progress.';
    const pct = Math.round((continueBook.progress || 0) * 100);
    return `You were reading ${continueBook.title} by ${continueBook.author || 'unknown'}, about ${pct} percent complete.`;
  }

  global.LibraryVoiceExtras = {
    voiceSearchLibrary,
    readingStreak,
    whatWasIReadingWithProgress,
  };
})(typeof window !== 'undefined' ? window : globalThis);
