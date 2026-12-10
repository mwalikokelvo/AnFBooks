// Tests for the library footer's tip jar and feedback links (staging bbc410d, Queued "In-app
// feedback + tip jar", Kelvin Dec 9): a voluntary Ko-fi link and a GitHub issue link for this repo.
// Node only. These links open from the web build; the desktop and Android shells block external
// pages (see COORDINATION.md, Needs attention, Grok Test Writer Dec 10).
'use strict';
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');

const html = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/index.html'), 'utf8');
const footers = html.match(/<footer>[\s\S]*?<\/footer>/g) || [];
assert.equal(footers.length, 1, 'one library footer');
const links = [...footers[0].matchAll(/<a\s([^>]*)>([^<]*)<\/a>/g)].map(([, attrs, text]) => ({
  href: (attrs.match(/href="([^"]*)"/) || [])[1], attrs, text: text.trim(),
}));

const tip = links.find(l => /coffee/i.test(l.text));
assert(tip, 'footer has a "Buy me a coffee" link');
assert.equal(tip.href, 'https://ko-fi.com/alwaysnforever1', 'tip jar goes to Kelvin\'s Ko-fi page');

const feedback = links.find(l => /feedback/i.test(l.text));
assert(feedback, 'footer has a Feedback link');
const url = new URL(feedback.href);
assert.equal(url.protocol, 'https:');
assert.equal(url.hostname, 'github.com');
assert.equal(url.pathname, '/mwalikokelvo/AnFBooks/issues/new', 'feedback opens a new issue on this repo');

assert.equal(links.length, 2, 'only the tip jar and feedback links');
for (const l of links) {
  assert.match(l.attrs, /target="_blank"/, `${l.text} opens in a new tab on the web build`);
  assert.match(l.attrs, /rel="noopener"/, `${l.text} has rel="noopener"`);
}

// Voluntary only: nothing in the app is gated on a tip.
for (const word of ['unlock', 'premium', 'subscribe', 'paywall']) {
  assert(!new RegExp(word, 'i').test(footers[0]), `footer does not mention "${word}"`);
}
console.log('library-feedback-links: all checks passed');
