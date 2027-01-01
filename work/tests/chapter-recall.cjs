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
assert.match(appShell, /<details class="reader-notes">[^\n]*id="reader-recall"[^\n]*<\/details>/);
assert.ok(!appShell.includes(asset), 'recall module is not eager');
assert.match(reader, /if\(current\.epub&&window\.ThingsRadar\?\.aiControls\(localStorage\)\.recall!==false\)import\('\.\/vendor\/reader-recall\.mjs'\)/, 'recall mounts for EPUB unless turned off in Reading Radar AI controls');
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
const content = (...passages) => ({querySelectorAll: selector => passages.map(p=>typeof p==='string' ? ['P',p] : p)
  .filter(([tag])=>selector.includes(tag.toLowerCase()+'.reader-passage'))
  .map(([tagName,textContent])=>({tagName,textContent}))});

(async()=>{
  const {excerpt,mount,earlierPassages} = await import(pathToFileURL(path.join(root,app,asset)));
  const chapter1 = content('  ', 'The keeper lit the old lamp.', 'No spoilers beyond this chapter.');
  const chapter2 = content('The keeper returned at sunrise.');
  assert.equal(excerpt(chapter1),'The keeper lit the old lamp.');
  assert.equal(excerpt(content(' ')),'');
  assert.ok(excerpt(content('long '.repeat(100))).length <= 281);
  assert.equal(excerpt(content('An   excerpt\nfrom the page.')),'An excerpt from the page.');
  const host = new Element('div');
  mount(host, chapter1);
  const [toggle,panel] = host.children;
  const [label,compare,source] = panel.children;
  const [draft] = label.children;
  assert.equal(toggle.textContent,'Recall this chapter');
  assert.equal(panel.hidden,true,'exercise starts collapsed in Notes');
  toggle.events.click();
  assert.equal(panel.hidden,false);
  assert.equal(source.hidden,true);
  assert.equal(source.textContent,'');
  assert.equal(draft.spellcheck,false);
  compare.events.click();
  assert.equal(source.hidden,false,'can compare without typing');
  assert.match(source.textContent,/lit the old lamp/);
  assert.ok(!source.textContent.includes('sunrise'),'other chapters are absent');
  draft.value='Synthetic thought in my own words.';
  toggle.events.click();
  assert.equal(panel.hidden,true);
  assert.equal(draft.value,'');
  assert.equal(source.textContent,'');
  assert.equal(source.hidden,true);
  const empty = new Element('div');
  mount(empty, content(''));
  assert.equal(empty.children.length,0,'no recall UI for a textless chapter');
  const next = new Element('div');
  mount(next, chapter2);
  const [,nextPanel] = next.children;
  assert.equal(nextPanel.children[0].children[0].value,'','next chapter begins without a draft');
  nextPanel.children[1].events.click();
  assert.match(nextPanel.children[2].textContent,/returned at sunrise/);
  assert.equal(excerpt(content(['LI','Keep the signal in sight.'])),'Keep the signal in sight.');
  assert.equal(excerpt(content(['PRE','Night settles.\nThe lamp stays lit.'])),'Night settles.\nThe lamp stays lit.');
  assert.equal(excerpt(content(['IMG','Not readable prose'])),'');
  const trail=[['H1','Heading'],['P','First'],['P',' '],['LI','Second'],['PRE','Third'],['P','Current secret'],['P','Future secret']].map(([tagName,textContent],i)=>({tagName,textContent,dataset:{passage:String(i)}}));
  const snapshot={querySelectorAll:()=>trail};
  assert.deepEqual(earlierPassages(snapshot,5),[{ordinal:2,text:'First'},{ordinal:4,text:'Second'},{ordinal:5,text:'Third'}]);
  assert.deepEqual(earlierPassages(snapshot,0),[]);
  assert.deepEqual(earlierPassages(snapshot,99),[]);
  trail[5].dataset.passage='4'; assert.deepEqual(earlierPassages(snapshot,5),[]);
  trail[5].dataset.passage='5'; trail[4].textContent='😀'.repeat(201);
  assert.equal(Array.from(earlierPassages(snapshot,5).at(-1).text).length,180);
  console.log('chapter recall: local assets, optional reveal, no spoiler, draft reset and empty state passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
