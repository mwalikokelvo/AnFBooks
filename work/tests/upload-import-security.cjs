// Upload/import security, pure half: the shared zip guard every converter
// unpacks through (vendor/epub-writer.js), the converted-book output cap,
// the reader's XML-declaration rule, legacy-backup caps and the shared-file
// stream cap, plus source checks that the converters and the native side
// keep using them. Real archives through the real converters and reader in
// Chromium are work/tests/upload-import-security-browser.cjs; ordinary
// CBZ/DOCX/FB2/HTML imports stay covered by their own browser tests and a
// normal version 1 backup by backup-stream.cjs.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '../..');
const app = path.join(root, 'outputs/ThingsBook');
const read = name => fs.readFileSync(path.join(app, name), 'utf8');
const {unpack, build} = require(path.join(app, 'vendor/epub-writer.js'));
const ThingsBackup = require(path.join(app, 'vendor/backup.js'));

// The shipped fflate, exactly as the page loads it.
const zipContext = {Uint8Array, TextEncoder, TextDecoder, console};
vm.createContext(zipContext);
vm.runInContext(read('vendor/archive-libs.js') + '\nglobalThis.zip = ThingsArchiveLib;', zipContext);
const zip = zipContext.zip;
const enc = text => new TextEncoder().encode(text);

// --- Real archives through the guard ---
{
  const normal = zip.zipSync({'pages/p1.jpg':enc('page one'), 'pages/p2.jpg':enc('page two'), 'ComicInfo.xml':enc('<ComicInfo/>')});
  const {files, entries} = unpack(zip, normal, {label:'This comic'});
  assert.deepEqual(entries.map(e => e.name).sort(), ['ComicInfo.xml', 'pages/p1.jpg', 'pages/p2.jpg']);
  assert.equal(new TextDecoder().decode(files['pages/p2.jpg']), 'page two', 'ordinary archive unpacks unchanged');

  // A high-ratio bomb: 4 MB of zeroes in a few kilobytes. The unpacked
  // total cap is what refuses it (limits scaled down so the test is small;
  // the shipped numbers are checked in the browser test).
  const bomb = zip.zipSync({'p1.jpg':new Uint8Array(4 * 1024 * 1024)}, {level:9});
  assert.ok(bomb.length < 4 * 1024 * 1024 / 50, `fixture really is a bomb (${bomb.length} bytes for 4 MB)`);
  assert.throws(() => unpack(zip, bomb, {maxTotal:1024 * 1024}), /too large when unpacked/, 'high-ratio total');
  assert.throws(() => unpack(zip, bomb, {maxEntry:1024 * 1024}), /too large when unpacked/, 'one entry');

  // Many entries, and a total reached across entries rather than in one.
  const many = zip.zipSync(Object.fromEntries(Array.from({length:50}, (_, i) => [`p${i}.jpg`, new Uint8Array(10000)])));
  assert.throws(() => unpack(zip, many, {maxEntries:10}), /too large when unpacked/, 'entry count');
  assert.throws(() => unpack(zip, many, {maxTotal:100000}), /too large when unpacked/, 'total across entries');
  assert.equal(unpack(zip, many, {maxEntries:50}).entries.length, 50, 'at the cap is still allowed');

  // Listing decompresses nothing and still applies the caps.
  const listed = unpack(zip, normal, {keep:() => false});
  assert.equal(listed.entries.length, 3); assert.deepEqual(Object.keys(listed.files), []);
  assert.throws(() => unpack(zip, bomb, {maxTotal:1024, keep:() => false}), /too large/, 'listing a bomb is refused too');

  // Only the kept entry is extracted (the FB2 two-pass shape).
  const one = unpack(zip, normal, {keep:file => file.name === 'pages/p1.jpg'});
  assert.deepEqual(Object.keys(one.files), ['pages/p1.jpg']);
}

