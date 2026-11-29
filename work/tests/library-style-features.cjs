const { describe, it } = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const fs = require('node:fs');

const code = fs.readFileSync('outputs/ThingsBook/app.js', 'utf8');
const sandbox = { books: [
  { title: 'Dune', author: 'Herbert', genre: 'Science Fiction', rating: 5, lastRead: Date.now() },
  { title: 'Pride and Prejudice', author: 'Austen', genre: 'Romance', rating: 4 }
], window: {}, booksMatching: function(q) { return this.books.filter(b => b.title.toLowerCase().includes(q.toLowerCase())); } };
sandbox.booksMatching = sandbox.booksMatching.bind(sandbox);
vm.createContext(sandbox);
vm.runInContext(code, sandbox);

describe('Library style features', () => {
  it('rates a book', () => {
    const reply = sandbox.rateBook('Dune', 4);
    assert.match(reply, /Rated Dune 4 stars/);
  });

  it('lists by genre', () => {
    const reply = sandbox.booksByGenre('Science');
    assert.match(reply, /Dune/);
  });

  it('reports streak', () => {
    const reply = sandbox.readingStreak();
    assert.match(reply, /streak/);
  });
});
