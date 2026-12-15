const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const source = fs.readFileSync('outputs/ThingsBook/reader.js', 'utf8')
  .replace('return {init,open,close,stop,active:', 'return {_seed:s=>{session=s;},passageNoteControl:renderPassageNoteControls,init,open,close,stop,active:');

function el(tag) {
  return { tagName: (tag || 'div').toUpperCase(), children: [], style: {}, dataset: {}, textContent: '', hidden: false,
    classList: { add() {}, toggle() {}, remove() {} },
    append(...kids) { this.children.push(...kids); },
    after(node) { this.afterNode = node; },
    setAttribute(k, v) { this[k] = v; }, focus() {}, remove() { this.removed = true; },
    querySelectorAll: () => [], replaceChildren() {} };
}
const nodes = [el('p'), el('p')];
nodes[0].textContent = 'First passage without note.';
nodes[1].textContent = 'Second passage with note.';
const host = el('div');
const c = { window: {}, document: { getElementById: () => host, createElement: el } };
vm.createContext(c);
vm.runInContext(source + '\nglobalThis.api = ThingsReader;', c);
c.api._seed({ location: 0, paragraph: 1, highlights: [
  { id: 'n1', location: 0, paragraph: 1, note: 'Check the date.', text: 'Second' },
  { id: 'n2', location: 0, paragraph: 1, note: 'Second note.', text: 'Second' }
]});
c.api.passageNoteControl(nodes);
assert.equal(nodes[0].afterNode, undefined, 'no control on passage without notes');
const wrap = nodes[1].afterNode;
assert(wrap && wrap.className === 'passage-note-wrap', 'control sits outside the passage text');
assert.equal(nodes[1].textContent, 'Second passage with note.', 'passage text unchanged for narration');
const [btn, panel] = wrap.children;
assert.equal(btn.textContent, 'Notes (2)');
assert.equal(panel.hidden, true);
btn.onclick({ stopPropagation() {} });
assert.equal(panel.hidden, false, 'tap opens dismissible panel');
assert(panel.children.some(n => String(n.textContent).includes('Check the date.')), 'first note shown');
assert(panel.children.some(n => String(n.textContent).includes('Second note.')), 'second note distinguishable');
panel.children.at(-1).onclick({ stopPropagation() {} });
assert.equal(panel.hidden, true, 'close dismisses without moving position');
console.log('PASS: passage note control renders only on passages with notes');
