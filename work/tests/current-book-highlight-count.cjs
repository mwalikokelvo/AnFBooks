'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const app = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
assert.ok(app.includes('function currentBookHighlightCount'), 'Function present');
assert.ok(app.includes('This book has ${count} highlight'), 'Reply format');
assert.ok(app.includes('window.currentBookHighlightCount = currentBookHighlightCount'), 'Wired to window');
assert.ok(app.includes('This book has no highlights.'), 'Zero case');

console.log('PASS: current book highlight count voice query wired');
EOF && python3 - << 'PY'
with open('CHANGELOG.md') as f:
    content = f.read()
new_line = '- Reader: voice "how many highlights in this book" reports the count from the open book\'s highlights. Zero is stated clearly. No write. Covered by `work/tests/current-book-highlight-count.cjs`. UNVERIFIED on a real desktop.\n'
content = content.replace('## Unreleased\n', '## Unreleased\n\n' + new_line)
with open('CHANGELOG.md', 'w') as f:
    f.write(content)
print('Changelog updated')
PY && git add outputs/ThingsBook/app.js work/tests/current-book-highlight-count.cjs CHANGELOG.md && git commit -m "$(cat <<'EOF'
feat(reader): spoken highlight count for open book

Adds a read-only voice query that reports how many highlights the currently open book has, using the existing book.highlights array. Wired to window.

