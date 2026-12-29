// Synthetic fixtures for the more-formats tests: a BZZ encoder (exact
// interval arithmetic over the stream value, simulating the decoder
// state), DjVu builders (single page and bundled multi-page), a WAV
// builder and an ID3 builder. Test-only code; nothing here ships.
// The BZZ encoder proves decoder/encoder agreement with the format
// spec mechanics; it cannot prove the ZP state table against a real
// DjVu encoder, which this environment does not have.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/vendor/more-formats.js'), 'utf8');
const tableText = source.match(/const ZP = \('([^']+)' \+\s*'([^']+)'\)/);
const ZP = (tableText[1] + tableText[2]).split('|').filter(Boolean)
  .map(r => r.split(' ').map((v, i) => i < 2 ? parseInt(v, 16) : Number(v)));

function encoder() {
  let lo = [0n, 1n], hi = [1n, 1n]; // x interval
  let a = 0, p = 16n; // S = 2^p * x + Q, Q = qn/qd
  let qn = 0n, qd = 1n;
  const contexts = new Uint8Array(260);
  const cmp = (f, g) => { const l = f[0] * g[1], r = g[0] * f[1]; return l < r ? -1 : l > r ? 1 : 0; };
    function constrain(c1, c2) { // code in [c1, c2)
    // S range over interval
    const Slo = [ (1n << p) * lo[0] * qd + qn * lo[1], lo[1] * qd ];
    const Shi = [ (1n << p) * hi[0] * qd + qn * hi[1], hi[1] * qd ];
    // find integer m with [m + c1/65536, m + c2/65536) intersecting [Slo, Shi)
    let m = Slo[0] / (Slo[1] * 65536n); // segment index (non-negative)
    for (let tries = 0; tries < 4; tries++, m++) {
      const segLo = [m * 65536n + BigInt(c1), 1n];
      const segHi = [m * 65536n + BigInt(c2), 1n];
      const start = cmp(Slo, segLo) > 0 ? Slo : segLo;
      const end = cmp(Shi, segHi) < 0 ? Shi : segHi;
      if (cmp(start, end) < 0) {         // shrink with margin: take middle half of intersection in x-space
        const toX = S => [ (S[0] * qd - qn * S[1]), S[1] * qd * (1n << p) ];
        const xlo = toX(start), xhi = toX(end);
        // Keep (almost) the whole branch interval: the invariant that
        // frac(S) ranges over [a/65536, 1) is what makes the next branch
        // always satisfiable. Shrink by 2^-20 toward the centre only to
        // stay off the exact boundary.
        lo = xlo; hi = xhi; // exact half-open branch interval; midpoint at the end
        return;
      }
    }
    throw new Error('encoder: no segment');
  }
  function branch(z, wantLps, onMps) {
    const d = 0x6000 + ((z + a) >> 2);
    if (z > d) z = d;
    if (wantLps) {
      constrain(0, z);
      const rest = 0x10000 - z;
      a += rest;
      // S := 2^k (S + rest/65536)
      let k = 0;
      while (a & 0x8000) { a = (a << 1) & 0xffff; k++; }
      qn = (qn + BigInt(rest) * qd) << BigInt(k);
      qn %= 65536n * qd;
      while (qd > 1n && (qn & 1n) === 0n && (qd & 1n) === 0n) { qn >>= 1n; qd >>= 1n; }
      p += BigInt(k);
    } else {
      constrain(z, 0x10000);
      if (onMps) onMps(z);
      a = z;
      if (z >= 0x8000) { a = (z << 1) & 0xffff; qn = (qn << 1n) % (65536n * qd); p += 1n; }
    }
  }
  return {
    bit(index, value) {
      const state = contexts[index], [pp, m, up, dn] = ZP[state];
      const before = a, wantLps = value !== (state & 1);
      branch(a + pp, wantLps, z => { if (before >= m && z >= 0x8000) contexts[index] = up; });
      if (wantLps) contexts[index] = dn;
    },
    rawBit(value) { branch(0x8000 + (a >> 1), value === 1, null); },
    bytes() {
      // midpoint bits
      const den = lo[1] * hi[1];
      let num = lo[0] * hi[1] + hi[0] * lo[1]; // 2*mid*den
      let d = 2n * den;
      const out = [];
      let cur = 0, bits = 0;
      for (let i = 0; i < 200000 && num > 0n; i++) {
        num <<= 1n;
        const bit = num >= d ? 1 : 0;
        if (bit) num -= d;
        cur = (cur << 1) | bit; bits++;
        if (bits === 8) { out.push(cur); cur = 0; bits = 0; }
        if (i > 64 && num === 0n) break;
      }
      // pad with 1 bits (decoder reads 0xFF past end anyway)
      while (bits) { cur = (cur << 1) | 1; bits++; if (bits === 8) { out.push(cur); bits = 0; } }
      out.push(0xff, 0xff, 0xff, 0xff);
      return new Uint8Array(out);
    },
  };
}

