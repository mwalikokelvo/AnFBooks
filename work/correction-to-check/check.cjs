#!/usr/bin/env node
// CORRECTION->CHECK: banned-pattern ratchet for AnFBooks.
// Modes:
//   node check.cjs --self-test          prove every ban fails a violation and passes its replacement
//   node check.cjs --diff <baseRef>     check ADDED lines in `git diff <baseRef>...HEAD`
//   node check.cjs --files <f...>       check whole files (local proof / manual use)
// Escape hatch: `c2c-allow: <RULE-ID> <reason>` on the line + independent reviewer
// sign-off naming the rule in the PR (see bans.json). No new dependencies.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'bans.json'), 'utf8'));
const bans = config.bans.map((b) => ({ ...b, re: new RegExp(b.pattern, b.flags || '') }));

function checkLine(file, lineNo, text) {
  const hits = [];
  for (const ban of bans) {
    if (text.includes(`c2c-allow: ${ban.id}`)) continue;
    if (ban.re.test(text)) hits.push({ file, lineNo, text: text.trim(), ban });
  }
  return hits;
}

function inScope(file) {
  if (config.excludePaths.some((p) => file.startsWith(p))) return false;
  return config.extensions.includes(path.extname(file).toLowerCase());
}

function report(hits, checked) {
  if (hits.length === 0) {
    console.log(`CORRECTION->CHECK PASS: ${checked} added line(s) checked, no banned pattern (rules ${bans.map((b) => b.id).join(', ')}).`);
    return 0;
  }
  for (const h of hits) {
    console.error(`CORRECTION->CHECK FAIL ${h.ban.id} (${h.ban.name}) at ${h.file}:${h.lineNo}`);
    console.error(`  line: ${h.text}`);
    console.error(`  why: ${h.ban.why}`);
    console.error(`  replacement: ${h.ban.replacement}`);
    console.error(`  source: ${h.ban.source}`);
    console.error(`  escape hatch: ${config.escapeHatch}`);
  }
  console.error(`CORRECTION->CHECK: ${hits.length} violation(s). Fix with the named replacement; do not edit the ban to pass.`);
  return 1;
}

function diffMode(base) {
  const diff = execFileSync('git', ['diff', '--unified=0', '--no-color', `${base}...HEAD`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  let file = null, lineNo = 0, checked = 0;
  const hits = [];
  for (const raw of diff.split('\n')) {
    if (raw.startsWith('+++ b/')) { file = raw.slice(6); continue; }
    const hunk = raw.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunk) { lineNo = parseInt(hunk[1], 10); continue; }
    if (raw.startsWith('+') && !raw.startsWith('+++')) {
      if (file && inScope(file)) { checked++; hits.push(...checkLine(file, lineNo, raw.slice(1))); }
      lineNo++;
    }
  }
  return report(hits, checked);
}

function filesMode(files) {
  let checked = 0; const hits = [];
  for (const file of files) {
    if (!inScope(file)) { console.log(`skip (out of scope): ${file}`); continue; }
    fs.readFileSync(file, 'utf8').split('\n').forEach((text, i) => { checked++; hits.push(...checkLine(file, i + 1, text)); });
  }
  return report(hits, checked);
}

// One real correction converted to a test, per ban: the old (banned) behaviour
// must fail naming rule + replacement; the corrected behaviour must pass.
const FIXTURES = {
  'C2C-001': {
    bad: "button.onclick = () => window.open('https://huggingface.co/org/model/resolve/main/voice.onnx');",
    good: "await downloadInApp({ url: packUrl, sha256: packSha, onProgress: showProgress }); // user stays in app",
  },
  'C2C-002': {
    bad: 'const packVoice = speechSynthesis.getVoices()[0]; speak(packVoice, chapterText);',
    good: 'playPrerenderedNarration(receipt.audioPath, receipt); // pack samples are preview-only',
  },
  'C2C-003': {
    bad: "toast('Voice Studio coming soon');",
    good: "toast('Voice Studio: pick a voice, generate, download — receipt saved');",
  },
  'C2C-004': {
    bad: '// temporary hack for now, fix later when sync lands',
    good: '// Constraint: sync engine owns ordering (see C2C-004); this queue must stay FIFO or receipts diverge.',
  },
};

function selfTest() {
  let failures = 0;
  for (const ban of bans) {
    const fx = FIXTURES[ban.id];
    if (!fx) { console.error(`SELF-TEST FAIL ${ban.id}: no fixture — every ban needs a failing-old/passing-new test.`); failures++; continue; }
    const badHits = checkLine('fixture.js', 1, fx.bad).filter((h) => h.ban.id === ban.id);
    const goodHits = checkLine('fixture.js', 1, fx.good).filter((h) => h.ban.id === ban.id);
    const escaped = checkLine('fixture.js', 1, `${fx.bad} // c2c-allow: ${ban.id} reviewer sign-off in PR`).filter((h) => h.ban.id === ban.id);
    if (badHits.length !== 1) { console.error(`SELF-TEST FAIL ${ban.id}: violation was NOT caught: ${fx.bad}`); failures++; }
    else console.log(`SELF-TEST ${ban.id} violation caught -> replacement: ${ban.replacement}`);
    if (goodHits.length !== 0) { console.error(`SELF-TEST FAIL ${ban.id}: corrected code was flagged: ${fx.good}`); failures++; }
    else console.log(`SELF-TEST ${ban.id} corrected code passes.`);
    if (escaped.length !== 0) { console.error(`SELF-TEST FAIL ${ban.id}: escape hatch marker not honoured.`); failures++; }
  }
  console.log(failures === 0 ? `SELF-TEST PASS: ${bans.length} bans, both directions proven.` : `SELF-TEST FAIL: ${failures} problem(s).`);
  return failures === 0 ? 0 : 1;
}

const args = process.argv.slice(2);
let code;
if (args[0] === '--self-test') code = selfTest();
else if (args[0] === '--diff' && args[1]) code = diffMode(args[1]);
else if (args[0] === '--files' && args.length > 1) code = filesMode(args.slice(1));
else { console.error('usage: check.cjs --self-test | --diff <baseRef> | --files <f...>'); code = 2; }
process.exit(code);
