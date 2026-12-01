/**
 * Reading streaks and style stats for the library.
 * Positive capability: motivates consistent reading.
 */

export function computeStreak(sessions = []) {
  if (!sessions.length) return 0;
  const days = new Set(sessions.map(s => new Date(s.at).toDateString()));
  const sorted = Array.from(days).sort();
  let streak = 1;
  for (let i = sorted.length - 1; i > 0; i--) {
    const d1 = new Date(sorted[i]);
    const d2 = new Date(sorted[i - 1]);
    const diff = (d1 - d2) / (1000 * 60 * 60 * 24);
    if (diff === 1) streak++;
    else break;
  }
  return streak;
}

export function formatStreak(streak) {
  if (streak === 0) return 'No reading streak yet. Open a book today!';
  return `You have a ${streak}-day reading streak. Keep it up!`;
}
