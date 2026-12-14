'use strict';
/* Legal free-book catalogs: Project Gutenberg (via Gutendex), Standard
   Ebooks (public new-releases Atom feed; the full OPDS feed needs a
   Patrons Circle login, so it is not used), and Open Library (search;
   direct download only for public-domain scans). Pure parsing/URL code
   so it can be fixture-tested in Node; the UI lives in providers.js. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ThingsLegalCatalogs = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const MAX_QUERY = 160;
  const clean = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n || 300);
  const langName = code => ({ en: 'English', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', pt: 'Portuguese', sw: 'Swahili', la: 'Latin', eng: 'English', spa: 'Spanish', fre: 'French', ger: 'German' }[String(code || '').toLowerCase()] || clean(code, 20));

  // The catalog UI's own guidance is already plain; show it as written.
  const OWN_MESSAGES = ['Enter a title or author.', 'Finish the current save first.', 'Another save started; please try the download again.'];
  function plainError(error) {
    const text = String((error && error.message) || error || '');
    if (OWN_MESSAGES.includes(text)) return text;
    if (/abort|cancel/i.test(text)) return 'Request cancelled. Your library was not changed.';
    if (/429|rate|too many/i.test(text)) return 'This catalog is busy right now. Wait a minute and try again.';
    if (/offline|network|fetch|connection|timed out|timeout|unavailable|502|503/i.test(text)) return 'Could not reach this catalog. Check your connection and try again.';
    if (/32 ?MB|too large|exceeds/i.test(text)) return 'That book is too large to download here (over 32 MB). Your library was not changed.';
    if (/not.*public|borrow|lend/i.test(text)) return 'That title is not a free public-domain download. It may be borrowable from Open Library instead.';
    return 'Something went wrong with this catalog. Try again later; your library was not changed.';
  }

  // --- Project Gutenberg via Gutendex (https://gutendex.com/books) ---
  function gutendexSearchUrl(query, page) {
    const q = clean(query, MAX_QUERY);
    if (!q) throw Error('Enter a title or author.');
    const p = Number.isInteger(page) && page >= 1 && page <= 1000 ? page : 1;
    return 'https://gutendex.com/books?copyright=false&search=' + encodeURIComponent(q) + '&page=' + p;
  }
  function parseGutendex(json) {
    const results = Array.isArray(json && json.results) ? json.results : [];
    const books = [];
    for (const b of results.slice(0, 32)) {
      if (!b || b.copyright !== false || !Number.isInteger(b.id)) continue;
      const formats = b.formats || {};
      const epub = formats['application/epub+zip'];
      const idBound = u => typeof u === 'string' && new RegExp('^https://www\\.gutenberg\\.org/(?:cache/epub/' + b.id + '/|ebooks/' + b.id + '\\.|files/' + b.id + '/)').test(u);
      const text = formats['text/plain; charset=utf-8'] || formats['text/plain; charset=us-ascii'] || formats['text/plain'];
      const download = idBound(epub) ? { url: epub, format: 'EPUB' } : idBound(text) ? { url: text, format: 'TXT' } : null;
      if (!download) continue;
      const cover = formats['image/jpeg'];
      books.push({
        source: 'gutenberg', id: String(b.id), title: clean(b.title) || 'Untitled',
        author: (Array.isArray(b.authors) ? b.authors.map(a => clean(a && a.name)).filter(Boolean).join('; ') : '') || 'Unknown author',
        language: (Array.isArray(b.languages) ? b.languages.map(langName).join(', ') : ''),
        format: download.format, downloadUrl: download.url,
        coverUrl: idBound(cover) ? cover : '',
        note: 'Project Gutenberg · public domain in the USA'
      });
    }
    return { books, more: !!(json && json.next) };
  }

  // --- Standard Ebooks public new-releases Atom feed ---
  const SE_FEED = 'https://standardebooks.org/feeds/atom/new-releases';
  function standardEbooksDownloadUrl(entryId) {
    const m = String(entryId || '').match(/^https:\/\/standardebooks\.org\/ebooks\/([a-z0-9-]+)\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?$/);
    if (!m) return '';
    const file = [m[1], m[2], m[3]].filter(Boolean).join('_') + '.epub';
    return 'https://standardebooks.org/ebooks/' + [m[1], m[2], m[3]].filter(Boolean).join('/') + '/downloads/' + file + '?source=download';
  }
  // entries: [{id,title,author}] already extracted from Atom by the UI DOM parser.
  function parseStandardEbooks(entries, query) {
    const q = clean(query, MAX_QUERY).toLowerCase();
    const books = [];
    for (const e of (Array.isArray(entries) ? entries : []).slice(0, 50)) {
      const downloadUrl = standardEbooksDownloadUrl(e && e.id);
      if (!downloadUrl) continue;
      const title = clean(e.title) || 'Untitled', author = clean(e.author) || 'Unknown author';
      if (q && !(title + ' ' + author).toLowerCase().includes(q)) continue;
      books.push({ source: 'standard-ebooks', id: e.id, title, author, language: 'English', format: 'EPUB', downloadUrl, coverUrl: '', note: 'Standard Ebooks · public domain (CC0)' });
    }
    return { books, more: false };
  }

  // --- Open Library search; direct download only for public scans ---
  function openLibrarySearchUrl(query, page) {
    const q = clean(query, MAX_QUERY);
    if (!q) throw Error('Enter a title or author.');
    const p = Number.isInteger(page) && page >= 1 && page <= 1000 ? page : 1;
    return 'https://openlibrary.org/search.json?q=' + encodeURIComponent(q) +
      '&page=' + p + '&limit=20&fields=title,author_name,cover_i,ia,ebook_access,language,first_publish_year';
  }
  function parseOpenLibrary(json, page) {
    const docs = Array.isArray(json && json.docs) ? json.docs : [];
    const books = [];
    for (const d of docs.slice(0, 20)) {
      if (!d || !d.title) continue;
      const ia = Array.isArray(d.ia) ? d.ia.find(v => /^[A-Za-z0-9][A-Za-z0-9._-]{0,100}$/.test(String(v))) : '';
      const isPublic = d.ebook_access === 'public' && !!ia;
      books.push({
        source: 'open-library', id: ia || clean(d.title, 80), title: clean(d.title),
        author: (Array.isArray(d.author_name) ? d.author_name.map(v => clean(v)).filter(Boolean).join('; ') : '') || 'Unknown author',
        language: (Array.isArray(d.language) ? d.language.slice(0, 3).map(langName).join(', ') : ''),
        year: Number.isInteger(d.first_publish_year) ? String(d.first_publish_year) : '',
        format: isPublic ? 'TXT' : '',
        downloadUrl: isPublic ? 'https://archive.org/download/' + ia + '/' + ia + '_djvu.txt' : '',
        coverUrl: Number.isInteger(d.cover_i) && d.cover_i > 0 ? 'https://covers.openlibrary.org/b/id/' + d.cover_i + '-M.jpg' : '',
        note: isPublic ? 'Open Library · public-domain scan (plain text)'
          : d.ebook_access === 'borrowable' ? 'Open Library · borrowable there, not a free download here'
          : 'Open Library · no free download for this title'
      });
    }
    const p = Number.isInteger(page) && page >= 1 ? page : 1;
    return { books, more: books.length > 0 && p * 20 < Number(json && json.numFound) };
  }

  return { plainError, gutendexSearchUrl, parseGutendex, SE_FEED, standardEbooksDownloadUrl, parseStandardEbooks, openLibrarySearchUrl, parseOpenLibrary };
});
