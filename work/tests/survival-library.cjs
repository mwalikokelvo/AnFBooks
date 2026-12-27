'use strict';
// Offline survival library: planner/browser, original equivalent of the
// studied offline-library pattern. No downloads, no bundled content.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const m = require(path.join(root, 'outputs/ThingsBook/vendor/survival-library.js'));

// Tiers sized to storage, map + 4B model + reserve counted honestly.
let plan = m.planPack({ freeGb: 32, mapId: 'region', modelId: 'gemma-4b', region: 'Indiana' });
assert.equal(plan.tier.id, 'small');
assert.match(plan.verdict, /Small tier fits/);
assert.match(plan.verdict, /downloads nothing/);
plan = m.planPack({ freeGb: 600, mapId: 'country', modelId: 'gemma-4b' });
assert.equal(plan.tier.id, 'all');
plan = m.planPack({ freeGb: 4, mapId: 'region', modelId: 'gemma-4b' });
assert.equal(plan.tier, null);
assert.match(plan.verdict, /does not fit/);
plan = m.planPack({ freeGb: 4, mapId: 'base', modelId: 'none', reservePct: 0 });
assert.equal(plan.tier.id, 'pocket');
assert.equal(m.planPack({ freeGb: 8, mapId: 'base', modelId: 'qwen3-1.7b' }).tier.id, 'pocket');
// 26B honesty: catalogue tops out at 4B-class, no 17 GB model offered.
assert.ok(m.MODELS.every(x => x.gb < 5 && x.ramGb <= 4));

// Catalogue: kinds/topics validated, deduped, checksum shape enforced.
const entries = m.normalizeCatalogue([
  { title: 'Water manual', kind: 'manual', topic: 'water', sizeMB: 40, pages: 90,
    excerpt: 'Boil water for one minute to make it safe to drink.', sha256: 'a'.repeat(64) },
  { title: 'Water manual', kind: 'manual', topic: 'water' },
  { title: 'Skills video', kind: 'video', topic: 'repair', sha256: 'not-a-hash',
    moments: [{ name: 'Knot tying', atSeconds: 125 }] },
  { title: '', kind: 'book' }, null, { title: 'Odd', kind: 'spaceship', topic: 'mars' }
]);
assert.equal(entries.length, 3);
assert.equal(entries[1].sha256, '');
assert.equal(entries[2].kind, 'book'); assert.equal(entries[2].topic, '');
assert.equal(m.searchCatalogue(entries, 'water').length, 1);
assert.equal(m.searchCatalogue(entries, '', 'video').length, 1);

// Guides first, gaps named for every uncovered topic.
const shelf = m.guideShelf(entries);
assert.equal(shelf.length, 14);
assert.ok(shelf.find(g => g.topic === 'water').held.length === 1);
assert.match(shelf.find(g => g.topic === 'hurt').gap, /Nothing held/);
assert.ok(m.gaps(entries).includes('Hurt / first aid'));

// Cited answers: extractive with citation, plain refusal on no source.
let r = m.citedAnswer(entries, 'how do I make water safe to drink');
assert.match(r.answer, /Boil water/);
assert.match(r.citations[0], /Water manual, p\. 1 of 90/);
r = m.citedAnswer(entries, 'quantum chromodynamics lattice');
assert.match(r.answer, /gap is named, not filled with a guess/);
assert.deepEqual(r.citations, []);
const packet = m.promptPacket(entries, 'safe drinking water', 'gemma-4b');
assert.equal(packet.model, 'gemma-4b');
assert.match(packet.instruction, /not clinically reviewed/);

// Books join the catalogue; manifest round-trips and counts unverified.
const withBooks = m.booksToEntries([{ title: 'Field Guide', size: 5242880, pages: 200, excerpt: 'x' }]);
assert.equal(withBooks[0].kind, 'book'); assert.equal(withBooks[0].sizeMB, 5);
const man = m.manifest(entries, m.planPack({ freeGb: 32 }));
assert.equal(man.format, 'anfbooks-survival-library');
const back = m.parseManifest(JSON.stringify(man));
assert.equal(back.entries.length, 3); assert.equal(back.unverified, 2);
assert.match(m.parseManifest('nope').error, /not JSON/);
assert.match(m.parseManifest('{"format":"other"}').error, /not a survival-library manifest/);
assert.ok(m.SWAP_CHECKLIST.some(s => /beside the old one/.test(s)));

// Wired in, lazy-loaded, no network in the module.
const shell = read('outputs/ThingsBook/index.html');
assert.ok(!shell.includes('vendor/survival-library.js'), 'module must not load eagerly');
assert.match(shell, /id="survival-library"/); assert.match(shell, /id="survival-dialog"/);
const app = read('outputs/ThingsBook/app.js');
assert.match(app, /sc\.src *= *'vendor\/survival-library\.js'/);
assert.match(app, /window\.SurvivalLibrary\.renderPanel/);
const mod = read('outputs/ThingsBook/vendor/survival-library.js');
assert.doesNotMatch(mod, /fetch\(|XMLHttpRequest|WebSocket|https?:\/\//, 'no network, no external links');

console.log('survival-library: ok');
