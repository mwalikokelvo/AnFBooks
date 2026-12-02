/**
 * Sleep timer for read-aloud.
 * Trigger: "set a sleep timer for 30 minutes", "stop after this chapter".
 */
let timer = null;
export function setReadAloudSleepTimer(minutes, onEnd) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    onEnd?.();
    timer = null;
  }, minutes * 60 * 1000);
  return `Sleep timer set for ${minutes} minutes.`;
}

export function cancelSleepTimer() {
  if (timer) clearTimeout(timer);
  timer = null;
  return 'Sleep timer cancelled.';
}

export function isSleepTimerRequest(lower) {
  return /\b(sleep timer|stop after|timer for)\b.*\b(minute|hour|chapter)\b/.test(lower);
}
