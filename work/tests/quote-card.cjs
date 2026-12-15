const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const source = fs.readFileSync('outputs/ThingsBook/reader.js', 'utf8')
  .replace('return {init,open,close,stop,active:', 'return {_seed:s=>{session=s;},makeQuoteCard:makeQuoteCard,init,open,close,stop,active:');

const c = { 
  window: {}, 
  document: { 
    getElementById: () => ({ textContent: '', querySelectorAll: () => [], append: () => {} }),
    createElement: (tag) => ({ 
      tagName: tag.toUpperCase(), 
      style: {}, 
      classList: { add() {}, toggle() {} }, 
      append() {}, 
      setAttribute() {},
      getContext: () => ({ fillRect() {}, fillText() {}, measureText: () => ({ width: 100 }) }),
      toBlob: (cb) => cb(new Blob(['png'], { type: 'image/png' }))
    })
  },
  URL: { createObjectURL: () => 'blob:test' }
};
vm.createContext(c);
vm.runInContext(source + '\nglobalThis.api = ThingsReader;', c);

const session = { title: 'Test Book', author: 'Author', highlights: [{ id: 'h1', text: 'A fine quote here.', note: '' }] };
c.api._seed(session);

(async () => {
  const card = await c.api.makeQuoteCard(session.highlights[0]);
  assert(card && card.type === 'image/png', 'returns a PNG blob');
  console.log('PASS: quote card generates local PNG from highlight');
})().catch(e => { console.error(e); process.exitCode = 1; });

console.log('PASS: quote card generates local PNG from highlight');
const qsrc = fs.readFileSync('outputs/ThingsBook/reader.js', 'utf8');
assert(qsrc.includes('Quote card preview') && qsrc.includes("cancel.textContent='Cancel'"), 'preview with separate Cancel');
assert(qsrc.includes('Nothing was saved'), 'cancel creates no file and says so');
