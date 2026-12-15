const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const source = fs.readFileSync('outputs/ThingsBook/reader.js', 'utf8')
  .replace('return {init,open,close,stop,active:', 'return {_seed:s=>{session=s;},earlierMentions:findEarlierMentions,init,open,close,stop,active:');

const c = { window: {}, document: { getElementById: () => ({ textContent: '', querySelectorAll: () => [] }) } };
vm.createContext(c);
vm.runInContext(source + '\nglobalThis.api = ThingsReader;', c);

const chapters = [
  ['Francis walked in the garden.', 'The sun was bright.'],
  ['Francis spoke to the birds.', 'Later Francis rested.'],
  ['The story continues with Francis in the field.']
];
const session = { location: 2, textChapters: chapters, epub: true };
c.api._seed(session);

const results = c.api.earlierMentions('Francis');
assert.equal(results.length, 3, 'at most three');
assert.equal(results[0].chapter, 0);
assert.equal(results[0].passage, 0);
assert(results[0].text.includes('Francis walked'));
assert.equal(results[1].chapter, 1);
assert.equal(results[1].passage, 0);
assert.equal(results[2].chapter, 1);
assert.equal(results[2].passage, 1);

const none = c.api.earlierMentions('Missing');
assert.equal(none.length, 0);

const after = c.api.earlierMentions('Francis', 0); // current at start
assert.equal(after.length, 0, 'nothing before current');

console.log('PASS: earlier mentions returns up to 3 before current location');
const src = fs.readFileSync('outputs/ThingsBook/reader.js', 'utf8');
assert(!src.includes("reader-message').innerHTML"), 'book text never rendered as HTML');
assert(src.includes('ThingsReader.jump(r.chapter, r.passage)'), 'result uses the real navigation action');
