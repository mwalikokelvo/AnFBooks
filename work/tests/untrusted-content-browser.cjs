// Untrusted-content XSS audit, DOM half, in real Chromium: hostile book
// markup through the converters' shared sanitizer (ThingsEpubWriter.xhtml,
// the path Word/Markdown/web-page/comic books take, and cleanActive, the
// path Kindle and FB2 bodies take) and through the reader's own chapter
// rebuild (ReaderCore.safeChapter). Nothing may run, frame, refresh, fetch
// or keep a script address; ordinary book formatting must survive.
// The pure address/CSS half is work/tests/untrusted-content-xss.cjs.
'use strict';
let chromium; try { ({chromium} = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, cleanup, launchOrSkip} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-xss-'));

const HOSTILE = `
<h1 id="start">A real chapter</h1>
<script>window.pwned = 'script'</script>
<p onclick="window.pwned='click'" onmouseover="window.pwned='hover'">Ordinary <em>emphasis</em> and <strong>weight</strong>.</p>
<img src="res/plate.png" alt="the plate" onerror="window.pwned='img'">
<img src="x" onerror="window.pwned='broken'">
<svg onload="window.pwned='svg'"><script>window.pwned='svg-script'</script><a href="javascript:window.pwned='svg-link'"><text>tap</text></a>
  <animate attributeName="href" values=";javascript:window.pwned='animate'"/></svg>
<math><mtext><table><mglyph><style><!--</style><img title="--><img src=1 onerror=window.pwned='mxss'>"></mglyph></table></mtext></math>
<iframe src="https://tracker.example/frame"></iframe>
<iframe srcdoc="&lt;script&gt;parent.pwned='srcdoc'&lt;/script&gt;"></iframe>
<object data="https://tracker.example/x.swf"></object><embed src="https://tracker.example/x.swf">
<form action="https://tracker.example/post"><input name="q"><button formaction="javascript:window.pwned='form'">Go</button></form>
<meta http-equiv="refresh" content="0;url=https://tracker.example/away">
<base href="https://tracker.example/">
<link rel="stylesheet" href="https://tracker.example/x.css">
<style>@import "https://tracker.example/x.css"; p { background: url(https://tracker.example/p.gif); }</style>
<p style="text-align: center; background: url(https://tracker.example/p.gif); width: expression(window.pwned='css')">Centred.</p>
<details open ontoggle="window.pwned='toggle'"><summary>More</summary><p>Hidden text.</p></details>
<video poster="javascript:window.pwned='poster'" src="res/clip.mp4" onerror="window.pwned='video'"></video>
<template><img src="x" onerror="window.pwned='template'"></template>
<noscript><p title="</noscript><img src=x onerror=window.pwned='noscript'>"></p></noscript>
<!--<img src="x" onerror="window.pwned='comment'">-->
<ul><li>First</li><li>Second</li></ul>
<table><tr><th>Phase</th><td>New</td></tr></table>
<blockquote><p>A quoted line.</p></blockquote>
<p><a href="javascript:window.pwned='link'">bad</a> <a href="java&#9;script:window.pwned='tab'">tab</a>
<a href="&#14;javascript:window.pwned='control'">control</a> <a href="vbscript:x">vbs</a>
<a href="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">data</a>
<a href="//tracker.example/x">protocol-relative</a> <a href="/\\tracker.example/x">backslash</a>
<a href="https://example.org/notes" target="_blank" ping="https://tracker.example/ping">good outside</a>
<a href="part1.xhtml#note-3">good inside</a> <a href="#start">good fragment</a>
<a href="mailto:author@example.org">good mail</a></p>
<img src="data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+" alt="svg data">
<p>Entities stay text: &lt;script&gt;window.pwned='entity'&lt;/script&gt; and &amp;amp;.</p>`;

async function main() {
  await serve(app);
  const context = await launchOrSkip(chromium, profile, {headless:true});
  try {
    const outside = [];
    await context.route(url => !/^http:\/\/127\.0\.0\.1:8765\//.test(String(url)),
      route => { outside.push(route.request().url()); route.abort(); });
    const page = context.pages()[0] || await context.newPage();
    page.on('dialog', d => d.dismiss());
    await page.goto('http://127.0.0.1:8765/');
    await page.waitForFunction(() => typeof ThingsEpubWriter !== 'undefined' && typeof ReaderCore !== 'undefined',
      null, {timeout:20000});

    // 1. The converter path: hostile body -> stored XHTML.
    const xhtml = await page.evaluate(body => ThingsEpubWriter.xhtml('Hostile <title>', body, []), HOSTILE);
    assert.doesNotMatch(xhtml, /<script|<iframe|<object|<embed|<form|<meta|<base|<link|<style|<svg|<math|<template|<noscript/i,
      `active elements out:\n${xhtml}`);
    assert.doesNotMatch(xhtml, /\son\w+\s*=|javascript:|vbscript:|data:text\/html|data:image\/svg|srcdoc|ping=|formaction|tracker\.example|expression\(|http-equiv/i,
      `handlers, script addresses and trackers out:\n${xhtml}`);
    assert.doesNotMatch(xhtml, /target=/, 'no window targeting from a book');
    for (const kept of [/<h1 id="start">A real chapter<\/h1>/, /<em>emphasis<\/em>/, /<strong>weight<\/strong>/,
      /<li>First<\/li>/, /<th>Phase<\/th>/, /A quoted line\./, /src="res\/plate\.png"/, /alt="the plate"/,
      /href="https:\/\/example\.org\/notes"/, /href="part1\.xhtml#note-3"/, /href="#start"/,
      /href="mailto:author@example\.org"/, /text-align: center/, /Hidden text\./,
      /&lt;script&gt;/, /<title>Hostile &lt;title&gt;<\/title>/])
      assert.match(xhtml, kept, `legitimate formatting kept: ${kept}`);
    // Well-formed, and re-parsing it (as another reader would) finds no
    // active node hiding in a mutation-XSS nest.
    const reparsed = await page.evaluate(text => {
      const doc = new DOMParser().parseFromString(text, 'application/xhtml+xml');
      return {strict:!doc.getElementsByTagName('parsererror').length,
        active:doc.querySelectorAll('script, iframe, object, embed, form, svg, math, meta, base, style').length,
        handlers:[...doc.getElementsByTagName('*')].flatMap(el => el.getAttributeNames()).filter(n => /^on/i.test(n)).length,
        addresses:[...doc.getElementsByTagName('*')].flatMap(el => ['href', 'src', 'poster']
          .map(n => el.getAttribute(n)).filter(Boolean))};
    }, xhtml);
    assert(reparsed.strict, 'stored chapter is well-formed XHTML');
    assert.equal(reparsed.active, 0); assert.equal(reparsed.handlers, 0);
    for (const address of reparsed.addresses)
      assert.doesNotMatch(address, /^(?:javascript|vbscript|data:text|\/\/)/i, `safe address: ${address}`);

    // 2. The Kindle/FB2 path: cleanActive on an already-parsed body,
    //    including a body parsed as XHTML (KF8), where case and namespaces differ.
    const bodies = await page.evaluate(body => {
      const html = new DOMParser().parseFromString(`<!doctype html><body>${body}</body>`, 'text/html');
      ThingsEpubWriter.cleanActive(html.body);
      const xml = new DOMParser().parseFromString(
        '<html xmlns="http://www.w3.org/1999/xhtml"><body><h2>Kept</h2>' +
        '<script>window.pwned="x"</script><p onclick="x()">Text</p>' +
        '<a href="java&#9;script:x()">bad</a><a href="part2.xhtml">good</a>' +
        '<meta http-equiv="refresh" content="0;url=https://tracker.example/"/>' +
        '<img src="res/r1.jpg" onerror="x()"/></body></html>', 'application/xhtml+xml');
      ThingsEpubWriter.cleanActive(xml.querySelector('body'));
      return {html:html.body.innerHTML, xml:new XMLSerializer().serializeToString(xml)};
    }, HOSTILE);
    assert.doesNotMatch(bodies.html, /<script|onerror|javascript:|tracker\.example/i);
    assert.doesNotMatch(bodies.xml, /<script|onclick|onerror|javascript:|tracker\.example|<meta/i, bodies.xml);
    assert.match(bodies.xml, /<h2>Kept<\/h2>/); assert.match(bodies.xml, /href="part2\.xhtml"/);
    assert.match(bodies.xml, /src="res\/r1\.jpg"/);

    // 2b. Review round: the body's own attributes, prefixed active
    //     elements, rebasing and stray foreign content. An HTML parser
    //     merges a nested <body onload=…> onto the real body, and
    //     <svg:script> is an unknown HTML element that becomes a script
    //     again once serialized into XHTML with its namespace.
    const sneaky = await page.evaluate(() => {
      const html = ThingsEpubWriter.xhtml('t',
        '<body onload="window.pwned=\'body\'" style="background:url(https://tracker.example/y)">' +
        '<p xml:base="https://tracker.example/">Kept <img src="p.gif" attributionsrc="https://tracker.example/a"></p>' +
        '<svg:script xmlns:svg="http://www.w3.org/2000/svg">window.pwned="colon"</svg:script>' +
        '<x:script>window.pwned="x"</x:script>' +
        '<svg:svg xmlns:svg="http://www.w3.org/2000/svg"><svg:animate onbegin="window.pwned=\'anim\'"/></svg:svg>' +
        '<p style="background:image-set(\'https://tracker.example/p.gif\' 1x)">i</p>', []);
      const xml = new DOMParser().parseFromString(
        '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:svg="http://www.w3.org/2000/svg">' +
        '<body onload="window.pwned=\'k\'" xml:base="https://tracker.example/"><p>k</p>' +
        '<svg:use href="https://tracker.example/x.svg#y"/><svg:image href="https://tracker.example/i.svg"/>' +
        '<?xml-stylesheet type="text/css" href="https://tracker.example/s.css"?></body></html>',
        'application/xhtml+xml');
      ThingsEpubWriter.cleanActive(xml.querySelector('body'));
      return {html, xml:new XMLSerializer().serializeToString(xml)};
    });
    assert.doesNotMatch(sneaky.html, /onload|svg:script|x:script|svg:svg|xml:base|attributionsrc|tracker\.example|image-set/i, sneaky.html);
    assert.match(sneaky.html, /Kept/); assert.match(sneaky.html, /src="p\.gif"/);
    assert.doesNotMatch(sneaky.xml, /onload|xml:base|svg:use|svg:image|xml-stylesheet|tracker\.example/i, sneaky.xml);
    assert.match(sneaky.xml, /<p>k<\/p>/);

    // 3. The reader path: a hostile EPUB chapter rebuilt for display, then
    //    actually put on the page. Nothing may run or be fetched.
    const shown = await page.evaluate(body => {
      const doc = new DOMParser().parseFromString(`<!doctype html><body>${body}</body>`, 'text/html');
      const urls = [];
      const host = ReaderCore.safeChapter({path:'OEBPS/part0.xhtml', body:doc.body}, {}, urls);
      document.body.append(host);
      const report = {html:host.innerHTML, text:host.textContent,
        active:host.querySelectorAll('script, iframe, object, embed, form, svg, math, meta, base, link, style, video, input, button').length,
        hrefs:[...host.querySelectorAll('a')].map(a => a.getAttribute('href')).filter(Boolean),
        images:host.querySelectorAll('img').length};
      host.remove(); urls.forEach(url => URL.revokeObjectURL(url));
      return report;
    }, HOSTILE);
    assert.equal(shown.active, 0, shown.html);
    assert.equal(shown.images, 0, 'no image bytes in the book, so no image element at all');
    for (const href of shown.hrefs) assert.match(href, /^#/, `reader links stay in the book: ${href}`);
    assert.match(shown.text, /A real chapter/); assert.match(shown.text, /Ordinary emphasis and weight\./);
    assert.match(shown.text, /<script>window\.pwned='entity'<\/script>/, 'entities read as the text they are');

    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => window.pwned), undefined, 'no payload ran');
    assert.deepEqual(outside, [], 'nothing was fetched from outside');
    console.log('untrusted-content browser: hostile chapter through converter, Kindle/FB2 body ' +
      'cleaner (HTML and XHTML) and the reader rebuild — no script, frame, refresh, handler, ' +
      'tracker or script address survived, formatting and safe links/images kept, nothing ran or fetched');
  } finally {
    await context.close().catch(() => {});
    cleanup(profile);
  }
}
// The test server would otherwise hold the event loop open.
main().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
