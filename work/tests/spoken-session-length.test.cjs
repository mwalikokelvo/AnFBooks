'use strict';
const test = require('node:test');
const assert = require('node:assert');

// Synthetic session helper matching the real readingSessionElapsed shape.
function makeSession(accumulatedMs, startedAt, nowMs) {
  return { accumulatedMs, startedAt, bankedMs: 0 };
}
function readingSessionElapsed(session, nowMs) {
  if (!session) return 0;
  return session.accumulatedMs + (session.startedAt === null ? 0 : nowMs - session.startedAt);
}
function spokenSessionLength(session, nowMs) {
  if (!session) return 'No reading session is active.';
  const ms = readingSessionElapsed(session, nowMs);
  const minutes = Math.max(0, Math.floor(ms / 60000));
  if (minutes === 0) return 'You have been reading for less than a minute.';
  return `You have been reading for ${minutes === 1 ? '1 minute' : minutes + ' minutes'}.`;
}

test('15-minute session', () => {
  const now = 1_000_000;
  const session = makeSession(0, now - 15 * 60 * 1000, now);
  assert.strictEqual(spokenSessionLength(session, now), 'You have been reading for 15 minutes.');
});

test('no session', () => {
  assert.strictEqual(spokenSessionLength(null, Date.now()), 'No reading session is active.');
});

test('under one minute', () => {
  const now = 1_000_000;
  const session = makeSession(0, now - 30 * 1000, now);
  assert.strictEqual(spokenSessionLength(session, now), 'You have been reading for less than a minute.');
});