// --- Hostile shapes fflate fixtures cannot make (fake zip, same filter) ---
{
  const fake = (entries, bytes = {}) => ({unzipSync(_data, {filter}) {
    const files = {};
    for (const entry of entries) if (filter(entry)) files[entry.name] = bytes[entry.name] || new Uint8Array(entry.originalSize);
    return files;
  }});
  const entry = (name, originalSize = 10) => ({name, originalSize});
  assert.throws(() => unpack(fake([entry('a.jpg'), entry('a.jpg')]), new Uint8Array()), /duplicate/);
  assert.throws(() => unpack(fake([entry('__proto__')]), new Uint8Array()), /invalid file paths/);
  assert.equal({}.polluted, undefined);
  assert.throws(() => unpack(fake([entry('../evil.xml')]), new Uint8Array(), {paths:true}), /invalid file paths/);
  assert.throws(() => unpack(fake([entry('/abs.xml')]), new Uint8Array(), {paths:true}), /invalid file paths/);
  assert.throws(() => unpack(fake([entry('word\\document.xml')]), new Uint8Array(), {paths:true}), /invalid file paths/);
  // ...but a comic's backslash names are not paths anything writes to.
  assert.equal(unpack(fake([entry('pages\\p1.jpg')]), new Uint8Array()).entries.length, 1);
  // A header that lies about its size is caught on the bytes that came out.
  assert.throws(() => unpack(fake([entry('a.jpg', 10)], {'a.jpg':new Uint8Array(2000)}), new Uint8Array(), {maxTotal:1000}), /too large/);
  assert.throws(() => unpack(fake([entry('a.jpg', -1)]), new Uint8Array()), /too large/);
  assert.throws(() => unpack(fake([entry('a.jpg', 1.5)]), new Uint8Array()), /too large/);
}

// --- Converted books never exceed what the reader will unpack ---
{
  const part = {path:'part0.xhtml', title:'One', xhtml:'<html><body><p>Hi.</p></body></html>'};
  const fakeZip = {zipSync:entries => entries};
  assert.ok(build({title:'Small', parts:[part], resources:[]}, fakeZip)['OEBPS/part0.xhtml'], 'ordinary book builds');
  const big = new Uint8Array(37 * 1024 * 1024); // one buffer, counted per entry
  assert.throws(() => build({title:'Big', parts:[part],
    resources:[{path:'res/a.jpg', type:'image/jpeg', data:new Uint8Array(41 * 1024 * 1024)}]}, fakeZip), /too large when unpacked/, 'one converted entry over 40 MB');
  assert.throws(() => build({title:'Big', parts:[part],
    resources:Array.from({length:5}, (_, i) => ({path:`res/${i}.jpg`, type:'image/jpeg', data:big}))}, fakeZip), /too large when unpacked/, 'converted total over 180 MB');
  assert.throws(() => build({title:'Many',
    parts:Array.from({length:5998}, (_, i) => ({path:`p${i}.xhtml`, title:'P', xhtml:'<p>x</p>'}))}, fakeZip), /too large when unpacked/, 'converted entry count');
}

// --- The reader's XML-declaration rule ---
{
  const context = {window:{}, TextDecoder, Uint8Array}; vm.createContext(context);
  vm.runInContext(read('reader.js').split('const ThingsReader')[0] + '\nglobalThis.ReaderCore = ReaderCore;', context);
  const {unsafeXml} = context.ReaderCore;
  for (const bad of ['<!DOCTYPE html [<!ENTITY x "y">]><html/>', '<!ENTITY x "y">', '<!doctype HTML [ ]>',
                     '<!DOCTYPE FictionBook [<!ENTITY a "0123456789">]>', '<! ENTITY x "y">'])
    assert.equal(unsafeXml(bad), true, bad);
  // Real books: EPUB 3 and EPUB 2 chapters carry a bare DOCTYPE.
  for (const good of ['<?xml version="1.0"?><!DOCTYPE html><html><body><p>Hi</p></body></html>',
                      '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd"><html/>',
                      '<html><body><p>Entities &amp; doctypes, discussed.</p></body></html>', ''])
    assert.equal(unsafeXml(good), false, good.slice(0, 60));
}

