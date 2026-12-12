// When Playwright is installed but its Chromium is not (e.g. a stray global playwright-core),
// the Chromium tests that fall back to playwright-core must SKIP, not fail. Uses a stub
// `playwright` whose launch throws Playwright's own "Executable doesn't exist" error.
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');

const stub = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-pw-stub-'));
fs.mkdirSync(path.join(stub, 'playwright'));
fs.writeFileSync(path.join(stub, 'playwright', 'index.js'),
  "const fail = async () => { throw new Error(\"browserType.launchPersistentContext: Executable doesn't exist at /nowhere/chrome\\n\" +\n" +
  "  'Looks like Playwright was just installed or updated. Please run: npx playwright install'); };\n" +
  'module.exports = {chromium: {launch: fail, launchPersistentContext: fail}};\n');

try {
  for (const test of ['shelves-browser.cjs', 'library-tag-row-browser.cjs']) {
    const r = spawnSync(process.execPath, [path.join(__dirname, test)], {encoding: 'utf8', timeout: 60000,
      env: {...process.env, NODE_PATH: stub}});
    assert.equal(r.status, 0, `${test} exits 0 without Chromium (got ${r.status}): ${r.stderr.slice(0, 300)}`);
    assert.match(r.stdout.trim(), /^SKIP: .*Playwright/m, `${test} reports SKIP naming Playwright`);
  }
  console.log('PASS: browser tests skip when Playwright has no Chromium');
} finally {
  fs.rmSync(stub, {recursive: true, force: true});
}
