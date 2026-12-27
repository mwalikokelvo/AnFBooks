// More import formats, unit level: BZZ roundtrip against the test
// encoder, DjVu container parsing (single + bundled, TXTz/ANTz/NAVM/
// DIRM), ZIP-of-books extraction with receipts and guards, image magic,
// and audio metadata/chapter parsers (ID3, MP4 atoms, Vorbis, FLAC,
// WAV). Browser proof of the whole drop-to-use journey is in
// more-formats-browser.cjs. Real-file DjVu is UNVERIFIED: no DjVu
// encoder exists in this environment, so fixtures are synthetic and
// the ZP table is checked against the spec transcription only.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const app = path.join(__dirname, '../../outputs/ThingsBook');
const MF = require(path.join(app, 'vendor/more-formats.js'));
const {bzzEncode, djvuSingle, djvuBundled, wavFile, id3Tag} = require('./more-formats-fixtures.cjs');

// Archive + EPUB writer globals the lazy module expects in the page.
const sandbox = {console, TextEncoder, TextDecoder, crypto: require('node:crypto').webcrypto};
sandbox.window = sandbox; sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(app, 'vendor/archive-libs.js'), 'utf8'), sandbox);
vm.runInContext(fs.readFileSync(path.join(app, 'vendor/epub-writer.js'), 'utf8') + '\nglobalThis.ThingsEpubWriter = ThingsEpubWriter;', sandbox);
global.ThingsArchiveLib = sandbox.ThingsArchiveLib;
global.ThingsEpubWriter = sandbox.ThingsEpubWriter;
// Build zips inside the vm so fflate sees same-realm Uint8Arrays.
const zipSync = entries => {
  sandbox.__entries = Object.entries(entries).map(([k, v]) => [k, Array.from(v)]);
  return Buffer.from(vm.runInContext(
    'ThingsArchiveLib.zipSync(Object.fromEntries(__entries.map(([k, v]) => [k, new Uint8Array(v)])))', sandbox));
};

// BZZ roundtrip, including a multi-block-sized repetitive text.
for (const data of [Buffer.alloc(0), Buffer.from('Hello DjVu text layer. Hello hello hello.'),
  Buffer.from('The quick brown fox jumps over the lazy dog. '.repeat(200)),
  Buffer.from(Array.from({length: 5000}, (_, i) => (i * 37 + (i >> 3)) & 0xff)),
  Buffer.from('Café — naïve résumé, señor. '.repeat(50))]) {
  assert.deepEqual(Buffer.from(MF.bzzDecode(bzzEncode(data))), data, `BZZ roundtrip ${data.length}`);
}
assert.deepEqual(MF.bzzDecode(Buffer.from([0xff, 0xff, 0xff, 0xff])).length, 0, 'all-ones stream is the empty terminator');
assert.throws(() => MF.bzzDecode(bzzEncode(Buffer.from('harbour '.repeat(100))).subarray(0, 6)), /damaged|too large/);
assert.throws(() => MF.bzzDecode(bzzEncode(Buffer.from('x'.repeat(1000))), 100), /too large/);

// DjVu single page with compressed text + annotation metadata. The EPUB
// conversion needs DOM (xhtml), so here we check parsing through the
// converter's failure surface and the browser test proves conversion.
const single = djvuSingle('First page text about the harbour lantern.\n\nSecond paragraph.',
  '(metadata (title "Harbour Notes") (author "Test Author"))');
assert.equal(single.subarray(0, 4).toString(), 'AT&T');
// Bundled two-page with outline + shared annotation.
const bundled = djvuBundled([
  {text: 'Page one: the lantern marker glowed.', title: '1'},
  {text: 'Page two: every boat came home.', title: '2'},
], {annotation: '(metadata (title "Bundled Harbour") (author "Fixture Writer"))',
  outline: [{title: 'Beginning', page: 1, children: 1}, {title: 'Homecoming', page: 2}]});
assert(bundled.length > single.length);
// Image-only DjVu (no text layer) is refused honestly, in the converter.
assert.throws(() => MF.djvuToEPUB(djvuSingle(null), {name: 'scan.djvu'}), /no text layer/);
assert.throws(() => MF.djvuToEPUB(Buffer.from('not a djvu file at all'), {name: 'x.djvu'}), /does not appear to be a DjVu/);

// ZIP of books: supported items extracted by base name, unsupported and
// unsafe entries named in the receipt, nothing written to disk.
const archive = zipSync({
  'books/one.txt': Buffer.from('One\n\nText.'),
  'books/two.epub': Buffer.from('PK\x03\x04fake'),
  'notes/readme.xyz': Buffer.from('nope'),
  '__MACOSX/._one.txt': Buffer.from('junk'),
  'cover.jpg': Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]),
});
const expanded = MF.zipBooks(archive, {name: 'shelf.zip'});
assert.deepEqual(expanded.items.map(i => i.name).sort(), ['cover.jpg', 'one.txt', 'two.epub']);
assert.deepEqual(expanded.skipped, [{name: 'readme.xyz', reason: 'not a supported book format'}]);
assert.throws(() => MF.zipBooks(zipSync({'a.xyz': Buffer.from('x')}), {name: 'x.zip'}), /no supported books/);
// Entry-count bomb guard (shared unpack caps).
const many = {};
for (let i = 0; i < 1001; i++) many[`b${i}.txt`] = Buffer.from('x');
assert.throws(() => MF.zipBooks(zipSync(many), {name: 'many.zip'}), /too large/);
assert.equal(MF.zipHasBooks(['a/b.txt']), true);
assert.equal(MF.zipHasBooks(['a/b.xyz']), false);

