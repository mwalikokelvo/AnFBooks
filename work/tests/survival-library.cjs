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
    excerpt: 'Synthetic private excerpt: sapphire sample.', sha256: 'a'.repeat(64),
    present: true, verified: true, source: 'Unverified example source', page: 42 },
  { title: 'Water manual', kind: 'manual', topic: 'water' },
  { title: 'Skills video', kind: 'video', topic: 'repair', sha256: 'not-a-hash',
    moments: [{ name: 'Knot tying', atSeconds: 125 }] },
  { title: '', kind: 'book' }, null, { title: 'Odd', kind: 'spaceship', topic: 'mars' }
]);
assert.equal(entries.length, 3);
assert.equal(entries[1].sha256, '');
assert.equal(entries[1].present, false, 'missing presence must not default to present');
assert.equal(m.normalizeEntry({ title: 'Digest', sha256: 'a'.repeat(64) + 'x' }).sha256, '');
assert.equal(m.normalizeEntry({ title: 'Digest', sha256: 'a'.repeat(64) + '\n' }).sha256, '');
assert.deepEqual(m.normalizeEntry({ title: 'Bad moments', moments: [
  { name: 'missing' }, { name: 'invalid', atSeconds: 'not a number' },
  { name: 'negative', atSeconds: -1 }, { name: 'valid zero', atSeconds: 0 }
] }).moments, [{ name: 'valid zero', atSeconds: 0 }]);
assert.equal(entries[2].kind, 'book'); assert.equal(entries[2].topic, '');
assert.equal(m.searchCatalogue(entries, 'water').length, 1);
assert.equal(m.searchCatalogue(entries, '', 'video').length, 1);

// Guides first, gaps named for every uncovered topic.
const shelf = m.guideShelf(entries);
assert.equal(shelf.length, 14);
assert.ok(shelf.find(g => g.topic === 'water').records.length === 1);
assert.ok(m.guideShelf([{ title: 'Listed only', topic: 'water', present: false }])
  .find(g => g.topic === 'water').records.length === 1, 'metadata remains browsable even if file is absent');
assert.match(shelf.find(g => g.topic === 'hurt').gap, /No catalogue record/);
assert.ok(m.gaps(entries).includes('Hurt / first aid'));

// No source adapter exists. Even plausible manifest data, self-asserted
// verification, an explicit page/moment and a digest shape cannot establish
// a citation. A catalogue title is navigation, not a sourced answer.
let r = m.citedAnswer(entries, 'water');
assert.match(r.answer, /no verified file passages or locations/);
assert.deepEqual(r.citations, []);
assert.deepEqual(r.matches, ['Water manual']);
assert.doesNotMatch(r.answer, /sapphire|page|p\. 1|42/);
r = m.citedAnswer(entries, 'sapphire');
assert.deepEqual(r.matches, [], 'raw excerpt must not select a title as evidence');
assert.deepEqual(r.citations, []);
r = m.citedAnswer([{ title: 'Training video', kind: 'video', present: true,
  verified: true, sha256: 'b'.repeat(64), source: 'Synthetic source',
  excerpt: 'Synthetic private video excerpt', moments: [{ name: 'First moment', atSeconds: 125 }],
  timestamp: 900 }], 'training');
assert.deepEqual(r.matches, ['Training video']);
assert.deepEqual(r.citations, []);
assert.doesNotMatch(r.answer, /125|900|First moment|private video/);
r = m.citedAnswer([{ title: 'Missing manual', present: false, excerpt: 'Synthetic private excerpt',
  sha256: 'c'.repeat(64), source: 'Synthetic source', page: 7 }], 'missing');
assert.deepEqual(r.matches, ['Missing manual']);
assert.deepEqual(r.citations, []);
assert.doesNotMatch(r.answer, /private excerpt|p\. 7/);
r = m.citedAnswer(entries, 'quantum chromodynamics lattice');
assert.match(r.answer, /coverage is unknown/);
assert.deepEqual(r.citations, []);
assert.deepEqual(r.matches, []);
const packet = m.promptPacket(entries, 'safe drinking water', 'gemma-4b');
assert.equal(packet.model, 'gemma-4b');
assert.equal(packet.available, false);
assert.deepEqual(packet.sources, []);
assert.doesNotMatch(packet.extractiveAnswer, /sapphire/);
assert.match(packet.instruction, /Do not generate an answer/);
assert.match(packet.instruction, /not clinically reviewed/);

// Books join the catalogue; manifest round-trips and counts unverified.
const withBooks = m.booksToEntries([{ title: 'Field Guide', size: 5242880, pages: 200, excerpt: 'x' }]);
assert.equal(withBooks[0].kind, 'book'); assert.equal(withBooks[0].sizeMB, 5);
const man = m.manifest(entries, m.planPack({ freeGb: 32 }));
assert.equal(man.format, 'anfbooks-survival-library');
const back = m.parseManifest(JSON.stringify(man));
assert.equal(back.entries.length, 3); assert.equal(back.unverified, 3);
assert.equal(back.missingChecksum, 2);
const forged = m.parseManifest(JSON.stringify({ format: man.format, entries: [
  { title: 'Forged', sha256: 'f'.repeat(64), present: true, verified: true, checksumVerified: true, page: 8 }
] }));
assert.equal(forged.entries[0].sha256, 'f'.repeat(64), 'expected digest retained');
assert.equal(forged.unverified, 1, 'checksum syntax cannot verify file bytes');
assert.equal(forged.missingChecksum, 0);
assert.equal(forged.entries[0].verified, undefined, 'verification claim is never imported');
assert.match(m.parseManifest('nope').error, /not JSON/);
assert.match(m.parseManifest('{"format":"other"}').error, /not a survival-library manifest/);
assert.ok(m.SWAP_CHECKLIST.some(s => /beside the old one/.test(s)));

// Panel: synthetic DOM and untrusted local record; no actual file/storage.
function element(tag) {
  return { tag, textContent: '', children: [], setAttribute(k, v) { this[k] = v; },
    append(...nodes) { this.children.push(...nodes); } };
}
function all(node) { return [node, ...node.children.flatMap(all)]; }
global.document = { createElement: element };
try {
  const panel = element('div');
  m.renderPanel(panel, [], { getItem() { return JSON.stringify([
    { title: 'Test map', topic: 'land', kind: 'map', excerpt: 'Synthetic hidden excerpt',
      pages: 80, present: true, verified: true, sha256: 'a'.repeat(64) }
  ]); } });
  const nodes = all(panel);
  const input = nodes.find(n => n['aria-label'] === 'Find catalogue titles');
  const button = nodes.find(n => n.textContent === 'Find titles');
  assert.ok(input && button);
  input.value = 'map'; button.onclick();
  const visible = all(panel).map(n => n.textContent).join(' ');
  assert.match(visible, /file availability and checksums are not verified here/);
  assert.match(visible, /Catalogue records \(files not checked\): Test map/);
  assert.match(visible, /Catalogue titles \(not sources checked\): Test map/);
  assert.doesNotMatch(visible, /hidden excerpt|p\. 1 of 80|Sources:/);
} finally { delete global.document; }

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
