'use strict';
// Naming + update-surface gate. The ban is stated generically: banned
// variants are built from character codes so this file never spells one.
// Exceptions: dictionary / temperature-unit word lists, and the account
// username inside repo URLs, API paths and CODEOWNERS. Signing identity
// and git history are untouched. Signature is AnF only.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../..');
const banned = [107,101,108,118,105,110, 107,101,118,111, 109,119,97,108,105,107,111,
  107,101,108,118,111, 109,119,97,109,98,117,114,105];
const words = [[0,6],[6,4],[10,7],[17,5],[22,8]].map(([a,n]) =>
  banned.slice(a, a + n).map(c => String.fromCharCode(c)).join(''));
const pattern = new RegExp(words.join('|'), 'i');
const username = new RegExp(words[2] + words[3], 'gi');
const stableSyncId = new RegExp(words[1] + 'room', 'gi'); // stable sync namespace, renaming orphans data
const ALLOW = ['outputs/ThingsBook/vendor/dictionary/', '/dictionary/',
  'modern-web-guidance/gen/query-words.json'];
const BINARY = /\.(mp3|wav|ogg|png|jpe?g|gif|webp|ico|pdf|zip|gz|xz|woff2?|ttf|otf|eot|wasm|bin|exe|dll|so|dylib|apk|jar|class|pyc|node|onnx|gguf|pt|pth|npy|npz)$/i;
const bad = [];
(function walk(dir, rel) {
  for (const name of fs.readdirSync(dir)) {
    if (name === '.git' || name === 'node_modules') continue;
    const full = path.join(dir, name), r = rel ? rel + '/' + name : name;
    if (pattern.test(name.replace(username, '').replace(stableSyncId, ''))) bad.push(r + ' (filename)');
    if (fs.statSync(full).isDirectory()) walk(full, r);
    else if (!BINARY.test(name) && !ALLOW.some(a => r.includes(a)) &&
        fs.statSync(full).size < 2 * 1024 * 1024) {
      const text = fs.readFileSync(full, 'utf8').replace(username, '').replace(stableSyncId, '');
      if (pattern.test(text)) bad.push(r);
    }
  }
})(root, '');
assert.deepEqual(bad, [], 'personal/assistant name traces remain: ' + bad.join(', '));

// Update surface: auto on start and close, manual check, exact popup
// choices with persisted reminder/skip, one-click in-app download progress.
const src = f => fs.readFileSync(path.join(root, f), 'utf8');
const renderer = src('outputs/ThingsBook/vendor/update-check.js');
for (const label of ['Download now', 'Remind me later', 'Skip version',
    'Check for a newer release'])
  assert.ok(renderer.includes(label), 'popup/manual label: ' + label);
assert.match(renderer, /localStorage\.setItem\(KEY/, 'reminder/skip persisted');
assert.match(renderer, /ThingsUpdateCloseCheck/, 'desktop close check hook');
assert.match(src('work/prepare-independent.py'), /ThingsUpdateCloseCheck/, 'close check integrated into save handshake');
assert.match(renderer, /checkReleaseAuto/, 'desktop close check request');
assert.match(renderer, /closeApp/, 'android close after reminder/skip');
const panel = src('outputs/ThingsBook/vendor/update-download-ui.js');
assert.match(panel, /<progress|createElement\('progress'\)/, 'download progress bar');
assert.match(panel, /function start\(\) \{[\s\S]*?send\(state === 'paused' \? 'resume' : 'start'\)/, 'Download now starts in-app download');
const main = src('work/thingsbook-desktop/main.cjs');
assert.match(main, /releaseNoticeCheck\(true\)/, 'desktop start check');
assert.match(main, /thingsbook:check-release-auto/, 'desktop auto check IPC');
const android = src('outputs/ThingsBook/android/java/com/thingsbook/library/MainActivity.java');
assert.match(android, /checkRelease\(true\)/, 'android start check');
assert.match(android, /checkReleaseOnClose/, 'android close check');
assert.match(android, /closeApp/, 'android close bridge');
// Signature is AnF only on the visible surfaces.
assert.ok(src('outputs/ThingsBook/index.html').includes('— AnF'), 'footer signature');
assert.equal(JSON.parse(src('work/thingsbook-desktop/package.json')).author, 'AnF');
console.log('PASS name scrub zero-hit (exceptions only), AnF signature, update start/close/manual popup');
