const assert = require('assert');
const fs = require('fs');
const Ask = require('../../outputs/ThingsBook/vendor/ask-book.js');

const chapters = [
  { title: 'Chapter 1', paras: ['Francis walked in the garden and fed the birds.', 'The sun was bright over the hills.'] },
  { title: 'Chapter 2', paras: ['Later, Francis gave his cloak to a poor man at the gate.'] },
];

// Local extractive: cited, ranked, honest no-match.
const hit = Ask.extractive(chapters, 'What did Francis give to the poor man?');
assert(hit.citations.length >= 1);
assert.equal(hit.citations[0].chapter, 1, 'best passage first');
assert(hit.answer.includes('cloak') && hit.answer.includes('Chapter 2'), 'answer cites chapter');
const miss = Ask.extractive(chapters, 'What spaceship landed?');
assert.equal(miss.citations.length, 0);
assert(/No passage/.test(miss.answer), 'honest no-answer, never invented');

// Tier gate: Tier A + loopback allowed, Tier B / plain http refused.
assert(Ask.checkEndpoint('https://api.groq.com/openai/v1/chat/completions').ok);
assert(Ask.checkEndpoint('https://openrouter.ai/api/v1/chat/completions').ok);
assert(Ask.checkEndpoint('http://127.0.0.1:3001/v1/chat/completions').ok, 'own loopback gateway');
assert(!Ask.checkEndpoint('https://generativelanguage.googleapis.com/v1beta').ok, 'Tier B refused for book text');
assert(!Ask.checkEndpoint('http://api.groq.com/v1').ok, 'plain http refused');
assert(!Ask.checkEndpoint('not a url').ok);
assert(!Ask.checkEndpoint('http://localhost:3001/v1').ok, 'CSP loopback is 127.0.0.1:3001 only');
assert(!Ask.checkEndpoint('http://127.0.0.1:8765/v1').ok, 'other loopback ports refused');
assert(!Ask.checkEndpoint('https://api.groq.com.evil.com/v1').ok, 'host spoof refused');
assert(!Ask.checkEndpoint('https://api.groq.com@evil.com/v1').ok, 'userinfo trick refused');
assert(/nothing to search/.test(Ask.extractive(chapters, 'What is it?').answer), 'empty-terms honest message');

// Cloud is opt-in with the user's own key; network mocked, never real.
(async () => {
  let seen = null;
  const mockFetch = async (url, options) => {
    seen = { url, options };
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'He gave his cloak (Chapter 2).' } }] }) };
  };
  const answer = await Ask.askCloud({
    endpoint: 'https://api.cerebras.ai/v1/chat/completions', key: 'user-own-key', model: 'test-model',
    question: 'What did Francis give?', citations: hit.citations, fetchImpl: mockFetch,
  });
  assert(answer.includes('cloak'));
  assert.equal(seen.options.headers.authorization, 'Bearer user-own-key');
  const sent = JSON.parse(seen.options.body);
  assert(sent.messages[1].content.includes('cloak'), 'only cited passages sent');
  await assert.rejects(
    Ask.askCloud({ endpoint: 'https://api.groq.com/v1/chat/completions', key: '', model: 'm', question: 'q', citations: [], fetchImpl: mockFetch }),
    /your own provider key/, 'no bundled key fallback');
  await assert.rejects(
    Ask.askCloud({ endpoint: 'https://example.com/v1', key: 'k', model: 'm', question: 'q', citations: [], fetchImpl: mockFetch }),
    /Tier A/, 'unknown host refused before any request');

  const orFetch = async (url, options) => { seen = { url, options }; return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'ok' } }] }) }; };
  await Ask.askCloud({ endpoint: 'https://openrouter.ai/api/v1/chat/completions', key: 'k', model: 'm', question: 'q', citations: hit.citations, fetchImpl: orFetch });
  assert.equal(JSON.parse(seen.options.body).provider.data_collection, 'deny', 'OpenRouter no-training enforced in code');
  // Wiring: privacy label in UI, key never persisted, answer rendered as text.
  const html = fs.readFileSync('outputs/ThingsBook/index.html', 'utf8');
  const reader = fs.readFileSync('outputs/ThingsBook/reader.js', 'utf8');
  assert(html.includes('vendor/ask-book.js'), 'module loaded');
  assert(html.includes('id="ask-privacy"'), 'privacy label present');
  assert(html.includes('api.groq.com') && html.includes('127.0.0.1:3001'), 'CSP allows only Tier A + loopback');
  assert(!/localStorage[^\n]*ask-key|ask-key[^\n]*localStorage/.test(reader), 'key never stored');
  assert(reader.includes('ThingsAskBook.extractive'), 'local answer is the default path');
  assert(reader.includes('confirm('), 'cloud send confirmed per question');
  console.log('PASS: ask-about-book local extractive + Tier A opt-in gate (mocked cloud)');
})().catch(error => { console.error(error); process.exit(1); });
