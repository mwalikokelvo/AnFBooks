// Chrome auto-hide + reader sheet grab handle in real Chromium: a fast
// scroll down hides the library sidebar (wide screens) and the reader
// heading/dock, a scroll up / tap / top / left edge brings them back, slow
// reading scrolls and programmatic jumps never hide, narration and an open
// tools sheet block hiding, the opt-out works, and the grab handle opens
// and closes the contents/settings sheet by tap and by drag. Swipe-page
// gestures stay wired. Skips without Playwright.
'use strict';
let chromium; try { ({chromium} = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, launchOrSkip, cleanup} = require('./browser-helpers.cjs');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-chrome-'));
const origin = 'http://127.0.0.1:8765', shots = process.env.TB_SHOTS || '';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  const server = await serve(path.resolve(__dirname, '../../outputs/ThingsBook'));
  const context = await launchOrSkip(chromium, profile, {
    headless: true, hasTouch: true, viewport: {width: 1280, height: 800},
    ...(process.env.ANF_CHROMIUM ? {executablePath: process.env.ANF_CHROMIUM} : {})
  });
  const report = [];
  try {
    const page = context.pages()[0] || await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(origin);
    await page.waitForFunction(() => typeof ThingsChromeAutohide !== 'undefined' && typeof db !== 'undefined' && !!db);

    // Tracker rules in isolation: slow never hides, fast hides, up shows,
    // a screen-sized jump (seek/restore) does not, the top always shows.
    const tracker = await page.evaluate(() => {
      const run = feeds => { const t = ThingsChromeAutohide.createTracker(); return feeds.map(([y, ms]) => t.feed(y, ms)); };
      const slow = run([[0, 0], ...Array.from({length: 40}, (_, i) => [(i + 1) * 5, (i + 1) * 60])]);
      const fast = run([[0, 0], [60, 16], [120, 32], [180, 48]]);
      const up = run([[500, 0], [480, 16], [460, 32]]);
      const jump = run([[0, 0], [5000, 16], [5060, 32], [5120, 48], [5180, 64]]);
      const top = run([[500, 0], [4, 16]]);
      const coalesced = (() => { const t = ThingsChromeAutohide.createTracker(); t.feed(0, 0, true); return t.feed(1920, 50, true); })();
      const seekJump = (() => { const t = ThingsChromeAutohide.createTracker(); t.feed(0, 0); return t.feed(1920, 50); })();
      return {slow, fast, up, jump, top, coalesced, seekJump};
    });
    assert.ok(!tracker.slow.includes('hide'), 'slow reading scroll never hides');
    assert.ok(tracker.fast.includes('hide'), 'fast scroll down hides');
    assert.ok(tracker.up.includes('show'), 'scroll up shows');
    assert.ok(!tracker.jump.slice(0, 2).includes('hide'), 'programmatic jump does not hide');
    assert.equal(tracker.top[1], 'show', 'top shows');
    assert.equal(tracker.coalesced, 'hide', 'coalesced fast-scroll batch hides');
    assert.equal(tracker.seekJump, null, 'same jump without scroll input is a seek');
    report.push('tracker: slow/jump safe, fast hides, up/top show');

    await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Chrome test password 1'; return unlock({preventDefault(){}}); });
    await page.waitForFunction(() => !!key);
    // A long library: spacer stands in for many shelves of books.
    await page.evaluate(() => { const s = document.createElement('div'); s.id = 'chrome-spacer'; s.style.height = '3200px'; document.querySelector('main').append(s); });
    const scrollWindow = (step, times, gap = 20) => page.evaluate(async ([step, times, gap]) => {
      for (let i = 0; i < times; i++) { scrollTo(0, scrollY + step); await new Promise(r => setTimeout(r, gap)); }
    }, [step, times, gap]);
    const libraryHidden = () => page.evaluate(() => document.body.classList.contains('library-chrome-hidden'));

    await scrollWindow(70, 5);
    await page.waitForFunction(() => document.body.classList.contains('library-chrome-hidden'));
    assert.equal(await page.evaluate(() => document.querySelector('.sidebar').inert), true, 'hidden sidebar leaves the tab order');
    assert.equal(await page.evaluate(() => document.querySelector('.sidebar').getAttribute('aria-hidden')), 'true');
    if (shots) { fs.mkdirSync(shots, {recursive: true}); await page.screenshot({path: path.join(shots, 'chrome-library-hidden-desktop.png')}); }
    await scrollWindow(-40, 3);
    await page.waitForFunction(() => !document.body.classList.contains('library-chrome-hidden'));
    report.push('library: fast down hides sidebar (inert), scroll up shows');

    await scrollWindow(70, 5);
    await page.waitForFunction(() => document.body.classList.contains('library-chrome-hidden'));
    await page.mouse.move(4, 320);
    await page.waitForFunction(() => !document.body.classList.contains('library-chrome-hidden'));
    report.push('library: left screen edge brings the sidebar back');

    // Focus inside the sidebar blocks hiding.
    await page.evaluate(() => document.querySelector('.sidebar .nav-item, .sidebar button, .sidebar a')?.focus());
    await page.keyboard.press('Tab'); // keyboard-arrived focus pins the sidebar
    await scrollWindow(70, 5);
    await sleep(150);
    assert.equal(await libraryHidden(), false, 'no hide while sidebar has focus');
    await page.evaluate(() => document.activeElement?.blur());
    report.push('library: focus in sidebar blocks auto-hide');

    // Reader with a long synthetic chapter.
    await page.evaluate(() => {
      const enc = s => new TextEncoder().encode(s);
      const lines = Array.from({length: 140}, (_, i) => 'Paragraph ' + (i + 1) + '. The keeper trimmed the lamp and read on into the quiet evening, page after page, while the harbour bell counted the hours outside the window.');
      const chapter = enc('<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Long chapter</title></head><body>' + lines.map(s => '<p>' + s + '</p>').join('') + '</body></html>');
      const epub = new Blob([ThingsArchiveLib.zipSync({
        mimetype: enc('application/epub+zip'),
        'META-INF/container.xml': enc('<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>'),
        'book.opf': enc('<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">fixture</dc:identifier><dc:title>The Lantern</dc:title></metadata><manifest><item id="one" href="one.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="one"/></spine></package>'),
        'one.xhtml': chapter
      })]);
      const dialog = document.getElementById('reader-dialog');
      if (!dialog.open) dialog.showModal();
      return ThingsReader.open({id: 'lantern', format: 'EPUB', status: 'reading', title: 'The Lantern',
        progress: {location: 0, paragraph: 0, scroll: 0, percent: 1, layout: 'scroll'}, highlights: []}, epub, () => {});
    });
    await page.waitForFunction(() => document.getElementById('reader-content').scrollHeight > document.getElementById('reader-content').clientHeight + 400);
    // Real wheel input over the page, like a reader scrolling. The older
    // idle-hide is switched off so only scroll-driven hiding is measured.
    await page.evaluate(() => { const box = document.getElementById('auto-chrome'); if (box && box.checked) { box.checked = false; box.dispatchEvent(new Event('change')); } });
    const scrollReader = async (step, times, gap = 60) => {
      const vp = page.viewportSize();
      await page.mouse.move(vp.width / 2, vp.height / 2);
      for (let i = 0; i < times; i++) { await page.mouse.wheel(0, step); await sleep(gap); }
    };
    const chrome = () => page.evaluate(() => document.getElementById('reader-dialog').dataset.chrome);
    await page.evaluate(() => { document.getElementById('reader-dialog').dataset.chrome = 'visible'; document.getElementById('reader-content').scrollTop = 0; });
    await sleep(100);

    // Slow reading scroll keeps the bars.
    await scrollReader(12, 40, 60);
    assert.equal(await chrome(), 'visible', 'slow reader scroll keeps chrome');
    // Fast scroll down hides heading + dock, out of tab order.
    await scrollReader(240, 8, 50);
    await page.waitForFunction(() => document.getElementById('reader-dialog').dataset.chrome === 'hidden', null, {polling: 100});
    await sleep(350);
    const hiddenState = await page.evaluate(() => ({
      headingOpacity: getComputedStyle(document.querySelector('#reader-dialog .dialog-heading')).opacity,
      dockInert: document.querySelector('.reader-dock').inert,
      dockBottom: document.querySelector('.reader-dock').getBoundingClientRect().top
    }));
    assert.equal(hiddenState.headingOpacity, '0', 'heading faded out');
    assert.equal(hiddenState.dockInert, true, 'dock inert while hidden');
    assert.ok(hiddenState.dockBottom >= 790, 'dock slid off the bottom: ' + hiddenState.dockBottom);
    if (shots) await page.screenshot({path: path.join(shots, 'chrome-reader-hidden-desktop.png')});
    // Scroll up brings it back.
    await scrollReader(-160, 2);
    await page.waitForFunction(() => document.getElementById('reader-dialog').dataset.chrome === 'visible', null, {polling: 100});
    report.push('reader: slow keeps, fast hides heading+dock, scroll up shows');

    // Tap on the page brings it back.
    await scrollReader(240, 8, 50);
    await page.waitForFunction(() => document.getElementById('reader-dialog').dataset.chrome === 'hidden', null, {polling: 100});
    for (let i = 0; i < 3 && await chrome() !== 'visible'; i++) { await page.mouse.click(640, 400); await sleep(400); }
    await page.waitForFunction(() => document.getElementById('reader-dialog').dataset.chrome === 'visible', null, {polling: 100});
    report.push('reader: tap shows chrome');

    // Narration playing blocks hiding (follow-scroll + reachable controls).
    await page.evaluate(() => { document.getElementById('reader-dialog').dataset.narration = 'playing'; ThingsChromeAutohide.hideReader(); });
    assert.equal(await chrome(), 'visible', 'hide refused while narration plays');
    await scrollReader(240, 4);
    await sleep(150);
    assert.equal(await chrome(), 'visible', 'no hide while narration plays');
    await page.evaluate(() => { document.getElementById('reader-dialog').dataset.narration = 'stopped'; });
    report.push('reader: narration blocks auto-hide');

    // Grab handle: tap opens the contents/settings sheet, drag down closes,
    // drag up reopens, and the Tools toggle still works.
    const handle = page.locator('.reader-sheet-handle');
    assert.equal(await handle.getAttribute('aria-expanded'), 'false');
    await page.evaluate(() => { const d=document.getElementById('reader-dialog'); d.dataset.chrome='visible'; d.classList.remove('chrome-scroll-hidden'); }); await sleep(350); await handle.click();
    await page.waitForFunction(() => !document.getElementById('reader-dock-panel').hidden);
    assert.equal(await handle.getAttribute('aria-expanded'), 'true');
    assert.ok(await page.locator('#reader-tools-pages #reader-location').count(), 'contents (chapter picker) in sheet');
    const box = await handle.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + 90, {steps: 8});
    await page.mouse.up();
    await page.waitForFunction(() => document.getElementById('reader-dock-panel').hidden);
    await sleep(350); // dock snap-back transition settles before measuring the handle
    const box2 = await handle.boundingBox();
    await page.mouse.move(box2.x + box2.width / 2, box2.y + box2.height / 2);
    await page.mouse.down();
    await page.mouse.move(box2.x + box2.width / 2, box2.y - 80, {steps: 8});
    await page.mouse.up();
    await page.waitForFunction(() => !document.getElementById('reader-dock-panel').hidden);
    report.push('sheet: handle tap opens, drag down closes, drag up reopens');

    // Open sheet blocks auto-hide; opt-out in Appearance disables it.
    await scrollReader(240, 4);
    await sleep(150);
    assert.equal(await chrome(), 'visible', 'no hide while sheet open');
    await page.evaluate(() => ThingsReaderDock.choose('Appearance'));
    const optOut = page.locator('#chrome-autohide');
    assert.equal(await optOut.isChecked(), true, 'auto-hide on by default');
    await optOut.evaluate(el => el.scrollIntoView({block:'center'})); await sleep(200); await optOut.uncheck();
    await page.evaluate(() => ThingsReaderDock.collapse());
    await scrollReader(240, 4);
    await sleep(150);
    assert.equal(await chrome(), 'visible', 'opt-out keeps chrome on fast scroll');
    await page.evaluate(() => { ThingsReaderDock.expand(); ThingsReaderDock.choose('Appearance'); });
    await optOut.evaluate(el => el.scrollIntoView({block:'center'})); await sleep(200); await optOut.check();
    await page.evaluate(() => ThingsReaderDock.collapse());
    report.push('reader: open sheet blocks hide; Appearance opt-out works');

    // Swipe-page gesture stays wired and content keeps native touch handling.
    const swipe = await page.evaluate(() => ({
      gestures: typeof ThingsReaderGestures !== 'undefined',
      touchAction: getComputedStyle(document.getElementById('reader-content')).touchAction
    }));
    assert.equal(swipe.gestures, true, 'swipe-page module still loaded');
    assert.notEqual(swipe.touchAction, 'none', 'pinch/scroll touch handling not disabled');
    report.push('swipe/pinch surface untouched');

    // Mobile: hide on fast scroll, sheet by handle drag, screenshots.
    await page.setViewportSize({width: 390, height: 844});
    await page.evaluate(() => {
      const c = document.getElementById('reader-content');
      c.style.scrollBehavior = 'auto'; c.scrollTop = 0;
      document.getElementById('reader-dialog').dataset.chrome = 'visible';
    });
    await sleep(250);
    if (shots) await page.screenshot({path: path.join(shots, 'chrome-reader-visible-mobile.png')});
    await scrollReader(240, 8, 50);
    await page.waitForFunction(() => document.getElementById('reader-dialog').dataset.chrome === 'hidden', null, {polling: 100});
    await sleep(350);
    if (shots) await page.screenshot({path: path.join(shots, 'chrome-reader-hidden-mobile.png')});
    for (let i = 0; i < 3 && await chrome() !== 'visible'; i++) { await page.touchscreen.tap(195, 420); await sleep(400); }
    await page.waitForFunction(() => document.getElementById('reader-dialog').dataset.chrome === 'visible', null, {polling: 100});
    await page.evaluate(() => document.getElementById('reader-dialog').classList.remove('chrome-scroll-hidden')); await sleep(350);
    const mBox = await handle.boundingBox();
    await page.mouse.move(mBox.x + mBox.width / 2, mBox.y + mBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(mBox.x + mBox.width / 2, mBox.y - 80, {steps: 8});
    await page.mouse.up();
    await page.waitForFunction(() => !document.getElementById('reader-dock-panel').hidden);
    await sleep(200);
    if (shots) await page.screenshot({path: path.join(shots, 'chrome-sheet-mobile.png')});
    report.push('mobile: fast hides, tap shows, handle drag opens sheet');

    assert.deepEqual(errors, [], 'no page errors: ' + errors.join('; '));
    console.log(report.map(r => 'ok - ' + r).join('\n'));
    console.log('chrome-autohide-browser: OK');
  } finally {
    await context.close().catch(() => {});
    await server.stop().catch(() => {});
    cleanup(profile);
  }
}
main().catch(error => { console.error(error); process.exit(1); });
