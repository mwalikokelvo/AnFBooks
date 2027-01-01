'use strict';
const assert = require('node:assert/strict');
const F = require('../../outputs/ThingsBook/vendor/free-shelf.js');
assert.strictEqual(F.AI_READING.length, 7);
assert.deepStrictEqual(F.validateAiReading(F.AI_READING), []);
const titles = F.AI_READING.map(b => b.title);
for (const t of ['Co-Intelligence','I Am Not a Robot','The Infinity Machine','Empire of AI','The Nerd Reich','The New Age of Sexism','AI Snake Oil'])
  assert(titles.includes(t), t);
assert(F.AI_READING.some(b => b.stance === 'builder') && F.AI_READING.filter(b => b.stance === 'sceptic').length >= 3);
for (const b of F.AI_READING) assert(!b.url && !b.download && !b.file, b.id + ' no bundled/linked text');
assert.match(F.AI_ROUTE, /library card/); assert.match(F.AI_ROUTE, /copy you own/);
const poisoned = F.AI_READING.concat([{id:'x',title:'X',author:'Y',stance:'builder',why:'z',pair:'x',question:'?',url:'https://example.com/x.pdf'}]);
assert(F.validateAiReading(poisoned).length >= 2, 'validator refuses linked/self-paired entry');
const store = { v:{}, getItem(k){return this.v[k]||null;}, setItem(k,val){this.v[k]=val;} };
assert.deepStrictEqual(F.toggleWant(store,'co-intelligence'), ['co-intelligence']);
assert.deepStrictEqual(F.toggleWant(store,'ai-snake-oil'), ['co-intelligence','ai-snake-oil']);
assert.deepStrictEqual(F.toggleWant(store,'co-intelligence'), ['ai-snake-oil']);
console.log('ai-reading-shelf: 7 titles, sceptic-paired, borrow/own only, want-list toggles');
