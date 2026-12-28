'use strict';
const assert = require('node:assert');
const T = require('../../outputs/ThingsBook/vendor/pdf-photo-tools.js');
// page ranges: order, reverse, dedupe, hostile inputs
assert.deepStrictEqual(T.parsePageRange('1-3,5', 6), [1, 2, 3, 5]);
assert.deepStrictEqual(T.parsePageRange('3-1,2', 6), [3, 2, 1]);
assert.throws(() => T.parsePageRange('0', 6), /out of range/);
assert.throws(() => T.parsePageRange('7', 6), /out of range/);
assert.throws(() => T.parsePageRange('1;drop', 6), /Bad page range/);
assert.throws(() => T.parsePageRange('', 6), /at least one/);
// PDF writer: header, page count, xref offsets point at objects, EOF
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
const pdf = T.pdfFromJpegs([{ jpeg, width: 100, height: 50 }, { jpeg, width: 50, height: 100 }]);
const text = new TextDecoder('latin1').decode(pdf);
assert.ok(text.startsWith('%PDF-1.4') && text.trimEnd().endsWith('%%EOF'));
assert.strictEqual(T.inspectPdf(pdf).pages, 2);
for (const m of text.matchAll(/^(\d{10}) 00000 n/gm))
  assert.match(text.slice(+m[1], +m[1] + 12), /^\d+ 0 obj/);
assert.throws(() => T.pdfFromJpegs([{ jpeg: new Uint8Array([1, 2]), width: 1, height: 1 }]), /not a JPEG/);
assert.throws(() => T.inspectPdf(new TextEncoder().encode('nope')), /Not a PDF/);
// text PDF: real text, escaping cannot break out of the string
const tp = T.textToPdf('Hello (world) \\ test\n' + 'word '.repeat(60));
assert.strictEqual(T.inspectPdf(tp.bytes).pages, tp.pages);
assert.ok(new TextDecoder('latin1').decode(tp.bytes).includes('Hello \\(world\\)'));
// photos: dedupe, search, albums, hostile entries
const a = { hash: 'aa', name: 'Beach.jpg', takenAt: 2, tags: ['sea'] };
const b = { hash: 'bb', name: 'Hill.png', takenAt: 3, album: 'Trip' };
let r = T.addPhotos([], [a, b, { ...a }]);
assert.deepStrictEqual([r.added, r.duplicates], [2, 1]);
assert.throws(() => T.addPhotos([], [{ name: 'x.jpg' }]), /fingerprint/);
assert.deepStrictEqual(T.searchPhotos(r.photos, 'sea').map(p => p.hash), ['aa']);
assert.deepStrictEqual(T.searchPhotos(r.photos, '', 'Trip').map(p => p.hash), ['bb']);
assert.deepStrictEqual(T.albumsOf(r.photos), ['Trip']);
// EXIF: garbage never throws, non-JPEG is 0
assert.strictEqual(T.exifTakenAt(new Uint8Array([0, 1, 2])), 0);
assert.strictEqual(T.exifTakenAt(new Uint8Array([0xff, 0xd8, 0xff, 0xda])), 0);
console.log('pdf-photo-tools: all assertions passed');
