// English, Spanish and Kiswahili models are bundled with the app, so this
// exercises all three real models out of the box. Nothing is downloaded and
// no language file is picked by hand.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {serve} = require('./browser-helpers.cjs');
let chromium;
try { ({chromium} = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }

async function run() {
  const server = await serve(path.resolve(__dirname, '../../outputs/ThingsBook'));
  const browser = await chromium.launch({executablePath:process.env.OCR_CHROMIUM || undefined});
  try {
    const context = await browser.newContext({serviceWorkers:'block'});
    const external = [];
    // The one sanctioned external request: the auto-update check (launch + 6h).
    // It is aborted here like everything else; anything beyond it still fails.
    const updateChecks = [];
    await context.route(/^https?:\/\//, route => {
      if (new URL(route.request().url()).origin === 'http://127.0.0.1:8765') return route.continue();
      if (route.request().url() === 'https://api.github.com/repos/mwalikokelvo/AnFBooks/releases/latest')
        updateChecks.push(route.request().url());
      else external.push(route.request().url());
      return route.abort();
    });
    const page = await context.newPage();
    // Print an image-only PDF, so recognized words must come from pixels.
    await page.setContent('<canvas width="1000" height="800" style="width:650px"></canvas>');
    await page.evaluate(() => {
      const ctx = document.querySelector('canvas').getContext('2d');
      ctx.fillStyle = '#f7f6f0'; ctx.fillRect(0,0,1000,800);
      ctx.fillStyle = '#222'; ctx.font = '32px serif';
      ['Notes from the library', 'Mañana, María leerá una página.', 'Watoto wanasoma vitabu shuleni.']
        .forEach((line, i) => ctx.fillText(line, 75, 120 + 100*i));
    });
    const pdf = await page.pdf({printBackground:true});
    await page.goto('http://127.0.0.1:8765/');
    await page.waitForFunction(() => typeof db !== 'undefined' && !!db);
    await page.evaluate(async () => {
      $('password').value = $('confirm-password').value = 'Offline scan fixture password';
      await unlock({preventDefault(){}});
      window.ThingsBookDesktop = {voices:async()=>[], stopSpeech(){}};
    });
    await page.setInputFiles('#book-files', {name:'Scan.pdf', mimeType:'application/pdf', buffer:pdf});
    await page.evaluate(() => upload({preventDefault(){}}));
    await page.evaluate(() => readBook(books[0].id));
    await page.getByRole('button', {name:'Show reader tools'}).click();
    await page.getByRole('button', {name:'Pages', exact:true}).click();
    const button = page.locator('#reader-ocr'), status = page.locator('#reader-message');
    const language = page.locator('#ocr-language');
    const idleWorkers = page.workers().length;
    async function recognize(pattern) {
      await button.click();
      await page.waitForFunction(() => !document.querySelector('#reader-ocr').disabled);
      assert.match(await status.innerText(), pattern);
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(page.workers().length, idleWorkers, 'OCR worker terminated');
    }
    assert.equal(await language.inputValue(), 'eng');
    await recognize(/recognized privately/i);
    assert.match(await page.locator('#reader-content .reading-article').textContent(), /Notes from the library/);
    assert.equal(await page.locator('#ocr-pack').count(), 0, 'no hand-picked language file');
    for (const [code, expected] of [['spa', /Mañana, María leerá una página/], ['swa', /Watoto wanasoma vitabu shuleni/]]) {
      await language.selectOption(code);
      await recognize(/recognized privately/i);
      assert.match(await page.locator('#reader-content .reading-article').textContent(), expected);
    }
    await language.selectOption('eng');
    await button.click();
    await page.locator('#reader-ocr-cancel').click();
    await page.waitForFunction(() => !document.querySelector('#reader-ocr').disabled);
    assert.match(await status.innerText(), /cancelled/i);
    await recognize(/recognized privately/i);
    await language.selectOption('swa');
    await page.evaluate(() => closeReader());
    await page.waitForFunction(() => document.querySelector('#ocr-language').value === 'eng');
    assert.deepEqual(external, []);
    assert.ok(updateChecks.length <= 1, 'at most the one launch update check');
    console.log('PASS bundled English, Spanish and Kiswahili recognition, reader reset and zero external requests');
  } finally { await browser.close(); await server.stop(); }
}
run().catch(error => {console.error(error); process.exitCode = 1;});
