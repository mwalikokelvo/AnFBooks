'use strict';
// Free read-aloud round 4 (Character Voices, #93): who speaks a quote.
// Two cases the round-4 tests did not cover:
//  - A speaker named right before a quote ("Jane said, "Hello."") speaks it, even when the next
//    sentence leads into another quote ("He said, "Hi.""). The next line's lead-in used to win,
//    so Jane's line was read in his voice.
//  - A name that starts with an accented capital ("said Élodie", "Óscar asked") is a name.
const assert = require('assert/strict');
const path = require('path');
const Characters = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-characters.js'));

const speakers = text => Characters.detectSegments(text).filter(s => s.speaker !== null).map(s => s.speaker);

// A lead-in before the quote belongs to that quote, not to the one before it.
assert.deepEqual(speakers('Jane said, "Hello." He said, "Hi."'), ['Jane', 'he'], 'each quote keeps the lead-in right before it');
assert.deepEqual(speakers('Elizabeth asked, "Are you coming?" Darcy replied, "Not today."'), ['Elizabeth', 'Darcy'], 'two lead-ins, two speakers');
assert.deepEqual(speakers('Jane whispered: "Quiet." Lydia shouted: "Never!"'), ['Jane', 'Lydia'], 'a colon lead-in works the same way');

// What already worked still does: attribution after the quote, a quote split around its
// attribution, and an unattributed line carrying the last speaker on.
assert.deepEqual(speakers('"Hello," said Jane. "Hi," said Darcy.'), ['Jane', 'Darcy']);
assert.deepEqual(speakers('"No," said she, "never."'), ['she', 'she']);
assert.deepEqual(speakers('"Come," she said, "and see."'), ['she', 'she']);
assert.deepEqual(speakers('"Yes," said Mr. Darcy. "Indeed."'), ['Mr. Darcy', 'Mr. Darcy']);
assert.deepEqual(speakers('Lydia said "yes" and Kitty said "no".'), ['Lydia', 'Kitty']);

// Accented capitals start names too.
assert.deepEqual(speakers('"Wait," said Élodie.'), ['Élodie'], 'said Élodie');
assert.deepEqual(speakers('"¿Vienes?" Óscar asked.'), ['Óscar'], 'Óscar asked');
assert.deepEqual(speakers('Ángel said, "Vamos."'), ['Ángel'], 'Ángel said');

// The segments still partition the text exactly.
for (const text of ['Jane said, "Hello." He said, "Hi."', '"Wait," said Élodie.']) {
  const segments = Characters.detectSegments(text);
  assert.equal(segments.map(s => s.text).join(''), text);
}

console.log('PASS: a quote is spoken by the lead-in right before it, and accented names are names.');
