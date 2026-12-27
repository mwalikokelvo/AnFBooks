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
const {bzzEncode, djvuSingle, djvuBundled, wavFile, id3Tag, chunk, pageForm} = require('./more-formats-fixtures.cjs');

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

// R1 aggregate expansion: a directory listing one component repeatedly,
// many pages, or a large total text layer must be refused before pages
// are multiplied into XHTML (per-page caps alone do not bound these).
{
  // Duplicate offsets: patch the second directory offset onto the first.
  // Layout: AT&T(4) FORM head(8) DJVM(4) DIRM head(8) flag+count(3) offsets.
  const dup = Buffer.from(djvuBundled([{text: 'One page.'}, {text: 'Another page.'}]));
  dup.copy(dup, 31, 27, 31);
  assert.throws(() => MF.djvuToEPUB(dup, {name: 'dup.djvu'}), /same component more than once/);
  // Page count past the writer limit, distinct tiny pages, garbage
  // directory tail (titles are decoration and may fail to parse).
  const forms = Array.from({length: 5998}, () => pageForm('x', {compressed: false}));
  const dirmBody = Buffer.concat([Buffer.from([0x81, 5998 >> 8, 5998 & 0xff]),
    Buffer.alloc(4 * 5998)]);
  const dirm = chunk('DIRM', dirmBody);
  let offset = 4 + 8 + 4 + dirm.length;
  forms.forEach((form, i) => { dirm.writeUInt32BE(offset, 8 + 3 + 4 * i); offset += form.length; });
  const manyPages = Buffer.concat([Buffer.from('AT&T'),
    chunk('FORM', Buffer.concat([Buffer.from('DJVM'), dirm, ...forms]))]);
  assert.throws(() => MF.djvuToEPUB(manyPages, {name: 'many.djvu'}), /too many pages/);
  // Aggregate decoded text over 64 MB across pages (each page under its
  // own 16 MB cap) is refused as too large, not built.
  const bigText = 'x'.repeat(14 * 1000 * 1000);
  const bigBook = djvuBundled(Array.from({length: 5},
    () => ({text: bigText, compressed: false})));
  assert.throws(() => MF.djvuToEPUB(bigBook, {name: 'big.djvu'}), /too large/);
}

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
assert.equal(MF.zipHasBooks(['.hidden/b.txt']), true, 'hidden book routes to the archive receipt');

// R2 receipt honesty: hidden entries are named as skipped (only true
// junk is silent), and ".." inside a file name is not an unsafe path.
{
  const receipt = MF.zipBooks(zipSync({
    'my..book.txt': Buffer.from('Dots\n\nIn the name.'),
    '.hidden/secret.txt': Buffer.from('Hidden\n\nText.'),
    'books/.hidden.txt': Buffer.from('Hidden\n\nFile.'),
    '../evil.txt': Buffer.from('Evil\n\nText.'),
    '__MACOSX/._my..book.txt': Buffer.from('junk'),
    '.DS_Store': Buffer.from('junk'),
  }), {name: 'receipt.zip'});
  assert.deepEqual(receipt.items.map(i => i.name), ['my..book.txt'],
    'my..book.txt imports; .. as a name is not a path segment');
  assert.deepEqual(receipt.skipped.map(s => `${s.name}: ${s.reason}`).sort(), [
    '.hidden.txt: hidden entry in the archive',
    'evil.txt: unsafe path in archive',
    'secret.txt: hidden entry in the archive',
  ], 'hidden and unsafe entries named; __MACOSX/.DS_Store silent');
}

