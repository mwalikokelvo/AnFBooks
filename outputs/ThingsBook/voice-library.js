/**
 * ThingsBook / AnF Books — voice and library style features.
 * Voice search of the library, “what was I reading”, reading stats.
 * Uses Web Speech API where available. Local-first.
 */
export function startVoiceLibrarySearch(onResult) {
  if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
    return 'Voice search is not available in this browser, sir.';
  }
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const rec = new Rec();
  rec.lang = 'en-US';
  rec.onresult = (e) => {
    const transcript = e.results[0][0].transcript;
    onResult(transcript);
  };
  rec.start();
  return 'Listening for your book search, sir.';
}

export function getWhatWasIReading(books) {
  if (!books || !books.length) return 'No books in your library yet.';
  const last = books.slice().sort((a, b) => (b.lastOpened || 0) - (a.lastOpened || 0))[0];
  if (!last) return 'I do not have a recent reading record.';
  const pct = Math.round((last.progress || 0) * 100);
  return `You were last reading "${last.title}" at ${pct}% progress.`;
}

export function computeReadingStats(books) {
  const total = books.length;
  const finished = books.filter(b => (b.progress || 0) >= 0.95).length;
  const avgProgress = total ? books.reduce((s, b) => s + (b.progress || 0), 0) / total : 0;
  return {
    totalBooks: total,
    finished,
    averageProgress: Math.round(avgProgress * 100),
    streakNote: 'Streak tracking can be added from daily opens.',
  };
}

export function formatStats(stats) {
  return `Your library has ${stats.totalBooks} books. ${stats.finished} finished. Average progress ${stats.averageProgress}%.`;
}
