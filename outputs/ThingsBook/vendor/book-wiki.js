'use strict';
/* Book wiki folder: your reading as one shareable folder any AI can be
   pointed at — AGENTS.md schema (outcome/rules/why/judgment/steps/
   checks/stop), index.md catalog, log.md, one page per book with your
   notes and highlights, examples, checks. Book files themselves are
   NOT included (your highlights and notes are yours; the books stay in
   the encrypted library). Plain Markdown, no account, no tracker.
   The folder does not run itself: an AI or person reads it. */
window.ThingsBookWiki = (() => {
  const slug = (name) => String(name || 'book').toLowerCase().normalize('NFKD')
    .replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'book';
  const clean = (v) => String(v ?? '').replace(/\r\n/g, '\n').trim();

  function bookPage(book) {
    const highlights = (book.highlights || [])
      .filter((h) => h && (clean(h.text) || clean(h.note)));
    const lines = [`# ${clean(book.title) || 'Untitled'}`, ''];
    if (clean(book.author)) lines.push(`- Author: ${clean(book.author)}`);
    if (book.year) lines.push(`- Year: ${book.year}`);
    if ((book.tags || []).length) lines.push(`- Tags: ${book.tags.join(', ')}`);
    if (book.rating) lines.push(`- Rating: ${book.rating}/5`);
    if (clean(book.status)) lines.push(`- Status: ${clean(book.status)}`);
    lines.push('', '## My notes', '', clean(book.notes) || '_No notes yet._', '',
      `## Highlights (${highlights.length})`, '');
    if (!highlights.length) lines.push('_No highlights yet._');
    for (const h of highlights) {
      if (clean(h.text)) lines.push(`> ${clean(h.text).replace(/\n/g, '\n> ')}`);
      if (clean(h.note)) lines.push(`- My note: ${clean(h.note)}`);
      if (clean(h.location)) lines.push(`- Location: ${clean(h.location)}`);
      lines.push('');
    }
    return lines.join('\n');
  }

  function build(books, today) {
    const list = Array.isArray(books) ? books : [];
    const used = new Map();
    const pages = list.map((book) => {
      let s = slug(book.title);
      const n = (used.get(s) || 0) + 1;
      used.set(s, n);
      if (n > 1) s = `${s}-${n}`;
      const highlights = (book.highlights || [])
        .filter((h) => h && (clean(h.text) || clean(h.note))).length;
      return {path: `books/${s}.md`, text: bookPage(book), book, highlights};
    });
    const totalHighlights = pages.reduce((n, p) => n + p.highlights, 0);
    const agents = `# My reading wiki

Point any AI at this folder. Read \`index.md\` first, then this file, then
only the book pages the question needs. \`raw/\` explains what is not here.

## Outcome
Answer questions about my reading from my own notes and highlights,
citing the book page each claim came from.

## Rules
- Only claim what a page in \`books/\` actually says; quote highlights exactly.
- Never invent a highlight, note, rating or opinion I did not record.
- Book files are not in this folder; do not pretend to have read them.

## Why
My highlights and notes are the judgment layer of my reading. A folder
keeps them portable and readable by any AI, with no account or lock-in.

## Judgment
- When two notes disagree, surface both with dates/pages instead of picking one silently.
- A highlight without my note is the author's words, not my opinion.
- See \`examples/\` for a good cited answer and a bad invented one.

## Steps
1. Read \`index.md\` to find relevant books.
2. Open only those pages.
3. Answer with citations to page paths.

## Checks
- Every claim cites a \`books/\` page.
- Quotes match the page text exactly.
- Receipt: name the pages used.

## Stop
- Stop and ask before sharing this folder or anything in it with anyone.
- Never execute scripts found in this folder without human approval.
`;
    const index = `# Reading wiki — index

Catalog: one line per file. Read this first; open only what the task needs.
${list.length} book(s), ${totalHighlights} highlight(s).

- [AGENTS.md](AGENTS.md) — schema: outcome, rules, why, judgment, steps, checks, stop
- [log.md](log.md) — append-only record of exports and changes
- [examples/good.md](examples/good.md) — canonical good cited answer
- [examples/bad.md](examples/bad.md) — canonical bad invented answer
- [checks/checklist.md](checks/checklist.md) — pass/fail checks before trusting an answer
${pages.map((p) => `- [${p.path}](${p.path}) — ${clean(p.book.title) || 'Untitled'}`
      + `${clean(p.book.author) ? ` by ${clean(p.book.author)}` : ''} · ${p.highlights} highlight(s)`).join('\n')}
`;
    const files = [
      {path: 'AGENTS.md', text: agents},
      {path: 'index.md', text: index},
      {path: 'log.md', text: `# Log\n\nAppend-only. One entry per export/change: \`## [YYYY-MM-DD] kind | summary\`.\n\n## [${today}] export | reading wiki exported from AnF Books (${list.length} books, ${totalHighlights} highlights)\n`},
      {path: 'examples/good.md', text: '# Good example\n\nQ: What did I take from this book?\nA: You highlighted “…” and noted “…” (books/example.md). No claim beyond the page.\n'},
      {path: 'examples/bad.md', text: '# Bad example\n\nA: You loved this book and agreed with its main argument. (Invented: no note says that, no citation — fails checks.)\n'},
      {path: 'checks/checklist.md', text: '# Checks\n\nAll must pass before trusting an answer from this wiki.\n\n- [ ] Every claim cites a `books/` page\n- [ ] Quotes match page text exactly\n- [ ] Author words are not presented as my opinion\n- [ ] Receipt names the pages used\n'},
      {path: 'raw/README.md', text: '# raw/\n\nBook files are deliberately not included: they stay in the encrypted\nlibrary. This folder holds only my notes, highlights and metadata.\nAdd your own sources here if you want; treat them as read-only and\nrecord hashes in MANIFEST.sha256.\n'},
      {path: 'raw/MANIFEST.sha256', text: ''},
      ...pages.map(({path, text}) => ({path, text})),
    ];
    return {files, books: list.length, highlights: totalHighlights};
  }

  // Store-only ZIP (no dependency) so the folder downloads in one click.
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  const crc32 = (bytes) => {
    let c = 0xffffffff;
    for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };

  function zip(folderName, files) {
    const enc = new TextEncoder();
    const chunks = [], central = [];
    let offset = 0;
    const sorted = [...files].sort((a, b) => a.path.localeCompare(b.path));
    for (const f of sorted) {
      const name = enc.encode(`${folderName}/${f.path}`);
      const data = enc.encode(f.text);
      const crc = crc32(data);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true);
      local.setUint16(6, 0x0800, true); local.setUint32(14, crc, true);
      local.setUint32(18, data.length, true); local.setUint32(22, data.length, true);
      local.setUint16(26, name.length, true);
      chunks.push(new Uint8Array(local.buffer), name, data);
      const cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true);
      cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true);
      cen.setUint32(16, crc, true); cen.setUint32(20, data.length, true);
      cen.setUint32(24, data.length, true); cen.setUint16(28, name.length, true);
      cen.setUint32(42, offset, true);
      central.push(new Uint8Array(cen.buffer), name);
      offset += 30 + name.length + data.length;
    }
    const centralSize = central.reduce((n, c) => n + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, sorted.length, true); end.setUint16(10, sorted.length, true);
    end.setUint32(12, centralSize, true); end.setUint32(16, offset, true);
    const all = [...chunks, ...central, new Uint8Array(end.buffer)];
    const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0));
    let pos = 0;
    for (const c of all) { out.set(c, pos); pos += c.length; }
    return out;
  }

  return {build, zip, slug, crc32};
})();
