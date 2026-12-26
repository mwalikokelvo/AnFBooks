'use strict';
const test = require('node:test');
const assert = require('node:assert');

function spokenChapterHighlightCount(book, session) {
  if (!book) return 'No book is open right now.';
  const highlights = (book.highlights || []).filter(h => h && String(h.text || '').trim());
  if (!highlights.length) return 'This chapter has no highlights.';
  let count = highlights.length;
  if (session && Number.isFinite(session.location) && session.chapters) {
    const loc = session.location;
    const chapter = session.chapters.find(c => c.start <= loc && (c.end === undefined || loc < c.end));
    if (chapter) {
      count = highlights.filter(h => Number.isFinite(h.location) && h.location >= chapter.start && (chapter.end === undefined || h.location < chapter.end)).length;
    }
  }
  return count === 0 ? 'This chapter has no highlights.' : `This chapter has ${count === 1 ? '1 highlight' : count + ' highlights'}.`;
}

test('two highlights in chapter', () => {
  const book = { id: 'b1', highlights: [{ text: 'one', location: 10 }, { text: 'two', location: 20 }] };
  const session = { location: 15, chapters: [{ start: 0, end: 30 }] };
  assert.strictEqual(spokenChapterHighlightCount(book, session), 'This chapter has 2 highlights.');
});

test('zero in chapter', () => {
  const book = { id: 'b1', highlights: [{ text: 'elsewhere', location: 50 }] };
  const session = { location: 10, chapters: [{ start: 0, end: 30 }] };
  assert.strictEqual(spokenChapterHighlightCount(book, session), 'This chapter has no highlights.');
});

test('no book', () => {
  assert.strictEqual(spokenChapterHighlightCount(null, null), 'No book is open right now.');
});
