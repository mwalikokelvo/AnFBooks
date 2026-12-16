/* Reading sources + save-later queue.
   Catalogue entries describe Aeon, Substack, Project Gutenberg and
   Instapaper; no content from them is bundled. Feeds are only ones the
   user adds, fetched directly over https with no credentials, or imported
   from a feed/OPML/CSV file the user owns. Paid posts stay preview-only:
   nothing here scrapes pages or bypasses a paywall. The queue (feeds +
   saved articles) is sealed with the library key before it is stored. */
(function (root) {
  'use strict';
  var SOURCES = [
    { id: 'aeon', name: 'Aeon', kind: 'essays',
      what: 'One deep essay at a time: philosophy, science, psychology, society and culture, with a standfirst and reading time before you open it.',
      cost: 'Free to read, donation-supported.',
      feed: 'Add https://aeon.co/feed.rss yourself; feeds are for personal, noncommercial use.',
      terms: 'Link out or use the excerpt the feed gives, with attribution. No scraping or republishing.' },
    { id: 'substack', name: 'Substack', kind: 'newsletters',
      what: 'Follow a writer, not a platform: each publication is its own shelf of posts.',
      cost: 'Free posts in full; paid posts are preview-only here.',
      feed: 'Paste a publication address and its public /feed is derived, or paste the feed address itself.',
      terms: 'Only what the public feed gives is shown. A paid post stays a preview with a read-at-source link; never bypassed.' },
    { id: 'gutenberg', name: 'Project Gutenberg', kind: 'books',
      what: 'Free eBooks with search, categories, reading lists and new releases; already in Discover free books.',
      cost: 'Free, no account.',
      feed: 'Use Discover free books (official OPDS catalog) rather than a feed here.',
      terms: 'Mostly US-copyright-expired texts. No bulk crawling of the main site.' },
    { id: 'instapaper', name: 'Instapaper', kind: 'save-later',
      what: 'Save anything, read anywhere: a clean, distraction-free queue with folders and tags.',
      cost: 'Saving is free there; search and archive are paid there and free locally here.',
      feed: 'Import your own Instapaper CSV export below; no account access, no credentials.',
      terms: 'Only your own export is imported. Articles you save here stay on this device, sealed with your library.' }
  ];
  function cleanHttps(raw) {
    var u;
    try { u = new URL(String(raw || '').trim()); } catch (e) { return ''; }
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return '';
    var host = u.hostname.toLowerCase();
    if (host === 'localhost' || /\.(local|internal|home|lan)$/.test(host) ||
        host.indexOf('.') < 0 || host.indexOf(':') >= 0) return '';
    if (host.split('.').every(function (l) { return /^\d+$/.test(l) || /^0x[0-9a-f]+$/i.test(l); }) && !/^\d+\.\d+\.\d+\.\d+$/.test(host)) return '';
    var ip = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
    if (ip) {
      var a = Number(ip[1]), b = Number(ip[2]);
      if (a === 0 || a === 10 || a === 127 || a >= 224 ||
          (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
          (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) return '';
    }
    u.hash = '';
    var drop = [];
    u.searchParams.forEach(function (_v, k) {
      var key = k.toLowerCase();
      if (key.indexOf('utm_') === 0 || key === 'fbclid' || key === 'gclid' || key === 'si') drop.push(k);
    });
    drop.forEach(function (k) { u.searchParams.delete(k); });
    return u.toString();
  }
  // Derive a feed address from what the user pasted. A feed-looking
  // address is kept; an Aeon address becomes its public feed; a
  // publication root (Substack or custom domain) gains /feed.
  function deriveFeedUrl(raw) {
    var clean = cleanHttps(raw);
    if (!clean) return '';
    var u = new URL(clean);
    if (/(^|\.)aeon\.co$/i.test(u.hostname) && !/feed|rss|atom/i.test(u.pathname)) {
      return 'https://aeon.co/feed.rss';
    }
    if (/(\/feed\/?|\.rss|\.atom|\.xml)$/i.test(u.pathname)) return clean;
    if (u.pathname === '/' || u.pathname === '') { u.pathname = '/feed'; return u.toString(); }
    return clean;
  }
  function decode(text) {
    return String(text || '')
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&#x([0-9a-f]+);/gi, function (_m, h) { var n = parseInt(h, 16); return n <= 0x10FFFF && !(n >= 0xD800 && n <= 0xDFFF) ? String.fromCodePoint(n) : ' '; })
      .replace(/&#(\d+);/g, function (_m, d) { var n = Number(d); return n <= 0x10FFFF && !(n >= 0xD800 && n <= 0xDFFF) ? String.fromCodePoint(n) : ' '; })
      .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
      .replace(/&#39;|&apos;/gi, "'").replace(/&quot;/gi, '"')
      .replace(/\s+/g, ' ').trim();
  }
  function tag(block, names) {
    for (var i = 0; i < names.length; i++) {
      var m = block.match(new RegExp('<' + names[i] + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + names[i] + '>', 'i'));
      if (m && decode(m[1])) return decode(m[1]);
    }
    return '';
  }
  var PAYWALL = /subscribe to (continue|read)|this post is for (paid|paying) subscribers|paid subscribers only|upgrade to paid|read the rest with a paid subscription/i;
  function parseFeed(xml, feedUrl) {
    var raw = String(xml || '');
    if (raw.length > 2 * 1024 * 1024 || /<!DOCTYPE|<!ENTITY/i.test(raw)) {
      return { ok: false, reason: 'bad-feed', message: 'That feed file is too large or not a plain RSS/Atom feed.' };
    }
    var blocks = raw.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) ||
      raw.match(/<entry(?:\s[^>]*)?>[\s\S]*?<\/entry>/gi) || [];
    if (!blocks.length) return { ok: false, reason: 'no-items', message: 'No articles were found in that feed.' };
    var seen = {}, items = [];
    blocks.slice(0, 50).forEach(function (block) {
      var link = tag(block, ['link']);
      if (!link) {
        var links = block.match(/<link\b[^>]*>/gi) || [];
        var chosen = links.find(function (l) { return /rel=["']alternate["']/i.test(l); }) ||
          links.find(function (l) { return !/rel=/i.test(l); }) || links[0] || '';
        var href = chosen.match(/href=["']([^"']+)["']/i);
        link = href ? decode(href[1]) : '';
      }
      link = cleanHttps(link);
      if (!link || seen[link]) return;
      seen[link] = 1;
      var body = tag(block, ['content:encoded', 'content', 'description', 'summary']);
      var previewOnly = PAYWALL.test(body) || /<[^>]+(?:paid|paywall)[^>]*>/i.test(block);
      items.push({
        title: (tag(block, ['title']) || 'Untitled').slice(0, 300),
        url: link,
        author: tag(block, ['dc:creator', 'author', 'name']).slice(0, 120),
        date: tag(block, ['pubDate', 'published', 'updated', 'dc:date']).slice(0, 64),
        excerpt: body.slice(0, previewOnly ? 280 : 600),
        previewOnly: previewOnly,
        feedUrl: cleanHttps(feedUrl || '')
      });
    });
    if (!items.length) return { ok: false, reason: 'no-items', message: 'No https articles were found in that feed.' };
    return { ok: true, items: items };
  }
  function attr(tagText, name) {
    var m = tagText.match(new RegExp(name + '\\s*=\\s*"([^"]*)"| ' + name + "\\s*=\\s*'([^']*)'", 'i'));
    return m ? decode(m[1] || m[2] || '') : '';
  }
  function parseOPML(text) {
    var raw = String(text || '');
    if (raw.length > 2 * 1024 * 1024 || /<!DOCTYPE|<!ENTITY/i.test(raw)) return [];
    var seen = {}, feeds = [];
    (raw.match(/<outline\b[^>]*>/gi) || []).forEach(function (outline) {
      var url = deriveFeedUrl(attr(outline, 'xmlUrl'));
      if (!url || seen[url]) return;
      seen[url] = 1;
      feeds.push({ title: (attr(outline, 'title') || attr(outline, 'text') || url).slice(0, 160), url: url });
    });
    return feeds.slice(0, 200);
  }
  function escapeXml(text) {
    return String(text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function exportOPML(feeds) {
    var rows = (feeds || []).map(function (feed) {
      var url = deriveFeedUrl(feed && feed.url);
      if (!url) return '';
      var title = escapeXml(String(feed.title || url).slice(0, 160));
      return '    <outline text="' + title + '" title="' + title + '" type="rss" xmlUrl="' +
        escapeXml(url) + '"/>';
    }).filter(Boolean);
    return '<?xml version="1.0" encoding="UTF-8"?>\n<opml version="1.0">\n  <head>\n' +
      '    <title>AnF Books reading sources</title>\n  </head>\n  <body>\n' +
      rows.join('\n') + '\n  </body>\n</opml>\n';
  }
  function parseCSV(text) {
    var rows = [], row = [], field = '', quoted = false, raw = String(text || '');
    for (var i = 0; i < raw.length; i++) {
      var c = raw[i];
      if (quoted) {
        if (c === '"' && raw[i + 1] === '"') { field += '"'; i++; }
        else if (c === '"') quoted = false;
        else field += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && raw[i + 1] === '\n') i++;
        row.push(field); field = '';
        if (row.some(function (v) { return v.trim(); })) rows.push(row);
        row = [];
      } else field += c;
    }
    row.push(field);
    if (row.some(function (v) { return v.trim(); })) rows.push(row);
    return rows;
  }
  // Instapaper CSV export: URL, Title, Selection, Folder, Timestamp.
  function parseInstapaperCSV(text) {
    var rows = parseCSV(text);
    if (!rows.length) return [];
    var head = rows[0].map(function (v) { return v.trim().toLowerCase(); });
    var at = function (name, fallback) { var i = head.indexOf(name); return i < 0 ? fallback : i; };
    var urlAt = at('url', 0), titleAt = at('title', 1), folderAt = at('folder', 3), timeAt = at('timestamp', 4);
    var start = head.indexOf('url') < 0 ? 0 : 1;
    var seen = {}, items = [];
    rows.slice(start, start + 1000).forEach(function (row) {
      var url = cleanHttps(row[urlAt] || '');
      if (!url || seen[url]) return;
      seen[url] = 1;
      items.push({ title: String(row[titleAt] || 'Untitled article').trim().slice(0, 300) || 'Untitled article',
        url: url, folder: String(row[folderAt] || '').trim().slice(0, 80),
        date: String(row[timeAt] || '').trim().slice(0, 64), tags: [], archived: false });
    });
    return items;
  }
  function normalizeItem(item) {
    var url = cleanHttps(item && item.url);
    if (!url) return null;
    return { title: String(item.title || 'Untitled article').slice(0, 300), url: url,
      author: String(item.author || '').slice(0, 120), date: String(item.date || '').slice(0, 64),
      excerpt: String(item.excerpt || '').slice(0, 600),
      folder: String(item.folder || '').slice(0, 80),
      tags: (Array.isArray(item.tags) ? item.tags : []).map(function (t) { return String(t).slice(0, 40); }).slice(0, 12),
      previewOnly: !!item.previewOnly, archived: !!item.archived,
      feedUrl: cleanHttps(item.feedUrl || '') };
  }
  function addToQueue(queue, item) {
    var next = (queue || []).slice(), clean = normalizeItem(item);
    if (!clean) return { queue: next, added: false };
    if (next.some(function (saved) { return saved.url === clean.url; })) return { queue: next, added: false };
    next.unshift(clean);
    return { queue: next.slice(0, 1000), added: true };
  }
  function searchQueue(queue, query) {
    var terms = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return (queue || []).slice();
    return (queue || []).filter(function (item) {
      var hay = [item.title, item.url, item.author, item.excerpt, item.folder,
        (item.tags || []).join(' ')].join(' ').toLowerCase();
      return terms.every(function (term) { return hay.indexOf(term) >= 0; });
    });
  }
  var api = { SOURCES: SOURCES, cleanHttps: cleanHttps, deriveFeedUrl: deriveFeedUrl,
    parseFeed: parseFeed, parseOPML: parseOPML, exportOPML: exportOPML,
    parseInstapaperCSV: parseInstapaperCSV, addToQueue: addToQueue, searchQueue: searchQueue };
  if (typeof module !== 'undefined') module.exports = api;
  root.ThingsReadingSources = api;

  if (typeof document === 'undefined' || typeof el !== 'function') return;
  var state = { feeds: [], queue: [] }, loaded = false, controller = null, epoch = 0;
  var dialog = el('dialog', 'sanctuary-dialog discovery-dialog');
  dialog.id = 'reading-sources-dialog';
  var heading = el('div', 'dialog-heading'), close = el('button', 'secondary', 'Close');
  close.type = 'button'; close.onclick = function () { dialog.close(); };
  heading.append(el('h2', '', 'Reading sources'), close);
  var help = el('p', 'fine', 'Deep essays, newsletters and save-later reading. Nothing is bundled and no account is used: add a feed yourself, import an OPML, feed or Instapaper CSV file you own, or save an article link. Paid posts stay preview-only. Your queue is sealed with your library.');
  var sourcesBox = el('div', 'catalog-results');
  SOURCES.forEach(function (source) {
    var row = el('article', 'catalog-result');
    row.append(el('h3', '', source.name), el('p', 'fine', source.what),
      el('p', 'fine', source.cost), el('p', 'fine', source.feed), el('p', 'fine', source.terms));
    sourcesBox.append(row);
  });
  var status = el('p', 'fine'); status.setAttribute('role', 'status');
  var feedForm = el('form', 'catalog-search'), feedInput = el('input'),
    feedButton = el('button', 'primary', 'Add feed');
  feedInput.type = 'url'; feedInput.placeholder = 'Publication or feed address (https)';
  feedInput.setAttribute('aria-label', 'Publication or feed address');
  feedButton.type = 'submit'; feedForm.append(feedInput, feedButton);
  var saveForm = el('form', 'catalog-search'), saveInput = el('input'),
    saveButton = el('button', 'secondary', 'Save article link');
  saveInput.type = 'url'; saveInput.placeholder = 'Article address (https)';
  saveInput.setAttribute('aria-label', 'Article address to save for later');
  saveButton.type = 'submit'; saveForm.append(saveInput, saveButton);
  var fileLabel = el('label', 'fine', 'Import OPML, feed XML or Instapaper CSV '),
    fileInput = el('input'), exportButton = el('button', 'secondary', 'Export feeds (OPML)');
  fileInput.type = 'file'; fileInput.accept = '.opml,.xml,.rss,.atom,.csv,text/csv,text/xml';
  fileLabel.append(fileInput); exportButton.type = 'button';
  var searchInput = el('input');
  searchInput.type = 'search'; searchInput.placeholder = 'Search saved articles';
  searchInput.setAttribute('aria-label', 'Search saved articles');
  var results = el('div', 'catalog-results');
  dialog.append(heading, help, sourcesBox, feedForm, saveForm, fileLabel,
    exportButton, searchInput, status, results);
  document.body.append(dialog);

  function persist() {
    if (typeof key === 'undefined' || !key || typeof sealJSON !== 'function') return Promise.resolve();
    return sealJSON(state).then(function (sealed) {
      return saveLibrarySettings({ readingSources: sealed });
    }).catch(function () { status.textContent = 'Could not save the queue. Your library is intact.'; });
  }
  function load() {
    if (loaded || typeof key === 'undefined' || !key) return Promise.resolve();
    loaded = true;
    var owner = key, id = epoch;
    var sealed = typeof config !== 'undefined' && config && config.readingSources;
    if (!sealed) return Promise.resolve();
    return readJSON(sealed).then(function (saved) {
      if (id !== epoch || key !== owner) return;
      if (saved && Array.isArray(saved.feeds) && Array.isArray(saved.queue)) {
        state = {
          feeds: saved.feeds.map(function (f) {
            var url = deriveFeedUrl(f && f.url);
            return url ? { title: String(f.title || url).slice(0, 160), url: url } : null;
          }).filter(Boolean),
          queue: saved.queue.map(normalizeItem).filter(Boolean)
        };
      }
    }).catch(function () { /* unreadable queue starts empty, library untouched */ });
  }
  function render() {
    results.replaceChildren();
    if (state.feeds.length) {
      results.append(el('h3', '', 'Your feeds (' + state.feeds.length + ')'));
      state.feeds.forEach(function (feed) {
        var row = el('article', 'catalog-result'), refresh = el('button', 'secondary', 'Refresh');
        refresh.type = 'button';
        refresh.onclick = function () { fetchFeed(feed.url); };
        var removeFeed = el('button', 'secondary', 'Remove feed');
        removeFeed.type = 'button';
        removeFeed.onclick = function () {
          state.feeds = state.feeds.filter(function (f) { return f.url !== feed.url; });
          persist(); render();
        };
        row.append(el('p', 'fine', feed.title + ' — ' + feed.url), refresh, removeFeed);
        results.append(row);
      });
    }
    var shown = searchQueue(state.queue, searchInput.value);
    results.append(el('h3', '', 'Saved for later (' + shown.length + ')'));
    if (!shown.length) results.append(el('p', 'fine', 'Nothing saved yet. Add a feed or save an article link.'));
    shown.slice(0, 100).forEach(function (item) {
      var row = el('article', 'catalog-result');
      var meta = [item.author, item.date, item.folder,
        item.previewOnly ? 'Preview only — read at source' : '',
        item.archived ? 'Archived' : ''].filter(Boolean).join(' · ');
      var open = el('a', 'secondary', 'Open at source');
      open.href = item.url; open.target = '_blank'; open.rel = 'noopener noreferrer';
      var archive = el('button', 'secondary', item.archived ? 'Unarchive' : 'Archive');
      archive.type = 'button';
      archive.onclick = function () {
        item.archived = !item.archived; persist(); render();
      };
      var remove = el('button', 'secondary', 'Remove');
      remove.type = 'button';
      remove.onclick = function () {
        state.queue = state.queue.filter(function (saved) { return saved.url !== item.url; });
        persist(); render();
      };
      row.append(el('h3', '', item.title), el('p', 'fine', meta),
        el('p', 'fine', item.excerpt || ''), open, archive, remove);
      results.append(row);
    });
  }
  function addItems(items, label) {
    var added = 0;
    items.forEach(function (item) {
      var result = addToQueue(state.queue, item);
      state.queue = result.queue;
      if (result.added) added++;
    });
    status.textContent = added ? 'Added ' + added + ' article' + (added === 1 ? '' : 's') +
      ' from ' + label + '.' : 'Nothing new from ' + label + ' (already saved).';
    persist(); render();
  }
  function rememberFeed(url, title) {
    if (!state.feeds.some(function (feed) { return feed.url === url; })) {
      state.feeds.push({ title: String(title || url).slice(0, 160), url: url });
    }
  }
  function fetchFeed(url) {
    controller = new AbortController();
    var owner = key, id = epoch, signal = controller.signal;
    var timer = setTimeout(function () { controller.abort(); }, 30000);
    var fresh = function () { return !!key && id === epoch && key === owner && dialog.open; };
    status.textContent = 'Fetching your feed…';
    return fetch('/catalog?url=' + encodeURIComponent(url), { signal: signal, credentials: 'omit',
      cache: 'no-store', referrerPolicy: 'no-referrer' })
      .then(function (response) {
        if (!response.ok) throw new Error('unavailable');
        return response.text();
      })
      .then(function (xml) {
        if (!fresh()) return;
        var parsed = parseFeed(xml, url);
        if (!parsed.ok) { status.textContent = parsed.message; return; }
        rememberFeed(url, new URL(url).hostname);
        addItems(parsed.items, 'that feed');
      })
      .catch(function (error) {
        if (!fresh()) return;
        status.textContent = error && error.name === 'AbortError' ? 'Fetch cancelled or timed out.' :
          'That feed could not be fetched directly (the site may block app requests). ' +
          'Download the feed file and import it below instead; nothing was scraped.';
      })
      .then(function () { clearTimeout(timer); });
  }
  feedForm.onsubmit = function (event) {
    event.preventDefault();
    var url = deriveFeedUrl(feedInput.value);
    if (!url) { status.textContent = 'Enter an https publication or feed address.'; return; }
    feedInput.value = '';
    fetchFeed(url);
  };
  saveForm.onsubmit = function (event) {
    event.preventDefault();
    var url = cleanHttps(saveInput.value);
    if (!url) { status.textContent = 'Enter an https article address.'; return; }
    saveInput.value = '';
    addItems([{ title: new URL(url).hostname, url: url }], 'that link');
  };
  fileInput.onchange = function () {
    var file = fileInput.files && fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { status.textContent = 'That file is over 2 MB.'; return; }
    var owner = key, id = epoch;
    file.text().then(function (text) {
      if (id !== epoch || key !== owner) return;
      if (/\.csv$/i.test(file.name)) { addItems(parseInstapaperCSV(text), 'your Instapaper export'); return; }
      var feeds = parseOPML(text);
      if (feeds.length) {
        feeds.forEach(function (feed) { rememberFeed(feed.url, feed.title); });
        status.textContent = 'Imported ' + feeds.length + ' feed' + (feeds.length === 1 ? '' : 's') +
          '. Refresh one to fetch its articles.';
        persist(); render(); return;
      }
      var parsed = parseFeed(text, '');
      if (parsed.ok) addItems(parsed.items, 'that feed file');
      else status.textContent = parsed.message;
    }).catch(function () { status.textContent = 'That file could not be read.'; });
  };
  exportButton.onclick = function () {
    var blob = new Blob([exportOPML(state.feeds)], { type: 'text/x-opml' });
    var link = el('a'); link.href = URL.createObjectURL(blob);
    link.download = 'anf-books-reading-sources.opml'; link.click();
    setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
  };
  searchInput.oninput = render;
  function clear() {
    epoch++;
    if (controller) controller.abort();
    controller = null; state = { feeds: [], queue: [] }; loaded = false;
    feedInput.value = ''; saveInput.value = ''; searchInput.value = '';
    status.textContent = ''; results.replaceChildren();
    if (dialog.open) dialog.close();
  }
  dialog.addEventListener('close', function () { if (controller) controller.abort(); });
  var open = el('button', 'nav-item', 'Reading sources');
  open.id = 'reading-sources'; open.type = 'button';
  open.onclick = function () {
    if (typeof key === 'undefined' || !key) return;
    var owner = key, id = epoch;
    load().then(function () {
      if (!key || key !== owner || id !== epoch) return;
      render(); dialog.showModal(); feedInput.focus();
    });
  };
  var anchor = document.getElementById('discover-books') || document.getElementById('reading-filter');
  if (anchor) anchor.after(open);
  api.clear = clear;
})(typeof window !== 'undefined' ? window : globalThis);
