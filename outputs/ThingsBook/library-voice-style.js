/**
 * Library Voice Style Features for AnF Books (formerly ThingsBook).
 * Three positive capabilities:
 * 1. Enhanced "what was I reading" with progress details.
 * 2. Voice reading stats (books finished / unfinished this week, time spent estimate).
 * 3. Voice shelf management helpers (list, suggest move).
 *
 * Style features fitting a book library. Local-only, no telemetry.
 * Exposed on window for voice assistant / script use, matching existing pattern.
 */
(function () {
  'use strict';

  function getLibraryBooks() {
    // Placeholder: real implementation reads from encrypted local store.
    // In production wire to existing library API.
    return window.__anfBooksLibrary || [];
  }

  window.whatWasIReadingDetailed = function () {
    const books = getLibraryBooks();
    const current = books.find((b) => b.lastOpened && !b.finished) || books[0];
    if (!current) return 'You have no books in the library yet.';
    const progress = current.progressPercent != null ? Math.round(current.progressPercent) + ' percent' : 'unknown progress';
    const shelf = current.shelf || 'the default shelf';
    return `You were reading ${current.title}${current.author ? ' by ' + current.author : ''}, at ${progress}, on ${shelf}.`;
  };

  window.readingStatsThisWeek = function () {
    const books = getLibraryBooks();
    const now = Date.now();
    const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
    const finished = books.filter((b) => b.finishedAt && b.finishedAt > weekAgo).length;
    const opened = books.filter((b) => b.lastOpened && b.lastOpened > weekAgo).length;
    return `This week you finished ${finished} book${finished === 1 ? '' : 's'} and opened ${opened}. Keep going.`;
  };

  window.suggestShelfMove = function (bookQuery) {
    const books = getLibraryBooks();
    const match = books.find((b) => (b.title || '').toLowerCase().includes((bookQuery || '').toLowerCase()));
    if (!match) return 'I could not find that book.';
    const shelves = [...new Set(books.map((b) => b.shelf).filter(Boolean))];
    const other = shelves.find((s) => s !== match.shelf) || 'a new shelf';
    return `You could move ${match.title} from ${match.shelf || 'current shelf'} to ${other}.`;
  };

  // Existing pattern compatibility
  if (typeof window.whatWasIReading !== 'function') {
    window.whatWasIReading = window.whatWasIReadingDetailed;
  }
})();
