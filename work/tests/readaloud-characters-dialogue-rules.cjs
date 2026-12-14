'use strict';
// Character Voices dialogue rules, Kelvin approved Dec 13 2026 (Grok, Test Writer):
//  - a quote counts as dialogue only when it is next to a speech verb or has sentence
//    punctuation (. , ! ? ; :) inside it, so quoted titles like "Emma" stay narration;
//  - single-quote dialogue follows the same rule (apostrophes are not quotes);
//  - "replied the Colonel" goes to the named speaker after the verb;
//  - "Jane and Lydia said" uses the narrator voice.
const assert = require('assert/strict');
const path = require('path');
const C = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-characters.js'));

const quoted = text => C.detectSegments(text).filter(s => s.speaker !== null).map(s => [s.text, s.speaker]);
const partitions = text => {
  const segments = C.detectSegments(text);
  assert.equal(segments.map(s => s.text).join(''), text, 'segments rejoin: ' + text);
};

// Quoted titles and scare quotes with no speech verb and no punctuation inside stay narration.
assert.deepEqual(quoted('She had read "Emma" twice.'), [], 'quoted title');
assert.deepEqual(quoted('He wrote "hello" on the wall.'), [], 'scare-free short quote, no verb');
assert.deepEqual(quoted('She had read ‘Emma’ twice.'), [], 'single-quoted title');
assert.deepEqual(quoted("She had read 'Emma' twice."), [], "straight single-quoted title");
assert.deepEqual(quoted('"Yes," said Jane. She loved "Emma".'), [['"Yes,"', 'Jane']], 'a title after dialogue is not carried on by the last speaker');

// Next to a speech verb, or with punctuation inside, a quote is dialogue.
assert.deepEqual(quoted('Lydia said "yes" and Kitty said "no".'), [['"yes"', 'Lydia'], ['"no"', 'Kitty']], 'verb before');
assert.deepEqual(quoted('"Stop!" he cried.'), [['"Stop!"', 'he']]);
assert.deepEqual(quoted('He said, "Emma is here."'), [['"Emma is here."', 'he']]);
assert.deepEqual(quoted('The words "Go home, now" were on the card.'), [['"Go home, now"', C.UNNAMED_SPEAKER]], 'comma inside');

// Single-quote dialogue.
assert.deepEqual(quoted("'Indeed,' said Darcy."), [["'Indeed,'", 'Darcy']], 'single quotes, verb after');
assert.deepEqual(quoted('Elizabeth asked, ‘Are you coming?’'), [['‘Are you coming?’', 'Elizabeth']], 'curly single quotes');
assert.deepEqual(quoted("'Tis strange,' said he."), [["'Tis strange,'", 'he']], 'leading apostrophe inside the quote');
assert.deepEqual(quoted("Darcy's book and Jane's hat were on the table."), [], 'apostrophes are not quotes');
assert.deepEqual(quoted("'Hello,' said Jane. 'Hi,' said Darcy."), [["'Hello,'", 'Jane'], ["'Hi,'", 'Darcy']]);

// "replied the Colonel" goes to the named speaker.
assert.deepEqual(quoted('"Hi," replied the Colonel.'), [['"Hi,"', 'Colonel']]);
assert.deepEqual(quoted('"Well," said the Colonel.'), [['"Well,"', 'Colonel']]);
assert.deepEqual(quoted('The Colonel replied, "Hi."'), [['"Hi."', 'Colonel']], 'before the quote too');

// Two speakers joined by "and" use the narrator voice.
assert.deepEqual(C.detectSegments('"Bye," Jane and Lydia said.').map(s => s.speaker).filter(x => x !== null), [], 'joint speakers: narrator');
assert.deepEqual(C.detectSegments('Jane and Lydia said, "Bye."').map(s => s.speaker).filter(x => x !== null), [], 'joint speakers before: narrator');

for (const text of ['She had read "Emma" twice.', "'Indeed,' said Darcy.", '"Bye," Jane and Lydia said.', "Darcy's book and Jane's hat were on the table."]) partitions(text);

console.log('PASS: dialogue rules (titles stay narration, single quotes, "the Colonel", joint speakers).');
