'use strict';
const assert = require('node:assert');
const path = require('node:path');
const P = require(path.join(__dirname, '..', '..', 'outputs', 'ThingsBook', 'vendor', 'ai-reading-path.js'));

// Seven books, lens-first order, metadata complete
assert.strictEqual(P.BOOKS.length, 7);
assert.deepStrictEqual(P.BOOKS.map(b => b.id),
  ['snake-oil','co-intelligence','not-a-robot','empire-of-ai','infinity-machine','new-age-of-sexism','nerd-reich']);
for (const b of P.BOOKS) {
  assert.ok(b.title && b.author && b.publisher && b.edition && b.why && b.exercise, b.id);
  assert.ok(Number.isInteger(b.pages) && b.pages > 0, b.id);
  assert.match(b.isbn, /^\d{13}$/, b.id);
  assert.match(b.source, /^https:\/\//, b.id);
}
// No bundled text claim fields
assert.ok(!JSON.stringify(P.BOOKS).includes('chapterText'));

// Page math
const path20 = P.buildPath(20);
assert.strictEqual(path20.totalPages, 384+256+320+496+480+320+352);
for (const [i, pb] of path20.books.entries()) {
  const pages = P.BOOKS[i].pages;
  assert.strictEqual(pb.sessions[0].from, 1);
  assert.strictEqual(pb.sessions.at(-1).to, pages);
  let covered = 0;
  pb.sessions.forEach((s, j) => {
    assert.strictEqual(s.n, j + 1);
    assert.ok(s.to >= s.from && s.to - s.from < 20);
    if (j) assert.strictEqual(s.from, pb.sessions[j-1].to + 1); // no gaps/overlaps
    covered += s.to - s.from + 1;
  });
  assert.strictEqual(covered, pages);
}
assert.strictEqual(P.buildPath(999).pace, 20); // builder fallback; stored bad pace is corruption (below)
assert.ok(P.buildPath(10).totalSessions > path20.totalSessions);
assert.ok(P.buildPath(30).totalSessions < path20.totalSessions);

// Strict own-copy matching: exact/subtitle + surname only
const owned = P.matchLibrary([
  { title: 'Co-Intelligence: Living and Working with AI', author: 'Ethan Mollick', percent: 42 },
  { title: 'Empire of AI', author: 'Someone Else', percent: 10 },       // wrong author: no match
  { title: 'AI Snake Oil What I Learned', author: 'Arvind Narayanan', percent: 5 }, // subtitle first word is not the subtitle
  { title: 'The Nerd Reich', author: 'Gil Durán', percent: 150 },      // accent + clamp
  { title: null, author: 'x' }, 'junk', null,
]);
assert.strictEqual(owned['co-intelligence'].percent, 42);
assert.strictEqual(owned['empire-of-ai'], undefined);
assert.strictEqual(owned['snake-oil'], undefined); // "Recipes" is not the subtitle
assert.strictEqual(owned['nerd-reich'].percent, 100);
assert.deepStrictEqual(P.matchLibrary(null), {});
assert.deepStrictEqual(P.matchLibrary('junk'), {});

// Abstract prompt carries field, pages, money routing
const money = P.BOOKS[0], s5 = P.sessionsFor(money, 20)[4];
assert.strictEqual(s5.abstractField, 'money');
assert.match(P.abstractPrompt(money, s5), /Business chat/);
assert.match(P.abstractPrompt(money, s5), /pp\. 81–100/);

// cleanState: corruption is null, hostile values dropped/capped
assert.strictEqual(P.cleanState(null), null);
assert.strictEqual(P.cleanState('x'), null);
assert.strictEqual(P.cleanState([]), null);
// Partial corruption is corruption: never silently reinterpreted
assert.strictEqual(P.cleanState({ pace: 7 }), null);
assert.strictEqual(P.cleanState({ pace: '10', done: { 'snake-oil': [1] } }), null);
assert.strictEqual(P.cleanState({ done: { 'snake-oil': [9999] } }), null);
assert.strictEqual(P.cleanState({ notes: { 'snake-oil': 'x'.repeat(4001) } }), null);
assert.strictEqual(P.cleanState({ sessionNotes: { 'snake-oil': { 1: 'x'.repeat(2001) } } }), null);
const clean = P.cleanState({ pace: 20, done: { 'snake-oil': [1, 1, 2], bogus: [1] },
  notes: { 'snake-oil': 'verdict', bogus: 'no', 'co-intelligence': '  ' },
  sessionNotes: { 'snake-oil': { 1: 'abstract one', 2: ' ' } } });
assert.strictEqual(clean.pace, 20);
assert.deepStrictEqual(clean.done, { 'snake-oil': [1, 2] });
assert.strictEqual(clean.notes['snake-oil'], 'verdict');
assert.strictEqual(clean.notes.bogus, undefined);
assert.deepStrictEqual(clean.sessionNotes, { 'snake-oil': { 1: 'abstract one' } });

// Progress summary counts real pages, not ticks alone
const sum = P.progressSummary({ pace: 20, done: { 'snake-oil': [1, 2], 'co-intelligence': [13] }, notes: {} });
assert.strictEqual(sum.doneSessions, 3);
assert.strictEqual(sum.donePages, 20 + 20 + 16); // last Co-Intelligence block pp.241-256
assert.strictEqual(sum.percent, Math.round(56 / path20.totalPages * 100));
assert.strictEqual(P.progressSummary(null).doneSessions, 0);
assert.strictEqual(P.progressSummary({ pace: 20, done: { 'snake-oil': [999] } }).donePages, 0);

console.log('ai-reading-path tests passed');

// Lazy wiring (correction -> check): explicit loader strings stay pinned.
const fs2 = require('node:fs'), path2 = require('node:path');
const read2 = n => fs2.readFileSync(path2.join(__dirname,'../..',n),'utf8');
assert.doesNotMatch(read2('outputs/ThingsBook/index.html'), /<script src="vendor\/ai-reading-path\.js"/, 'reading path loads on first use');
assert.match(read2('outputs/ThingsBook/app.js'), /sc\.src = 'vendor\/ai-reading-path\.js'/, 'app.js lazy-loads reading path');
assert.match(read2('outputs/ThingsBook/app.js'), /sc\.src = 'vendor\/study-plan\.js'/, 'study-plan loader string preserved');
