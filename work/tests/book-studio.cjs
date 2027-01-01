const assert = require('node:assert');
const S = require('../../outputs/ThingsBook/vendor/book-studio.js');

// idea -> outline
const p = S.newProject({ title: 'Test Book', idea: 'Why habits beat goals', structure: 'argument', goalWords: 20000 });
assert.equal(p.chapters.length, 8);
assert.ok(p.chapters[0].purpose.includes('habits beat goals'));
assert.equal(S.newProject({ title: 'x', idea: 'y', structure: 'bogus' }).structure, 'three-act');

// scaffold is prompts, labelled, writes no fake prose claim
const sc = S.scaffold(p, p.chapters[0]);
assert.ok(sc.includes('not prose') && sc.includes('Delete as you write'));

// words / progress / goals
p.chapters[0].draft = 'One two three. Sales rose 40% in 2024 according to research.';
p.chapters[0].status = 'done';
const prog = S.progress(p);
assert.equal(prog.chaptersDone, 1); assert.ok(prog.words > 5); assert.ok(prog.pct >= 0);

// claim-check: unchecked without source, checked with
let cc = S.claimCheck(p);
assert.equal(cc.unchecked.length, 1); assert.equal(cc.checked.length, 0);
p.chapters[0].sources = ['Example Institute report 2024, table 2'];
cc = S.claimCheck(p);
assert.equal(cc.unchecked.length, 0); assert.equal(cc.checked.length, 1);

// overlap guard catches verbatim runs, ignores paraphrase
const src = 'the quick brown fox jumps over the lazy dog near the river bank today';
assert.ok(S.overlapRuns('xx ' + src + ' yy', src) > 0);
assert.equal(S.overlapRuns('a fox leapt across a sleepy hound by the water', src), 0);

// snapshots restore + before-restore kept
const snap = S.snapshot(p, 'v1');
p.chapters[0].draft = 'changed entirely';
const r = S.restoreSnapshot(p, snap.id);
assert.ok(r.ok && p.chapters[0].draft.includes('Sales rose'));
assert.ok(p.snapshots.some((s) => s.label.startsWith('Before restore')));
assert.equal(S.restoreSnapshot(p, 'nope').ok, false);

// exports carry disclosure; aiUsed changes wording honestly
assert.ok(S.toMarkdown(p).includes('No AI drafting was used through this writing tool'));
p.aiUsed = true;
assert.ok(S.toMarkdown(p).includes('drafted with AI assistance'));
assert.ok(S.toText(p).includes('Chapter 1'));
const html = S.toPrintHtml(p);
assert.ok(html.includes('not a PDF') && html.includes('Print'));
assert.ok(!S.toPrintHtml({ ...p, title: '<script>x</script>' }).includes('<script>x'));

// EPUB is a real zip: PK header, mimetype first, stored
const epub = S.toEpub(p);
assert.equal(epub[0], 0x50); assert.equal(epub[1], 0x4b);
const head = Buffer.from(epub.slice(0, 80)).toString('latin1');
assert.ok(head.includes('mimetype') && head.includes('application/epub+zip'));
assert.ok(Buffer.from(epub).toString('latin1').includes('content.opf')); assert.ok(Buffer.from(epub).toString('latin1').includes('nav.xhtml')); assert.match(Buffer.from(epub).toString('latin1'),/urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/);

// brain honesty: bad endpoint / no key send nothing; fake fetch proves shape
(async () => {
  let called = 0;
  const fake = async () => { called++; return { ok: true, json: async () => ({ choices: [{ message: { content: 'Draft text [source needed].' } }] }) }; };
  let res = await S.brainDraft({ endpoint: 'http://evil.example/v1', apiKey: 'k', project: p, chapter: p.chapters[0] }, fake);
  assert.equal(res.ok, false); assert.equal(called, 0);
  res = await S.brainDraft({ endpoint: 'http://localhost.evil.example/v1', apiKey: 'k', project: p, chapter: p.chapters[0] }, fake); assert.equal(res.ok,false); assert.equal(called,0);
  res = await S.brainDraft({ endpoint: 'https://api.example/v1', apiKey: '', project: p, chapter: p.chapters[0] }, fake);
  assert.equal(res.ok, false); assert.equal(called, 0);
  res = await S.brainDraft({ endpoint: 'http://localhost:11434/v1', apiKey: '', model: 'm', project: p, chapter: p.chapters[0] }, fake);
  assert.equal(res.ok, true); assert.ok(res.text.includes('[source needed]'));
  console.log('book-studio: all assertions passed');
})().catch((e) => { console.error(e); process.exit(1); });

// Lazy wiring + markup honesty (correction -> check).
const fs2 = require('node:fs'), path2 = require('node:path');
const read2 = n => fs2.readFileSync(path2.join(__dirname,'../..',n),'utf8');
assert.doesNotMatch(read2('outputs/ThingsBook/index.html'), /<script src="vendor\/book-studio\.js"/, 'book-studio loads on first use, not eagerly');
assert.match(read2('outputs/ThingsBook/vendor/tool-openers.js'), /sc\.src='vendor\/book-studio\.js'/, 'tool-openers lazy-loads book-studio');
assert.doesNotMatch(read2('outputs/ThingsBook/vendor/book-studio.js'), /\.innerHTML\s*=/, 'dialog is DOM-built, never markup');