// --- Legacy backup caps ---
async function backup() {
  // Over the browser string cap: refused before the file is read whole.
  let readWhole = false;
  const huge = {size:600 * 1024 * 1024,
    slice:() => ({arrayBuffer:async () => new TextEncoder().encode('{').buffer}),
    text:async () => { readWhole = true; return '{}'; }};
  await assert.rejects(() => ThingsBackup.read(huge), e => e.code === 'invalid');
  assert.equal(readWhole, false, 'an oversized version 1 backup is never read into memory');
  // A book count no library has, refused before any record is unpacked.
  const many = new Blob([JSON.stringify({format:'ThingsBook encrypted backup', version:1, config:null,
    books:Array.from({length:100001}, () => null)})]);
  await assert.rejects(() => ThingsBackup.read(many), e => e.code === 'invalid');
}

// --- Shared-file stream cap (the page side) ---
async function shared() {
  const context = {window:{}, document:{getElementById:() => null}, setTimeout, Blob, Uint8Array, console, module:{exports:{}}};
  vm.createContext(context);
  vm.runInContext(read('vendor/shared-files.js'), context);
  const {cappedBlob, MAX_BYTES} = context.module.exports;
  assert.equal(MAX_BYTES, 500 * 1024 * 1024, 'the largest book import accepts');
  const stream = chunks => { let i = 0, cancelled = false; return {get cancelled() { return cancelled; },
    body:{getReader:() => ({read:async () => i < chunks.length ? {done:false, value:chunks[i++]} : {done:true},
      cancel:async () => { cancelled = true; }})}}; };
  assert.equal((await cappedBlob(stream([enc('a real '), enc('book')]), 100)).size, 11, 'ordinary shared file streams in whole');
  const lying = stream([new Uint8Array(60), new Uint8Array(60), new Uint8Array(60)]);
  await assert.rejects(() => cappedBlob(lying, 100), /too large/, 'a stream past the cap is cut off while streaming');
  assert.equal(lying.cancelled, true, 'and the stream is cancelled, not drained');
  await assert.rejects(() => cappedBlob({blob:async () => new Blob([new Uint8Array(200)])}, 100), /too large/, 'no-reader fallback is capped too');
}

// --- Wiring stays wired ---
{
  const cbz = read('vendor/cbz.js'), docx = read('vendor/docx.js'), fb2 = read('vendor/fb2.js');
  assert.match(cbz, /ThingsEpubWriter\.unpack\(zip, data, \{label:'This comic'\}\)/);
  assert.doesNotMatch(cbz, /unzipSync/, 'comics never unpack unchecked again');
  assert.ok(docx.indexOf('ThingsEpubWriter.unpack') < docx.indexOf('await load()'),
    'the Word archive is judged before mammoth is even loaded');
  assert.match(fb2, /keep:\(\) => false/); assert.match(fb2, /ReaderCore\.unsafeXml\(decoded\)/);
  assert.match(read('vendor/import.js'), /names\.length>=10000/, 'format listing is entry-capped');
  assert.match(read('vendor/webdoc.js'), /depth > 1000/); assert.match(read('vendor/webdoc.js'), /ThingsEpubWriter\.safeUrl\(value, 'link'\)/);
  assert.match(read('app.js'), /head\[0\]===0x89&&ascii\(1,'PNG'\)/, 'cover magic bytes');
  const java = read('android/java/com/thingsbook/library/MainActivity.java');
  assert.match(java, /MAX_SHARED_BYTES=500L\*1024\*1024/);
  assert.match(java, /new CappedStream\(in\)/, 'native shared stream is capped while streaming');
  assert.match(java, /f\.size>MAX_SHARED_BYTES/, 'declared oversize refused outright');
  const sharedJs = read('vendor/shared-files.js');
  assert.match(sharedJs, /Number\(item\?\.size\) > MAX_BYTES/); assert.match(sharedJs, /cappedBlob\(response\)/);
  assert.doesNotMatch(sharedJs, /response\.blob\(\)\], name/, 'shared files never materialise unchecked');
}

Promise.all([backup(), shared()]).then(() => console.log(
  'upload-import security: zip bombs (ratio/total/entry/count/listing/lying header), duplicates and ' +
  'prototype keys refused, converted-book cap, ENTITY/internal-subset rule with real EPUB DOCTYPEs kept, ' +
  'legacy-backup and shared-stream caps, wiring checked')).catch(e => { console.error(e); process.exit(1); });
