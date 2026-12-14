// Words you looked up: the sentence around a selected word, and the kept list (newest first, one entry per word, capped).
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),path=require('path');
const ctx={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../../outputs/ThingsBook/vendor/sanctuary.js'),'utf8').split('window.ThingsSanctuary=')[0],ctx);const api=ctx.window.SanctuaryCore;
const text='The lantern shone. Did the keeper hear it? "He was wary of the sea," she said. Last line here.';
assert.equal(api.sentenceAround(text,'lantern'),'The lantern shone.');
assert.equal(api.sentenceAround(text,'keeper'),'Did the keeper hear it?');
assert.equal(api.sentenceAround(text,'wary'),'"He was wary of the sea," she said.');
assert.equal(api.sentenceAround(text,'here'),'Last line here.');
assert.equal(api.sentenceAround(text,'missing'),'missing');
// The selected occurrence: with its offset, the sentence it is in, not the first one with the same word.
const twice='The record was old. Please record the concert.';
assert.equal(api.sentenceAround(twice,'record'),'The record was old.');
assert.equal(api.sentenceAround(twice,'record',twice.lastIndexOf('record')),'Please record the concert.');
assert.equal(api.sentenceAround(twice,'record',4),'The record was old.');
assert.equal(api.sentenceAround(twice,'record',7),'The record was old.','an offset that is not the word falls back to the first match');
assert.equal(api.sentenceAround(twice,'record',-1),'The record was old.');
assert.equal(api.sentenceAround('one word','one word'),'one word');
assert.equal(api.sentenceAround('x'.repeat(900)+' word '+'y'.repeat(900),'word').length,300);
let list=api.addLookup(undefined,{word:'Wary',sentence:'a',location:0});
assert.equal(list[0].word,'wary');
list=api.addLookup(list,{word:'lantern',sentence:'b',location:1});
list=api.addLookup(list,{word:'WARY',sentence:'c',location:2});
assert.equal(JSON.stringify(list.map(i=>[i.word,i.sentence])),JSON.stringify([['wary','c'],['lantern','b']]));
assert.equal(api.addLookup(list,{word:''}).length,2);
let big=[];for(let i=0;i<350;i++)big=api.addLookup(big,{word:'w'+i});
assert.equal(big.length,300);assert.equal(big[0].word,'w349');
console.log('PASS: looked-up words — sentence extraction, newest-first, one per word, capped at 300.');
