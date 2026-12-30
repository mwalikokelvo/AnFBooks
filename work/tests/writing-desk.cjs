'use strict';
// Writing desk: stock-phrase bans naming replacements, rhythm/readability
// maths, fact preservation, diff, prompt guardrails, explicit-tap routes
// (mocked network), and tools.html wiring. No real network, no stored key.
const assert = require('assert');
const fs = require('fs');
const W = require('../../outputs/ThingsBook/vendor/writing-desk.js');

(async () => {
  // Detector: 35+ bans, each naming a replacement; counts and no double-count
  // of a long phrase as its parts.
  assert(W.PHRASES.length >= 35, 'at least 35 stock phrases, got ' + W.PHRASES.length);
  for (const p of W.PHRASES) assert(p.phrase && p.replacement, 'ban names replacement: ' + p.phrase);
  const draft = "In today's fast-paced world, it is important to note that Maria " +
    'gave 12 books to Nairobi Library on March 3, 2026. Furthermore, she will ' +
    'utilize the list at https://example.org/list and said "read slowly". ' +
    'In conclusion, this plays a crucial role.';
  const found = W.detectGeneric(draft);
  const byPhrase = Object.fromEntries(found.hits.map(h => [h.phrase, h]));
  assert.equal(byPhrase["in today's fast-paced world"].count, 1);
  assert.equal(byPhrase['it is important to note that'].replacement, 'note that');
  assert.equal(byPhrase['furthermore'].count, 1);
  assert.equal(byPhrase['utilize'].replacement, 'use');
  assert.equal(byPhrase['plays a crucial role'].count, 1);
  assert(found.total >= 6, 'hits counted: ' + found.total);
  assert.equal(W.detectGeneric('use use use').total, 0, 'plain words are not banned');
  assert.equal(W.detectGeneric('Utilize it. UTILIZE it.').hits[0].count, 2, 'case-insensitive');

  // Replacements apply, keep capitalisation, and preserve every fact.
  const applied = W.applyReplacements(draft);
  assert(applied.text.startsWith('Today, note that Maria'), applied.text);
  assert(!/utilize|furthermore|in conclusion/i.test(applied.text), 'stock phrases gone');
  assert(applied.text.includes('12 books') && applied.text.includes('March 3, 2026') &&
    applied.text.includes('Nairobi Library') && applied.text.includes('https://example.org/list') &&
    applied.text.includes('"read slowly"'), 'facts survive replacement');
  assert.equal(W.factCheck(draft, applied.text).verdict, 'PASS', 'replacement keeps facts');

  // Mechanical cleanup: spacing/capitals/doubled words, no rewording.
  const cleaned = W.mechanicalCleanup('the  the cat sat .then it slept');
  assert.equal(cleaned.text, 'The cat sat. Then it slept');
  assert(cleaned.changes.length >= 3, 'cleanup receipts its changes');
  assert(W.mechanicalCleanup('See https://example.org/list today.')
    .text.includes('https://example.org/list'), 'cleanup never breaks a link');

  // Rhythm maths on known lengths: 2, 4, 6, 8 words.
  const r = W.rhythm('One two. One two three four. One two three four five six. ' +
    'One two three four five six seven eight.');
  assert.deepEqual(r.lengths, [2, 4, 6, 8]);
  assert.equal(r.mean, 5);
  assert.equal(r.variance, 5, 'population variance of 2,4,6,8');
  assert(Math.abs(r.stdev - Math.sqrt(5)) < 1e-9);
  assert(Math.abs(r.cv - Math.sqrt(5) / 5) < 1e-9);
  assert.equal(r.monotony, false);
  const flat = W.rhythm('One two three four five. Six seven eight nine ten. ' +
    'Red blue green gold grey. Cats dogs birds fish frogs.');
  assert.equal(flat.cv, 0);
  assert.equal(flat.monotony, true, 'equal lengths flag monotony');
  assert.equal(W.rhythm('').sentences, 0);

  // Readability on a known sentence: 6 words, 1 sentence, 6 syllables.
  const read = W.readability('The cat sat on the mat.');
  assert.equal(read.words, 6); assert.equal(read.syllables, 6);
  assert(Math.abs(read.flesch - 116.145) < 0.01, 'Flesch RE known value, got ' + read.flesch);
  assert(Math.abs(read.grade - (-1.45)) < 0.01, 'FK grade known value, got ' + read.grade);
  assert.equal(W.readability('').flesch, null, 'empty text is honest, not zero-scored');

  // Fact check catches a dropped number, name and date, and an added fact.
  const good = 'Maria gave 12 books to Nairobi Library on March 3, 2026.';
  assert.equal(W.factCheck(good, good).verdict, 'PASS');
  const dropped = W.factCheck(good, 'She gave some books to the library one day.');
  assert.equal(dropped.verdict, 'CHECK');
  assert(dropped.categories.numbers.missing.includes('12'), 'dropped number caught');
  assert(dropped.categories.names.missing.some(n => n.includes('Nairobi')), 'dropped name caught');
  assert(dropped.categories.dates.missing.includes('March 3, 2026'), 'dropped date caught');
  const added = W.factCheck(good, good + ' She also gave 99 pens in Kisumu.');
  assert.equal(added.verdict, 'CHECK');
  assert(added.categories.numbers.added.includes('99'), 'invented number caught');
  assert(added.categories.names.added.includes('Kisumu'), 'invented name caught');
  const quoted = W.factCheck('He said "read slowly" twice.', 'He said it twice.');
  assert(quoted.categories.quotes.missing.includes('read slowly'), 'dropped quote caught');

  // Diff: LCS ops, counts, and the size cap.
  const diff = W.diffWords('the quick brown fox', 'the slow brown fox jumps');
  assert.equal(diff.tooLarge, false);
  assert(diff.ops.some(o => o.type === 'del' && o.text === 'quick'));
  assert(diff.ops.some(o => o.type === 'ins' && o.text.includes('slow')));
  assert(diff.ops.some(o => o.type === 'same' && o.text.includes('brown fox')));
  assert.equal(diff.added, 2); assert.equal(diff.removed, 1);
  const big = W.diffWords('word '.repeat(W.DIFF_WORD_CAP + 1), 'word');
  assert.equal(big.tooLarge, true, 'diff size cap fires');

  // Seven modes; prompt carries facts, the no-invented-experience rule, the
  // coursework warning flag, and supplied detail only when provided.
  assert.equal(W.MODES.length, 7, 'seven rewrite modes');
  for (const mode of W.MODES) {
    const built = W.buildPrompt(mode.id, good, {});
    assert(/Never invent experiences/.test(built.prompt), mode.id + ': no invented experience');
    assert(built.prompt.includes('12') && built.prompt.includes('March 3, 2026') &&
      built.prompt.includes('Nairobi Library'), mode.id + ': facts listed');
    assert(/Patristics/.test(built.courseworkWarning) && /detector/.test(built.courseworkWarning),
      mode.id + ': coursework/detector warning flag');
    assert(!built.prompt.includes('bus home'), mode.id + ': no detail invented when none supplied');
  }
  const personal = W.buildPrompt('personal-touch', good, { ownDetail: 'I read on the bus home' });
  assert(personal.prompt.includes('I read on the bus home'), 'supplied true detail inserted');
  assert(/bracketed gap/.test(W.buildPrompt('personal-touch', good, {}).prompt),
    'no supplied detail means a gap for the writer, not an invention');
  assert(/detector/.test(W.COURSEWORK_WARNING) && /coursework/.test(W.COURSEWORK_WARNING));

  // Routes: mocked network only. Key header, no-training body, loopback URL,
  // and plain refusals before any request.
  let seen = null;
  const orFetch = async (url, options) => {
    seen = { url, options };
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'rewritten' } }] }) };
  };
  const or = await W.rewriteRemote({ route: 'openrouter', key: 'user-own-key',
    model: 'test-model', prompt: 'p', fetchImpl: orFetch });
  assert.equal(or.text, 'rewritten');
  assert.equal(seen.url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(seen.options.headers.authorization, 'Bearer user-own-key');
  assert.equal(JSON.parse(seen.options.body).provider.data_collection, 'deny');
  await assert.rejects(W.rewriteRemote({ route: 'openrouter', key: '', model: 'm',
    prompt: 'p', fetchImpl: orFetch }), /your own OpenRouter key/, 'no bundled key');
  const ollamaFetch = async (url, options) => {
    seen = { url, options };
    return { ok: true, status: 200, json: async () => ({ message: { content: 'local rewrite' } }) };
  };
  const local = await W.rewriteRemote({ route: 'ollama', model: 'llama-test',
    prompt: 'p', fetchImpl: ollamaFetch });
  assert.equal(local.text, 'local rewrite');
  assert.equal(seen.url, 'http://127.0.0.1:11434/api/chat', 'loopback Ollama only');
  assert.equal(JSON.parse(seen.options.body).stream, false);
  await assert.rejects(W.rewriteRemote({ route: 'ollama', model: '', prompt: 'p',
    fetchImpl: ollamaFetch }), /Name a model/);
  await assert.rejects(W.rewriteRemote({ route: 'elsewhere', model: 'm', prompt: 'p',
    fetchImpl: ollamaFetch }), /Choose OpenRouter/);

  // Wiring: section, banner first, module loaded, 44px targets, key never
  // stored, user text rendered as text (no innerHTML in the desk wiring).
  const html = fs.readFileSync('outputs/ThingsBook/tools.html', 'utf8');
  const desk = html.slice(html.indexOf('Writing desk'), html.indexOf('vendor/pdf-photo-tools.js'));
  assert(html.includes('vendor/writing-desk.js'), 'module loaded');
  assert(desk.indexOf('wd-banner') < desk.indexOf('wd-in'), 'honest banner before the textarea');
  assert(desk.includes('Mechanical cleanup only'), 'cleanup honestly labelled');
  assert(desk.includes('text leaves this device'), 'BYOK disclosure in the UI');
  assert(desk.includes('127.0.0.1:11434'), 'Ollama route named in the UI');
  assert(/\.wd button[^{]*\{[^}]*min-height:44px/.test(html), 'touch targets at least 44px');
  const wiring = html.slice(html.indexOf('vendor/writing-desk.js'));
  assert(!wiring.includes('innerHTML'), 'desk renders user text via textContent only');
  assert(!wiring.includes('localStorage') && !wiring.includes('sessionStorage'),
    'key and draft never stored by the desk');
  const moduleSource = fs.readFileSync('outputs/ThingsBook/vendor/writing-desk.js', 'utf8');
  assert(!moduleSource.includes('localStorage') && !moduleSource.includes('sessionStorage'),
    'module stores nothing');
  assert(!/Kelvin/.test(html.slice(html.indexOf('Writing desk'))) &&
    !/Kelvin/.test(moduleSource), 'no personal name in the new surface');

  console.log('writing-desk: phrases=' + W.PHRASES.length + ' modes=' + W.MODES.length +
    ' detector/rhythm/readability/facts/diff/prompt/routes/wiring OK');
})().catch(e => { console.error(e); process.exit(1); });
