'use strict';
/* Real Chromium journey: render a tiny chaptered M4B with the local tool and
 * a fake engine, import it with its receipt, play it, jump a chapter, reload,
 * and resume — with the narrator line true at every step, and the same file
 * without a receipt staying "Unknown narrator". */
let chromium; try { ({chromium} = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {serve} = require('./browser-helpers.cjs');

const root = path.resolve(__dirname, '..', '..');
const python = process.platform === 'win32' ? 'python' : 'python3';
if (spawnSync(process.platform === 'win32' ? 'where' : 'which', ['ffmpeg']).status !== 0) {
  console.log('SKIP: ffmpeg is not installed, so no real M4B can be rendered for this journey.');
  process.exit(0);
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'anf-prerender-ui-'));
  fs.writeFileSync(path.join(tmp, 'book.md'),
    '# Chapter One\n\n' + 'A calm sentence for the fake engine to render. '.repeat(6) +
    '\n\n# Chapter Two\n\n' + 'The second chapter also has enough to hear. '.repeat(6) + '\n');
  fs.writeFileSync(path.join(tmp, 'fake.py'), [
    'import sys, wave, struct, math',
    'text = open(sys.argv[1], encoding="utf-8").read()',
    'rate = 22050; frames = int(rate * (1.2 + len(text) / 120))',
    'w = wave.open(sys.argv[2], "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate)',
    'w.writeframes(b"".join(struct.pack("<h", int(6000 * math.sin(i / 20))) for i in range(frames))); w.close()',
  ].join('\n'));
  const rendered = spawnSync(python, [path.join(root, 'work/prerender/prerender.py'),
    '--input', path.join(tmp, 'book.md'), '--title', 'The Quiet Book', '--narrator', 'Burt',
    '--narrator-id', 'burt-deep-smooth', '--engine-name', 'VoxCPM2',
    '--job', path.join(tmp, 'job'), '--out', path.join(tmp, 'The-Quiet-Book.m4b'),
    '--engine-cmd', `${python} ${path.join(tmp, 'fake.py')} {text} {out}`], {encoding: 'utf8'});
  assert.strictEqual(rendered.status, 0, rendered.stderr + rendered.stdout);

  const server = await serve(path.join(root, 'outputs/ThingsBook'));
  const context = await chromium.launchPersistentContext(path.join(tmp, 'profile'),
    {headless: true, args: ['--autoplay-policy=no-user-gesture-required']});
  const page = context.pages()[0] || await context.newPage();
  page.on('dialog', d => d.accept());
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  try {
    await page.goto('http://127.0.0.1:8765/');
    await page.waitForFunction(() => typeof db !== 'undefined' && !!db, null, {timeout: 20000});
    assert.strictEqual(await page.evaluate(() => db.version), 5);
    await page.evaluate(() => unlock({preventDefault() {}}));
    await page.waitForFunction(() => !!key, null, {timeout: 30000});
    await page.click('#audiobooks-nav');
    await page.waitForSelector('#audiobook-dialog[open]');

    // With its receipt: named, verified, chaptered.
    await page.setInputFiles('#audiobook-files',
      [path.join(tmp, 'The-Quiet-Book.m4b'), path.join(tmp, 'The-Quiet-Book.anf-receipt.json')]);
    await page.waitForFunction(() => document.getElementById('audiobook-status').textContent.includes('receipt verified'), null, {timeout: 30000});
    let list = await page.textContent('#audiobook-list');
    assert.match(list, /Burt \(pre-rendered · VoxCPM2\) · 2 chapters/);

    await page.click('#audiobook-list .audiobook-row button.primary');
    await page.waitForFunction(() => { const a = document.getElementById('audiobook-audio'); return a && !a.paused && a.duration > 3; }, null, {timeout: 30000});
    assert.match(await page.textContent('#audiobook-now-truth'), /Now playing: Burt \(pre-rendered · VoxCPM2\)/);
    const signal = await page.evaluate(() => window.ThingsPrerendered.signal());
    assert.deepStrictEqual({kind: signal.kind, verified: signal.receiptVerified, engine: signal.engine, playing: signal.playing},
      {kind: 'pre-rendered-audio', verified: true, engine: 'VoxCPM2', playing: true});

    // Jump to chapter two, let it play a moment, pause: the place is saved.
    await page.selectOption('#audiobook-chapter', '1');
    await page.waitForFunction(() => document.getElementById('audiobook-audio').currentTime > 2, null, {timeout: 10000});
    await page.evaluate(() => document.getElementById('audiobook-audio').pause());
    const at = await page.evaluate(() => document.getElementById('audiobook-audio').currentTime);
    assert.ok(at > 2, `chapter jump landed in chapter two (${at}s)`);
    await page.waitForFunction(async () => (await window.ThingsPrerendered.load()).some(i => i.position > 2), null, {timeout: 10000}).catch(async () => {
      // waitForFunction does not await page promises on every version; check directly.
      assert.ok((await page.evaluate(() => window.ThingsPrerendered.load())).some(i => i.position > 2), 'position sealed');
    });
    // Player extras in the whole app: bookmark, chapter queue, sleep,
    // waveform — and a small explicit seek across the chapter boundary
    // must not count as finishing the chapter (queue/sleep untouched).
    await page.waitForSelector('#audiobook-extras', {timeout: 10000});
    await page.click('#audiobook-bookmark-add');
    await page.waitForFunction(() => document.getElementById('audiobook-bookmarks').textContent.includes('Chapter Two'), null, {timeout: 10000});
    await page.selectOption('#audiobook-chapter', '0');
    await page.click('#audiobook-queue-add');
    await page.waitForFunction(() => document.getElementById('audiobook-queue').textContent.includes('Chapter One'), null, {timeout: 10000});
    await page.selectOption('#audiobook-sleep', 'chapters:1');
    const starts = await page.evaluate(async () => (await window.ThingsPrerendered.load()).find(i => i.receipt.verified).chapters.map(c => c.start));
    assert.ok(starts.length >= 2 && starts[1] > 0.5, `chapter starts known (${starts})`);
    await page.evaluate(async start => {
      const audio = document.getElementById('audiobook-audio');
      const seeked = () => new Promise(resolve => audio.addEventListener('seeked', resolve, {once: true}));
      let done = seeked(); audio.currentTime = Math.max(0, start - 0.3); await done;
      done = seeked(); audio.currentTime = start + 0.3; await done;
      await new Promise(resolve => setTimeout(resolve, 700));
    }, starts[1]);
    const afterSeek = await page.evaluate(() => ({
      at: document.getElementById('audiobook-audio').currentTime,
      queue: document.getElementById('audiobook-queue').textContent,
      sleep: document.getElementById('audiobook-sleep').value,
    }));
    assert.ok(afterSeek.at > starts[1], `short seek stayed in chapter two (${afterSeek.at}s), queue did not jump`);
    assert.match(afterSeek.queue, /Chapter One/, 'queue untouched by a seek');
    assert.strictEqual(afterSeek.sleep, 'chapters:1', 'sleep not spent by a seek');
    await page.selectOption('#audiobook-sleep', 'off');
    await page.click('#audiobook-waveform-show');
    await page.waitForFunction(() => /Waveform decoded locally|No waveform/.test(document.getElementById('audiobook-waveform-note').textContent), null, {timeout: 15000});
    // Back to a resume place in chapter two for the reload below; the
    // bookmark and queue must restore with it.
    await page.evaluate(() => { const a = document.getElementById('audiobook-audio'); a.currentTime = Math.max(2.5, a.duration - 1); });
    await page.waitForFunction(async () => {
      const item = (await window.ThingsPrerendered.load()).find(i => i.receipt.verified);
      return item.position > 2 && item.bookmarks?.length >= 1 && item.queue?.length === 1;
    }, null, {timeout: 10000}).catch(async () => {
      const item = (await page.evaluate(() => window.ThingsPrerendered.load())).find(i => i.receipt.verified);
      assert.ok(item.position > 2 && item.bookmarks?.length >= 1 && item.queue?.length === 1,
        `bookmark+queue sealed (${JSON.stringify({position: item.position, bookmarks: item.bookmarks, queue: item.queue})})`);
    });
    if (process.env.ANF_PRERENDER_SHOT) {
      await page.screenshot({path: process.env.ANF_PRERENDER_SHOT});
      await page.setViewportSize({width: 390, height: 844});
      await page.screenshot({path: process.env.ANF_PRERENDER_SHOT.replace(/\.png$/, '-mobile.png')});
      await page.setViewportSize({width: 1280, height: 720});
    }

    // Reload: still there, still true, resumes in chapter two.
    await page.reload();
    await page.waitForFunction(() => typeof db !== 'undefined' && !!db, null, {timeout: 20000});
    await page.evaluate(() => unlock({preventDefault() {}}));
    await page.waitForFunction(() => !!key, null, {timeout: 30000});
    await page.click('#audiobooks-nav');
    await page.waitForFunction(() => document.getElementById('audiobook-list').textContent.includes('Resume'), null, {timeout: 10000});
    await page.click('#audiobook-list .audiobook-row button.primary');
    await page.waitForFunction(() => { const a = document.getElementById('audiobook-audio'); return a && !a.paused && a.currentTime > 2; }, null, {timeout: 30000});
    await page.waitForFunction(() =>
      document.getElementById('audiobook-bookmarks')?.textContent.includes('Chapter Two') &&
      document.getElementById('audiobook-queue')?.textContent.includes('Chapter One'),
      null, {timeout: 10000});

    // The same bytes without a receipt: no narrator is claimed.
    await page.evaluate(() => document.getElementById('audiobook-audio').pause());
    await page.setInputFiles('#audiobook-files', [path.join(tmp, 'The-Quiet-Book.m4b')]);
    await page.waitForFunction(() => document.getElementById('audiobook-status').textContent.includes('Unknown narrator'), null, {timeout: 30000});
    list = await page.textContent('#audiobook-list');
    assert.match(list, /Unknown narrator \(imported audio\)/);

    // Switching books never overwrites the destination's saved place with
    // the source-change events at zero (independent review finding).
    const shelf = await page.evaluate(() => window.ThingsPrerendered.load());
    const verified = shelf.find(i => i.receipt.verified), unknown = shelf.find(i => !i.receipt.verified);
    assert.ok(verified.position > 2);
    await page.evaluate(id => window.ThingsPrerendered.play(id), unknown.id);
    await page.waitForFunction(() => !document.getElementById('audiobook-audio').paused, null, {timeout: 30000});
    await page.evaluate(id => window.ThingsPrerendered.play(id), verified.id);
    await page.waitForFunction(() => { const a = document.getElementById('audiobook-audio'); return !a.paused && a.currentTime > 2; }, null, {timeout: 30000});
    await page.evaluate(() => document.getElementById('audiobook-audio').pause());

    // A renamed non-audio file is refused plainly.
    await page.setInputFiles('#audiobook-files', {name: 'book.m4b', mimeType: 'audio/mp4', buffer: Buffer.from('PK\x03\x04 not audio')});
    await page.waitForFunction(() => document.getElementById('audiobook-status').textContent.includes('not M4B/M4A, MP3, OGG, OPUS, WAV or FLAC'), null, {timeout: 10000});

    // Locking clears playback and the shelf from memory.
    await page.evaluate(() => lock());
    assert.strictEqual(await page.evaluate(() => window.ThingsPrerendered.signal()), null);
    assert.deepStrictEqual(errors, []);
    console.log('prerendered browser journey: OK');
  } finally {
    await context.close(); await server.stop();
    fs.rmSync(tmp, {recursive: true, force: true});
  }
}
main().catch(error => { console.error(error); process.exit(1); });
