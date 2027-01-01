#!/usr/bin/env node
// CORRECTION->CHECK (Dec 31, 2026): release notes were a wall of verifier
// detail before the download links. This check fails the release BEFORE
// publish, so nobody has to remember the rule: body at most 2500 chars,
// Download first, at most 8 plain bullets, limits at most 2 lines, full
// changelog linked as an asset, and verifier jargon banned with its plain
// replacement named. Run by the release workflow (prepare + publish) and
// by the portable tests workflow.
'use strict';
const fs = require('fs');

const MAX_CHARS = 2500;
const MAX_BULLETS = 8;
const MAX_LIMIT_LINES = 2;

// Jargon banned in user-facing release notes, each naming its replacement.
const JARGON = [
  [/\bverifier\b/i, 'verifier', 'check'],
  [/\bCI\b/, 'CI', 'checks'],
  [/\blazy[-\s]loaded\b/i, 'lazy-loaded', 'loads when opened'],
  [/\bciphertext\b/i, 'ciphertext', 'locked copy'],
  [/\bDOM\b/, 'DOM', 'page'],
  [/\bseeded\b/i, 'seeded', 'test'],
  [/\ballowlist\b/i, 'allowlist', 'approved list'],
  [/\bcensus\b/i, 'census', 'count'],
  [/\beager\b/i, 'eager', 'at start'],
  [/\bbundled\b/i, 'bundled', 'included'],
  [/\brefactor\w*\b/i, 'refactor', 'tidy-up'],
  [/\bregression\b/i, 'regression', 'breakage check'],
  [/\brunner\b/i, 'runner', 'build machine'],
  [/\bartifact\b/i, 'artifact', 'download file'],
  [/\bworkflow\b/i, 'workflow', 'process'],
  [/\bSHA-?256\b/i, 'SHA-256', 'safety check'],
  [/\bchecksum\b/i, 'checksum', 'safety check'],
  [/\bmodal\b/i, 'modal', 'pop-up'],
  [/\bprogressive disclosure\b/i, 'progressive disclosure', 'tucked away'],
  [/\bscaffold\b/i, 'scaffold', 'starter prompts'],
];

