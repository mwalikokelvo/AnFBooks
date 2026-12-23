'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const {pathToFileURL} = require('node:url');
const root = path.resolve(__dirname, '../..');
const read = name => fs.readFileSync(path.join(root,name),'utf8');
const app = 'outputs/ThingsBook/';
const asset = 'vendor/reader-recall.mjs';
const appShell = read(app+'index.html'), reader = read(app+'reader.js');

// Same local asset namespace in the tracked web, mobile and desktop builds.
assert.match(appShell, /id="reader-recall"/);
assert.ok(!appShell.includes(asset), 'recall module is not eager');
assert.match(reader, /if\(current\.epub\)import\('\.\/vendor\/reader-recall\.mjs'\)/);
assert.match(reader, /session===current&&epoch===requestEpoch\)m\.mount/);
assert.ok(reader.split("q('reader-recall')?.replaceChildren()").length === 3, 'clear at navigation and close');
assert.match(read('work/build-apps.py'), /'pdf\.worker\.mjs', 'vendor'[\s\S]{0,300}shutil\.copytree/);
assert.match(read('work/prepare-independent.py'), /'pdf\.worker\.mjs','vendor'[\s\S]{0,180}shutil\.copytree/);
assert.match(read(app+'android/java/com/thingsbook/library/MainActivity.java'), /path\.startsWith\("\/vendor\/"\)[\s\S]{0,260}path\.endsWith\("\.mjs"\)\?"text\/javascript"/);
assert.match(read('work/thingsbook-desktop/main.cjs'), /\['vendor\/'[\s\S]{0,500}relative\.startsWith\(prefix\)[\s\S]{0,500}text\/javascript/);

class Element {
  constructor(tag) {
    this.ownerDocument = doc; this.tag = tag; this.children = [];
    this.attrs = {}; this.events = {}; this.textContent = ''; this.value = '';
  }
  append(n) { this.children.push(n); }
  setAttribute(k,v) { this.attrs[k] = v; }
  addEventListener(k,fn) { this.events[k] = fn; }
}
const doc = {createElement: tag => new Element(tag)};
const content = (...passages) => ({querySelectorAll: () => passages.map(textContent => ({textContent}))});

(async()=>{
  const {excerpt,mount} = await import(pathToFileURL(path.join(root,app,asset)));
  const chapter1 = content('  ', 'The keeper lit the old lamp.', 'No spoilers beyond this chapter.');
  const chapter2 = content('The keeper returned at sunrise.');
  assert.equal(excerpt(chapter1),'The keeper lit the old lamp.');
  assert.equal(excerpt(content(' ')),'');
  assert.ok(excerpt(content('long '.repeat(100))).length <= 281);
  assert.equal(excerpt(content('An   excerpt\nfrom the page.')),'An excerpt from the page.');
  const host = new Element('div');
  mount(host, chapter1);
  const [panel] = host.children;
  const [summary,label,compare,source] = panel.children;
  const [draft] = label.children;
  assert.equal(summary.textContent,'Recall this chapter');
  assert.equal(source.hidden,true);
  assert.equal(source.textContent,'');
  assert.equal(draft.spellcheck,false);
  compare.events.click();
  assert.equal(source.hidden,false,'can compare without typing');
  assert.match(source.textContent,/lit the old lamp/);
  assert.ok(!source.textContent.includes('sunrise'),'other chapters are absent');
  draft.value='Synthetic thought in my own words.';
  panel.open=false;
  panel.events.toggle();
  assert.equal(draft.value,'');
  assert.equal(source.textContent,'');
  assert.equal(source.hidden,true);
  const empty = new Element('div');
  mount(empty, content(''));
  assert.equal(empty.children.length,0,'no recall UI for a textless chapter');
  const next = new Element('div');
  mount(next, chapter2);
  assert.equal(next.children[0].children[1].children[0].value,'','next chapter begins without a draft');
  next.children[0].children[2].events.click();
  assert.match(next.children[0].children[3].textContent,/returned at sunrise/);
  console.log('chapter recall: local assets, optional reveal, no spoiler, draft reset and empty state passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
