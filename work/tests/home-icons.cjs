'use strict';
// Home surface honesty: icons are original inline SVG (currentColor), never emoji/glyph
// stand-ins; no user-facing "unlock/premium" wording (the app is free, nothing is locked
// behind a tier — the encrypted library is opened/closed); the confirm-password field
// the gate never shows must not flash visible before scripts run.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const html = read('outputs/ThingsBook/index.html');
// Gate + home markup only (dialogs are other surfaces).
const home = html.slice(html.indexOf('<div id="gate"'), html.indexOf('<dialog'));
for (const glyph of ['✦','▥','◷','○','✓','↻','↓','↑','⌑','◇','⛺','⌕','▦','🎧','✎','▱','▤'])
  assert.ok(!home.includes(glyph), `home surface still uses glyph icon ${glyph}`);
for (const id of ['spark','books','clock','circle','check','refresh','download','upload','exit','shield','tent','search','grid','table','pencil','phones','bookmark','sync'])
  assert.ok(html.includes(`id="i-${id}"`), `icon sprite is missing #i-${id}`);
assert.ok((home.match(/<svg class="ic" aria-hidden="true"><use href="#i-/g) || []).length >= 20,
  'home icons render as decorative inline SVG');
assert.match(html, /<div id="confirm-wrap" hidden>/, 'confirm field starts hidden, matching gateState');
// JS-rendered home icons go through the same sprite.
for (const [file, needle] of [
  ['outputs/ThingsBook/app.js', "thingsIcon('bookmark')"],
  ['outputs/ThingsBook/app.js', "thingsIcon('phones')"],
  ['outputs/ThingsBook/vendor/prerendered.js', "ThingsIcon('phones')"],
  ['outputs/ThingsBook/vendor/sanctuary.js', "ThingsIcon('pencil')"],
  ['outputs/ThingsBook/vendor/sanctuary.js', "ThingsIcon('table')"],
]) assert.ok(read(file).includes(needle), `${file} missing ${needle}`);
// User-facing copy: no unlock/premium wording in shipped strings. Internal ids and
// function names (unlock-button, unlock()) are not copy and stay.
const shipped = ['outputs/ThingsBook/app.js', ...fs.readdirSync(path.join(root, 'outputs/ThingsBook/vendor'))
  .filter(f => f.endsWith('.js')).map(f => 'outputs/ThingsBook/vendor/' + f)];
for (const file of shipped) {
  for (const line of read(file).split('\n')) {
    if (/^\s*\/\//.test(line)) continue;
    for (const m of line.matchAll(/'([^']*)'|"([^"]*)"|`([^`]*)`/g)) {
      const s = m[1] ?? m[2] ?? m[3] ?? '';
      // Accurate crypto wording and the writing desk's own banned-phrase
      // list are not tier/lock copy.
      if (/unlock decryption|decryption unlocked|unlock sync/i.test(s)) continue;
      if (s === 'unlock the power of') continue;
      assert.ok(!/\b(unlock(?![-\w])|premium)\b/i.test(s), `${file}: user-facing unlock/premium wording: ${line.trim().slice(0, 120)}`);
    }
  }
}
assert.ok(!/\b(unlock|premium)\b/i.test(home.replace(/id="unlock-[^"]+"/g, '')), 'home markup has no unlock/premium copy');
console.log('home-icons: ok');