function bzzEncode(data) {
  const enc = encoder();
  const blocks = [];
  for (let off = 0; off < data.length; off += 100000) {
    const block = data.subarray(off, off + 100000);
    if (!block.length && off > 0) break;
    // BWT: rotations of block + marker; symbols = last column
    const n = block.length + 1;
    const rotations = [];
    for (let i = 0; i < n; i++) rotations.push(i);
    const byteAt = (rot, i) => { const pos = (rot + i) % n; return pos === n - 1 ? -1 : block[pos]; };
    rotations.sort((r1, r2) => {
      for (let i = 0; i < n; i++) { const d = byteAt(r1, i) - byteAt(r2, i); if (d) return d; }
      return 0;
    });
    const symbols = rotations.map(rot => rot === 0 ? 256 : block[rot - 1]);
    for (let i = 23; i >= 0; i--) enc.rawBit((n >> i) & 1);
    enc.rawBit(0); // shift 0
    const table = Array.from({length: 256}, (_, i) => i);
    const weights = new Array(256).fill(0);
    let increment = 4, previousRank = 3;
    for (const symbol of symbols) {
      const rank = symbol === 256 ? 256 : table.indexOf(symbol);
      const c = Math.min(2, previousRank);
      if (rank === 0) enc.bit(c, 1);
      else {
        enc.bit(c, 0);
        if (rank === 1) enc.bit(3 + c, 1);
        else {
          enc.bit(3 + c, 0);
          let done = false;
          for (let g = 1; g <= 7 && !done; g++) {
            const base = (1 << g) + 4;
            if (rank >= (1 << g) && rank < (1 << (g + 1))) {
              enc.bit(base, 1);
              let value = 1;
              for (let k = g - 1; k >= 0; k--) {
                const bit = (rank >> k) & 1;
                enc.bit(base + value, bit);
                value = (value << 1) | bit;
              }
              done = true;
            } else enc.bit(base, 0);
          }
        }
      }
      previousRank = rank;
      if (rank === 256) continue;
      increment += increment >> 0;
      if (increment > 0x10000000) { increment >>= 24; for (let r = 0; r < 4; r++) weights[r] >>= 24; }
      const weight = increment + (rank < 4 ? weights[rank] : 0);
      let place = rank;
      while (place > 3) { table[place] = table[place - 1]; weights[place] = weights[place - 1]; place--; }
      while (place > 0 && weight >= weights[place - 1]) { table[place] = table[place - 1]; weights[place] = weights[place - 1]; place--; }
      table[place] = symbol; weights[place] = weight;
    }
    if (!block.length) break;
  }
  for (let i = 0; i < 24; i++) enc.rawBit(0);
  return enc.bytes();
}


