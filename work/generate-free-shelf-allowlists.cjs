'use strict';
/*
 * Generate the Free Shelf exact-URL allowlists from the catalogue.
 *
 * The catalogue (outputs/ThingsBook/vendor/free-shelf.js) is the single
 * source of truth. The desktop shell (work/thingsbook-desktop/
 * external-links.cjs) and the Android shell (outputs/ThingsBook/android/
 * java/com/thingsbook/library/BookCatalog.java) each carry a marked block
 * listing exactly the catalogue URLs; hand-editing either block is how
 * they drift, so this script regenerates both blocks from the catalogue.
 *
 *   node work/generate-free-shelf-allowlists.cjs           rewrite both
 *   node work/generate-free-shelf-allowlists.cjs --check   fail on drift
 *
 * work/tests/free-shelf.cjs pins the generated sets equal to the
 * catalogue and runs --check, so a catalogue edit without regenerating
 * fails CI naming this script as the replacement for hand-editing.
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const F = require(path.join(root, 'outputs/ThingsBook/vendor/free-shelf.js'));

const urls = F.CATALOGUE.map(e => e.url);
if (new Set(urls).size !== urls.length) {
  console.error('catalogue has duplicate URLs; refusing to generate');
  process.exit(1);
}
const errors = F.validateCatalogue(F.CATALOGUE);
if (errors.length) {
  console.error('catalogue does not validate; refusing to generate:\n' + errors.join('\n'));
  process.exit(1);
}

const TARGETS = [
  {
    file: 'work/thingsbook-desktop/external-links.cjs',
    block: 'const FREE_SHELF_URLS = [\n' +
      urls.map(u => "  '" + u + "',").join('\n').replace(/,$/, '') + '\n];'
  },
  {
    file: 'outputs/ThingsBook/android/java/com/thingsbook/library/BookCatalog.java',
    block: ' static final String[] FREE_SHELF_URLS={\n' +
      urls.map(u => '  "' + u + '",').join('\n').replace(/,$/, '') + '\n };'
  }
];

const START = '// free-shelf-urls:start';
const END = '// free-shelf-urls:end';
const checkOnly = process.argv.includes('--check');
let drift = 0;

for (const target of TARGETS) {
  const abs = path.join(root, target.file);
  const before = fs.readFileSync(abs, 'utf8');
  const start = before.indexOf(START);
  const end = before.indexOf(END);
  if (start < 0 || end < 0 || end < start) {
    console.error(target.file + ': free-shelf-urls markers missing; refusing');
    process.exit(1);
  }
  const after = before.slice(0, start + START.length) + '\n' + target.block + '\n' +
    before.slice(end);
  if (after === before) {
    console.log(target.file + ': already generated (' + urls.length + ' URLs)');
  } else if (checkOnly) {
    drift++;
    console.error(target.file + ': allowlist drifted from catalogue (' + urls.length +
      ' URLs) — run: node work/generate-free-shelf-allowlists.cjs');
  } else {
    fs.writeFileSync(abs, after);
    console.log(target.file + ': regenerated (' + urls.length + ' URLs)');
  }
}
if (drift) process.exit(1);
