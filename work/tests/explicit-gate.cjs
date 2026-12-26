'use strict';
// Explicit-content gate (no blind playback): scan before read-aloud speaks,
// label in plain words, user chooses first. Counts only, nothing stored.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const gate = require(path.join(root, 'outputs/ThingsBook/vendor/explicit-gate.js'));

// Clean text passes, including words that merely contain flagged letters.
assert.deepEqual(gate.scan('A quiet Christmas Eve, sleigh bells and cocoa.'), { flagged: false, count: 0, level: 'none' });
assert.equal(gate.scan('The class read a passage about a sexton in Scunthorpe.').flagged, false);
assert.equal(gate.scan('').flagged, false);
assert.equal(gate.scan(null).flagged, false);

// Explicit text flags with counts only; level rises at three matches.
const some = gate.scan('he is a dirty old prick');
assert.deepEqual(some, { flagged: true, count: 1, level: 'some' });
assert.equal(gate.label(some), 'Some explicit language detected (1 match).');
const explicit = gate.scan('fuck this shit, you bastard');
assert.equal(explicit.level, 'explicit');
assert.match(gate.label(explicit), /^Explicit language detected \(3 matches\)\.$/);
assert.equal(gate.label(gate.scan('clean')), '');

// Light obfuscation is caught; case does not matter.
assert.equal(gate.scan('what the F*CK').count, 1);
assert.equal(gate.scan('SHIT happens').count, 1);

// Warn once per title per session; confirming that title stops the warning,
// other titles still warn, and reset restores warnings.
gate.reset();
assert.equal(gate.shouldWarn(some, 'Book A'), true);
gate.confirm('Book A');
assert.equal(gate.shouldWarn(some, 'Book A'), false);
assert.equal(gate.shouldWarn(some, 'Book B'), true);
assert.equal(gate.shouldWarn(gate.scan('clean'), 'Book B'), false);
gate.reset();
assert.equal(gate.shouldWarn(some, 'Book A'), true);

// Wired into the shipped app: module loads before app.js, and the
// read-aloud journey scans and gates before speaking.
const shell = read('outputs/ThingsBook/index.html');
assert.ok(shell.indexOf('vendor/explicit-gate.js') > -1, 'gate script present');
assert.ok(shell.indexOf('vendor/explicit-gate.js') < shell.indexOf('src="app.js"'), 'gate loads before app.js');
const app = read('outputs/ThingsBook/app.js');
assert.match(app, /ExplicitGate\.scan\(/);
assert.match(app, /ExplicitGate\.shouldWarn\(/);
assert.match(app, /window\.confirmReadAloud = confirmReadAloud;/);
assert.match(app, /window\.explicitContentLabel = explicitContentLabel;/);
// The gate sits before the speak call inside startReadAloud.
const start = app.indexOf('function startReadAloud');
const gateAt = app.indexOf('ExplicitGate.shouldWarn', start);
const speakAt = app.indexOf('speakReadAloudText(', start);
assert.ok(start > -1 && gateAt > start && speakAt > gateAt, 'gate runs before speaking');

console.log('explicit-gate: ok');