// --- DjVu builders -------------------------------------------------------
const chunk = (id, body) => {
  const head = Buffer.alloc(8);
  head.write(id, 0, 'latin1'); head.writeUInt32BE(body.length, 4);
  return Buffer.concat([head, body, body.length & 1 ? Buffer.alloc(1) : Buffer.alloc(0)]);
};
const infoChunk = () => {
  const body = Buffer.alloc(10);
  body.writeUInt16BE(1200, 0); body.writeUInt16BE(1600, 2);
  body[4] = 26; body.writeUInt16LE(300, 6); body[8] = 22; body[9] = 1;
  return chunk('INFO', body);
};
const textBody = text => {
  const bytes = Buffer.from(text, 'utf8');
  const head = Buffer.alloc(3);
  head[0] = bytes.length >> 16; head[1] = bytes.length >> 8; head[2] = bytes.length;
  return Buffer.concat([head, bytes, Buffer.from([1])]); // version byte, no zones
};
const pageForm = (text, {compressed = true, annotation = ''} = {}) => {
  const parts = [infoChunk()];
  if (annotation) parts.push(chunk(compressed ? 'ANTz' : 'ANTa',
    compressed ? Buffer.from(bzzEncode(Buffer.from(annotation, 'utf8'))) : Buffer.from(annotation, 'utf8')));
  if (text !== null) parts.push(chunk(compressed ? 'TXTz' : 'TXTa',
    compressed ? Buffer.from(bzzEncode(textBody(text))) : textBody(text)));
  const body = Buffer.concat([Buffer.from('DJVU'), ...parts]);
  return chunk('FORM', body);
};
function djvuSingle(text, annotation) {
  return Buffer.concat([Buffer.from('AT&T'), pageForm(text, {annotation})]);
}
// Bundled multi-page: DIRM directory (BZZ sizes/flags/ids/titles), NAVM
// outline, then one FORM:DJVU per page at the directory offsets.
function djvuBundled(pages, {annotation = '', outline = []} = {}) {
  const shared = annotation ? chunk('FORM', Buffer.concat([Buffer.from('DJVI'),
    chunk('ANTz', Buffer.from(bzzEncode(Buffer.from(annotation, 'utf8'))))])) : null;
  const components = [
    ...(shared ? [{form: shared, flag: 0, id: 'shared.iff'}] : []),
    ...pages.map((page, i) => ({form: pageForm(page.text,
        {annotation: page.annotation || '', compressed: page.compressed !== false}),
      flag: 0x40 | 1, id: `page${i + 1}.djvu`, title: page.title || `Page ${i + 1}`})),
  ];
  const forms = components.map(c => c.form);
  const count = forms.length;
  const directoryTail = [];
  for (const form of forms) directoryTail.push(form.length >> 16, form.length >> 8, form.length & 0xff);
  for (const component of components) directoryTail.push(component.flag);
  for (const component of components) {
    directoryTail.push(...Buffer.from(`${component.id}\0${component.title ? component.title + '\0' : ''}`, 'utf8'));
  }
  const dirmBody = Buffer.concat([
    Buffer.from([0x81, count >> 8, count & 0xff]),
    Buffer.alloc(4 * count), // offsets, filled below
    Buffer.from(bzzEncode(Buffer.from(directoryTail))),
  ]);
  const navm = outline.length ? (() => {
    const parts = [Buffer.from([outline.length >> 8, outline.length & 0xff])];
    for (const item of outline) {
      const title = Buffer.from(item.title, 'utf8'), url = Buffer.from(`#${item.page}`, 'utf8');
      const head = Buffer.alloc(7);
      head[0] = item.children || 0;
      head[1] = title.length >> 16; head[2] = title.length >> 8; head[3] = title.length;
      head[4] = url.length >> 16; head[5] = url.length >> 8; head[6] = url.length;
      // children(1) titleLength(3) title urlLength(3) url
      parts.push(Buffer.concat([head.subarray(0, 4), title, head.subarray(4), url]));
    }
    return chunk('NAVM', Buffer.from(bzzEncode(Buffer.concat(parts))));
  })() : Buffer.alloc(0);
  const dirm = chunk('DIRM', dirmBody);
  // Offsets are from the start of the file: AT&T(4) + FORM head(8) + DJVM(4)
  let offset = 4 + 8 + 4 + dirm.length + navm.length;
  const offsets = forms.map(form => { const at = offset; offset += form.length; return at; });
  offsets.forEach((at, i) => dirm.writeUInt32BE(at, 8 + 3 + 4 * i));
  const body = Buffer.concat([Buffer.from('DJVM'), dirm, navm, ...forms]);
  return Buffer.concat([Buffer.from('AT&T'), chunk('FORM', body)]);
}

