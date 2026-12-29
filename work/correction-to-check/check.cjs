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

function splitLines(text) {
  const lines = text.split('\n');
  if (lines.length && lines[lines.length - 1] === '') lines.pop(); // trailing newline is not a line
  return lines;
}

function filesMode(files) {
  let checked = 0; const hits = [];
  for (const file of files) {
    if (!inScope(file)) { console.log(`skip (out of scope): ${file}`); continue; }
    splitLines(fs.readFileSync(file, 'utf8')).forEach((text, i) => { checked++; hits.push(...checkLine(file, i + 1, text)); });
  }
  return report(hits, checked);
}

// One real correction converted to a test, per ban: the old (banned) behaviour
// must fail naming rule + replacement; the corrected behaviour must pass.
const FIXTURES = {
  'C2C-001': {
    bad: [
      "button.onclick = () => window.open('https://huggingface.co/org/model/resolve/main/voice.onnx');",
      "window.open('https://example.com/model.onnx');",
      "location.href = 'https://cdn.example.org/packs/voice-pack.zip';",
      '<a href="https://example.com/releases/download/v1/app.apk" download>Get the update</a>',
      '<a href="https://example.com/get-model" download>Get the model</a>',
    ],
    good: [
      "await downloadInApp({ url: packUrl, sha256: packSha, onProgress: showProgress }); // user stays in app",
      "window.open('https://example.com/course/lecture-1'); // official course page, not a download",
      '<a href="https://librivox.org/book/123">Open at source</a>',
      '<a href="https://example.com/download-guide">Download guide</a>',
    ],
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

// The label gate lives in the workflow; prove the exact regex shipped there
// trips on a ban-config-only change (bans.json / check.cjs alone), and that
// labeled/unlabeled events re-trigger the workflow so the label can take
// effect. Residual: the label is not bound to the reviewed SHA (see README).
function gateSelfTest() {
  let failures = 0;
  const wfPath = path.join(__dirname, '..', '..', '.github', 'workflows', 'correction-to-check.yml');
  let wf;
  try { wf = fs.readFileSync(wfPath, 'utf8'); } catch {
    console.error(`SELF-TEST FAIL label-gate: workflow not found at ${wfPath} — run from a repo checkout.`);
    return 1;
  }
  const m = wf.match(/grep -Eq '([^']+)'/);
  if (!m) { console.error('SELF-TEST FAIL label-gate: no grep -Eq gate regex found in workflow.'); return 1; }
  const gate = new RegExp(m[1], 'm');
  const trips = [
    'work/correction-to-check/bans.json',
    'work/correction-to-check/check.cjs',
    'work/correction-to-check/README.md',
    '.github/workflows/correction-to-check.yml',
    '.github/CODEOWNERS',
    'src/app.js\nwork/correction-to-check/bans.json', // bans.json-only alongside product code
  ];
  const passes = [
    'src/app.js',
    'work/correction-to-check-evil/bans.json',
    '.github/workflows/other.yml',
    '.github/workflows/correction-to-check.yml.bak',
    '.github/CODEOWNERS.bak',
    'docs/work/correction-to-check/bans.json',
  ];
  for (const p of trips) {
    if (!gate.test(p)) { console.error(`SELF-TEST FAIL label-gate: change does NOT trip gate: ${JSON.stringify(p)}`); failures++; }
  }
  for (const p of passes) {
    if (gate.test(p)) { console.error(`SELF-TEST FAIL label-gate: unrelated change trips gate: ${p}`); failures++; }
  }
  if (failures === 0) console.log('SELF-TEST label-gate trips on bans.json/check.cjs-only changes, passes unrelated paths.');
  if (!/types:\s*\[[^\]]*\blabeled\b[^\]]*\bunlabeled\b[^\]]*\]/.test(wf)) {
    console.error('SELF-TEST FAIL label-gate: workflow pull_request types must include labeled and unlabeled, or adding the label never re-runs CI.');
    failures++;
  } else console.log('SELF-TEST label-gate workflow re-triggers on labeled/unlabeled.');
  return failures;
}

function selfTest() {
  let failures = 0;
  for (const ban of bans) {
    const fx = FIXTURES[ban.id];
    if (!fx) { console.error(`SELF-TEST FAIL ${ban.id}: no fixture — every ban needs a failing-old/passing-new test.`); failures++; continue; }
    for (const bad of [].concat(fx.bad)) {
      const badHits = checkLine('fixture.js', 1, bad).filter((h) => h.ban.id === ban.id);
      const escaped = checkLine('fixture.js', 1, `${bad} // c2c-allow: ${ban.id} reviewer sign-off in PR`).filter((h) => h.ban.id === ban.id);
      if (badHits.length !== 1) { console.error(`SELF-TEST FAIL ${ban.id}: violation was NOT caught: ${bad}`); failures++; }
      else console.log(`SELF-TEST ${ban.id} violation caught -> replacement: ${ban.replacement}`);
      if (escaped.length !== 0) { console.error(`SELF-TEST FAIL ${ban.id}: escape hatch marker not honoured.`); failures++; }
    }
    for (const good of [].concat(fx.good)) {
      const goodHits = checkLine('fixture.js', 1, good).filter((h) => h.ban.id === ban.id);
      if (goodHits.length !== 0) { console.error(`SELF-TEST FAIL ${ban.id}: corrected code was flagged: ${good}`); failures++; }
      else console.log(`SELF-TEST ${ban.id} corrected code passes.`);
    }
  }
  failures += gateSelfTest();
  if (splitLines('a\n').length !== 1 || splitLines('a\n\n').length !== 2 || splitLines('').length !== 0 || splitLines('a').length !== 1) {
    console.error('SELF-TEST FAIL splitLines: trailing newline must not count as a checked line.');
    failures++;
  } else console.log('SELF-TEST splitLines trailing newline not counted.');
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
