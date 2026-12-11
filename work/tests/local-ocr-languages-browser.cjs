// Set OCR_FIXTURE_DIR to a directory containing spa.traineddata and swa.traineddata
// to exercise both real models. The test never downloads fixtures.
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
    await context.route(/^https?:\/\//, route => {
      if (new URL(route.request().url()).origin === 'http://127.0.0.1:8765') return route.continue();
      external.push(route.request().url());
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
      window.ThingsBookDesktop = {localOcrLanguages:true, voices:async()=>[], stopSpeech(){}};
    });
    await page.setInputFiles('#book-files', {name:'Scan.pdf', mimeType:'application/pdf', buffer:pdf});
    await page.evaluate(() => upload({preventDefault(){}}));
    await page.evaluate(() => readBook(books[0].id));
    await page.getByRole('button', {name:'Show reader tools'}).click();
    await page.getByRole('button', {name:'Pages', exact:true}).click();
    const button = page.locator('#reader-ocr'), status = page.locator('#reader-message');
    const language = page.locator('#ocr-language'), pack = page.locator('#ocr-pack');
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
    await language.selectOption('spa');
    await recognize(/Choose the local spa.traineddata/);
    await pack.setInputFiles({name:'spa.traineddata', mimeType:'application/octet-stream', buffer:Buffer.from('broken model')});
    await recognize(/compatible Tesseract LSTM/);
    if (process.env.OCR_FIXTURE_DIR) {
      for (const [code, expected] of [['spa', /Mañana, María leerá una página/], ['swa', /Watoto wanasoma vitabu shuleni/]]) {
        await language.selectOption(code);
        await pack.setInputFiles(path.join(process.env.OCR_FIXTURE_DIR, code+'.traineddata'));
        await recognize(/recognized privately/i);
        assert.match(await page.locator('#reader-content .reading-article').textContent(), expected);
      }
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
    assert.equal(await pack.inputValue(), '');
    assert.deepEqual(external, []);
    console.log('PASS English, missing and invalid models, reader reset and zero external requests');
    console.log(process.env.OCR_FIXTURE_DIR ? 'PASS Spanish and Kiswahili local model recognition' : 'Optional language fixtures absent');
  } finally { await browser.close(); await server.stop(); }
}
run().catch(error => {console.error(error); process.exitCode = 1;});
