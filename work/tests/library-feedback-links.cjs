// Tests for the library footer's tip jar and feedback links (staging bbc410d, Queued "In-app
// feedback + tip jar", user Dec 9): a voluntary Ko-fi link and separate bug and suggestion
// issue templates for this repo, plus the dedicated apps email fallback
// (alwaysnforeverapps@gmail.com, created Dec 12, 2026) for people without GitHub.
// Node only.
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
assert.equal(tip.href, 'https://ko-fi.com/alwaysnforever1', 'tip jar goes to the user\'s Ko-fi page');

// Separate bug and suggestion links, each opening an issue template that exists in this repo.
const templateDir = path.join(__dirname, '../../.github/ISSUE_TEMPLATE');
const issueLinks = [['bug', /report a bug/i, 'bug'], ['suggestion', /suggest a feature/i, 'enhancement']].map(([kind, label, wantLabel]) => {
  const link = links.find(l => label.test(l.text));
  assert(link, `footer has a ${kind} link`);
  const url = new URL(link.href);
  assert.equal(url.protocol, 'https:');
  assert.equal(url.hostname, 'github.com');
  assert.equal(url.pathname, '/mwalikokelvo/AnFBooks/issues/new', `${kind} opens a new issue on this repo`);
  const template = url.searchParams.get('template');
  assert(template && /^[\w-]+\.md$/.test(template), `${kind} link names an issue template`);
  const file = path.join(templateDir, template);
  assert(fs.existsSync(file), `issue template ${template} exists`);
  const front = (fs.readFileSync(file, 'utf8').match(/^---\n([\s\S]*?)\n---/) || [])[1] || '';
  assert.match(front, /^name: .+/m, `${template} has a name`);
  assert.match(front, new RegExp(`^labels: ${wantLabel}$`, 'm'), `${template} is labelled ${wantLabel}`);
  return template;
});
assert.notEqual(issueLinks[0], issueLinks[1], 'bug and suggestion use different templates');

// Dedicated apps email fallback, never a personal address.
const mail = links.find(l => /^mailto:/.test(l.href || ''));
assert(mail, 'footer has an email fallback link');
assert.equal(mail.href, 'mailto:alwaysnforeverapps@gmail.com?subject=AnF%20Books%20feedback');

assert.equal(links.length, 4, 'only the tip jar, bug, suggestion and email links');
for (const l of links) {
  assert.match(l.attrs, /target="_blank"/, `${l.text} opens in a new tab on the web build`);
  assert.match(l.attrs, /rel="noopener"/, `${l.text} has rel="noopener"`);
}

// Voluntary only: nothing in the app is gated on a tip.
for (const word of ['unlock', 'premium', 'subscribe', 'paywall']) {
  assert(!new RegExp(word, 'i').test(footers[0]), `footer does not mention "${word}"`);
}
console.log('library-feedback-links: all checks passed');
