// Highlight of the day in real Chromium: the library home shows no card with no highlights; after a passage is
// highlighted it shows the passage, the book and author, and "Open this page" opens the reader on that passage.
// A note-only highlight shows no passage, only the highlight count (user, Dec 13, 2026). Skips without Playwright.
'use strict';
let chromium; try { ({chromium} = require('playwright')); } catch { try { ({chromium} = require('playwright-core')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); } }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, cleanup, launchOrSkip} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-daily-'));
const BOOK = 'The lantern shone over the harbour every night of the winter.\n\nThe ledger listed every boat that came home before dark.\n\nIn spring the keeper painted the door a bright blue.\n';
const wait = (page, fn, arg, timeout = 20000) => page.waitForFunction(fn, arg, {timeout});
const card = page => page.evaluate(() => { const c = $('highlight-of-day'); return {hidden: c.hidden, text: c.textContent}; });

async function main() {
  await serve(app);
  const context = await launchOrSkip(chromium, profile, {headless:true, viewport:{width:1280, height:900}});
  const page = context.pages()[0] || await context.newPage();
  const problems = []; page.on('pageerror', error => problems.push(error.message));
  await page.goto('http://127.0.0.1:8765/');
  await wait(page, () => typeof db !== 'undefined' && !!db);
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Highlight of the day test 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  const report = [];

  assert.equal((await card(page)).hidden, true, 'no card in an empty library');
  await page.setInputFiles('#book-files', {name:'Harbour.txt', mimeType:'text/plain', buffer:Buffer.from(BOOK)});
  await page.evaluate(() => upload({preventDefault(){}}));
  await wait(page, () => books.length === 1, null, 30000);
  const id = await page.evaluate(() => books[0].id);
  await page.evaluate(id => updateBook(id, {author:'A. Keeper'}).then(render), id);
  assert.equal((await card(page)).hidden, true, 'no card while the book has no highlights');

  await page.evaluate(id => updateBook(id, {highlights:[{id:'n1', location:0, paragraph:0, text:'', note:'only a note', created:1}]}).then(render), id);
  // User, Dec 13, 2026: a note-only highlight shows no passage, but the highlight count shows on its own in the card's spot.
  const noteOnly = await page.evaluate(() => { const c = $('highlight-of-day'); return {hidden: c.hidden, children: c.children.length, count: c.querySelector('.highlight-count')?.textContent, passage: !!c.querySelector('blockquote')}; });
  assert.deepEqual(noteOnly, {hidden: false, children: 1, count: 'You have 1 highlight across 1 book: Harbour (1).', passage: false}, 'a note-only highlight shows the count alone, no passage');
  report.push('no card in an empty library or for a book without highlights; a note-only highlight shows the count alone');

  await page.evaluate(id => updateBook(id, {highlights:[{id:'h1', location:0, paragraph:1, text:'The ledger listed every boat that came home before dark.', created:2}]}).then(render), id);
  const shown = await card(page);
  assert.equal(shown.hidden, false, 'the card shows once a passage is highlighted');
  assert.match(shown.text, /HIGHLIGHT OF THE DAY/);
  assert.match(shown.text, /The ledger listed every boat that came home before dark\./);
  assert.match(shown.text, /Harbour · A\. Keeper/);
  const order = await page.evaluate(() => [...document.querySelector('main').children].map(n => n.id || n.className));
  assert.equal(order.indexOf('highlight-of-day'), order.indexOf('continue-reading') + 1, 'the card sits under Continue reading');
  report.push('the card shows the passage, the book and the author, under Continue reading');

  await page.evaluate(() => [...$('highlight-of-day').querySelectorAll('button')].find(b => /Open this page/.test(b.textContent)).click());
  await wait(page, () => $('reader-dialog').open && document.querySelectorAll('#reader-content .reader-passage').length >= 3 && !ThingsReader.context()?.loading);
  await wait(page, () => ThingsReader.context()?.paragraph === 1, null, 10000);
  const where = await page.evaluate(() => ({title: $('reader-title').textContent, ctx: ThingsReader.context()}));
  assert.match(where.title, /Harbour/, 'the reader opened the highlighted book');
  assert.equal(where.ctx.location, 0, 'on the highlighted location');
  assert.equal(where.ctx.paragraph, 1, 'on the highlighted passage');
  report.push('"Open this page" opens the reader on the highlighted book, location and passage');
  await page.evaluate(() => closeReader());

  // Recall-first: hide the passage, say the idea, reveal, grade. Remembered
  // rests the passage (card goes away); due again it returns, and Still
  // fuzzy sends it to tomorrow with the step reset.
  const clickCard = label => page.evaluate(label => [...$('highlight-of-day').querySelectorAll('button')].find(b => b.textContent === label).click(), label);
  await clickCard('Hide & recall');
  const hidden = await page.evaluate(() => ({quote: $('highlight-of-day').querySelector('blockquote').hidden, prompt: $('highlight-of-day').querySelector('.recall-prompt').textContent, promptHidden: $('highlight-of-day').querySelector('.recall-prompt').hidden}));
  assert.equal(hidden.quote, true, 'Hide & recall hides the passage');
  assert.equal(hidden.promptHidden, false, 'the recall prompt shows');
  assert.match(hidden.prompt, /say the idea in your own words/);
  await clickCard('Reveal passage');
  const revealed = await page.evaluate(() => ({quote: $('highlight-of-day').querySelector('blockquote').hidden, grades: [...$('highlight-of-day').querySelectorAll('button')].filter(b => !b.hidden).map(b => b.textContent)}));
  assert.equal(revealed.quote, false, 'Reveal shows the passage again');
  assert.ok(revealed.grades.includes('Still fuzzy — tomorrow') && revealed.grades.includes('I remembered'), 'both grades offered after reveal');
  await clickCard('I remembered');
  await wait(page, () => books[0].highlights[0].recallStep === 1 && $('highlight-of-day').hidden);
  const kept = await page.evaluate(() => books[0].highlights[0]);
  assert.match(kept.recallDue, /^\d{4}-\d{2}-\d{2}$/, 'remembered grade persists a due day on the highlight');
  report.push('Hide & recall hides the passage behind an own-words prompt; Reveal offers Still fuzzy / I remembered; remembered persists step 1 and the card rests');

  await page.evaluate(id => updateBook(id, book => ({highlights: book.highlights.map(h => ({...h, recallDue: '2000-01-01'}))})).then(render), id);
  assert.equal((await card(page)).hidden, false, 'a due passage returns to the card');
  await clickCard('Hide & recall'); await clickCard('Reveal passage'); await clickCard('Still fuzzy — tomorrow');
  await wait(page, () => books[0].highlights[0].recallStep === 0 && $('highlight-of-day').hidden);
  report.push('a due passage returns; Still fuzzy resets the step and sends it to tomorrow');

  assert.deepEqual(problems, [], `no page errors: ${problems.join('; ')}`);
  console.log(`PASS Highlight of the day in Chromium:\n- ${report.join('\n- ')}`);
  await context.close();
}

main().then(() => { cleanup(profile); process.exit(0); }, error => { console.error(error); cleanup(profile); process.exit(1); });
