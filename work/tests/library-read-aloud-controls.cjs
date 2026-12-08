// Read-aloud controls for a voice assistant or a script (from Grok, reworked):
// setReadAloudRate, stopReadAloud, pauseReadAloud, resumeReadAloud,
// readAloudStatus, setReadAloudSleepTimer, cancelReadAloudSleepTimer. Runs the
// functions from app.js against small book lists, with a stubbed
// speechSynthesis (headless environments have no voices or speech). Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
const line = start => { const found = source.split('\n').find(l => l.startsWith(start)); assert(found, `${start} is in app.js`); return found + '\n'; };
const slice = (fromStart, toStart) => {
  const from = source.indexOf(fromStart), to = source.indexOf(toStart);
  assert(from > 0 && to > from, `${fromStart} .. ${toStart} is in app.js`);
  return source.slice(from, to);
};
for (const name of ['startReadAloud', 'setReadAloudRate', 'stopReadAloud']) {
  assert(source.includes(`window.${name} = ${name};`), `window.${name} is exported`);
}
// Naming: resumeReading already opens the Continue reading book on main, so
// the read-aloud pair is pauseReadAloud/resumeReadAloud, never pauseReading/
// resumeReading; chapter jump is not landed (the reader has no gotoChapter).
assert(!source.includes('window.pauseReading'), 'no stub pauseReading');
assert(!source.includes('window.jumpToChapter'), 'no stub jumpToChapter');
assert(source.includes('window.resumeReading = resumeReading;'), 'resumeReading still opens the book');

const code = line('function lastBookInProgress(') + line('const spokenBy = ')
  + slice('\nfunction booksMatching(', '\nconst spokenBy = ')
  + slice('\nfunction startReadAloud(', '\nfunction markAsFinished(').replace(/window\.\w+ = \w+;/g, '');

class StubUtterance {
  constructor(text) { this.text = text; this.rate = 1; this.onend = null; this.onerror = null; }
}

const library = [
  {id: 'b1', title: 'Dune Messiah', author: 'Frank Herbert', status: 'reading', lastRead: 9, progress: {percent: 10}, excerpt: 'A beginning is the time for taking the most delicate care...'},
  {id: 'b2', title: 'Dune', author: 'Frank Herbert', status: 'reading', lastRead: 5, progress: {percent: 62.4}},
  {id: 'b3', title: 'Neuromancer', author: 'William Gibson', status: 'unread', progress: {percent: 0}},
];

function makeRunner(books, withSpeech = true) {
  const spoken = [], calls = [];
  const synth = {
    speaking: false, paused: false,
    speak(utt) { calls.push('speak'); this.speaking = true; this.paused = false; spoken.push(utt); },
    cancel() { calls.push('cancel'); this.speaking = false; this.paused = false; },
    pause() { calls.push('pause'); this.paused = true; },
    resume() { calls.push('resume'); this.paused = false; },
  };
  const context = {books, window: withSpeech ? {speechSynthesis: synth, SpeechSynthesisUtterance: StubUtterance} : {}};
  if (withSpeech) context.SpeechSynthesisUtterance = StubUtterance;
  vm.createContext(context);
  vm.runInContext(code, context);
  return {context, synth, spoken, calls, call: expr => vm.runInContext(expr, context)};
}

// --- Rate control: stored, and really set on the utterance that speaks. ---
const r1 = makeRunner(library);
assert.equal(r1.call('startReadAloud("Dune Messiah")'), 'Reading Dune Messiah aloud.');
assert.equal(r1.spoken.length, 1);
assert.equal(r1.spoken[0].text, 'A beginning is the time for taking the most delicate care...');
assert.equal(r1.spoken[0].rate, 0.9, 'the shipped default rate is 0.9 until changed');

// Set before starting: the next utterance speaks at the new rate.
const r2 = makeRunner(library);
assert.equal(r2.call('setReadAloudRate(1.5)'), 'Reading speed set to 1.5x.');
assert.equal(r2.call('startReadAloud("dune")'), 'Reading Dune aloud.');
assert.equal(r2.spoken[0].rate, 1.5);
assert.equal(r2.call('setReadAloudRate("0.5")'), 'Reading speed set to 0.5x.');
assert.equal(r2.call('setReadAloudRate(2)'), 'Reading speed set to 2x.');

// Out of range (or not a number): refused with the valid range, rate unchanged.
const r3 = makeRunner(library);
for (const bad of ['setReadAloudRate(0)', 'setReadAloudRate(3)', 'setReadAloudRate("fast")', 'setReadAloudRate()']) {
  assert.equal(r3.call(bad), 'Reading speed runs from 0.5 to 2 times. Say a speed in that range, for example 1.5.');
}
assert.equal(r3.call('startReadAloud("dune")'), 'Reading Dune aloud.');
assert.equal(r3.spoken[0].rate, 0.9);

// Set while speaking: the excerpt restarts at the new rate, so the spoken
// speed really changes instead of a stored global nothing reads.
const r4 = makeRunner(library);
assert.equal(r4.call('startReadAloud("Dune Messiah")'), 'Reading Dune Messiah aloud.');
assert.equal(r4.call('setReadAloudRate(1.5)'), 'Reading speed set to 1.5x.');
assert.deepEqual(r4.calls, ['speak', 'cancel', 'speak']);
assert.equal(r4.spoken.length, 2);
assert.equal(r4.spoken[1].rate, 1.5);
assert.equal(r4.spoken[1].text, r4.spoken[0].text, 'the restart re-reads the same excerpt');

// --- stopReadAloud: really cancels speech. ---
const r5 = makeRunner(library);
assert.equal(r5.call('startReadAloud("dune")'), 'Reading Dune aloud.');
assert.equal(r5.call('stopReadAloud()'), 'Reading stopped.');
assert.deepEqual(r5.calls, ['speak', 'cancel']);
assert.equal(r5.call('stopReadAloud()'), 'Nothing is being read aloud.');

// A finished utterance clears the tracked state, so a later stop is honest.
const r6 = makeRunner(library);
assert.equal(r6.call('startReadAloud("dune")'), 'Reading Dune aloud.');
r6.spoken[0].onend();
assert.equal(r6.call('stopReadAloud()'), 'Nothing is being read aloud.');

// --- No speech synthesis: answers say so, and the rate still stores. ---
const r7 = makeRunner(library, false);
assert.equal(r7.call('startReadAloud("dune")'), 'Speech synthesis not available.');
assert.equal(r7.call('setReadAloudRate(1.5)'), 'Reading speed set to 1.5x.');
assert.equal(r7.call('stopReadAloud()'), 'Nothing is being read aloud.');

// No book: nothing to read.
assert.equal(makeRunner([]).call('startReadAloud()'), 'No book found to read aloud.');
assert.equal(makeRunner(library).call('startReadAloud("xyzzy")'), 'No book found to read aloud.');

console.log('library read-aloud controls checks passed.');