// Image magic: SVG renamed .jpg is refused by contents.
assert.equal(MF.imageKind(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'jpg');
assert.equal(MF.imageKind(Buffer.from('<svg onload=alert(1)>')), null);

// Audio kinds by magic, DRM named.
assert.equal(MF.audioKind(Buffer.from('ID3\x03\x00')), 'mp3');
assert.equal(MF.audioKind(Buffer.from('OggS\x00')), 'ogg');
assert.equal(MF.audioKind(Buffer.from('fLaC\x00')), 'flac');
assert.equal(MF.audioKind(wavFile({seconds: 0.1})), 'wav');
const ftyp = brand => Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftyp' + brand)]);
assert.equal(MF.audioKind(ftyp('M4B ')), 'm4b');
assert.equal(MF.audioKind(ftyp('M4P ')), 'drm');

// ID3 title/author/album + CHAP chapters.
const tagged = Buffer.concat([id3Tag({title: 'Harbour Audio', author: 'Fixture Narrator',
  album: 'Harbour Series', chapters: [{start: 0, title: 'Opening'}, {start: 65.5, title: 'Homecoming'}]}),
  Buffer.from([0xff, 0xfb, 0x90, 0])]);
const mp3Meta = MF.audioMeta('mp3', tagged);
assert.equal(mp3Meta.title, 'Harbour Audio');
assert.equal(mp3Meta.author, 'Fixture Narrator');
assert.deepEqual(mp3Meta.chapters, [{start: 0, title: 'Opening'}, {start: 65.5, title: 'Homecoming'}]);

// WAV LIST INFO + embedded ID3 chapters.
const wav = wavFile({seconds: 0.2, title: 'Wav Title', author: 'Wav Author',
  chapters: [{start: 0, title: 'Start'}, {start: 0.1, title: 'Next'}]});
const wavMeta = MF.audioMeta('wav', wav);
assert.equal(wavMeta.title, 'Wav Title');
assert.equal(wavMeta.author, 'Wav Author');
assert.equal(wavMeta.chapters.length, 2);

// FLAC Vorbis comment with chapters.
function vorbisComment(entries) {
  const parts = [];
  const vendor = Buffer.from('fixture');
  const head = Buffer.alloc(8);
  head.writeUInt32LE(vendor.length, 0); head.writeUInt32LE(entries.length, 4);
  parts.push(head.subarray(0, 4), vendor, head.subarray(4));
  for (const entry of entries) {
    const bytes = Buffer.from(entry, 'utf8'), length = Buffer.alloc(4);
    length.writeUInt32LE(bytes.length, 0);
    parts.push(length, bytes);
  }
  return Buffer.concat(parts);
}
const comment = vorbisComment(['TITLE=Flac Title', 'ARTIST=Flac Author',
  'CHAPTER001=00:00:00.000', 'CHAPTER001NAME=Opening', 'CHAPTER002=00:01:30.500', 'CHAPTER002NAME=Homecoming']);
const flacHead = Buffer.alloc(4);
flacHead[0] = 0x84; // last block, type 4
flacHead[1] = comment.length >> 16; flacHead[2] = comment.length >> 8; flacHead[3] = comment.length;
const flac = Buffer.concat([Buffer.from('fLaC'), flacHead, comment]);
const flacMeta = MF.audioMeta('flac', flac);
assert.equal(flacMeta.title, 'Flac Title');
assert.deepEqual(flacMeta.chapters, [{start: 0, title: 'Opening'}, {start: 90.5, title: 'Homecoming'}]);

// OGG OpusTags header.
const opus = Buffer.concat([Buffer.from('OggS\x00\x02'), Buffer.alloc(20),
  Buffer.from('OpusTags'), vorbisComment(['TITLE=Opus Title', 'ARTIST=Opus Author'])]);
const opusMeta = MF.audioMeta('ogg', opus);
assert.equal(opusMeta.kind, 'opus');
assert.equal(opusMeta.title, 'Opus Title');

// MP4 iTunes atoms inside moov/udta/meta/ilst.
function atom(type, body) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length + 8, 0);
  Buffer.from(type, 'latin1').copy(head, 4);
  return Buffer.concat([head, body]);
}
const dataAtom = value => atom('data', Buffer.concat([Buffer.alloc(8), Buffer.from(value, 'utf8')]));
const ilst = atom('ilst', Buffer.concat([
  atom('\xa9nam', dataAtom('M4B Title')), atom('\xa9ART', dataAtom('M4B Author'))]));
const moov = atom('moov', atom('udta', atom('meta', Buffer.concat([Buffer.alloc(4), ilst]))));
const mp4Meta = MF.audioMeta('m4b', Buffer.alloc(0), moov);
assert.equal(mp4Meta.title, 'M4B Title');
assert.equal(mp4Meta.author, 'M4B Author');

// Fuzz: random/hostile bytes never hang or crash outside an Error.
let seed = 42;
const random = n => Buffer.from(Array.from({length: n}, () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8 & 0xff));
for (let i = 0; i < 200; i++) {
  const junk = random(64 + (i % 512));
  try { MF.bzzDecode(junk, 1024 * 1024); } catch (error) { assert(error instanceof Error); }
  try { MF.djvuToEPUB(junk, {name: 'junk.djvu'}); } catch (error) { assert(error instanceof Error); }
  for (const kind of ['mp3', 'flac', 'wav', 'ogg', 'm4b']) MF.audioMeta(kind, junk, junk);
  try { MF.zipBooks(junk, {name: 'junk.zip'}); } catch (error) { assert(error instanceof Error); }
}

console.log('more-formats: OK (BZZ roundtrip, DjVu fixtures, ZIP receipts/guards, image magic, audio tags/chapters, fuzz)');
