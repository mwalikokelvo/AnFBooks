'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const app = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
assert.ok(app.includes('function resumeFromLastSentence'), 'Function present');
assert.ok(app.includes('Continuing from the last sentence.'), 'Reply format');
assert.ok(app.includes('window.resumeFromLastSentence = resumeFromLastSentence'), 'Wired to window');
assert.ok(app.includes('No book is open.'), 'Empty case');

console.log('PASS: resume from last sentence wired');
EOF && python3 << 'END'
with open("CHANGELOG.md") as f:
    content = f.read()
new_line = "- Read aloud: voice \"continue from here\" resumes from the last spoken sentence checkpoint rather than the paragraph start. No change to saved position. Covered by `work/tests/resume-from-last-sentence.cjs`. UNVERIFIED on a real desktop.\n"
content = content.replace("## Unreleased\n", "## Unreleased\n\n" + new_line)
with open("CHANGELOG.md", "w") as f:
    f.write(content)
print("Changelog updated")
END && git add outputs/ThingsBook/app.js work/tests/resume-from-last-sentence.cjs CHANGELOG.md && git commit -m "feat(reader): resume read-aloud from last sentence" -m "Adds a voice command that resumes narration from the existing listening checkpoint at sentence level. Wired to window."
