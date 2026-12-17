'use strict';
// Tidies book titles and authors that came from download-site file names or library catalogue records:
// "One Nation Under Blackmail, Volume 2 (Whitney Webb)Trine Day 2022" becomes the title
// "One Nation Under Blackmail, Volume 2" by "Whitney Webb"; "DeBona, Guerric, 1955-" becomes
// "Guerric DeBona"; "Fulfilled in our hearing : history" loses the space before the colon.
// Used at import and once for books already in the library; details the reader edits are kept.
window.ThingsMetadata = (() => {
  const unknown = value => !value || /^unknown( author)?$/i.test(String(value).trim());
  const notAName = /\b(classics?|edition|press|series|vol(ume)?|book|books|library|collection|publishing|publishers?|editions?|reprint|anniversary|revised|annotated|illustrated|unabridged|abridged|translated|epub|pdf|kindle|ebook|z-lib|anna'?s|archive|isbn)\b/i;
  const looksLikeName = value => { const text = value.trim(); if (!text || text.length > 80 || /\d/.test(text) || notAName.test(text)) return false; const words = text.split(/[\s,&;]+/).filter(Boolean); return words.length >= 1 && words.length <= 9 && /[A-Za-zÀ-ɏ]/.test(text); };
  function author(value) {
    if (unknown(value)) return value;
    return String(value).split(/\s*;\s*/).map(name => {
      let text = name.replace(/\s*,?\s*\(?\b(1[0-9]|20)\d\d\s*-\s*((1[0-9]|20)\d\d)?\)?\.?\s*$/, '').replace(/\s*,\s*(author|editor|ed\.|trans\.|translator)\.?$/i, '').trim();
      const parts = text.split(/\s*,\s*/);
      if (parts.length === 2 && !/\s/.test(parts[0]) && parts[1] && !/^(jr|sr|ii|iii|iv|phd|md)\.?$/i.test(parts[1])) text = parts[1] + ' ' + parts[0];
      return text.replace(/\s+/g, ' ').trim();
    }).filter(Boolean).join('; ') || value;
  }
  function tidy({title, author: who} = {}) {
    let text = String(title || '').replace(/\s+/g, ' ').trim(), by = who;
    if (!text) return {title, author:who};
    text = text.replace(/\s*[([](?:z-lib(?:rary)?(?:\.\w+)*|libgen[^)\]]*|anna'?s archive|epub|pdf|mobi|azw3|retail|ebook)[)\]]\s*/gi, ' ').replace(/\s+--\s+anna'?s archive.*$/i, '').trim();
    // "Title (Author) Publisher Year" from download sites.
    const match = text.match(/^(.{3,}?)\s*\(([^()]{2,80})\)\s*([^()]{0,60}?)\s*$/);
    if (match && looksLikeName(match[2]) && (!match[3] || /\b(1[5-9]|20)\d\d$/.test(match[3]) || match[3].split(/\s+/).length <= 5)) {
      const named = author(match[2]);
      if (unknown(by) || named.toLowerCase() === String(by).toLowerCase() || String(by).toLowerCase().includes(named.toLowerCase().split(' ').pop())) { text = match[1]; if (unknown(by)) by = named; }
    }
    // Catalogue style: "Title : subtitle / by Author."
    text = text.replace(/\s+\/\s+(by\s+)?[^/]{2,80}$/i, match => (unknown(by) ? match : '')).replace(/\s+([:;,])/g, '$1').replace(/[.\s]+$/, m => (m.includes('.') && /\b[A-Z]\.$/.test(text) ? '.' : '')).trim();
    return {title:text || title, author:unknown(by) ? who : author(by)};
  }
  // Re-scan metadata: the changes that bring a book already in the library up to what the current
  // import pipeline would store for it (vendor/import.js details, tidied as at import), or null when
  // nothing would change. Only metadata is touched; reading progress, notes, highlights, shelves,
  // status, rating and the reading note are never part of the result.
  // The app does not record which details the reader typed. After a re-scan the raw title and author
  // read from the file are remembered (importedTitle, importedAuthor); a title or author that no longer
  // matches them, their tidied form or the file name was changed by the reader and is kept.
  // Publisher, series, year and the other embedded details only fill blanks. A cover already on the
  // book is kept (it may be a custom one), and so are tags.
  const tagSlug = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
  const same = (a, b) => String(a ?? '').trim() === String(b ?? '').trim();
  const fileName = name => String(name || '').replace(/\.[^.]+$/, '').replace(/[_-]/g, ' ');
  function rescan(book, embedded = {}, derivedTitle) {
    const changes = {}, fallbackTitle = derivedTitle || fileName(book.sourceFilename || book.filename);
    const tracked = book.importedTitle !== undefined || book.importedAuthor !== undefined;
    const before = tidy({title: book.importedTitle || fallbackTitle, author: book.importedAuthor || 'Unknown author'});
    // A title that tidies back to the file-name title ("lantern (z-library)" from lantern.epub) is a
    // stale import artefact, not a reader edit, so it is re-read even when no baseline was recorded.
    // Any other differing title with no baseline is treated as the reader's own and kept.
    const lower = value => String(value ?? '').trim().toLowerCase();
    const fromFileName = lower(tidy({title: book.title, author: book.author}).title) === lower(tidy({title: fallbackTitle, author: 'Unknown author'}).title) || lower(book.title) === lower(fallbackTitle);
    const ownTitle = !!book.title && !fromFileName && (tracked ? (!same(book.title, before.title) && !same(book.title, book.importedTitle)) : !same(book.title, embedded.title));
    const ownAuthor = (tracked && !same(book.author, before.author) && !same(book.author, book.importedAuthor) && !unknown(book.author)) || (!tracked && book.author && !unknown(book.author) && !same(book.author, 'Unknown author') && !same(book.author, embedded.author));
    if (embedded.title && !ownTitle) {
      const title = tidy({title: embedded.title, author: embedded.author || book.author}).title;
      if (title && !same(title, book.title)) changes.title = title;
    }
    // Like import, an author missing from the file can come from a download-site title, "Title (Author) Publisher Year".
    const fileAuthor = embedded.author || (unknown(book.author) && embedded.title ? tidy({title: embedded.title, author: book.author}).author : '');
    if (fileAuthor && !unknown(fileAuthor) && !ownAuthor) {
      const who = tidy({title: embedded.title || book.title, author: fileAuthor}).author;
      if (who && !same(who, book.author)) changes.author = who;
    }
    for (const name of ['series', 'seriesNumber', 'publisher', 'isbn', 'language'])
      if (embedded[name] && !String(book[name] ?? '').trim()) changes[name] = embedded[name];
    if (embedded.year && !book.year) changes.year = embedded.year;
    if (embedded.pages && !book.pages) changes.pages = embedded.pages;
    if (embedded.cover && !book.cover) changes.cover = embedded.cover;
    if (!(book.tags || []).length) { const tags = [...new Set((embedded.subjects || []).map(tagSlug).filter(Boolean))].slice(0, 12); if (tags.length) changes.tags = tags; }
    if (embedded.title && !same(book.importedTitle, embedded.title)) changes.importedTitle = embedded.title;
    if (embedded.author && !same(book.importedAuthor, embedded.author)) changes.importedAuthor = embedded.author;
    if (changes.title || changes.author) changes.detailsTidied = 1;
    return Object.keys(changes).length ? changes : null;
  }
  return {tidy, author, rescan};
})();