// --- WAV + ID3 builders --------------------------------------------------
function wavFile({seconds = 3, sampleRate = 8000, title = '', author = '', chapters = []} = {}) {
  const samples = Math.floor(seconds * sampleRate);
  const data = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i++)
    data.writeInt16LE(Math.round(6000 * Math.sin(2 * Math.PI * 440 * i / sampleRate)), i * 2);
  const riffChunk = (id, body) => {
    const head = Buffer.alloc(8);
    head.write(id, 0, 'latin1'); head.writeUInt32LE(body.length, 4);
    return Buffer.concat([head, body, body.length & 1 ? Buffer.alloc(1) : Buffer.alloc(0)]);
  };
  const fmt = Buffer.alloc(16);
  fmt.writeUInt16LE(1, 0); fmt.writeUInt16LE(1, 2); fmt.writeUInt32LE(sampleRate, 4);
  fmt.writeUInt32LE(sampleRate * 2, 8); fmt.writeUInt16LE(2, 12); fmt.writeUInt16LE(16, 14);
  const parts = [riffChunk('fmt ', fmt)];
  if (title || author) {
    const info = [Buffer.from('INFO')];
    if (title) info.push(riffChunk('INAM', Buffer.from(title + '\0', 'latin1')));
    if (author) info.push(riffChunk('IART', Buffer.from(author + '\0', 'latin1')));
    parts.push(riffChunk('LIST', Buffer.concat(info)));
  }
  if (chapters.length) parts.push(riffChunk('id3 ', id3Tag({title, author, chapters})));
  parts.push(riffChunk('data', data));
  const body = Buffer.concat([Buffer.from('WAVE'), ...parts]);
  const head = Buffer.alloc(8);
  head.write('RIFF', 0, 'latin1'); head.writeUInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
}
function id3Tag({title = '', author = '', album = '', chapters = []} = {}) {
  const frame = (id, body) => {
    const head = Buffer.alloc(10);
    head.write(id, 0, 'latin1'); head.writeUInt32BE(body.length, 4);
    return Buffer.concat([head, body]);
  };
  const text = value => Buffer.concat([Buffer.from([3]), Buffer.from(value, 'utf8')]);
  const frames = [];
  if (title) frames.push(frame('TIT2', text(title)));
  if (author) frames.push(frame('TPE1', text(author)));
  if (album) frames.push(frame('TALB', text(album)));
  chapters.forEach((chapter, i) => {
    const head = Buffer.alloc(17);
    head.writeUInt32BE(Math.round(chapter.start * 1000), 1);
    head.writeUInt32BE(0xffffffff, 5);
    head.writeUInt32BE(0xffffffff, 9);
    head.writeUInt32BE(0xffffffff, 13);
    frames.push(frame('CHAP', Buffer.concat([
      Buffer.from(`ch${i}\0`, 'latin1'), head.subarray(1), frame('TIT2', text(chapter.title))])));
  });
  const body = Buffer.concat(frames);
  const head = Buffer.alloc(10);
  head.write('ID3', 0, 'latin1'); head[3] = 3;
  head[6] = (body.length >> 21) & 0x7f; head[7] = (body.length >> 14) & 0x7f;
  head[8] = (body.length >> 7) & 0x7f; head[9] = body.length & 0x7f;
  return Buffer.concat([head, body]);
}

module.exports = {bzzEncode, djvuSingle, djvuBundled, wavFile, id3Tag, ZP, chunk, pageForm};
