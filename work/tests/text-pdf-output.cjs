'use strict';
const assert = require('node:assert/strict');
const T = require('../../outputs/ThingsBook/vendor/pdf-photo-tools.js');

const rows = Array.from({ length: 100 }, (_, i) => 'Synthetic line ' + i);
const generated = T.textToPdf(rows.join('\n'));
const pdf = new TextDecoder().decode(generated.bytes);
assert.equal(generated.pages, 3);
assert.equal(T.inspectPdf(generated.bytes).pages, 3);
const fonts = [...pdf.matchAll(/\/Resources << \/Font << \/F (\d+) 0 R >> >>/g)];
assert.equal(fonts.length, generated.pages);
assert.equal(new Set(fonts.map(m => m[1])).size, 1);
assert.ok(pdf.includes(fonts[0][1] + ' 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj'));
for (const m of pdf.matchAll(/^(\d{10}) 00000 n/gm))
  assert.match(pdf.slice(+m[1], +m[1] + 12), /^\d+ 0 obj/);
assert.equal(T.textToPdf(Array(4000).fill('x').join('\n')).pages, Math.ceil(4000 / 46));
assert.throws(() => T.textToPdf(Array(4001).fill('x').join('\n')), /4000 wrapped lines/);
assert.throws(() => T.textToPdf('x'.repeat(92 * 4000 + 1)), /4000 wrapped lines/);
for (const input of ['¡Sí, mañana!', 'cafe\u0301', 'Habari — rafiki', 'x\u00a0y']) assert.throws(() => T.textToPdf(input), /printable ASCII only/);
assert.doesNotThrow(() => T.textToPdf('Habari!\r\nJambo\trafiki (ok)\\'));
console.log('text PDF: valid font resource and explicit wrapped-line limit');
