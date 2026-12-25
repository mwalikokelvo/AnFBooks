'use strict';
/* Legal free-book catalogs: Project Gutenberg (via Gutendex), Standard
   Ebooks (public new-releases Atom feed; the full OPDS feed needs a
   Patrons Circle login, so it is not used), and Open Library (search +
   trending shelf; direct download only for public-domain scans, borrowable
   titles deep-link to Open Library and are never downloaded here), and
   OpenStax (free openly licensed textbooks, PDF). Pure parsing/URL code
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
  const OWN_MESSAGES = ['Enter a title.','Enter a title or author.', 'Finish the current save first.', 'Another save started; please try the download again.'];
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

  // --- Open Library search + trending; download only for public scans ---
  const OL_FIELDS = 'key,title,author_name,cover_i,ia,ebook_access,language,first_publish_year,subject,availability';
  function openLibrarySearchUrl(query, page) {
    const q = clean(query, MAX_QUERY);
    if (!q) throw Error('Enter a title or author.');
    const p = Number.isInteger(page) && page >= 1 && page <= 1000 ? page : 1;
    return 'https://openlibrary.org/search.json?q=' + encodeURIComponent(q) +
      '&page=' + p + '&limit=20&fields=' + OL_FIELDS;
  }
  function openLibraryTrendingUrl(period) {
    const p = period === 'weekly' ? 'weekly' : 'daily';
    return 'https://openlibrary.org/trending/' + p + '.json?limit=20';
  }
  // Work key -> canonical work page. Anything else (edition keys, junk,
  // host tricks) yields no link, so a borrow button can never point away
  // from openlibrary.org/works/OL...W.
  function openLibraryWorkUrl(key) {
    const m = String(key || '').match(/^(?:\/?works\/)?(OL[1-9]\d{0,12}W)$/);
    return m ? 'https://openlibrary.org/works/' + m[1] : '';
  }
  // Availability is Open Library's best guess, not ground truth; the label
  // says so. Waitlist count only when the API exposes a sane number.
  function availabilityNote(d) {
    const a = d && d.availability && typeof d.availability === 'object' ? d.availability : null;
    const status = a ? clean(a.status, 40) : '';
    const wait = a && /^\d{1,6}$/.test(String(a.num_waitlist)) ? Number(a.num_waitlist) : 0;
    if (status === 'borrow_available') return 'Open Library · borrow available there (best guess, check on Open Library)';
    if (status === 'borrow_unavailable') return wait > 0
      ? 'Open Library · checked out there (best guess) · ' + wait + (wait === 1 ? ' person' : ' people') + ' on the waitlist'
      : 'Open Library · checked out there (best guess)' + (a.available_to_waitlist ? ' · waitlist open' : '');
    if (status === 'open') return 'Open Library · readable there';
    if (d.ebook_access === 'borrowable') return 'Open Library · borrowable there, not a free download here';
    return 'Open Library · no free download for this title';
  }
  function parseOpenLibraryDoc(d) {
    if (!d || !d.title) return null;
    const iaList = Array.isArray(d.ia) ? d.ia : (typeof d.ia === 'string' ? [d.ia] : []);
    const ia = iaList.find(v => /^[A-Za-z0-9][A-Za-z0-9._-]{0,100}$/.test(String(v))) || '';
    const isPublic = d.ebook_access === 'public' && !!ia;
    const workUrl = openLibraryWorkUrl(d.key);
    const authors = Array.isArray(d.author_name) ? d.author_name
      : (Array.isArray(d.authors) ? d.authors.map(a => a && a.name) : []);
    const coverId = Number.isInteger(d.cover_i) ? d.cover_i : d.cover_id;
    const subjects = [];
    for (const v of (Array.isArray(d.subject) ? d.subject : Array.isArray(d.subjects) ? d.subjects : [])) {
      const name = clean(v, 60);
      if (name && !subjects.includes(name)) subjects.push(name);
      if (subjects.length >= 6) break;
    }
    return {
      source: 'open-library', id: ia || workUrl || clean(d.title, 80), title: clean(d.title),
      author: authors.map(v => clean(v)).filter(Boolean).join('; ') || 'Unknown author',
      language: (Array.isArray(d.language) ? d.language.slice(0, 3).map(langName).join(', ') : ''),
      year: Number.isInteger(d.first_publish_year) ? String(d.first_publish_year) : '',
      format: isPublic ? 'TXT' : '',
      // In-copyright text is never downloaded, proxied or cached here:
      // borrowable titles only get a deep-link to their work page.
      downloadUrl: isPublic ? 'https://archive.org/download/' + ia + '/' + ia + '_djvu.txt' : '',
      borrowUrl: !isPublic && workUrl && (d.ebook_access === 'borrowable' ||
        (d.availability && ['borrow_available', 'borrow_unavailable'].includes(d.availability.status))) ? workUrl : '',
      subjects,
      coverUrl: Number.isInteger(coverId) && coverId > 0 ? 'https://covers.openlibrary.org/b/id/' + coverId + '-M.jpg' : '',
      note: isPublic ? 'Open Library · public-domain scan (plain text)' : availabilityNote(d)
    };
  }
  function parseOpenLibrary(json, page) {
    const docs = Array.isArray(json && json.docs) ? json.docs : [];
    const books = docs.slice(0, 20).map(parseOpenLibraryDoc).filter(Boolean);
    const p = Number.isInteger(page) && page >= 1 ? page : 1;
    return { books, more: books.length > 0 && p * 20 < Number(json && json.numFound) };
  }
  function parseOpenLibraryTrending(json) {
    const works = Array.isArray(json && json.works) ? json.works
      : Array.isArray(json && json.docs) ? json.docs
      : Array.isArray(json && json.results) ? json.results : [];
    return { books: works.slice(0, 20).map(parseOpenLibraryDoc).filter(Boolean), more: false };
  }

  // --- OpenStax free textbooks (official CMS books API) ---
  // Peer-reviewed, openly licensed college textbooks, free as PDF from
  // OpenStax's own asset host. Only live titles; deprecated/retired and
  // any non-OpenStax PDF host are dropped. Per-title licences vary, so
  // the note says openly licensed, not one licence for all. Some PDFs
  // exceed the 32 MB catalog cap and fail with that plain error.
  const OPENSTAX_BOOKS = 'https://openstax.org/apps/cms/api/books/?format=json';
  function parseOpenStax(json, query) {
    const q = clean(query, MAX_QUERY).toLowerCase();
    const books = [];
    for (const b of (Array.isArray(json && json.books) ? json.books : []).slice(0, 200)) {
      if (!b || b.book_state !== 'live' || !b.title) continue;
      if (!/^https:\/\/assets\.openstax\.org\/oscms-prodcms\/media\/documents\/[A-Za-z0-9][A-Za-z0-9._-]*\.pdf$/.test(String(b.pdf_url || ''))) continue;
      const title = clean(b.title);
      const subjects = (Array.isArray(b.subjects) ? b.subjects : []).map(v => clean(v, 40)).filter(Boolean).slice(0, 3);
      if (q && !(title + ' ' + subjects.join(' ')).toLowerCase().includes(q)) continue;
      const slug = String(b.slug || '').match(/^books\/([a-z0-9-]+)$/);
      books.push({
        source: 'openstax', id: slug ? slug[1] : String(b.id || title), title,
        author: 'OpenStax', language: '', format: 'PDF', downloadUrl: b.pdf_url,
        coverUrl: '', note: 'OpenStax \u00b7 free openly licensed textbook' + (subjects.length ? ' \u00b7 ' + subjects.join(', ') : '')
      });
      if (books.length >= 80) break;
    }
    return { books, more: false };
  }

  // LibriVox API: only title metadata, first 20. No audio or download URL.
  function librivoxSearchUrl(query) {
    const q = clean(query, MAX_QUERY);
    if (!q) throw Error('Enter a title.');
    return 'https://librivox.org/api/feed/audiobooks/?title=' + encodeURIComponent(q) +
      '&format=json&limit=20&fields=%7Bid%2Ctitle%2Cauthors%2Clanguage%2Curl_librivox%7D';
  }
  function librivoxPageUrl(value) {
    if (typeof value !== 'string' || /\s/.test(value)) return '';
    return /^https:\/\/librivox\.org\/[a-z0-9][a-z0-9-]{0,180}-by-[a-z0-9][a-z0-9-]{0,100}\/?$/.test(value)
      ? value : '';
  }
  function parseLibrivox(json) {
    if (!json || !Array.isArray(json.books)) throw Error('catalog unavailable: invalid metadata');
    const books=[], seen=new Set();
    for (const b of json.books.slice(0,20)) {
      if (!b || typeof b.title !== 'string' || !clean(b.title)) continue;
      const pageUrl=librivoxPageUrl(b.url_librivox), id=String(b.id||'');
      if (!pageUrl || !/^[1-9]\d{0,12}$/.test(id) || seen.has(id)) continue;
      seen.add(id);
      books.push({source:'librivox',id,title:clean(b.title),author:(Array.isArray(b.authors)?b.authors.slice(0,10).map(a=>a && [a.first_name,a.last_name].filter(v=>typeof v==='string').map(v=>clean(v,100)).join(' ')).filter(Boolean).join('; '):'')||'Unknown author',language:typeof b.language==='string'?clean(b.language,40):'',format:'Audiobook',pageUrl,note:'LibriVox · public domain in the US; rights vary by country'});
    }
    return {books,more:false};
  }
  return { librivoxSearchUrl, librivoxPageUrl, parseLibrivox, plainError, gutendexSearchUrl, parseGutendex, SE_FEED, standardEbooksDownloadUrl, parseStandardEbooks, openLibrarySearchUrl, openLibraryTrendingUrl, openLibraryWorkUrl, parseOpenLibrary, parseOpenLibraryTrending, OPENSTAX_BOOKS, parseOpenStax };
});
