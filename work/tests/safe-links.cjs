'use strict';
const assert = require('node:assert/strict');
const S = require('../../outputs/ThingsBook/vendor/safe-links.js');
assert.equal(S.cleanLink('https://www.youtube.com/watch?v=abc12345678&si=x&utm_source=y'),
  'https://www.youtube.com/watch?v=abc12345678');
assert.equal(S.cleanLink('javascript:alert(1)'), '');
const ok = S.extractArticle(
  '<title>Hi &amp; bye</title><script>alert(1)</script>' +
  '<p>This is a long enough opening paragraph for the article body.</p>' +
  '<p>Short.</p><p>Second long paragraph that also clears the length bar.</p>',
  'https://example.com/story?utm_campaign=z&page=2');
assert.equal(ok.ok, true); assert.equal(ok.title, 'Hi & bye');
assert.equal(ok.paragraphs.length, 2);
assert.equal(ok.source, 'https://example.com/story?page=2');
const paid = S.extractArticle('<p>Subscribe to continue reading this story.</p>',
  'https://example.com/paid');
assert.equal(paid.ok, false); assert.equal(paid.reason, 'paywalled');
assert.match(paid.message, /not imported/);
assert.equal(S.extractArticle('<p>tiny</p>', 'https://example.com/x').reason, 'no-article');
console.log('safe-links ok');
