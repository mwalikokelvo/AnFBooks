'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const reader = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/reader.js'), 'utf8');
assert.ok(reader.includes('sleepEndOfChapter'), 'Flag for end-of-chapter sleep');
assert.ok(reader.includes('Stopping at the end of this chapter'), 'Spoken confirmation');
assert.ok(reader.includes('Sleep timer finished at the end of the chapter'), 'Stops at chapter end');

const html = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/index.html'), 'utf8');
assert.ok(html.includes('value="chapter">End of chapter'), 'UI option added');

console.log('PASS: sleep timer end-of-chapter option wired');
assert.ok(!reader.includes('progress.sleepEndOfChapter'), 'sleep flag is session-only, not persisted');
assert.ok(reader.includes("sleep:/^chapter[23]?$/.test(q('narrator-sleep').value)?q('narrator-sleep').value"), 'chapter choice persists as string, not NaN');
