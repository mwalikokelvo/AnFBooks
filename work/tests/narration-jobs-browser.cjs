'use strict';
/* The whole pick-a-voice journey in real Chromium: add your own book, pick
 * a pack voice from all 18, export the job package, render chapter one on
 * the "laptop" (the real script, a fake fast engine), bring it back and
 * play it while the rest is still waiting, refuse a tampered chapter,
 * finish the book, and make a second voice a new job rather than an
 * overwrite. The narrator line stays true at every step. */
let chromium; try { ({chromium} = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {serve, cleanup} = require('./browser-helpers.cjs');

const root = path.resolve(__dirname, '..', '..');
const python = process.platform === 'win32' ? 'python' : 'python3';
if (spawnSync(process.platform === 'win32' ? 'where' : 'which', ['ffmpeg']).status !== 0) {
  console.log('SKIP: ffmpeg is not installed, so no chapter can be rendered for this journey.');
  process.exit(0);
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'anf-narration-ui-'));
  const shot = process.env.ANF_NARRATION_SHOT; // a path prefix; -picker.png etc. are added
  const server = await serve(path.join(root, 'outputs/ThingsBook'));
  const context = await chromium.launchPersistentContext(path.join(tmp, 'profile'),
    {headless: true, viewport: {width: 1280, height: 900}, acceptDownloads: true,
     args: ['--autoplay-policy=no-user-gesture-required']});
  const page = context.pages()[0] || await context.newPage();
  page.on('dialog', d => d.accept());
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const body = () => page.textContent('#narration-body');
  const note = () => page.textContent('#narration-status');
  try {
    await page.goto('http://127.0.0.1:8765/');
    await page.waitForFunction(() => typeof db !== 'undefined' && !!db, null, {timeout: 20000});
    await page.evaluate(() => unlock({preventDefault() {}}));
    await page.waitForFunction(() => !!key, null, {timeout: 30000});

    // Your own book, added the ordinary way.
    const book = '# The Harbour\n\nChapter one opens by the harbour. ' + 'A calm synthetic sentence for the fake engine. '.repeat(5) +
      '\n\n# The Crossing\n\nChapter two crosses the water. ' + 'Another synthetic sentence, still in order. '.repeat(5) +
      '\n\n# Home\n\nChapter three comes home. ' + 'The last synthetic sentence of the test book. '.repeat(5) + '\n';
    await page.evaluate(() => { if (!$('upload-dialog').open) $('upload-dialog').showModal(); });
    await page.setInputFiles('#book-files', {name: 'The Synthetic Harbour.txt', mimeType: 'text/plain', buffer: Buffer.from(book)});
    await page.evaluate(() => upload({preventDefault() {}}));
    await page.waitForFunction(() => books.length === 1, null, {timeout: 20000});
    await page.evaluate(() => { $('upload-dialog').close(); showDetail(books[0].id); });
    await page.click('#narrate-book');

    // Every pack voice the app knows, with its language, and no live lie.
    await page.waitForSelector('#narration-voices button[data-voice]', {timeout: 20000});
    assert.strictEqual(await page.evaluate(() => document.querySelectorAll('#narration-voices button[data-voice]').length), 18);
    let text = await body();
    for (const name of ['Burt', 'Rosa', 'Jean', 'Cart', 'Grandpa', 'Flo']) assert.match(text, new RegExp(name));
    assert.match(text, /Español reference/);
    assert.match(text, /no live reading in that voice/);
    assert.match(text, /3 chapters or parts/);
    assert.match(text, /laptop's pace is unverified/);
    await page.click('button[data-voice="burt-deep-smooth"]');
    if (shot) {
      await page.screenshot({path: `${shot}-picker.png`});
      await page.setViewportSize({width: 390, height: 844});
      await page.screenshot({path: `${shot}-picker-mobile.png`});
      await page.setViewportSize({width: 1280, height: 900});
    }
    await page.click('#narration-create');
    await page.waitForSelector('.narration-job', {timeout: 10000});
    assert.match(await body(), /Queued here/);

    // Export the package for real, through the download.
    const [download] = await Promise.all([page.waitForEvent('download'),
      page.click('.narration-job button[data-action="export"]')]);
    const packagePath = path.join(tmp, 'book.anf-job.json');
    await download.saveAs(packagePath);
    await page.waitForFunction(() => document.getElementById('narration-body').textContent.includes('Package exported'), null, {timeout: 10000});
    const pack = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
    assert.strictEqual(pack.schema, 'anf-narration-job/1');
    assert.strictEqual(pack.narrator.label, 'Burt');
    assert.deepStrictEqual(pack.chapters.map(c => c.title), ['The Harbour', 'The Crossing', 'Home']);
    assert.match(pack.warning, /full text of the book, unencrypted/);
    assert.match(pack.engine.command, /--job-package/);

    // The laptop: the real script, a fake engine, chapter one first.
    fs.writeFileSync(path.join(tmp, 'reference.wav'), 'a synthetic stand-in, hashed and never copied');
    fs.writeFileSync(path.join(tmp, 'fake.py'), [
      'import sys, wave, struct, math',
      'rate = 22050; frames = int(rate * 1.5)',
      'w = wave.open(sys.argv[2], "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate)',
      'w.writeframes(b"".join(struct.pack("<h", int(6000 * math.sin(i / 20))) for i in range(frames))); w.close()',
    ].join('\n'));
    const render = extra => {
      const r = spawnSync(python, [path.join(root, 'work/prerender/prerender.py'),
        '--job-package', packagePath, '--engine-name', 'VoxCPM2',
        '--reference', path.join(tmp, 'reference.wav'), '--out-dir', path.join(tmp, 'out'),
        '--engine-cmd', `${python} ${path.join(tmp, 'fake.py')} {text} {out} {reference}`, ...extra],
        {encoding: 'utf8'});
      assert.strictEqual(r.status, 0, r.stderr + r.stdout);
    };
    render(['--max-chapters', '1']);
    const out = name => path.join(tmp, 'out', name);
    const statusFile = fs.readdirSync(out('')).find(f => f.endsWith('.anf-status.json'));

    // Chapter one comes back and plays; the rest honestly still waits.
    await page.setInputFiles('#narration-files',
      [out('001-The-Harbour.m4b'), out('001-The-Harbour.anf-receipt.json'), out(statusFile)]);
    await page.waitForFunction(() => document.getElementById('narration-status').textContent.includes('Ready:'), null, {timeout: 30000});
    text = await body();
    assert.match(text, /1 of 3 chapters ready/);
    assert.match(text, /Ready to play/);
    assert.match(text, /Package exported — waiting for your computer/);
    assert.match(await note(), /Burt \(pre-rendered · VoxCPM2\)/);
    if (shot) {
      await page.screenshot({path: `${shot}-job.png`});
      await page.setViewportSize({width: 390, height: 844});
      await page.screenshot({path: `${shot}-job-mobile.png`});
      await page.setViewportSize({width: 1280, height: 900});
    }
    await page.click('button[data-play="0"]');
    await page.waitForFunction(() => { const a = document.getElementById('audiobook-audio'); return a && !a.paused && a.duration > 1; }, null, {timeout: 30000});
    assert.match(await page.textContent('#audiobook-now-truth'), /Now playing: Burt \(pre-rendered · VoxCPM2\)/);
    const attached = await page.evaluate(() => window.ThingsPrerendered.load());
    assert.strictEqual(attached[0].narration.chapterIndex, 0);
    await page.evaluate(() => document.getElementById('audiobook-audio').pause());
    await page.click('#narration-jobs-button');
    await page.waitForSelector('.narration-job');

    // The rest renders; a tampered chapter attaches nothing, names nobody.
    render([]);
    fs.mkdirSync(path.join(tmp, 'tampered'));
    const damaged = fs.readFileSync(out('002-The-Crossing.m4b')); damaged[damaged.length - 1] ^= 1;
    fs.writeFileSync(path.join(tmp, 'tampered', '002-The-Crossing.m4b'), damaged);
    await page.setInputFiles('#narration-files',
      [path.join(tmp, 'tampered', '002-The-Crossing.m4b'), out('002-The-Crossing.anf-receipt.json')]);
    await page.waitForFunction(() => document.getElementById('narration-status').textContent.includes('no narrator is claimed'), null, {timeout: 30000});
    assert.match(await body(), /1 of 3 chapters ready/, 'a mismatched receipt never becomes ready');

    // A receipt naming someone else (right id, wrong label) attaches nothing.
    const relabelled = JSON.parse(fs.readFileSync(out('002-The-Crossing.anf-receipt.json'), 'utf8'));
    relabelled.narrator.label = 'Mallory';
    fs.writeFileSync(path.join(tmp, 'tampered', 'relabelled.json'), JSON.stringify(relabelled));
    await page.setInputFiles('#narration-files', [out('002-The-Crossing.m4b'), path.join(tmp, 'tampered', 'relabelled.json')]);
    await page.waitForFunction(() => document.getElementById('narration-status').textContent.includes('different voice'), null, {timeout: 30000});
    assert.match(await body(), /1 of 3 chapters ready/);

    // One bad chapter in a batch (verified receipt, not audio) never loses
    // the good chapter beside it.
    const fakeAudio = Buffer.from('not audio at all, whatever the receipt says');
    fs.writeFileSync(path.join(tmp, 'tampered', 'fake.m4b'), fakeAudio);
    const fakeReceipt = JSON.parse(fs.readFileSync(out('003-Home.anf-receipt.json'), 'utf8'));
    fakeReceipt.audio = {file: 'fake.m4b', bytes: fakeAudio.length,
      sha256: crypto.createHash('sha256').update(fakeAudio).digest('hex')};
    fs.writeFileSync(path.join(tmp, 'tampered', 'fake.json'), JSON.stringify(fakeReceipt));
    await page.setInputFiles('#narration-files',
      [out('002-The-Crossing.m4b'), out('002-The-Crossing.anf-receipt.json'),
       path.join(tmp, 'tampered', 'fake.m4b'), path.join(tmp, 'tampered', 'fake.json')]);
    await page.waitForFunction(() => document.getElementById('narration-body').textContent.includes('2 of 3 chapters ready'), null, {timeout: 30000});
    assert.match(await note(), /could not be added/);

    // The true file finishes the book, and it all survives a reload.
    await page.setInputFiles('#narration-files',
      [out('003-Home.m4b'), out('003-Home.anf-receipt.json')]);
    await page.waitForFunction(() => document.getElementById('narration-body').textContent.includes('3 of 3 chapters ready'), null, {timeout: 30000});
    await page.reload();
    await page.waitForFunction(() => typeof db !== 'undefined' && !!db, null, {timeout: 20000});
    await page.evaluate(() => unlock({preventDefault() {}}));
    await page.waitForFunction(() => !!key, null, {timeout: 30000});
    await page.evaluate(() => window.ThingsPrerendered.openJobs());
    await page.waitForFunction(() => document.getElementById('narration-body').textContent.includes('3 of 3 chapters ready'), null, {timeout: 10000});

    // Another voice is a new job beside the first, never an overwrite;
    // deleting it leaves Burt's finished book alone.
    await page.evaluate(() => window.ThingsPrerendered.narrate(books[0].id));
    await page.waitForSelector('button[data-voice="rosa-espanol"]', {timeout: 20000});
    await page.click('button[data-voice="rosa-espanol"]');
    await page.click('#narration-create');
    await page.waitForFunction(() => document.querySelectorAll('.narration-job').length === 2, null, {timeout: 10000});
    text = await body();
    assert.match(text, /— Rosa/); assert.match(text, /3 of 3 chapters ready/);
    await page.evaluate(() => [...document.querySelectorAll('.narration-job')]
      .find(s => s.textContent.includes('— Rosa')).querySelector('button[data-action="delete"]').click());
    await page.waitForFunction(() => document.querySelectorAll('.narration-job').length === 1, null, {timeout: 10000});
    assert.match(await body(), /3 of 3 chapters ready/);

    // An EPUB's own spine chapters extract through the reader's sanitizer.
    await page.evaluate(() => { document.getElementById('narration-dialog').close(); if (!$('upload-dialog').open) $('upload-dialog').showModal(); });
    await page.setInputFiles('#book-files', path.join(root, 'work/tests/fixtures/kindle/sample.epub'));
    await page.evaluate(() => upload({preventDefault() {}}));
    await page.waitForFunction(() => books.length === 2, null, {timeout: 20000});
    await page.evaluate(() => { $('upload-dialog').close(); return window.ThingsPrerendered.narrate(books.find(b => b.format === 'EPUB').id); });
    await page.waitForSelector('#narration-voices button[data-voice]', {timeout: 20000});
    assert.match(await body(), /[1-9]\d* chapters or parts · about [\d,]+ words/);

    // A lock mid-load wins: pending narration work renders no title after it.
    const raced = await page.evaluate(async () => {
      const pending = window.ThingsPrerendered.openJobs();
      await window.ThingsPrerendered.clear();
      await pending;
      const pending2 = window.ThingsPrerendered.narrate(books[0].id);
      await window.ThingsPrerendered.clear();
      await pending2;
      return {body: document.getElementById('narration-body').textContent,
        open: document.getElementById('narration-dialog').open, jobs: window.ThingsPrerendered.jobs().length};
    });
    assert.deepStrictEqual(raced, {body: '', open: false, jobs: 0}, 'nothing private reappears after a lock');

    // Locking clears jobs from memory like everything private.
    await page.evaluate(() => lock());
    assert.deepStrictEqual(await page.evaluate(() => window.ThingsPrerendered.jobs()), []);
    assert.deepStrictEqual(errors, []);
    console.log('narration jobs browser journey: OK');
  } finally {
    await context.close(); await server.stop(); cleanup(tmp);
  }
}
main().catch(error => { console.error(error); process.exit(1); });
