/**
 * AnF Books / ThingsBook library voice helpers.
 * Style features that fit a book library: last reading, time left estimate, night-mode hint.
 * Complements existing read-aloud and library answers.
 */

function whatWasIReading(books) {
  const reading = books
    .filter(b => b.status === 'reading' || ((b.progress && b.progress.percent || 0) > 0 && (b.progress.percent || 0) < 100))
    .sort((a, b) => (b.lastRead || 0) - (a.lastRead || 0));
  if (!reading.length) return 'You have no books in progress, sir.';
  const top = reading[0];
  const pct = Math.round((top.progress && top.progress.percent) || 0);
  return `You were last reading ${top.title}${top.author ? ` by ${top.author}` : ''}, about ${pct} percent complete, sir.`;
}

function timeLeftEstimate(book, pagesPerHour = 30) {
  const pct = (book.progress && book.progress.percent) || 0;
  const totalPages = (book.progress && book.progress.pages) || 300;
  const left = Math.max(0, Math.round(totalPages * (1 - pct / 100)));
  const hours = (left / pagesPerHour).toFixed(1);
  return `About ${left} pages left in ${book.title}, roughly ${hours} hours at your usual pace, sir.`;
}

function nightModeHint() {
  return 'Night mode is available in the reader settings. Say "larger text" or open the appearance panel to adjust fonts and contrast for evening reading, sir.';
}

function isWhatWasIReading(lower) {
  return /\b(what was i reading|last book|resume reading|where did i leave|continue reading)\b/.test(lower);
}

module.exports = { whatWasIReading, timeLeftEstimate, nightModeHint, isWhatWasIReading };