// R4 FB2-in-ZIP routing (vendor/import.js format()): the FB2 route only
// when the .fb2 is the sole entry besides junk; anything else inside
// falls through to the archive route so nothing is silently dropped.
{
  const formatSandbox = {console, TextEncoder, TextDecoder,
    ThingsArchiveLib: sandbox.ThingsArchiveLib,
    ReaderCore: {decodeText: b => new TextDecoder().decode(b), cleanPath: () => ''}};
  formatSandbox.window = formatSandbox; formatSandbox.globalThis = formatSandbox;
  vm.createContext(formatSandbox);
  vm.runInContext(fs.readFileSync(path.join(app, 'vendor/import.js'), 'utf8'), formatSandbox);
  const format = formatSandbox.window.ThingsImport.format;
  const fb2 = Buffer.from('<?xml version="1.0"?><FictionBook></FictionBook>');
  assert.equal(format('book.fb2.zip', zipSync({'a.fb2': fb2})), 'FB2', 'sole fb2');
  assert.equal(format('book.fb2.zip', zipSync({'a.fb2': fb2, '__MACOSX/._a.fb2': Buffer.from('junk')})),
    'FB2', 'sole fb2 besides junk');
  assert.equal(format('shelf.zip', zipSync({'a.fb2': fb2, 'b.txt': Buffer.from('B\n\nText.')})),
    'ZIP', 'fb2 + txt imports both through the archive route');
  assert.equal(format('shelf.zip', zipSync({'a.fb2': fb2, 'notes.xyz': Buffer.from('x')})),
    'ZIP', 'fb2 + unsupported is named in the archive receipt, not dropped');
  assert.equal(format('shelf.zip', zipSync({'.hidden/b.txt': Buffer.from('B\n\nText.')})),
    'ZIP', 'hidden book routes to the archive receipt');
}

// Image magic: SVG renamed .jpg is refused by contents.
assert.equal(MF.imageKind(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'jpg');
assert.equal(MF.imageKind(Buffer.from('<svg onload=alert(1)>')), null);

// R5 dimensions from the header, before any decode (and without OCR):
// PNG IHDR, JPEG SOF, WebP VP8/VP8L/VP8X.
let imageCheck;
{
  const pngHeader = (width, height) => {
    const bytes = Buffer.alloc(33);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes);
    bytes.writeUInt32BE(13, 8); bytes.write('IHDR', 12, 'latin1');
    bytes.writeUInt32BE(width, 16); bytes.writeUInt32BE(height, 20);
    return bytes;
  };
  assert.deepEqual(MF.imageDimensions(pngHeader(800, 600), 'png'), {width: 800, height: 600});
  const jpeg = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]), Buffer.from('JFIF\0'), Buffer.alloc(9),
    Buffer.from([0xff, 0xc0, 0, 17, 8, 0x04, 0x38, 0x07, 0x80, 3]), Buffer.alloc(9)]);
  assert.deepEqual(MF.imageDimensions(jpeg, 'jpg'), {width: 1920, height: 1080});
  const webp = (chunkId, body) => Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4),
    Buffer.from('WEBP' + chunkId), Buffer.alloc(4), body]);
  const vp8x = Buffer.alloc(10); // flags/reserved, then width-1/height-1 LE24
  vp8x[4] = 0x7f; vp8x[5] = 0x02; vp8x[7] = 0xdf; vp8x[8] = 0x01; // 639, 479
  assert.deepEqual(MF.imageDimensions(webp('VP8X', vp8x), 'webp'), {width: 640, height: 480});
  const vp8l = Buffer.alloc(5); vp8l[0] = 0x2f;
  vp8l.writeUInt32LE((299 << 14) | 399, 1);
  assert.deepEqual(MF.imageDimensions(webp('VP8L', vp8l), 'webp'), {width: 400, height: 300});
  const vp8 = Buffer.alloc(10);
  vp8[3] = 0x9d; vp8[4] = 0x01; vp8[5] = 0x2a;
  vp8.writeUInt16LE(320, 6); vp8.writeUInt16LE(240, 8);
  assert.deepEqual(MF.imageDimensions(webp('VP8 ', vp8), 'webp'), {width: 320, height: 240});
  assert.equal(MF.imageDimensions(Buffer.from([0x89, 0x50, 0x4e, 0x47]), 'png'), null);
  // A header declaring 400 MP is refused with no OCR recognizer at all,
  // so no decoder ever sees it.
  imageCheck = MF.imageToEPUB(pngHeader(20000, 20000), {name: 'huge.png'}).then(
    () => { throw new Error('oversized image header was not refused'); },
    error => assert.match(error.message, /too large to read safely \(20000 × 20000\)/));
}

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

imageCheck.then(() => console.log(
  'more-formats: OK (BZZ roundtrip, DjVu fixtures + aggregate caps, ZIP receipts/guards, FB2 routing, image magic/header dimensions, audio tags/chapters, fuzz)'));
