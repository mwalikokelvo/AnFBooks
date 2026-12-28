const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

test('the shelf links to its existing local PDF and photo tools page and vendor script', () => {
  assert.match(read('outputs/ThingsBook/index.html'), /href="tools\.html"/);
  assert.match(read('outputs/ThingsBook/tools.html'), /src="vendor\/pdf-photo-tools\.js"/);
});

test('independent desktop prep includes the tools page and vendor folder', () => {
  const match = read('work/prepare-independent.py').match(/for name in \(([^)]+)\):/);
  assert.ok(match, 'desktop asset list exists');
  const names = [...match[1].matchAll(/['"]([^'"]+)['"]/g)].map(item => item[1]);
  assert.ok(names.includes('tools.html'), 'missing tools.html');
  assert.ok(names.includes('vendor'), 'missing vendor');
});

test('desktop packaged files include the local tools page', () => {
  const match = read('work/thingsbook-desktop/main.cjs').match(/const allow=\[([^\]]+)\]/);
  assert.ok(match, 'desktop packaged file list exists');
  const names = [...match[1].matchAll(/['"]([^'"]+)['"]/g)].map(item => item[1]);
  assert.ok(names.includes('tools.html'), 'missing tools.html');
});
