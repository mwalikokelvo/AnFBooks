// Untrusted-content XSS audit, pure half: the shared address and CSS rules
// every book converter uses (vendor/epub-writer.js), plus source checks that
// the converters and the shell keep using them. The DOM half — hostile book
// markup through the real converter and the real reader in Chromium — is
// work/tests/untrusted-content-browser.cjs. Coverage and honest limits:
// docs/untrusted-content-audit.md.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '../..');
const {safeUrl, cleanCss} = require(path.join(root, 'outputs/ThingsBook/vendor/epub-writer.js'));
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

// --- Addresses a book must never keep ---
const hostileLinks = [
  'javascript:alert(1)', 'JaVaScRiPt:alert(1)', '  javascript:alert(1)',
  'java\tscript:alert(1)', 'java\nscript:alert(1)', 'java\rscript:alert(1)',
  '\u0001javascript:alert(1)', 'java\u0000script:alert(1)',
  'vbscript:msgbox(1)', 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
  'data:text/html,<script>alert(1)</script>', 'file:///etc/passwd',
  'blob:https://example.org/x', 'kindle:pos:fid:0001:off:0000000001',
  '//tracker.example/x', '/\\tracker.example/x', '\\\\tracker.example\\x',
  'feed:https://example.org/', 'mXSS:alert(1)', '', '   ', null, undefined,
];
for (const url of hostileLinks) assert.equal(safeUrl(url, 'link'), null, `link refused: ${JSON.stringify(url)}`);

const hostileResources = [
  'javascript:alert(1)', 'java\tscript:alert(1)', 'vbscript:x',
  'data:text/html,<script>alert(1)</script>',
  'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+',
  'data:image/svg+xml,<svg onload=alert(1)>',
  'mailto:someone@example.org', 'file:///etc/passwd', '//tracker.example/p.gif',
  '/\\tracker.example/p.gif', '',
];
for (const url of hostileResources) assert.equal(safeUrl(url, 'resource'), null, `resource refused: ${JSON.stringify(url)}`);

// --- Addresses legitimate books keep, unchanged ---
for (const url of ['#chapter-2', 'part1.xhtml#note-3', '../images/plate.jpg', 'styles/book.css',
  'https://example.org/a?b=1#c', 'http://example.org/', 'mailto:author@example.org', 'a%20b.xhtml'])
  assert.equal(safeUrl(url, 'link'), url, `link kept: ${url}`);
for (const url of ['res/img0.png', '../res/plate.jpg', 'https://example.org/plate.png',
  'data:image/png;base64,iVBORw0KGgo=', 'data:image/jpeg;base64,/9j/4AAQ'])
  assert.equal(safeUrl(url, 'resource'), url, `resource kept: ${url}`);
// Control characters are removed, not merely detected, so a cleaned address
// can never re-form a scheme in another reader.
assert.equal(safeUrl('https://exa\tmple.org/', 'link'), 'https://example.org/');

