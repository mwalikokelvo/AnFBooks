'use strict';
/* More import formats, loaded on first use (never eager): DjVu text/page
 * reader, ZIP archives of supported books, single image pages, and audio
 * metadata/chapters for the existing audiobook player. Original code from
 * the public format specifications; no new dependency and no copied code.
 * Everything here treats the file as untrusted: bounded sizes, no markup
 * execution, metadata only ever reaches the DOM through textContent or
 * the EPUB writer's escaping. */
const ThingsMoreFormats = (() => {
  const clean = (value, limit = 200) => String(value || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit);
  const ascii = (bytes, at, text) => [...text].every((c, i) => bytes[at + i] === c.charCodeAt(0));
  const fail = message => { throw new Error(message); };

  /* ---- DjVu -------------------------------------------------------------
   * IFF container (AT&T FORM), bundled multi-page (DJVM + DIRM directory)
   * or single page (DJVU). Page text comes from TXTa/TXTz (BZZ below),
   * metadata from ANTa/ANTz, outline from NAVM. The scanned image layers
   * (JB2 mask, IW44 colour) are NOT decoded: the imported book is the
   * page-by-page text edition and says so on its first page. A DjVu with
   * no text layer at all is refused honestly instead of importing empty
   * pages. Indirect documents (pages in separate files) are refused:
   * only the one file the user picked is read. */
  // ZP adaptive binary arithmetic coder state table (DjVu format spec):
  // p = LPS probability numerator, m = MPS update threshold, up/dn = next
  // state after a more/less probable symbol. Bit 0 of a state is its MPS.
  const ZP = ('8000 0 84 145|8000 0 3 4|8000 0 4 3|6bbd 10a5 5 1|6bbd 10a5 6 2|5d45 1f28 7 3|5d45 1f28 8 4|51b9 2bd3 9 5|51b9 2bd3 10 6|4813 36e3 11 7|4813 36e3 12 8|3fd5 408c 13 9|3fd5 408c 14 10|38b1 48fd 15 11|38b1 48fd 16 12|3275 505d 17 13|3275 505d 18 14|2cfd 56d0 19 15|2cfd 56d0 20 16|2825 5c71 21 17|2825 5c71 22 18|23ab 615b 23 19|23ab 615b 24 20|1f87 65a5 25 21|1f87 65a5 26 22|1bbb 6962 27 23|1bbb 6962 28 24|1845 6ca2 29 25|1845 6ca2 30 26|1523 6f74 31 27|1523 6f74 32 28|1253 71e6 33 29|1253 71e6 34 30|fcf 7404 35 31|fcf 7404 36 32|d95 75d6 37 33|d95 75d6 38 34|b9d 7768 39 35|b9d 7768 40 36|9e3 78c2 41 37|9e3 78c2 42 38|861 79ea 43 39|861 79ea 44 40|711 7ae7 45 41|711 7ae7 46 42|5f1 7bbe 47 43|5f1 7bbe 48 44|4f9 7c75 49 45|4f9 7c75 50 46|425 7d0f 51 47|425 7d0f 52 48|371 7d91 53 49|371 7d91 54 50|2d9 7dfe 55 51|2d9 7dfe 56 52|259 7e5a 57 53|259 7e5a 58 54|1ed 7ea6 59 55|1ed 7ea6 60 56|193 7ee6 61 57|193 7ee6 62 58|149 7f1a 63 59|149 7f1a 64 60|10b 7f45 65 61|10b 7f45 66 62|d5 7f6b 67 63|d5 7f6b 68 64|a5 7f8d 69 65|a5 7f8d 70 66|7b 7faa 71 67|7b 7faa 72 68|57 7fc3 73 69|57 7fc3 74 70|3b 7fd7 75 71|3b 7fd7 76 72|23 7fe7 77 73|23 7fe7 78 74|13 7ff2 79 75|13 7ff2 80 76|7 7ffa 81 77|7 7ffa 82 78|1 7fff 81 79|1 7fff 82 80|' +
    '5695 0 9 85|24ee 0 86 226|8000 0 5 6|d30 0 88 176|481a 0 89 143|481 0 90 138|3579 0 91 141|17a 0 92 112|24ef 0 93 135|7b 0 94 104|1978 0 95 133|28 0 96 100|10ca 0 97 129|d 0 82 98|b5d 0 99 127|34 0 76 72|78a 0 101 125|a0 0 70 102|50f 0 103 123|117 0 66 60|358 0 105 121|1ea 0 106 110|234 0 107 119|144 0 66 108|173 0 109 117|234 0 60 54|f5 0 111 113|353 0 56 48|a1 0 69 113|5c5 0 114 134|11a 0 65 59|3cf 0 116 132|1aa 0 61 55|285 0 118 130|286 0 57 51|1ab 0 120 128|3d3 0 53 47|11a 0 122 126|5c5 0 49 41|ba 0 124 62|8ad 0 43 37|7a 0 126 66|ccc 0 39 31|1eb 0 128 60|1302 0 33 25|2e6 0 56 50|1b81 0 29 131|45e 0 52 46|24ef 0 23 17|690 0 48 40|2865 0 23 15|9de 0 42 136|3987 0 137 7|dc8 0 38 32|2c99 0 21 139|10ca 0 140 172|3b5f 0 15 9|b5d 0 142 170|5695 0 9 85|78a 0 144 168|8000 0 141 248|50f 0 146 166|24ee 0 147 247|358 0 148 164|d30 0 149 197|234 0 150 162|481 0 151 95|173 0 152 160|17a 0 153 173|f5 0 154 158|7b 0 155 165|a1 0 70 156|28 0 157 161|11a 0 66 60|d 0 81 159|1aa 0 62 56|34 0 75 71|286 0 58 52|a0 0 69 163|3d3 0 54 48|117 0 65 59|5c5 0 50 42|1ea 0 167 171|8ad 0 44 38|144 0 65 169|ccc 0 40 32|234 0 59 53|1302 0 34 26|353 0 55 47|a1 0 69 173|5c5 0 175 193|24ef 0 24 18|3cf 0 177 191|2b74 0 178 222|285 0 179 189|201d 0 180 218|1ab 0 181 187|1715 0 182 216|11a 0 183 185|fb7 0 184 214|ba 0 69 61|a67 0 186 212|1eb 0 60 53|6e7 0 188 210|2e6 0 57 49|496 0 190 208|45e 0 51 45|30d 0 192 206|690 0 47 39|206 0 194 204|9de 0 41 195|155 0 196 202|dc8 0 37 32|e1 0 198 200|2b74 0 199 243|94 0 200 64|201d 0 201 239|188 0 62 56|1715 0 203 237|252 0 58 52|fb7 0 205 235|383 0 54 48|a67 0 207 233|547 0 50 44|6e7 0 209 231|7e2 0 46 38|496 0 211 229|bc0 0 40 34|30d 0 213 227|1178 0 36 28|206 0 215 225|19da 0 30 22|155 0 217 223|24ef 0 26 16|e1 0 219 221|320e 0 20 220|94 0 71 63|432a 0 14 8|188 0 221 61|447d 0 14 224|252 0 223 57|5ece 0 8 2|383 0 53 47|8000 0 228 87|547 0 49 43|481a 0 230 246|7e2 0 45 37|3579 0 232 244|bc0 0 39 33|24ef 0 234 238|1178 0 35 27|1978 0 138 236|19da 0 29 21|2865 0 24 16|24ef 0 25 15|3987 0 240 8|320e 0 22 242|2c99 0 243 13|432a 0 13 7|3b5f 0 10 10|447d 0 13 245|5695 0 10 2|5ece 0 7 1|8000 0 244 83|8000 0 249 250|5695 0 10 2|481a 0 89 143|481a 0 230 246')
    .split('|').map(row => row.split(' ').map((v, i) => i < 2 ? parseInt(v, 16) : Number(v)));

  function zpDecoder(bytes) {
    let at = 0, a = 0;
    const nextByte = () => at < bytes.length ? bytes[at++] : 0xff;
    let code = (nextByte() << 8) | nextByte();
    let bitBuffer = 0, bitCount = 0;
    const streamBit = () => {
      if (!bitCount) { bitBuffer = nextByte(); bitCount = 8; }
      const bit = (bitBuffer >> 7) & 1; bitBuffer = (bitBuffer << 1) & 0xff; bitCount--;
      return bit;
    };
    // One branch of the coder; the interval is [a, 0x10000), split at z:
    // less probable below z, more probable at or above it. Renormalizing
    // (shifting a and code together, code taking stream bits) happens on
    // the less probable side always, and on the more probable side only
    // when z reaches 0x8000; the context state likewise only moves then
    // (spec errata: moving it on every MPS decodes wrong within symbols).
    function branch(z, onMps) {
      const d = 0x6000 + ((z + a) >> 2);
      if (z > d) z = d;
      if (z > code) { // less probable side
        const rest = 0x10000 - z;
        a += rest; code = (code + rest) & 0xffff;
        let shift = 0;
        while (a & 0x8000) { a = (a << 1) & 0xffff; shift++; }
        for (let i = 0; i < shift; i++) code = ((code << 1) | streamBit()) & 0xffff;
        return 1;
      }
      if (onMps) onMps(z);
      a = z;
      if (z >= 0x8000) { a = (z << 1) & 0xffff; code = ((code << 1) | streamBit()) & 0xffff; }
      return 0;
    }
    return {
      bit(contexts, index) {
        const state = contexts[index], [p, m, up, dn] = ZP[state];
        const before = a;
        const lps = branch(a + p, z => { if (before >= m && z >= 0x8000) contexts[index] = up; });
        if (lps) { contexts[index] = dn; return (state & 1) ^ 1; }
        return state & 1;
      },
      rawBit() { return branch(0x8000 + (a >> 1)); },
      get consumed() { return at; },
    };
  }

  // BZZ: blocks of move-to-front ranks over a Burrows-Wheeler transform,
  // coded with the ZP coder (260 contexts kept across blocks). Output is
  // capped; a hostile stream that runs past its input is refused.
  function bzzDecode(bytes, maxOutput = 64 * 1024 * 1024) {
    const zp = zpDecoder(bytes);
    const contexts = new Uint8Array(260);
    const out = [];
    let total = 0;
    for (;;) {
      let n = 0;
      for (let i = 0; i < 24; i++) n = (n << 1) | zp.rawBit();
      if (n === 0) break;
      if (n > 4194304 || n < 2) fail('This DjVu file is damaged (bad compressed block).');
      total += n - 1;
      if (total > maxOutput) fail('This DjVu file is too large when unpacked.');
      if (zp.consumed > bytes.length + 8) fail('This DjVu file is damaged (truncated).');
      let shift = 0;
      if (zp.rawBit()) shift = zp.rawBit() ? 2 : 1;
      const table = Array.from({length: 256}, (_, i) => i);
      const weights = new Array(256).fill(0);
      let increment = 4, previousRank = 3, markerAt = -1;
      const symbols = new Uint8Array(n), occurrence = new Int32Array(n);
      const counts = new Int32Array(256);
      for (let i = 0; i < n; i++) {
        const c = Math.min(2, previousRank);
        let rank;
        if (zp.bit(contexts, c)) rank = 0;
        else if (zp.bit(contexts, 3 + c)) rank = 1;
        else {
          rank = 256;
          for (let g = 1; g <= 7; g++) {
            const base = (1 << g) + 4;
            if (!zp.bit(contexts, base)) continue;
            let value = 1;
            for (let k = 0; k < g; k++) value = (value << 1) | zp.bit(contexts, base + value);
            rank = (1 << g) + (value - (1 << g));
            break;
          }
        }
        previousRank = rank;
        if (rank === 256) {
          if (markerAt >= 0) fail('This DjVu file is damaged (two end markers).');
          markerAt = i; symbols[i] = 0; occurrence[i] = -1;
          continue;
        }
        const byte = table[rank];
        symbols[i] = byte; occurrence[i] = counts[byte]++;
        // Move towards the front, weighted by recent frequency.
        increment += increment >> shift;
        if (increment > 0x10000000) {
          increment >>= 24;
          for (let r = 0; r < 4; r++) weights[r] >>= 24;
        }
        const weight = increment + (rank < 4 ? weights[rank] : 0);
        let place = rank;
        while (place > 3) { table[place] = table[place - 1]; weights[place] = weights[place - 1]; place--; }
        while (place > 0 && weight >= weights[place - 1]) {
          table[place] = table[place - 1]; weights[place] = weights[place - 1]; place--;
        }
        table[place] = byte; weights[place] = weight;
      }
      if (markerAt < 1) fail('This DjVu file is damaged (no end marker).');
      const starts = new Int32Array(256);
      let sum = 1;
      for (let v = 0; v < 256; v++) { starts[v] = sum; sum += counts[v]; }
      const block = new Uint8Array(n - 1);
      let index = 0;
      for (let at = n - 2; at >= 0; at--) {
        const byte = symbols[index];
        block[at] = byte;
        index = starts[byte] + occurrence[index];
      }
      out.push(block);
    }
    const joined = new Uint8Array(total);
    let offset = 0;
    for (const block of out) { joined.set(block, offset); offset += block.length; }
    return joined;
  }

  function iffChunks(bytes, start, end) {
    const chunks = [];
    let at = start;
    while (at + 8 <= end && chunks.length < 100000) {
      const id = String.fromCharCode(...bytes.subarray(at, at + 4));
      const size = new DataView(bytes.buffer, bytes.byteOffset + at + 4, 4).getUint32(0);
      if (size > end - at - 8) fail('This DjVu file is damaged (chunk past end of file).');
      chunks.push({id, start: at + 8, size});
      at += 8 + size + (size & 1);
    }
    return chunks;
  }
  const chunkText = (bytes, chunk) => new TextDecoder().decode(bytes.subarray(chunk.start, chunk.start + chunk.size));

  // TXTa/TXTz body: 24-bit text length, UTF-8 text, then zone records
  // (layout only; the text itself is what reading/search/narration use).
  // maxText is what is left of the whole book's decoded-text budget, so a
  // page that would cross it is refused before its text is built.
  function djvuPageText(bytes, chunk, maxText) {
    const raw = chunk.id === 'TXTz'
      ? bzzDecode(bytes.subarray(chunk.start, chunk.start + chunk.size),
          Math.min(16 * 1024 * 1024, maxText + 3))
      : bytes.subarray(chunk.start, chunk.start + chunk.size);
    if (raw.length < 3) return '';
    const length = (raw[0] << 16) | (raw[1] << 8) | raw[2];
    if (length > raw.length - 3) fail('This DjVu file is damaged (text past end of page).');
    if (length > maxText) fail('This DjVu book is too large when unpacked (its text layer is over 64 MB).');
    return new TextDecoder().decode(raw.subarray(3, 3 + length));
  }
  // ANTa/ANTz metadata: (metadata (key "value") ...) s-expressions.
  // budget is what is left of the whole book's annotation allowance;
  // returns how much of it this chunk spent. An ANTa larger than the
  // remainder is never decoded (it spends the remainder), an ANTz BZZ
  // decode is capped at the remainder, and a failed decode counts the
  // remainder as spent -- otherwise a crafted book could repeat
  // near-cap decode work on every page and the cap would never bite.
  function djvuMetadata(bytes, chunk, into, budget) {
    if (budget <= 0) return 0;
    if (chunk.id !== 'ANTz' && chunk.size > budget) return budget;
    try {
      const raw = chunk.id === 'ANTz'
        ? bzzDecode(bytes.subarray(chunk.start, chunk.start + chunk.size),
            Math.min(4 * 1024 * 1024, budget))
        : bytes.subarray(chunk.start, chunk.start + chunk.size);
      const text = new TextDecoder().decode(raw);
      for (const match of text.matchAll(/\(\s*([A-Za-z][\w-]*)\s+"((?:[^"\\]|\\.)*)"\s*\)/g)) {
        const key = match[1].toLowerCase();
        if (!into[key]) into[key] = clean(match[2].replace(/\\(.)/g, '$1'));
      }
      return raw.length;
    } catch { return budget; /* annotations are decoration; a bad one never blocks the book */ }
  }
  function djvuOutline(bytes, chunk, pageCount) {
    try {
      const raw = bzzDecode(bytes.subarray(chunk.start, chunk.start + chunk.size), 8 * 1024 * 1024);
      if (raw.length < 2) return [];
      const count = (raw[0] << 8) | raw[1];
      if (count > 10000) return [];
      let at = 2;
      const read24 = () => { const v = (raw[at] << 16) | (raw[at + 1] << 8) | raw[at + 2]; at += 3; return v; };
      const flat = [];
      for (let i = 0; i < count; i++) {
        if (at + 4 > raw.length) return [];
        const children = raw[at++];
        const titleLength = read24();
        if (at + titleLength + 3 > raw.length) return [];
        const title = clean(new TextDecoder().decode(raw.subarray(at, at + titleLength)), 160); at += titleLength;
        const urlLength = read24();
        if (at + urlLength > raw.length) return [];
        const url = new TextDecoder().decode(raw.subarray(at, at + urlLength)); at += urlLength;
        const page = /^#(\d+)$/.exec(url.trim());
        flat.push({children, title, page: page ? Number(page[1]) : null});
      }
      // Depth-first list with child counts -> nested toc, pages clamped.
      let index = 0;
      const build = (siblings) => {
        const list = [];
        for (let i = 0; i < siblings && index < flat.length; i++) {
          const item = flat[index++];
          const page = item.page && item.page >= 1 && item.page <= pageCount ? item.page : null;
          list.push({href: page ? `page${page}.xhtml` : 'page1.xhtml', label: item.title || 'Untitled',
            children: build(item.children)});
        }
        return list;
      };
      return build(count);
    } catch { return []; }
  }

  function djvuPages(bytes) {
    if (bytes.length < 16 || !ascii(bytes, 0, 'AT&T') || !ascii(bytes, 4, 'FORM'))
      fail('This file does not appear to be a DjVu book.');
    const formSize = new DataView(bytes.buffer, bytes.byteOffset + 8, 4).getUint32(0);
    const formEnd = Math.min(bytes.length, 12 + formSize);
    const kind = String.fromCharCode(...bytes.subarray(12, 16));
    const top = iffChunks(bytes, 16, formEnd);
    const metadata = {};
    // Annotations are decoration: decode at most 8 MB of them in total,
    // and stop once title and author are known, however many pages carry
    // ANTa/ANTz chunks.
    let annotationBytes = 0;
    const noteMetadata = chunk => {
      const remaining = 8 * 1024 * 1024 - annotationBytes;
      if (remaining <= 0) return;
      if (metadata.title && (metadata.author || metadata.creator)) return;
      annotationBytes += djvuMetadata(bytes, chunk, metadata, remaining);
    };
    let outline = null;
    const pageForms = [];
    if (kind === 'DJVU') pageForms.push({start: 16, end: formEnd});
    else if (kind === 'DJVM') {
      const dirm = top.find(c => c.id === 'DIRM');
      if (!dirm) fail('This DjVu book has no page directory.');
      const head = bytes.subarray(dirm.start, dirm.start + dirm.size);
      if (head.length < 3) fail('This DjVu book is damaged.');
      const bundled = (head[0] & 0x80) !== 0;
      const count = (head[1] << 8) | head[2];
      if (!bundled) fail('This DjVu book keeps its pages in separate files, which cannot be imported as one book. Use a bundled (single-file) DjVu.');
      if (count < 1 || count > 20000 || head.length < 3 + 4 * count) fail('This DjVu book is damaged (bad page directory).');
      const view = new DataView(bytes.buffer, bytes.byteOffset);
      const offsets = [];
      for (let i = 0; i < count; i++) offsets.push(view.getUint32(dirm.start + 3 + 4 * i));
      // One component listed many times would multiply its decoded text
      // per listing (a small crafted file expanding to gigabytes of
      // pages); a real directory lists each component once.
      if (new Set(offsets).size !== offsets.length)
        fail('This DjVu book is damaged (its page directory lists the same component more than once).');
      // The rest of DIRM (sizes, names, titles) is BZZ; titles name pages.
      let titles = [];
      try {
        const rest = bzzDecode(head.subarray(3 + 4 * count), 16 * 1024 * 1024);
        let at = 3 * count;
        const flags = [];
        for (let i = 0; i < count; i++) flags.push(rest[at++]);
        const readString = () => { const end = rest.indexOf(0, at); if (end < 0) throw new Error('bad'); const s = new TextDecoder().decode(rest.subarray(at, end)); at = end + 1; return s; };
        for (let i = 0; i < count; i++) {
          readString(); // component id
          if (flags[i] & 0x80) readString();
          titles.push(flags[i] & 0x40 ? clean(readString(), 120) : '');
        }
      } catch { titles = []; }
      for (const [i, offset] of offsets.entries()) {
        if (offset + 12 > bytes.length || !ascii(bytes, offset, 'FORM')) continue;
        const size = view.getUint32(offset + 4);
        const type = String.fromCharCode(...bytes.subarray(offset + 8, offset + 12));
        const end = Math.min(bytes.length, offset + 8 + size);
        if (type === 'DJVU') pageForms.push({start: offset + 12, end, title: titles[i] || ''});
        else if (type === 'DJVI') {
          for (const chunk of iffChunks(bytes, offset + 12, end))
            if (chunk.id === 'ANTa' || chunk.id === 'ANTz') noteMetadata(chunk);
        }
      }
      outline = top.find(c => c.id === 'NAVM') || null;
    } else fail(`This DjVu file (${clean(kind, 8)}) is not a book this app can open.`);
    if (!pageForms.length) fail('This DjVu book contains no pages.');
    // Aggregate caps, checked before any page text is decoded or XHTML
    // built: page count at the EPUB writer's item limit, and 64 MB of
    // decoded text across the whole book (per-page caps alone let a
    // directory of many large pages expand without bound).
    if (pageForms.length > 5997) fail('This DjVu book has too many pages to import safely (over 5,997).');
    let textBytes = 0;
    const pages = pageForms.map(form => {
      let text = '', width = 0, height = 0;
      for (const chunk of iffChunks(bytes, form.start, form.end)) {
        if (chunk.id === 'INFO' && chunk.size >= 4) {
          const view = new DataView(bytes.buffer, bytes.byteOffset + chunk.start, chunk.size);
          width = view.getUint16(0); height = view.getUint16(2);
        } else if (chunk.id === 'TXTa' || chunk.id === 'TXTz') {
          text = djvuPageText(bytes, chunk, 64 * 1024 * 1024 - textBytes);
          textBytes += text.length;
        } else if (chunk.id === 'ANTa' || chunk.id === 'ANTz') noteMetadata(chunk);
      }
      return {text, width, height, title: form.title || ''};
    });
    return {pages, metadata, outline: outline ? djvuOutline(bytes, outline, pages.length) : []};
  }

  function djvuToEPUB(data, {name = ''} = {}) {
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    const {pages, metadata, outline} = djvuPages(bytes);
    const withText = pages.filter(p => p.text.trim()).length;
    if (!withText)
      fail('This DjVu book has no text layer, and this app does not decode DjVu page images yet, so there would be nothing to read. A DjVu with hidden text, or a PDF of the same book, will import.');
    const title = metadata.title || clean(String(name).replace(/\.djvu?$/i, '').replace(/[_-]+/g, ' ')) || 'Untitled DjVu book';
    const author = metadata.author || metadata.creator || '';
    const escape = ThingsEpubWriter.escape;
    const parts = pages.map((page, i) => {
      const label = page.title && page.title !== String(i + 1) ? `Page ${i + 1} (${page.title})` : `Page ${i + 1}`;
      const paragraphs = page.text.split(/\n{2,}/).map(p => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
      const body = paragraphs.length
        ? paragraphs.map(p => `<p>${escape(p)}</p>`).join('')
        : '<p><em>This page has no text layer in the DjVu file.</em></p>';
      const note = i === 0
        ? `<p><em>Imported from DjVu as its page-by-page text layer (${withText} of ${pages.length} pages have text). The scanned page images are not decoded by this app yet; reading, search and narration use this text.</em></p>`
        : '';
      return {path: `page${i + 1}.xhtml`, title: label,
        xhtml: ThingsEpubWriter.xhtml(label, `<h1>${escape(label)}</h1>${note}${body}`)};
    });
    const epub = ThingsEpubWriter.build({title, authors: author ? [author] : [],
      language: metadata.language || '', publisher: metadata.publisher || '',
      description: metadata.description || metadata.subject || '', date: metadata.year || metadata.date || '',
      parts, toc: outline.length ? outline : undefined});
    return {epub, kind: 'DJVU', title, parts: parts.length};
  }

  /* ---- ZIP archives of supported books ----------------------------------
   * Extracted in memory only, through the shared unpack guard (entry,
   * per-entry and total caps judged before decompression). Names are
   * reduced to their base name; nothing is written to a filesystem path.
   * Unsupported entries are named in the receipt, never silently eaten. */
  const BOOK_EXTENSIONS = new Set(['pdf', 'epub', 'txt', 'mobi', 'azw', 'azw3', 'prc', 'docx', 'odt', 'rtf',
    'fb2', 'fbz', 'cbz', 'md', 'markdown', 'html', 'htm', 'xhtml', 'djvu', 'djv', 'zip',
    'm4b', 'mp3', 'm4a', 'ogg', 'opus', 'wav', 'flac', 'jpg', 'jpeg', 'png', 'webp']);
  const extensionOf = name => String(name).split('.').pop().toLowerCase();
  function zipBooks(data, {name = ''} = {}) {
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    let unpacked;
    try {
      unpacked = ThingsEpubWriter.unpack(ThingsArchiveLib, bytes,
        {label: 'This archive', maxEntries: 1000, maxEntry: 100 * 1024 * 1024, maxTotal: 300 * 1024 * 1024});
    } catch (error) {
      fail(error?.message ? error.message : 'This ZIP archive could not be read; it may be damaged.');
    }
    const {files, entries} = unpacked;
    const items = [], skipped = [];
    for (const entry of entries) {
      const base = entry.name.split(/[\\/]/).pop();
      // Only true junk is silent (macOS resource forks, .DS_Store);
      // anything else not imported is named in the receipt.
      if (entry.name.endsWith('/') || !base || /(^|[\\/])__MACOSX[\\/]/.test(entry.name) ||
          /^\.DS_Store$/i.test(base) || /^Thumbs\.db$/i.test(base)) continue;
      // ".." is unsafe as a path segment only: "my..book.txt" is a name.
      const segments = entry.name.split(/[\\/]/);
      if (segments.includes('..') || entry.name.startsWith('/') || entry.name.startsWith('\\') ||
          /^[a-zA-Z]:/.test(entry.name)) {
        skipped.push({name: base, reason: 'unsafe path in archive'}); continue;
      }
      if (segments.some(segment => segment.length > 1 && segment.startsWith('.'))) {
        skipped.push({name: base, reason: 'hidden entry in the archive'}); continue;
      }
      if (!BOOK_EXTENSIONS.has(extensionOf(base)) && !/\.fb2\.zip$/i.test(base)) {
        skipped.push({name: base, reason: 'not a supported book format'}); continue;
      }
      if (!files[entry.name]?.length) { skipped.push({name: base, reason: 'empty file'}); continue; }
      items.push({name: base, data: files[entry.name]});
    }
    if (!items.length)
      fail(`This ZIP archive contains no supported books${skipped.length ? ` (${skipped.slice(0, 3).map(s => s.name).join(', ')}${skipped.length > 3 ? ', …' : ''})` : ''}.`);
    return {items, skipped};
  }
  // Names only, nothing decompressed: is this zip a books archive?
  // Hidden books count, so the archive route names them in its receipt
  // instead of the file being refused without explanation.
  function zipHasBooks(names) {
    return names.some(name => !name.endsWith('/') && !/(^|[\\/])__MACOSX[\\/]/.test(name) &&
      (BOOK_EXTENSIONS.has(extensionOf(name)) || /\.fb2\.zip$/i.test(name)));
  }

  /* ---- Single image page -------------------------------------------------
   * A JPG/PNG/WebP becomes a one-page book. Text recognition runs at
   * import when the bundled OCR engine is available; recognized text is
   * embedded under the image (labelled, searchable, narratable). When
   * recognition finds nothing or cannot run, the page is honestly an
   * image page with no text. SVG and other script-bearing images are
   * refused by magic bytes, whatever the name claims. */
  const IMAGE_TYPES = {jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp'};
  function imageKind(bytes) {
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
    if (bytes[0] === 0x89 && ascii(bytes, 1, 'PNG')) return 'png';
    if (ascii(bytes, 0, 'RIFF') && ascii(bytes, 8, 'WEBP')) return 'webp';
    return null;
  }
  // Dimensions from the header alone, before any decoder runs: a small
  // solid-colour file can declare hundreds of megapixels, and decoding
  // first would force that allocation before a size check could refuse
  // it. PNG IHDR, JPEG SOF and WebP VP8/VP8L/VP8X are all fixed-offset
  // or segment-walked. Returns null when the header does not parse.
  function imageDimensions(bytes, kind) {
    const be16 = at => (bytes[at] << 8) | bytes[at + 1];
    const be32 = at => ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;
    const le24 = at => bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16);
    if (kind === 'png') {
      if (bytes.length < 24 || !ascii(bytes, 12, 'IHDR')) return null;
      return {width: be32(16), height: be32(20)};
    }
    if (kind === 'webp') {
      if (bytes.length < 21) return null;
      const chunk = String.fromCharCode(...bytes.subarray(12, 16));
      if (chunk === 'VP8X') {
        if (bytes.length < 30) return null;
        return {width: le24(24) + 1, height: le24(27) + 1};
      }
      if (chunk === 'VP8L') {
        if (bytes.length < 25 || bytes[20] !== 0x2f) return null;
        const bits = (bytes[21] | (bytes[22] << 8) | (bytes[23] << 16) | (bytes[24] << 24)) >>> 0;
        return {width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1};
      }
      if (chunk === 'VP8 ') {
        if (bytes.length < 30 || bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null;
        return {width: (bytes[26] | (bytes[27] << 8)) & 0x3fff,
          height: (bytes[28] | (bytes[29] << 8)) & 0x3fff};
      }
      return null;
    }
    if (kind === 'jpg') {
      let at = 2;
      for (let segments = 0; segments < 10000 && at + 4 <= bytes.length; segments++) {
        if (bytes[at] !== 0xff) return null;
        let marker = bytes[at + 1];
        while (marker === 0xff && at + 2 < bytes.length) { at++; marker = bytes[at + 1]; }
        if (marker === 0xda || marker === 0xd9) return null; // scan/EOI before any frame header
        if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) { at += 2; continue; }
        const length = be16(at + 2);
        if (length < 2 || at + 2 + length > bytes.length) return null;
        // Start-of-frame markers (all but DHT C4, JPG C8, DAC CC).
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          if (length < 7) return null;
          return {width: be16(at + 7), height: be16(at + 5)};
        }
        at += 2 + length;
      }
      return null;
    }
    return null;
  }
  async function imageToEPUB(data, {name = '', recognize = null} = {}) {
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    const kind = imageKind(bytes);
    if (!kind) fail('This image is not a JPEG, PNG or WebP picture by its contents, whatever its name says.');
    if (bytes.length > 40 * 1024 * 1024) fail('This image is over 40 MB; choose a smaller scan.');
    // Size guard from the header, before decoding and whether or not
    // OCR is available: decoding first is the allocation being refused.
    const dimensions = imageDimensions(bytes, kind);
    if (!dimensions || !dimensions.width || !dimensions.height)
      fail('This image is damaged (its size could not be read from its header).');
    if (dimensions.width * dimensions.height > 50000000)
      fail(`This image is too large to read safely (${dimensions.width} × ${dimensions.height}); choose a smaller scan.`);
    const title = clean(String(name).replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')) || 'Image page';
    let text = '', ocrNote = 'No text was recognized in this image; it is kept as an image page.';
    if (recognize) {
      try {
        const bitmap = await createImageBitmap(new Blob([bytes], {type: IMAGE_TYPES[kind]}));
        try {
          if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 50000000)
            fail('This image is too large to read safely.');
          const canvas = document.createElement('canvas');
          const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
          canvas.width = Math.max(1, Math.round(bitmap.width * scale));
          canvas.height = Math.max(1, Math.round(bitmap.height * scale));
          canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          const result = await recognize(canvas);
          text = clean(result?.text || '', 40000);
          if (text) ocrNote = `Text recognized on this device (${result.languageName || 'offline OCR'}); check it against the image for recognition errors.`;
        } finally { bitmap.close(); }
      } catch (error) {
        if (/too large/.test(error.message)) throw error;
        ocrNote = 'Text recognition could not run for this image; it is kept as an image page.';
      }
    }
    const escape = ThingsEpubWriter.escape;
    const paragraphs = text ? text.split(/\n{2,}/).map(p => p.trim()).filter(Boolean)
      .map(p => `<p>${escape(p)}</p>`).join('') : '';
    const epub = ThingsEpubWriter.build({title, authors: [], parts: [{
      path: 'page1.xhtml', title,
      xhtml: ThingsEpubWriter.xhtml(title,
        `<h1>${escape(title)}</h1><p><img src="pages/page.${kind}" alt="${escape(title)}"/></p><p><em>${escape(ocrNote)}</em></p>${paragraphs}`,
        ['styles/image.css'])}],
      resources: [{path: 'styles/image.css', type: 'text/css', data: 'img { max-width: 100%; height: auto; }\n'},
        {path: `pages/page.${kind}`, type: IMAGE_TYPES[kind], data: bytes, properties: 'cover-image'}]});
    return {epub, kind: 'IMAGE', title, parts: 1, recognized: !!text};
  }

  /* ---- Audio metadata and chapters ---------------------------------------
   * Parsers for the tags audiobooks actually carry: ID3v2 (MP3, WAV id3
   * chunk), iTunes atoms (M4B/M4A), Vorbis comments (OGG, OPUS, FLAC) and
   * WAV LIST INFO. Chapters: ID3 CHAP, MP4 chpl (in the player core),
   * Vorbis CHAPTERnnn. All bounded, all text cleaned before display. */
  const AUDIO_KINDS = {m4b: 'audio/mp4', m4a: 'audio/mp4', mp3: 'audio/mpeg', ogg: 'audio/ogg',
    opus: 'audio/ogg; codecs=opus', wav: 'audio/wav', flac: 'audio/flac'};
  function audioKind(bytes) {
    if (bytes.length >= 12 && ascii(bytes, 4, 'ftyp')) {
      const brand = String.fromCharCode(...bytes.subarray(8, 12));
      if (['M4A ', 'M4B ', 'isom', 'iso2', 'mp41', 'mp42', 'dash'].includes(brand)) return 'm4b';
      if (brand === 'M4P ') return 'drm';
      return null;
    }
    if (ascii(bytes, 0, 'ID3') || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0 && (bytes[1] & 0x06) !== 0)) return 'mp3';
    if (ascii(bytes, 0, 'OggS')) return 'ogg';
    if (ascii(bytes, 0, 'RIFF') && ascii(bytes, 8, 'WAVE')) return 'wav';
    if (ascii(bytes, 0, 'fLaC')) return 'flac';
    return null;
  }
  const u32be = (b, at) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;
  const u32le = (b, at) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;
  function decodeTag(bytes, encoding) {
    try {
      if (encoding === 0) return clean(new TextDecoder('windows-1252').decode(bytes));
      if (encoding === 1) return clean(new TextDecoder('utf-16').decode(bytes));
      if (encoding === 2) return clean(new TextDecoder('utf-16be').decode(bytes));
      return clean(new TextDecoder().decode(bytes));
    } catch { return ''; }
  }
  function id3Meta(bytes, at = 0) {
    const meta = {chapters: []};
    if (!ascii(bytes, at, 'ID3') || bytes.length < at + 10) return meta;
    const major = bytes[at + 3];
    const size = ((bytes[at + 6] & 0x7f) << 21) | ((bytes[at + 7] & 0x7f) << 14) |
      ((bytes[at + 8] & 0x7f) << 7) | (bytes[at + 9] & 0x7f);
    const end = Math.min(bytes.length, at + 10 + size);
    let pos = at + 10;
    if (bytes[at + 5] & 0x40) pos += major === 4 ? u32be(bytes, pos) : 6 + u32be(bytes, pos); // extended header
    const textFrames = {TIT2: 'title', TPE1: 'author', TPE2: 'author', TALB: 'album', TCOM: 'author'};
    while (pos + 10 <= end) {
      const id = String.fromCharCode(...bytes.subarray(pos, pos + 4));
      if (!/^[A-Z0-9]{4}$/.test(id)) break;
      const frameSize = major === 4
        ? ((bytes[pos + 4] & 0x7f) << 21) | ((bytes[pos + 5] & 0x7f) << 14) | ((bytes[pos + 6] & 0x7f) << 7) | (bytes[pos + 7] & 0x7f)
        : u32be(bytes, pos + 4);
      const body = pos + 10;
      if (frameSize < 0 || body + frameSize > end + 10 || frameSize > 16 * 1024 * 1024) break;
      const frame = bytes.subarray(body, Math.min(end, body + frameSize));
      if (textFrames[id] && frame.length > 1 && !meta[textFrames[id]])
        meta[textFrames[id]] = decodeTag(frame.subarray(1), frame[0]);
      else if (id === 'CHAP' && frame.length > 17) {
        const zero = frame.indexOf(0);
        if (zero >= 0 && zero + 17 <= frame.length) {
          const startMs = u32be(frame, zero + 1);
          let title = '';
          let sub = zero + 17;
          while (sub + 10 <= frame.length) {
            const subId = String.fromCharCode(...frame.subarray(sub, sub + 4));
            const subSize = major === 4
              ? ((frame[sub + 4] & 0x7f) << 21) | ((frame[sub + 5] & 0x7f) << 14) | ((frame[sub + 6] & 0x7f) << 7) | (frame[sub + 7] & 0x7f)
              : u32be(frame, sub + 4);
            if (subId === 'TIT2' && subSize > 1 && sub + 10 + subSize <= frame.length)
              title = decodeTag(frame.subarray(sub + 11, sub + 10 + subSize), frame[sub + 10]);
            if (subSize < 0) break;
            sub += 10 + subSize;
          }
          meta.chapters.push({start: startMs / 1000, title: title || `Chapter ${meta.chapters.length + 1}`});
        }
      }
      pos = body + frameSize;
    }
    return meta;
  }
  function vorbisMeta(bytes, at) {
    const meta = {chapters: []};
    if (at < 0 || at + 8 > bytes.length) return meta;
    let pos = at;
    const vendorLength = u32le(bytes, pos); pos += 4;
    if (vendorLength > 1024 * 1024 || pos + vendorLength + 4 > bytes.length) return meta;
    pos += vendorLength;
    const count = u32le(bytes, pos); pos += 4;
    if (count > 10000) return meta;
    const chapterNames = {};
    for (let i = 0; i < count; i++) {
      if (pos + 4 > bytes.length) break;
      const length = u32le(bytes, pos); pos += 4;
      if (length > 1024 * 1024 || pos + length > bytes.length) break;
      const entry = new TextDecoder().decode(bytes.subarray(pos, pos + length)); pos += length;
      const eq = entry.indexOf('=');
      if (eq < 1) continue;
      const key = entry.slice(0, eq).toUpperCase(), value = clean(entry.slice(eq + 1));
      if (key === 'TITLE' && !meta.title) meta.title = value;
      else if ((key === 'ARTIST' || key === 'ALBUMARTIST' || key === 'AUTHOR' || key === 'PERFORMER') && !meta.author) meta.author = value;
      else if (key === 'ALBUM' && !meta.album) meta.album = value;
      else if (/^CHAPTER\d+$/.test(key)) {
        const parts = value.split(':').map(Number);
        if (parts.length >= 2 && parts.every(Number.isFinite))
          meta.chapters.push({start: parts.reduce((sum, part) => sum * 60 + part, 0), title: '', key});
      } else if (/^CHAPTER\d+NAME$/.test(key)) chapterNames[key.replace('NAME', '')] = value;
    }
    for (const chapter of meta.chapters) chapter.title = chapterNames[chapter.key] || `Chapter ${meta.chapters.indexOf(chapter) + 1}`;
    for (const chapter of meta.chapters) delete chapter.key;
    return meta;
  }
  function oggMeta(bytes) {
    // First pages hold the id + comment headers (Vorbis or Opus).
    const head = bytes.subarray(0, Math.min(bytes.length, 4 * 1024 * 1024));
    let at = head.indexOf(0x76); // quick scan anchors below verify exactly
    const find = text => {
      outer: for (let i = 0; i + text.length <= head.length; i++) {
        for (let j = 0; j < text.length; j++) if (head[i + j] !== text.charCodeAt(j)) continue outer;
        return i;
      }
      return -1;
    };
    at = find('OpusTags');
    if (at >= 0) return {kind: 'opus', ...vorbisMeta(head, at + 8)};
    at = find('\x03vorbis');
    if (at >= 0) return {kind: 'ogg', ...vorbisMeta(head, at + 7)};
    at = find('fLaC');
    if (at >= 0) return {kind: 'ogg', ...flacMeta(head.subarray(at))};
    return {kind: 'ogg', chapters: []};
  }
  function flacMeta(bytes) {
    const meta = {chapters: []};
    let pos = 4;
    while (pos + 4 <= bytes.length) {
      const last = (bytes[pos] & 0x80) !== 0, type = bytes[pos] & 0x7f;
      const length = (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3];
      if (length > 16 * 1024 * 1024 || pos + 4 + length > bytes.length) break;
      if (type === 4) Object.assign(meta, vorbisMeta(bytes.subarray(pos + 4, pos + 4 + length), 0));
      pos += 4 + length;
      if (last) break;
    }
    return meta;
  }
  function wavMeta(bytes) {
    const meta = {chapters: []};
    let pos = 12;
    const infoKeys = {INAM: 'title', IART: 'author', IPRD: 'album'};
    while (pos + 8 <= bytes.length) {
      const id = String.fromCharCode(...bytes.subarray(pos, pos + 4));
      const size = u32le(bytes, pos + 4);
      if (size > bytes.length) break;
      const body = bytes.subarray(pos + 8, Math.min(bytes.length, pos + 8 + size));
      if (id === 'LIST' && ascii(body, 0, 'INFO')) {
        let at = 4;
        while (at + 8 <= body.length) {
          const key = String.fromCharCode(...body.subarray(at, at + 4));
          const length = u32le(body, at + 4);
          if (infoKeys[key] && !meta[infoKeys[key]])
            meta[infoKeys[key]] = clean(new TextDecoder('windows-1252').decode(body.subarray(at + 8, at + 8 + length)).replace(/\0.*$/, ''));
          at += 8 + length + (length & 1);
        }
      } else if ((id === 'id3 ' || id === 'ID3 ') && ascii(body, 0, 'ID3')) {
        const tagged = id3Meta(body);
        for (const key of ['title', 'author', 'album']) if (!meta[key] && tagged[key]) meta[key] = tagged[key];
        if (tagged.chapters.length) meta.chapters = tagged.chapters;
      }
      pos += 8 + size + (size & 1);
    }
    return meta;
  }
  function mp4Meta(bytes) {
    const meta = {chapters: []};
    const boxes = (start, end) => {
      const found = [];
      let at = start;
      while (at + 8 <= end && found.length < 10000) {
        let size = u32be(bytes, at), body = at + 8;
        const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
        if (size === 1) { if (at + 16 > end) break; size = Number(new DataView(bytes.buffer, bytes.byteOffset + at + 8, 8).getBigUint64(0)); body = at + 16; }
        else if (size === 0) size = end - at;
        if (!Number.isSafeInteger(size) || size < body - at || at + size > end) break;
        found.push({type, start: at, size, body});
        at += size;
      }
      return found;
    };
    const moov = boxes(0, bytes.length).find(b => b.type === 'moov');
    if (!moov) return meta;
    const walk = (start, end, depth) => {
      if (depth > 6) return;
      for (const box of boxes(start, end)) {
        if (['udta', 'meta', 'ilst'].includes(box.type))
          walk(box.body + (box.type === 'meta' ? 4 : 0), box.start + box.size, depth + 1);
        else if (['©nam', '©ART', 'aART', '©alb', '©wrt'].includes(box.type)) {
          const data = boxes(box.body, box.start + box.size).find(b => b.type === 'data');
          if (data && data.size > 16) {
            const value = clean(new TextDecoder().decode(bytes.subarray(data.body + 8, data.start + data.size)));
            const key = box.type === '©nam' ? 'title' : box.type === '©alb' ? 'album' : 'author';
            if (value && !meta[key]) meta[key] = value;
          }
        }
      }
    };
    walk(moov.body, moov.start + moov.size, 0);
    return meta;
  }
  // head: first bytes of the file (tags live there, except MP4 moov which
  // may sit at the end; the caller passes the moov slice when it finds it).
  function audioMeta(kind, head, moovSlice = null) {
    try {
      if (kind === 'mp3') return id3Meta(head);
      if (kind === 'flac') return flacMeta(head);
      if (kind === 'wav') return wavMeta(head);
      if (kind === 'ogg' || kind === 'opus') return oggMeta(head);
      if (kind === 'm4b' || kind === 'm4a') return mp4Meta(moovSlice || head);
    } catch { /* tags are decoration; playback never depends on them */ }
    return {chapters: []};
  }

  return Object.freeze({djvuToEPUB, bzzDecode, zipBooks, zipHasBooks, imageToEPUB, imageKind,
    imageDimensions, audioKind, audioMeta, AUDIO_KINDS, BOOK_EXTENSIONS});
})();
if (typeof window !== 'undefined') window.ThingsMoreFormats = ThingsMoreFormats;
if (typeof module !== 'undefined') module.exports = ThingsMoreFormats;