function sectionLines(lines, heading) {
  const start = lines.findIndex((l) => l.trim().toLowerCase() === heading);
  if (start === -1) return null;
  const out = [];
  for (let i = start + 1; i < lines.length; i++) {
    if (/^##\s/.test(lines[i])) break;
    out.push(lines[i]);
  }
  return out;
}

function checkNotes(text, label) {
  const errors = [];
  const fail = (msg) => errors.push(`${label}: ${msg}`);
  if (text.length > MAX_CHARS) {
    fail(`release body is ${text.length} chars, over the ${MAX_CHARS} limit. Replacement: move the detail into the FULL-CHANGELOG asset and keep Download first, at most ${MAX_BULLETS} plain bullets, limits ${MAX_LIMIT_LINES} lines.`);
  }
  const lines = text.split(/\r?\n/);
  const firstHeading = lines.find((l) => /^##\s/.test(l));
  if (!firstHeading || firstHeading.trim().toLowerCase() !== '## download') {
    fail('first heading must be "## Download". Replacement: put the download links first, before What\'s new.');
  }
  const whatsNew = sectionLines(lines, "## what's new");
  if (!whatsNew) {
    fail('missing "## What\'s new" section. Replacement: add it after Download with at most 8 plain bullets.');
  } else {
    const bullets = whatsNew.filter((l) => /^\s*[-*]\s/.test(l));
    if (bullets.length === 0 || bullets.length > MAX_BULLETS) {
      fail(`What's new has ${bullets.length} bullets, limit is ${MAX_BULLETS}. Replacement: merge into at most ${MAX_BULLETS} plain bullets; detail goes in the FULL-CHANGELOG asset.`);
    }
  }
  const limits = sectionLines(lines, '## limits');
  if (!limits) {
    fail('missing "## Limits" section. Replacement: add it after What\'s new, at most 2 lines, naming what is UNVERIFIED.');
  } else {
    const limitLines = limits.filter((l) => l.trim() && !/^full changelog:/i.test(l.trim()) && !/^[—-]\s*AnF\s*$/.test(l.trim()));
    if (limitLines.length === 0 || limitLines.length > MAX_LIMIT_LINES) {
      fail(`Limits has ${limitLines.length} lines, limit is ${MAX_LIMIT_LINES}. Replacement: say the unproven parts in at most ${MAX_LIMIT_LINES} plain lines.`);
    }
  }
  if (!/FULL-CHANGELOG-[\w.]+\.md/.test(text)) {
    fail('no FULL-CHANGELOG asset linked. Replacement: link FULL-CHANGELOG-v<version>.md so the full detail stays one tap away.');
  }
  if (/android/i.test(text) && !(/install OVER/i.test(text) && /never uninstall/i.test(text))) {
    fail('Android download must say install OVER the existing app and never uninstall first. Replacement: add that warning on the Android line.');
  }
  if (!/^[—-]\s*AnF\s*$/m.test(text)) {
    fail('missing AnF signature. Replacement: end the notes with "— AnF".');
  }
  for (const [pattern, word, replacement] of JARGON) {
    if (pattern.test(text)) {
      fail(`jargon "${word}" in user notes. Replacement: write "${replacement}" instead.`);
    }
  }
  return errors;
}

const GOOD = [
  '## Download',
  '- **Android:** [app.apk](https://example.invalid/app.apk) — install OVER your existing app. Never uninstall first.',
  '',
  "## What's new",
  '- Cleaner home screen.',
  '- Larger touch targets.',
  '',
  '## Limits',
  'Device and ears UNVERIFIED: not yet proven on a real phone.',
  'Please report what fails.',
  '',
  'Full changelog: [FULL-CHANGELOG-v0.0.0.md](https://example.invalid/FULL-CHANGELOG-v0.0.0.md)',
  '',
  '— AnF',
  '',
].join('\n');

function selfTest() {
  const cases = [
    ['good notes pass', GOOD, true],
    ['wall of text fails', GOOD + 'x'.repeat(MAX_CHARS), false],
    ['jargon fails naming replacement', GOOD.replace('Cleaner home screen.', 'Verifier census passed in CI.'), false],
    ['nine bullets fail', GOOD.replace('- Larger touch targets.', Array(8).fill('- More.').join('\n')), false],
    ['download not first fails', GOOD.replace('## Download', '## Start'), false],
    ['three limit lines fail', GOOD.replace('Please report what fails.', 'One.\nTwo.\nThree.'), false],
    ['missing full changelog fails', GOOD.replace(/FULL-CHANGELOG-v0\.0\.0\.md/g, 'notes.md'), false],
  ];
  let failed = 0;
  for (const [name, text, shouldPass] of cases) {
    const errors = checkNotes(text, name);
    const passed = errors.length === 0;
    if (passed !== shouldPass) {
      failed++;
      console.error(`SELF-TEST FAIL: ${name} (expected ${shouldPass ? 'pass' : 'fail'}, got ${passed ? 'pass' : 'fail'}: ${errors.join('; ')})`);
    } else {
      console.log(`self-test ok: ${name}`);
    }
  }
  // The jargon failure must name the plain replacement, not just ban.
  const jargonErrors = checkNotes(GOOD.replace('Cleaner home screen.', 'Verifier passed.'), 'jargon');
  if (!jargonErrors.some((e) => e.includes('Replacement: write "check"'))) {
    failed++;
    console.error('SELF-TEST FAIL: jargon error does not name its replacement');
  }
  if (failed) process.exit(1);
  console.log('release-notes check self-test: all cases pass');
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--self-test')) {
    selfTest();
    return;
  }
  if (!args.length) {
    console.error('Usage: node work/release-notes/check-release-notes.cjs <notes.md> [...] | --self-test');
    console.error('Replacement for a missing notes file: copy release-notes/TEMPLATE.md to release-notes/v<version>.md and fill it in plainly.');
    process.exit(1);
  }
  let failed = false;
  for (const file of args) {
    let text;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch {
      console.error(`${file}: missing. Replacement: copy release-notes/TEMPLATE.md to ${file} and fill it in plainly; the release fails before publish without it.`);
      failed = true;
      continue;
    }
    const errors = checkNotes(text, file);
    if (!/TEMPLATE\.md$/.test(file) && /<link>|example\.invalid/.test(text)) {
      errors.push(`${file}: placeholder link left in notes. Replacement: put the real download link for this version.`);
    }
    const versionMatch = file.match(/v(\d+\.\d+\.\d+)\.md$/);
    if (versionMatch && !text.includes(`FULL-CHANGELOG-v${versionMatch[1]}.md`)) {
      errors.push(`${file}: notes do not link FULL-CHANGELOG-v${versionMatch[1]}.md. Replacement: replace the template version with ${versionMatch[1]} everywhere.`);
    }
    if (errors.length) {
      failed = true;
      for (const e of errors) console.error(`::error::${e}`);
    } else {
      console.log(`${file}: release notes ok (${text.length}/${MAX_CHARS} chars)`);
    }
  }
  if (failed) process.exit(1);
}

if (require.main === module) main();
module.exports = { checkNotes, MAX_CHARS };