// --- Book CSS ---
const hostileCss = [
  '@import url("https://tracker.example/x.css"); p { color: red; }',
  '@import "https://tracker.example/x.css"; p { color: red; }',
  'p { background: url(https://tracker.example/p.gif); }',
  'p { background: url(//tracker.example/p.gif); }',
  'p { background: \\75rl(https://tracker.example/p.gif); }',
  'p { background: u/**/rl(https://tracker.example/p.gif); }',
  'p { background: url(javascript:alert(1)); }',
  'p { width: expression(alert(1)); color: red; }',
  'p { behavior: url(x.htc); -moz-binding: url(x.xml#x); color: red; }',
  'a { background: url(data:image/svg+xml,<svg onload=alert(1)>); }',
  // Review round: a tab inside a quoted address (URL parsers strip it, so
  // this is an https / protocol-relative fetch), a ")" inside the quotes,
  // image-set()'s bare string address, src(), and an @import with no
  // semicolon before the next rule's block.
  'p { background: url("h\\9 ttps://tracker.example/p.gif"); }',
  'p { background: url("/\\9 /tracker.example/p.gif"); }',
  'p { background: url("https://tracker.example/).gif"); }',
  'p { background: image-set("https://tracker.example/p.gif" 1x); }',
  'p { background: -webkit-image-set("https://tracker.example/p.gif" 1x); }',
  'p { background: src(https://tracker.example/p.gif); }',
  '@import "https://tracker.example/x.css" p { color: red; }',
  '@font-face { src: url("h\\9 ttps://tracker.example/f.woff2"); }',
];
for (const css of hostileCss) {
  const clean = cleanCss(css);
  assert.doesNotMatch(clean, /tracker\.example|javascript:|expression\s*\(|behavior\s*:|-moz-binding|@import|image\/svg/i,
    `CSS cleaned: ${css} -> ${clean}`);
}
assert.match(cleanCss(hostileCss[0]), /color: red/, 'the ordinary rule after a dropped @import stays');
const legitCss = '@font-face { font-family: Book; src: url(../res/book.otf); }\n' +
  'p.lead { margin: 1em 0; text-indent: 1.5em; } .plate { background: url("../res/plate.png") center; }\n' +
  'h1 { font-family: Book, serif; color: #31534a; }';
assert.equal(cleanCss(legitCss), legitCss, 'legitimate book CSS passes through byte for byte');
assert.match(cleanCss('text-align: center; font-style: italic;'), /text-align: center; font-style: italic;/);

// --- The converters share the one sanitizer; no private copies return ---
for (const name of ['kindle', 'fb2']) {
  const source = read(`outputs/ThingsBook/vendor/${name}.js`);
  assert.match(source, /ThingsEpubWriter\.cleanActive\(/, `${name} uses the shared sanitizer`);
  assert.doesNotMatch(source, /querySelectorAll\('script, iframe/, `${name} has no private denylist left`);
}
const kindle = read('outputs/ThingsBook/vendor/kindle.js');
assert.match(kindle, /cleanCss\(style\.textContent\)/, 'a Kindle head style is cleaned, not copied raw');
assert.match(kindle, /'text\/css', ThingsEpubWriter\.cleanCss\(text\)/, 'a Kindle stylesheet is cleaned');
assert.doesNotMatch(kindle, /'image\/svg\+xml':'svg'|return 'image\/svg\+xml'/, 'Kindle markup bytes are never an SVG image');
assert.doesNotMatch(read('outputs/ThingsBook/vendor/docx.js'), /shown = new Set\(\[[^\]]*svg/,
  'a Word SVG becomes its alt text');
assert.doesNotMatch(read('outputs/ThingsBook/vendor/fb2.js'), /'image\/svg\+xml':'svg'/, 'an FB2 SVG is not stored');

// --- Shell defences the audit relied on, pinned so they cannot rot ---
const index = read('outputs/ThingsBook/index.html');
assert.match(index, /script-src 'self' 'wasm-unsafe-eval'/, 'no inline or remote script');
assert.match(index, /frame-src 'none'; object-src 'none'/, 'book markup can frame or embed nothing');
assert.match(index, /base-uri 'none'; form-action 'none'/);
assert.doesNotMatch(index, /'unsafe-inline'[^;]*script|script-src[^;]*'unsafe-inline'/);
const reader = read('outputs/ThingsBook/reader.js');
assert.match(reader, /isEvalSupported:false,enableXfa:false/, 'PDF script and XFA stay off on every open, not only inspection');
assert.match(read('outputs/ThingsBook/app.js'),
  /detail-cover'\); cover\.style\.setProperty\('--book-color',\/\^#\[0-9a-f\]\{6\}\$\/i\.test\(book\.color\)/,
  'a restored book colour is a colour, never CSS');
const server = read('outputs/ThingsBook/server.py');
assert.match(server, /X-Content-Type-Options', 'nosniff'/);
assert.match(server, /X-Frame-Options', 'DENY'/);

// No app code renders markup as HTML. The two vendored foliate uses are the
// known exceptions (a detached textarea entity decode, and a description
// read back as text); everything else is textContent.
const appFiles = ['outputs/ThingsBook/app.js', 'outputs/ThingsBook/reader.js',
  ...fs.readdirSync(path.join(root, 'outputs/ThingsBook/vendor'))
    .filter(name => name.endsWith('.js') && !/min\.js$|reader-libs|archive-libs|pdf-main|marked|foliate/.test(name))
    .map(name => `outputs/ThingsBook/vendor/${name}`)];
for (const name of appFiles) {
  const source = read(name);
  assert.doesNotMatch(source, /\.(?:inner|outer)HTML\s*\+?=|insertAdjacentHTML|document\.write|srcdoc\s*=|dangerouslySetInnerHTML/,
    `${name} never assigns markup`);
}

console.log('untrusted-content XSS: hostile addresses and CSS refused (tabs, controls, escapes, ' +
  'protocol-relative, SVG data:), legitimate book links/images/CSS kept, converters share one ' +
  'sanitizer, CSP/PDF/colour/server defences pinned, no app code assigns markup');
