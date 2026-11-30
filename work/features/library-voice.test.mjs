/**
 * Tests for ThingsBook library voice features (self-contained).
 * Run: node --test work/features/library-voice.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

function searchLibrary(query, books) {
  if (!query?.trim() || !books?.length) return [];
  const q = query.toLowerCase().trim();
  return books.filter(b =>
    (b.title && b.title.toLowerCase().includes(q)) ||
    (b.author && b.author.toLowerCase().includes(q)) ||
    (b.shelf && b.shelf.toLowerCase().includes(q))
  );
}

function whatWasIReading(books) {
  const recent = books
    .filter(b => b.lastOpened)
    .sort((a, b) => (b.lastOpened || 0) - (a.lastOpened || 0))[0];
  if (!recent) return { book: null, speech: "You haven't opened any books recently." };
  const progress = recent.progress != null ? ` You were at ${Math.round(recent.progress)} percent.` : '';
  const left = recent.timeLeftMinutes ? ` About ${recent.timeLeftMinutes} minutes left.` : '';
  return {
    book: recent,
    speech: `You were last reading "${recent.title}" by ${recent.author || 'unknown author'}.${progress}${left}`,
  };
}

function unfinishedBooks(books) {
  return books.filter(b => (b.progress ?? 0) > 0 && (b.progress ?? 0) < 100);
}

function suggestNext(books) {
  const unfinished = unfinishedBooks(books);
  if (!unfinished.length) {
    const notStarted = books.filter(b => (b.progress ?? 0) === 0);
    if (notStarted.length) {
      return { book: notStarted[0], speech: `You have no unfinished books. How about starting "${notStarted[0].title}"?` };
    }
    return { book: null, speech: "Your library looks finished or empty. Time to add more books!" };
  }
  const next = unfinished.sort((a, b) => (b.lastOpened || 0) - (a.lastOpened || 0))[0];
  return { book: next, speech: `You might continue with "${next.title}". You were at ${Math.round(next.progress || 0)} percent.` };
}

const sample = [
  { id: '1', title: 'Dune', author: 'Herbert', shelf: 'SciFi', progress: 45, lastOpened: 1000, timeLeftMinutes: 120 },
  { id: '2', title: 'Pride and Prejudice', author: 'Austen', shelf: 'Classics', progress: 0, lastOpened: 500 },
  { id: '3', title: 'The Hobbit', author: 'Tolkien', shelf: 'Fantasy', progress: 100, lastOpened: 800 },
];

test('searchLibrary finds by title and author', () => {
  assert.equal(searchLibrary('dune', sample).length, 1);
  assert.equal(searchLibrary('austen', sample)[0].title, 'Pride and Prejudice');
  assert.equal(searchLibrary('fantasy', sample).length, 1);
  assert.equal(searchLibrary('xyz', sample).length, 0);
});

test('whatWasIReading returns most recent', () => {
  const r = whatWasIReading(sample);
  assert.equal(r.book?.title, 'Dune');
  assert.match(r.speech, /Dune/);
  assert.match(r.speech, /45 percent/);
});

test('unfinishedBooks excludes finished and not-started', () => {
  const u = unfinishedBooks(sample);
  assert.equal(u.length, 1);
  assert.equal(u[0].title, 'Dune');
});

test('suggestNext prefers unfinished', () => {
  const s = suggestNext(sample);
  assert.equal(s.book?.title, 'Dune');
  assert.match(s.speech, /continue/);
});

test('suggestNext falls back to not started', () => {
  const onlyFinished = [{ id: 'a', title: 'Done', progress: 100 }, { id: 'b', title: 'New', progress: 0 }];
  const s = suggestNext(onlyFinished);
  assert.equal(s.book?.title, 'New');
});
