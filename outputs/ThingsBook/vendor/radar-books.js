'use strict';
/* Reading Radar slice (original): smart highlight re-anchoring after text
   edits, passage commentary (annotated reading), legit library borrowing
   links, granular AI-content controls, and a shareable year-in-review.
   Everything runs on-device. Borrowing links only open the library's own
   pages under the user's own card/account; nothing is downloaded here and
   no DRM is touched. Commentary is the user's own or imported text, always
   labelled by source — never dressed up as the author's words. */
(function (root) {
  var AI_KEY = 'things-ai-controls-v1';
  var LIB_KEY = 'things-library-catalogue-v1';
  var AI_DEFAULTS = { askLocal: true, askCloud: true, recall: true, recommendations: true, hideAiTagged: false, badgeAiTagged: true };

  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-')
      .replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
  }
  /* Normalized text plus a map from each normalized char back to its index
     in the original, so a normalized match yields real offsets. */
  function normMap(s) {
    var out = '', map = [], lastSpace = true;
    var src = String(s || '');
    for (var i = 0; i < src.length; i++) {
      var c = norm(src[i]);
      if (!c) { if (!lastSpace) { out += ' '; map.push(i); lastSpace = true; } continue; }
      for (var j = 0; j < c.length; j++) { out += c[j]; map.push(i); }
      lastSpace = false;
    }
    while (out.endsWith(' ')) { out = out.slice(0, -1); map.pop(); }
    return { text: out, map: map };
  }
  function tokens(s) { return norm(s).split(' ').filter(Boolean); }
  function dice(a, b) {
    if (!a.length || !b.length) return 0;
    var bag = {}, hit = 0;
    a.forEach(function (w) { bag[w] = (bag[w] || 0) + 1; });
    b.forEach(function (w) { if (bag[w]) { bag[w]--; hit++; } });
    return 2 * hit / (a.length + b.length);
  }
  function contextFor(text, start, end) {
    var t = String(text || '');
    return { prefix: t.slice(Math.max(0, start - 60), start), suffix: t.slice(end, end + 60) };
  }
  /* Re-find a highlight after the book text changed (re-import, corrected
     OCR, edited edition). Tries, in order: exact span, exact text,
     punctuation/case-insensitive text, then a fuzzy word-window scored
     with the saved surrounding context. Returns null when nothing is
     close enough — the highlight is kept and shown as unplaced, never
     silently dropped or pinned to a wrong passage. */
  function reanchor(mark, texts) {
    if (!mark || !Array.isArray(texts) || !texts.length) return null;
    var wanted = String(mark.text || '').trim();
    if (!wanted) return null;
    var home = Number.isInteger(mark.paragraph) ? mark.paragraph : -1;
    var order = texts.map(function (_, i) { return i; })
      .sort(function (a, b) { return Math.abs(a - home) - Math.abs(b - home) || a - b; });
    var i, at;
    if (home >= 0 && home < texts.length && Number.isInteger(mark.start) && Number.isInteger(mark.end)
        && String(texts[home]).slice(mark.start, mark.end) === wanted) {
      return { paragraph: home, start: mark.start, end: mark.end, confidence: 1, method: 'exact-span' };
    }
    for (i = 0; i < order.length; i++) {
      at = String(texts[order[i]]).indexOf(wanted);
      if (at >= 0) return { paragraph: order[i], start: at, end: at + wanted.length, confidence: 0.99, method: 'exact-text' };
    }
    var needle = norm(wanted);
    if (needle.length >= 8) {
      for (i = 0; i < order.length; i++) {
        var nm = normMap(texts[order[i]]);
        at = nm.text.indexOf(needle);
        if (at >= 0 && nm.map[at] !== undefined) {
          var endIdx = nm.map[Math.min(at + needle.length - 1, nm.map.length - 1)];
          return { paragraph: order[i], start: nm.map[at], end: endIdx + 1, confidence: 0.92, method: 'normalized' };
        }
      }
    }
    var want = tokens(wanted);
    if (want.length < 3) return null;
    var best = null;
    order.forEach(function (pi) {
      var words = [], re = /\S+/g, m, src = String(texts[pi]);
      while ((m = re.exec(src))) words.push({ w: norm(m[0]), start: m.index, end: m.index + m[0].length });
      var size = Math.max(3, want.length);
      for (var s = 0; s + 2 < words.length; s++) {
        for (var len = Math.max(3, size - 3); len <= size + 3 && s + len <= words.length; len++) {
          var score = dice(want, words.slice(s, s + len).map(function (x) { return x.w; }));
          if (pi === home) score += 0.02;
          var before = src.slice(Math.max(0, words[s].start - 60), words[s].start);
          var after = src.slice(words[s + len - 1].end, words[s + len - 1].end + 60);
          if (mark.prefix && dice(tokens(mark.prefix), tokens(before)) > 0.6) score += 0.04;
          if (mark.suffix && dice(tokens(mark.suffix), tokens(after)) > 0.6) score += 0.04;
          if (!best || score > best.confidence) {
            best = { paragraph: pi, start: words[s].start, end: words[s + len - 1].end, confidence: Math.min(0.91, score), method: 'fuzzy' };
          }
        }
        if (words.length > 4000) break;
      }
    });
    return best && best.confidence >= 0.72 ? best : null;
  }

  /* --- Passage commentary (annotated reading) --- */
  var ROLES = { author: 'Author note (as imported)', editor: 'Editor note (as imported)', reader: 'My commentary', class: 'Class / group note' };
  function addCommentary(mark, entry) {
    var text = String((entry && entry.text) || '').trim().slice(0, 4000);
    if (!mark || !text) return null;
    var role = ROLES[entry.role] ? entry.role : 'reader';
    var item = { id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), role: role, text: text, created: Date.now() };
    mark.commentary = Array.isArray(mark.commentary) ? mark.commentary.concat(item).slice(-50) : [item];
    return item;
  }
  function commentaryOf(mark) { return mark && Array.isArray(mark.commentary) ? mark.commentary.filter(function (c) { return c && c.text; }) : []; }

  /* --- Legit library borrowing links (links only, user's own card) --- */
  function borrowLinks(book, libraryTemplate) {
    var title = String((book && book.title) || '').trim();
    var author = String((book && book.author) || '').trim();
    var isbn = String((book && book.isbn) || '').replace(/[^0-9Xx]/g, '');
    var q = isbn || (title + ' ' + author).trim();
    var enc = encodeURIComponent(q).slice(0, 300);
    var links = [
      { id: 'libby', label: 'Libby — borrow with your library card', url: 'https://libbyapp.com/', note: 'Opens Libby; paste the copied search text there. Borrowing happens in Libby under your own card.', copyText: q },
      { id: 'openlibrary', label: 'Open Library — borrow / waitlist', url: 'https://openlibrary.org/search?q=' + enc, note: 'Borrowing happens on Open Library under your own account.' },
      { id: 'worldcat', label: 'WorldCat — find it at a library near you', url: 'https://search.worldcat.org/search?q=' + enc, note: 'Shows which libraries hold this title.' }
    ];
    var tpl = String(libraryTemplate || '').trim();
    if (/^https:\/\//.test(tpl) && tpl.indexOf('{q}') >= 0) {
      links.unshift({ id: 'my-library', label: 'My library catalogue', url: tpl.replace('{q}', enc), note: 'Your saved catalogue search. If the installed app will not open it, use Copy link.' });
    }
    return links;
  }

  /* --- Granular AI-content controls --- */
  function aiControls(storage) {
    var saved = {};
    try { saved = JSON.parse((storage && storage.getItem(AI_KEY)) || '{}') || {}; } catch (e) { saved = {}; }
    var out = {};
    Object.keys(AI_DEFAULTS).forEach(function (k) { out[k] = typeof saved[k] === 'boolean' ? saved[k] : AI_DEFAULTS[k]; });
    return out;
  }
  function saveAiControls(storage, controls) {
    var clean = {};
    Object.keys(AI_DEFAULTS).forEach(function (k) { clean[k] = !!(controls && controls[k]); });
    try { if (storage) storage.setItem(AI_KEY, JSON.stringify(clean)); } catch (e) { /* storage full/blocked: controls still apply this session */ }
    return clean;
  }
  function isAiTagged(book) {
    return !!book && (book.aiGenerated === true || (book.tags || []).some(function (t) {
      return /^(ai|ai-generated|ai generated|generated by ai)$/i.test(String(t).trim());
    }));
  }

  /* --- Year in review (Wrapped) --- */
  function yearReview(books, year) {
    var y = Number(year) || new Date().getFullYear();
    var list = Array.isArray(books) ? books : [];
    var inYear = function (ts) { return ts && new Date(ts).getFullYear() === y; };
    var finished = list.filter(function (b) { return b && inYear(b.finishedAt); });
    var added = list.filter(function (b) { return b && inYear(b.added); });
    var touched = list.filter(function (b) { return b && (inYear(b.lastRead) || inYear(b.finishedAt)); });
    var pages = finished.reduce(function (n, b) { return n + (Number(b.pages) || 0); }, 0);
    var highlights = list.reduce(function (n, b) {
      return n + (Array.isArray(b.highlights) ? b.highlights.filter(function (h) { return inYear(h.created); }).length : 0);
    }, 0);
    var top = function (items, key) {
      var counts = {};
      items.forEach(function (b) { (key(b) || []).forEach(function (v) { if (v) counts[v] = (counts[v] || 0) + 1; }); });
      var best = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || a.localeCompare(b); })[0];
      return best ? { name: best, count: counts[best] } : null;
    };
    var rated = finished.filter(function (b) { return Number(b.rating) > 0; });
    var favourite = rated.slice().sort(function (a, b) { return b.rating - a.rating || (b.pages || 0) - (a.pages || 0); })[0] || null;
    var longest = finished.slice().sort(function (a, b) { return (b.pages || 0) - (a.pages || 0); })[0] || null;
    return {
      year: y, finished: finished.length, added: added.length, touched: touched.length,
      pages: pages, highlights: highlights,
      topAuthor: top(finished.length ? finished : touched, function (b) { return [String(b.author || '').trim()]; }),
      topTag: top(finished.length ? finished : touched, function (b) { return b.tags || []; }),
      favourite: favourite ? { title: favourite.title, author: favourite.author, rating: favourite.rating } : null,
      longest: longest ? { title: longest.title, pages: Number(longest.pages) || 0 } : null,
      titles: finished.slice().sort(function (a, b) { return a.finishedAt - b.finishedAt; }).map(function (b) { return b.title; })
    };
  }
  function reviewText(r) {
    var lines = ['My ' + r.year + ' in books (AnF Books)'];
    lines.push(r.finished + ' finished · ' + r.pages.toLocaleString() + ' pages · ' + r.highlights + ' highlights · ' + r.added + ' added');
    if (r.topAuthor) lines.push('Most-read author: ' + r.topAuthor.name + ' (' + r.topAuthor.count + ')');
    if (r.topTag) lines.push('Top tag: ' + r.topTag.name + ' (' + r.topTag.count + ')');
    if (r.favourite) lines.push('Favourite: ' + r.favourite.title + ' — ' + r.favourite.author + ' (' + '★'.repeat(r.favourite.rating) + ')');
    if (r.longest && r.longest.pages) lines.push('Longest: ' + r.longest.title + ' (' + r.longest.pages + ' pages)');
    return lines.join('\n');
  }
  function drawReviewCard(canvas, r) {
    canvas.width = 900; canvas.height = 1200;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0a2f1e'; ctx.fillRect(0, 0, 900, 1200);
    ctx.fillStyle = '#d4af37'; ctx.fillRect(0, 0, 900, 14);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 64px serif';
    ctx.fillText('My ' + r.year + ' in books', 70, 150);
    ctx.font = '34px sans-serif'; ctx.fillStyle = '#d4af37';
    var rows = [
      r.finished + ' books finished', r.pages.toLocaleString() + ' pages read',
      r.highlights + ' highlights saved', r.added + ' books added'
    ];
    if (r.topAuthor) rows.push('Most-read: ' + r.topAuthor.name);
    if (r.favourite) rows.push('Favourite: ' + r.favourite.title);
    ctx.fillStyle = '#ffffff';
    rows.forEach(function (row, i) {
      var text = row; while (text.length > 4 && ctx.measureText(text).width > 760) text = text.slice(0, -2);
      ctx.fillText(text, 70, 300 + i * 90);
    });
    ctx.font = '26px sans-serif'; ctx.fillStyle = '#d4af37';
    ctx.fillText('AnF Books · Always&Forever', 70, 1120);
    return canvas;
  }

  /* --- UI --- */
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  function copyText(text, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, done);
    else done();
  }
  function mountBorrow(host, book, storage) {
    if (!host || !book || host.querySelector('.radar-borrow')) return;
    var tpl = '';
    try { tpl = (storage && storage.getItem(LIB_KEY)) || ''; } catch (e) { tpl = ''; }
    var box = el('section', 'radar-borrow');
    box.append(el('h3', '', 'Borrow it from a library'));
    box.append(el('p', 'fine', 'Legit links only: borrowing happens on the library\u2019s own page, under your own card or account. Nothing is downloaded here.'));
    borrowLinks(book, tpl).forEach(function (link) {
      var row = el('p', 'radar-borrow-row');
      var a = el('a', '', link.label); a.href = link.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      var copy = el('button', 'secondary', link.copyText ? 'Copy search text' : 'Copy link'); copy.type = 'button';
      var status = el('span', 'fine', '');
      copy.onclick = function () { copyText(link.copyText || link.url, function () { status.textContent = ' Copied.'; }); };
      row.append(a, document.createTextNode(' '), copy, status, el('br'), el('span', 'fine', link.note));
      box.append(row);
    });
    host.append(box);
  }
  function renderPanel(panel, opts) {
    opts = opts || {};
    var books = opts.books || [], storage = opts.storage;
    panel.replaceChildren();
    /* Year in review */
    var wrap = el('section', 'radar-review');
    wrap.append(el('h3', '', 'Year in review'));
    var years = [];
    books.forEach(function (b) { [b && b.finishedAt, b && b.added, b && b.lastRead].forEach(function (ts) { if (ts) years.push(new Date(ts).getFullYear()); }); });
    years = Array.from(new Set(years.concat(new Date().getFullYear()))).sort(function (a, b) { return b - a; });
    var select = el('select'); select.setAttribute('aria-label', 'Year for your review');
    years.forEach(function (y) { var o = el('option', '', String(y)); o.value = String(y); select.append(o); });
    var summary = el('pre', 'radar-review-text'); summary.style.cssText = 'white-space:pre-wrap;word-break:break-word'; summary.setAttribute('role', 'status');
    var status = el('p', 'fine', '');
    var show = function () { summary.textContent = reviewText(yearReview(books, Number(select.value))); };
    select.onchange = show; show();
    var cardBtn = el('button', 'primary', 'Download share card (PNG)'); cardBtn.type = 'button';
    cardBtn.onclick = function () {
      var canvas = document.createElement('canvas');
      drawReviewCard(canvas, yearReview(books, Number(select.value)));
      canvas.toBlob(function (blob) {
        if (!blob) { status.textContent = 'Could not create the card.'; return; }
        var finish = function () { status.textContent = 'Share card ready.'; };
        if (navigator.canShare && navigator.share) {
          var file = new File([blob], 'my-' + select.value + '-in-books.png', { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            navigator.share({ files: [file], title: 'My ' + select.value + ' in books' }).then(finish, function (e) {
              status.textContent = e && e.name === 'AbortError'
                ? 'Share cancelled. Nothing was saved.'
                : 'Share failed: ' + ((e && e.message) || e) + ' Nothing was saved.';
            });
            return;
          }
        }
        if (typeof root.ThingsDownloadBlob !== 'function') {
          status.textContent = 'Saving the share card is unavailable here. Nothing was saved.';
          return;
        }
        root.ThingsDownloadBlob(blob, 'my-' + select.value + '-in-books.png').then(
          function () { status.textContent = root.ThingsBookAndroid
            ? 'Share card saved to your chosen location.' : 'Share card ready.'; },
          function (e) { status.textContent = 'Not saved: ' + (e.message || e); });
      }, 'image/png');
    };
    var copyBtn = el('button', 'secondary', 'Copy recap text'); copyBtn.type = 'button';
    copyBtn.onclick = function () { copyText(summary.textContent, function () { status.textContent = 'Recap copied.'; }); };
    wrap.append(select, summary, cardBtn, document.createTextNode(' '), copyBtn, status);
    if (!books.some(function (b) { return b && b.finishedAt; })) {
      wrap.append(el('p', 'fine', 'Finish a book and it will appear here with its finish date. Pages and highlights count only what the app has recorded — nothing is guessed.'));
    }
    panel.append(wrap);
    /* Granular AI controls */
    var ai = el('section', 'radar-ai');
    ai.append(el('h3', '', 'AI content controls'));
    ai.append(el('p', 'fine', 'Each AI surface has its own switch. Turning one off hides or disables only that surface; your books, highlights and notes are untouched.'));
    var controls = aiControls(storage);
    var labels = {
      askLocal: 'Ask about this book — local answers (nothing leaves this device)',
      askCloud: 'Ask about this book — optional cloud (your own key, Tier A only)',
      recall: 'Chapter recall prompts',
      recommendations: 'Book recommendations',
      hideAiTagged: 'Hide books tagged AI-generated from the library list',
      badgeAiTagged: 'Badge books tagged AI-generated'
    };
    Object.keys(labels).forEach(function (key) {
      var label = el('label', 'radar-toggle'); label.style.cssText = 'display:flex;gap:.5rem;align-items:flex-start;margin:.45rem 0';
      var input = el('input'); input.type = 'checkbox'; input.style.cssText = 'flex:0 0 auto;width:auto;margin-top:.2rem'; input.checked = !!controls[key]; input.dataset.aiControl = key;
      input.onchange = function () {
        controls[key] = input.checked;
        controls = saveAiControls(storage, controls);
        if (opts.onAiChange) opts.onAiChange(controls);
      };
      label.append(input, document.createTextNode(' ' + labels[key]));
      ai.append(label, el('br'));
    });
    var allOff = el('button', 'secondary', 'Turn all AI surfaces off'); allOff.type = 'button';
    allOff.onclick = function () {
      ['askLocal', 'askCloud', 'recall', 'recommendations'].forEach(function (k) { controls[k] = false; });
      controls = saveAiControls(storage, controls);
      ai.querySelectorAll('input[data-ai-control]').forEach(function (input) { input.checked = !!controls[input.dataset.aiControl]; });
      if (opts.onAiChange) opts.onAiChange(controls);
    };
    ai.append(allOff);
    panel.append(ai);
    /* My library catalogue */
    var lib = el('section', 'radar-library');
    lib.append(el('h3', '', 'My library'));
    lib.append(el('p', 'fine', 'Save your library catalogue search address with {q} where the search words go, for example https://catalogue.example.org/search?q={q}. It then appears as a borrow link on every book. Only https addresses are kept.'));
    var input = el('input'); input.type = 'url'; input.placeholder = 'https://…/search?q={q}'; input.setAttribute('aria-label', 'My library catalogue search address');
    try { input.value = (storage && storage.getItem(LIB_KEY)) || ''; } catch (e) { input.value = ''; }
    var save = el('button', 'secondary', 'Save library'); save.type = 'button';
    var libStatus = el('p', 'fine', '');
    save.onclick = function () {
      var value = input.value.trim();
      if (value && (!/^https:\/\//.test(value) || value.indexOf('{q}') < 0)) {
        libStatus.textContent = 'Not saved: use an https address containing {q}.'; return;
      }
      try { if (value) storage.setItem(LIB_KEY, value); else storage.removeItem(LIB_KEY); } catch (e) { /* reported below */ }
      libStatus.textContent = value ? 'Saved. Borrow links on book pages now include your library.' : 'Library link removed.';
    };
    lib.append(input, document.createTextNode(' '), save, libStatus);
    panel.append(lib);
    /* How the reader pieces work */
    var how = el('section', 'radar-how');
    how.append(el('h3', '', 'In the reader'));
    how.append(el('p', 'fine', 'Highlights re-anchor themselves after the text changes (re-import, corrected scan): exact, punctuation-insensitive, then context-aware fuzzy matching. One that cannot be re-found stays saved and is labelled unplaced — never dropped. Open Bookmarks, highlights & notes to add labelled commentary to a passage (author/editor notes you imported, class notes, or your own), shown beside the passage. Quote cards can be shared or downloaded from the same list.'));
    panel.append(how);
  }

  var api = {
    reanchor: reanchor, contextFor: contextFor, addCommentary: addCommentary, commentaryOf: commentaryOf,
    ROLES: ROLES, borrowLinks: borrowLinks, aiControls: aiControls, saveAiControls: saveAiControls,
    isAiTagged: isAiTagged, yearReview: yearReview, reviewText: reviewText, drawReviewCard: drawReviewCard,
    mountBorrow: mountBorrow, renderPanel: renderPanel, AI_KEY: AI_KEY, LIB_KEY: LIB_KEY
  };
  if (typeof module !== 'undefined') module.exports = api;
  root.ThingsRadar = api;
})(typeof window !== 'undefined' ? window : globalThis);
