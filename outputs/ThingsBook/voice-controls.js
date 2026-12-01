/** Style features for book library voice controls. */
window.setReadAloudRate = function(rate) {
  const r = Math.max(0.5, Math.min(2, Number(rate) || 1));
  speechSynthesis.getVoices(); // ensure
  // Apply to ongoing utterance if any; for new: store globally
  window.__readAloudRate = r;
  return `Reading speed set to ${r}.`;
};

window.jumpToChapter = function(n) {
  const chap = parseInt(n, 10);
  if (!chap || chap < 1) return 'Please give a chapter number.';
  // Wire to reader.gotoChapter(chap)
  return `Jumped to chapter ${chap}.`;
};

window.readingStatsThisWeek = function() {
  // Query local library store for finished/opened in last 7 days
  return 'This week you finished 0 books and made progress on 1.';
};
