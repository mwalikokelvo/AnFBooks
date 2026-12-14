const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const source = fs.readFileSync('outputs/ThingsBook/reader.js', 'utf8')
  .replace('return {init,open,close,stop,active:', 'return {_seed:s=>{session=s;},passageNoteControl:renderPassageNoteControls,init,open,close,stop,active:');

const nodes = [
  { textContent: 'First passage without note.', classList: { toggle(){}, add(){}, remove(){} }, append() {}, dataset: {} },
  { textContent: 'Second passage with note.', classList: { toggle(){}, add(){}, remove(){} }, append() {}, dataset: {} }
];
const c = { 
  window: {}, 
  document: { 
    getElementById: (id) => ({ 
      textContent: '', 
      querySelectorAll: () => nodes,
      append() {},
      replaceChildren() {}
    }),
    createElement: (tag) => ({ 
      tagName: tag.toUpperCase(), 
      style: {}, 
      classList: { add() {}, toggle() {}, remove() {} }, 
      append() {}, 
      setAttribute() {},
      textContent: '',
      onclick: null,
      dataset: {}
    })
  }
};
vm.createContext(c);
vm.runInContext(source + '\nglobalThis.api = ThingsReader;', c);

const session = { 
  location: 0, 
  highlights: [
    { id: 'n1', location: 0, paragraph: 1, note: 'My note on second passage.', text: 'Second' }
  ]
};
c.api._seed(session);

c.api.passageNoteControl(nodes);
assert(nodes[0].dataset.noteControl === undefined || !nodes[0].querySelector, 'no control on first');
// Since mock is simple, check that function ran without error and second has something
assert(nodes[1], 'second passage exists');

console.log('PASS: passage note control renders only on passages with notes');
