/* Competitor-watch slices (original, no dependencies), wired into the
   reader/TTS/image paths by reader.js + app.js hooks: smart-highlight
   migration, Author Notes in the reader, Libby route + borrow tracker,
   granular content controls (word lists/tags, not AI detection), and
   year review over real book fields. Borrowing stays in Libby. */
(function (root) {
  'use strict';
  var MAX_NOTES = 500, MAX_TEXT = 200000, MAX_JSON = 262144;

  function norm(s) {
    return String(s || '').toLowerCase().replace(/[‘’]/g, "'")
      .replace(/[“”]/g, '"').replace(/[^\p{L}\p{N}' ]+/gu, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  function clampText(s) { return String(s || '').slice(0, MAX_TEXT); }
  function escRe(w) { return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function captureAnchor(text, start, end) {
    text = clampText(text);
    start = Math.max(0, Math.min(text.length, Number(start) || 0));
    end = Math.max(start, Math.min(text.length, Number(end) || start));
    return { quote: text.slice(start, end),
      prefix: text.slice(Math.max(0, start - 60), start),
      suffix: text.slice(end, end + 60), start: start, end: end };
  }
  function contextScore(anchor, text, at, len) {
    var before = norm(text.slice(Math.max(0, at - 60), at));
    var after = norm(text.slice(at + len, at + len + 60));
    var score = 0;
    if (anchor.prefix && before.endsWith(norm(anchor.prefix).slice(-30))) score += 2;
    if (anchor.suffix && after.startsWith(norm(anchor.suffix).slice(0, 30))) score += 2;
    return score;
  }
  function tokenSpan(text, fromToken, tokenCount) {
    var pos = 0, seen = 0, m;
    while (seen < fromToken && pos < text.length) {
      m = /^\S+\s*/.exec(text.slice(pos)); if (!m) break;
      pos += m[0].length; seen++;
    }
    var end = pos, taken = 0;
    while (taken < tokenCount && end < text.length) {
      m = /^\S+\s*/.exec(text.slice(end)); if (!m) break;
      end += m[0].length; taken++;
    }
    return { start: pos, end: Math.min(text.length, end) };
  }
  function reanchor(anchor, newText) {
    var text = clampText(newText), quote = String((anchor && anchor.quote) || '');
    if (!quote.trim() || !text) return null;
    var hits = [], i = text.indexOf(quote);
    while (i !== -1 && hits.length < 50) { hits.push(i); i = text.indexOf(quote, i + 1); }
    if (hits.length) {
      hits.sort(function (a, b) {
        return contextScore(anchor, text, b, quote.length) -
               contextScore(anchor, text, a, quote.length) ||
               Math.abs(a - (anchor.start || 0)) - Math.abs(b - (anchor.start || 0));
      });
      return { start: hits[0], end: hits[0] + quote.length,
        method: hits.length > 1 ? 'exact-context' : 'exact', confidence: 1 };
    }
    var nText = norm(text), nQuote = norm(quote), at = nText.indexOf(nQuote);
    if (at !== -1 && nQuote) {
      var before = nText.slice(0, at).split(' ').filter(Boolean).length;
      var span = tokenSpan(text, before, nQuote.split(' ').length);
      return { start: span.start, end: span.end, method: 'normalized', confidence: 0.9 };
    }
    var q = nQuote.split(' ').filter(Boolean);
    if (q.length < 3) return null;
    var t = nText.split(' ').filter(Boolean), best = null;
    for (var s = 0; s + q.length <= t.length; s++) {
      var same = 0;
      for (var k = 0; k < q.length; k++) if (t[s + k] === q[k]) same++;
      var ratio = same / q.length;
      if (!best || ratio > best.ratio) best = { s: s, ratio: ratio };
    }
    if (!best || best.ratio < 0.8) return null; // honest orphan
    var fspan = tokenSpan(text, best.s, q.length);
    return { start: fspan.start, end: fspan.end,
      method: 'fuzzy', confidence: Math.round(best.ratio * 100) / 100 };
  }
  function reanchorHighlights(highlights, chapterText) {
    var moved = 0, orphaned = [];
    var out = (Array.isArray(highlights) ? highlights : []).map(function (h) {
      var anchor = h && h.anchor && h.anchor.quote ? h.anchor
        : { quote: (h && h.text) || '', prefix: '', suffix: '', start: h && h.start };
      var hit = reanchor(anchor, chapterText);
      if (!hit) { orphaned.push(h && h.id); return Object.assign({}, h, { orphaned: true }); }
      moved++;
      return Object.assign({}, h, { start: hit.start, end: hit.end,
        orphaned: false, anchorMethod: hit.method, anchorConfidence: hit.confidence });
    });
    return { highlights: out, moved: moved, orphaned: orphaned };
  }
  /* Stored-highlight migration for one rendered chapter: re-anchor
     across passages, or keep + flag orphaned. Never guessed. */
  function migrateHighlights(highlights, passageTexts, location) {
    var texts = (Array.isArray(passageTexts) ? passageTexts : []).map(clampText);
    var offsets = [], joined = '';
    texts.forEach(function (t) { offsets.push(joined.length); joined += t + '\n\n'; });
    var moved = 0, orphaned = [], changed = false;
    var out = (Array.isArray(highlights) ? highlights : []).map(function (h) {
      if (!h || h.location !== location || !String(h.text || '').trim()) return h;
      var home = texts[h.paragraph] || '';
      var anchor = h.anchor && h.anchor.quote ? h.anchor
        : { quote: h.text, prefix: '', suffix: '', start: h.start };
      if (home.indexOf(anchor.quote) !== -1 && !h.orphaned) {
        if (h.anchor) return h;
        changed = true; // capture an anchor so the next re-flow can migrate
        var at = home.indexOf(anchor.quote);
        return Object.assign({}, h, { anchor: captureAnchor(home, at, at + anchor.quote.length) });
      }
      var hit = reanchor(anchor, joined);
      if (!hit) {
        if (!h.orphaned) changed = true;
        orphaned.push(h.id);
        return Object.assign({}, h, { orphaned: true });
      }
      var para = 0;
      for (var i = 0; i < texts.length; i++) if (offsets[i] <= hit.start) para = i;
      var start = hit.start - offsets[para], end = Math.min(texts[para].length, hit.end - offsets[para]);
      changed = true;
      if (para !== h.paragraph || start !== h.start || end !== h.end || h.orphaned) moved++;
      return Object.assign({}, h, { paragraph: para, start: start, end: end,
        orphaned: false, anchorMethod: hit.method, anchorConfidence: hit.confidence,
        anchor: captureAnchor(texts[para], start, end) });
    });
    return { highlights: out, moved: moved, orphaned: orphaned, changed: changed };
  }

  function parseAuthorNotes(raw) {
    if (typeof raw === 'string' && (raw.length > MAX_JSON ||
        (typeof TextEncoder !== 'undefined' &&
         new TextEncoder().encode(raw).length > MAX_JSON)))
      return { ok: false, reason: 'too-large', notes: [] };
    var data;
    try { data = typeof raw === 'string' ? JSON.parse(raw) : raw; }
    catch (e) { return { ok: false, reason: 'bad-json', notes: [] }; }
    var list = Array.isArray(data) ? data : (data && data.notes);
    if (!Array.isArray(list)) return { ok: false, reason: 'no-notes', notes: [] };
    if (list.length > MAX_NOTES * 4) return { ok: false, reason: 'too-large', notes: [] };
    var notes = [];
    for (var i = 0; i < list.length && notes.length < MAX_NOTES; i++) {
      var n = list[i] || {};
      var quote = String(n.quote || n.anchorQuote || '').trim().slice(0, 1000);
      var note = String(n.note || n.text || '').trim().slice(0, 4000);
      if (!quote || !note) continue;
      notes.push({ quote: quote, note: note,
        author: String(n.author || '').trim().slice(0, 120),
        chapter: String(n.chapter || '').trim().slice(0, 120) });
    }
    return { ok: notes.length > 0, reason: notes.length ? '' : 'empty',
      title: String((data && data.title) || '').slice(0, 200), notes: notes,
      dropped: list.length - notes.length };
  }
  function notesForPassage(notes, passage) {
    var p = norm(passage);
    if (!p) return [];
    return (Array.isArray(notes) ? notes : []).filter(function (n) {
      var q = norm(n.quote);
      return q && (p.indexOf(q) !== -1 || q.indexOf(p) !== -1);
    });
  }

  function libbyRoute(input) {
    input = input || {};
    var title = String(input.title || '').trim().slice(0, 200);
    var author = String(input.author || '').trim().slice(0, 120);
    var slug = String(input.librarySlug || '').trim().toLowerCase();
    var validSlug = /^[a-z0-9][a-z0-9-]{0,60}$/.test(slug) ? slug : '';
    var phrase = title ? '"' + title + '"' + (author ? ' ' + author : '') : '';
    return {
      url: validSlug ? 'https://libbyapp.com/library/' + validSlug : 'https://libbyapp.com/',
      librarySlug: validSlug, searchPhrase: phrase,
      steps: ['Open Libby and sign in there with your own library card.',
        phrase ? 'Search Libby for: ' + phrase : 'Search Libby for the title.',
        'Borrow or hold in Libby; the book stays in Libby (or Kindle where offered).',
        'Only import files you own or may keep DRM-free. Borrowed Libby books are never copied or DRM-stripped.']
    };
  }
  function borrowStatus(record, nowMs) {
    var now = Number(nowMs) || Date.now();
    var due = Number(record && record.dueAt) || 0;
    if (!due) return { state: 'hold', daysLeft: null };
    var days = Math.ceil((due - now) / 86400000);
    return { state: days < 0 ? 'overdue' : days <= 2 ? 'due-soon' : 'borrowed',
      daysLeft: days };
  }
  function cleanBorrows(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.map(function (b) {
      b = b || {};
      return { id: String(b.id || '').slice(0, 64),
        title: String(b.title || '').trim().slice(0, 200),
        author: String(b.author || '').trim().slice(0, 120),
        librarySlug: /^[a-z0-9][a-z0-9-]{0,60}$/.test(String(b.librarySlug || '').toLowerCase())
          ? String(b.librarySlug).toLowerCase() : '',
        dueAt: Number.isFinite(Number(b.dueAt)) && Number(b.dueAt) > 0 ? Number(b.dueAt) : 0,
        addedAt: Number(b.addedAt) || 0 };
    }).filter(function (b) { return b.title; }).slice(0, 100);
  }
  function addBorrow(list, input, nowMs) {
    var borrows = cleanBorrows(list);
    var title = String((input && input.title) || '').trim().slice(0, 200);
    if (!title) return { ok: false, reason: 'title-required', borrows: borrows };
    var dueAt = Number(input && input.dueAt) || 0;
    var now = Number(nowMs) || Date.now();
    var record = cleanBorrows([{ id: 'b' + now.toString(36) + borrows.length,
      title: title, author: input.author, librarySlug: input.librarySlug,
      dueAt: dueAt, addedAt: now }])[0];
    borrows.push(record);
    return { ok: true, record: record, borrows: borrows.slice(-100) };
  }
  function borrowList(list, nowMs) {
    return cleanBorrows(list).map(function (b) {
      return Object.assign({}, b, { status: borrowStatus(b, nowMs) });
    }).sort(function (a, b) {
      return (a.dueAt || Infinity) - (b.dueAt || Infinity);
    });
  }

  var CATEGORIES = ['profanity', 'violence', 'sexual', 'aiGenerated'];
  var ALLOWED = {
    text: ['show', 'mask', 'hide', 'label'],
    audio: ['play', 'mute', 'skip', 'label'],
    images: ['show', 'blur', 'hide', 'label']
  };
  var DEFAULT_CONTROLS = {
    text: { profanity: 'show', violence: 'show', sexual: 'show', aiGenerated: 'label' },
    audio: { profanity: 'play', violence: 'play', sexual: 'play', aiGenerated: 'label' },
    images: { profanity: 'show', violence: 'show', sexual: 'show', aiGenerated: 'label' },
    customWords: []
  };
  var WORDS = {
    profanity: ['damn', 'hell'],
    violence: ['bloodbath', 'massacre'],
    sexual: ['erotic'],
    aiGenerated: []
  };
  function cleanControls(raw) {
    var out = JSON.parse(JSON.stringify(DEFAULT_CONTROLS));
    if (!raw || typeof raw !== 'object') return out;
    ['text', 'audio', 'images'].forEach(function (kind) {
      CATEGORIES.forEach(function (cat) {
        var v = raw[kind] && raw[kind][cat];
        if (ALLOWED[kind].indexOf(v) !== -1) out[kind][cat] = v;
      });
    });
    if (Array.isArray(raw.customWords)) {
      out.customWords = raw.customWords.map(function (w) {
        return String(w || '').trim().toLowerCase().slice(0, 40);
      }).filter(Boolean).slice(0, 100);
    }
    return out;
  }
  function applyTextControls(text, controls) {
    var c = cleanControls(controls), out = clampText(text), masked = 0, hidden = false;
    CATEGORIES.forEach(function (cat) {
      var mode = c.text[cat];
      if (mode === 'show' || mode === 'label') return;
      WORDS[cat].forEach(function (w) {
        var re = new RegExp('\\b' + escRe(w) + '\\b', 'gi');
        if (mode === 'hide' && re.test(out)) hidden = true;
        out = out.replace(re, function (m) { masked++; return '•'.repeat(m.length); });
      });
    });
    c.customWords.forEach(function (w) {
      out = out.replace(new RegExp('\\b' + escRe(w) + '\\b', 'gi'),
        function (m) { masked++; return '•'.repeat(m.length); });
    });
    return { text: hidden ? '' : out, masked: masked, hidden: hidden };
  }
  /* Mute = pause; skip empties the source so narration advances. */
  function applyAudioControls(text, controls) {
    var c = cleanControls(controls), out = clampText(text), muted = 0, skipped = false;
    CATEGORIES.forEach(function (cat) {
      var mode = c.audio[cat];
      if (mode === 'play' || mode === 'label') return;
      WORDS[cat].forEach(function (w) {
        var re = new RegExp('\\b' + escRe(w) + '\\b', 'gi');
        if (mode === 'skip' && re.test(out)) skipped = true;
        out = out.replace(re, function () { muted++; return '…'; });
      });
    });
    c.customWords.forEach(function (w) {
      out = out.replace(new RegExp('\\b' + escRe(w) + '\\b', 'gi'),
        function () { muted++; return '…'; });
    });
    return { text: skipped ? '' : out, muted: muted, skipped: skipped };
  }
  function mediaAction(kind, tags, controls) {
    var c = cleanControls(controls), set = c[kind] || {};
    var list = Array.isArray(tags) ? tags : [];
    for (var i = 0; i < list.length; i++) {
      var mode = set[list[i]];
      if (mode && mode !== 'show' && mode !== 'play' && mode !== 'label') return mode;
    }
    if (list.indexOf('aiGenerated') !== -1 && set.aiGenerated === 'label') return 'label';
    return kind === 'audio' ? 'play' : 'show';
  }
  function tagsForBook(tags) {
    var map = { profanity: 'profanity', violence: 'violence', violent: 'violence',
      sexual: 'sexual', erotic: 'sexual', 'ai-generated': 'aiGenerated',
      'ai generated': 'aiGenerated', aigenerated: 'aiGenerated' };
    var out = [];
    (Array.isArray(tags) ? tags : []).forEach(function (t) {
      var cat = map[String(t || '').toLowerCase().trim()];
      if (cat && out.indexOf(cat) === -1) out.push(cat);
    });
    return out;
  }
  function imageAction(tags, altText, controls) {
    var cats = tagsForBook(tags);
    var alt = String(altText || '');
    CATEGORIES.forEach(function (cat) {
      if (WORDS[cat].some(function (w) {
        return new RegExp('\\b' + escRe(w) + '\\b', 'i').test(alt);
      }) && cats.indexOf(cat) === -1) cats.push(cat);
    });
    return mediaAction('images', cats, controls);
  }
  function filterCatalogue(items, controls) {
    var c = cleanControls(controls);
    return (Array.isArray(items) ? items : []).filter(function (item) {
      return tagsForBook(item && item.tags).every(function (tag) {
        return c.text[tag] !== 'hide' && c.images[tag] !== 'hide';
      });
    });
  }
  function readerPlan(passageTexts, controls, notes, bookTags) {
    var c = cleanControls(controls), cats = tagsForBook(bookTags);
    var bookHidden = cats.some(function (cat) { return c.text[cat] === 'hide'; });
    return (Array.isArray(passageTexts) ? passageTexts : []).map(function (text) {
      var applied = applyTextControls(text, c);
      return { text: applied.text, masked: applied.masked,
        hidden: applied.hidden || bookHidden,
        notes: notesForPassage(notes, text) };
    });
  }

  function yearReview(books, year, nowMs) {
    var y = Number(year) || new Date(Number(nowMs) || Date.now()).getFullYear();
    var start = new Date(y, 0, 1).getTime(), end = new Date(y + 1, 0, 1).getTime();
    var finished = [], pages = 0, highlights = 0, authors = {}, months = new Array(12).fill(0);
    (Array.isArray(books) ? books : []).forEach(function (b) {
      if (!b) return;
      highlights += Array.isArray(b.highlights) ? b.highlights.length : 0;
      var done = b.status === 'finished' || ((b.progress && b.progress.percent) || 0) >= 100;
      var d = b.finishedAt || b.lastRead;
      if (!done || !d || d < start || d >= end) return;
      finished.push(b);
      if (Number.isFinite(b.pages) && b.pages > 0) pages += b.pages;
      if (b.author) authors[b.author] = (authors[b.author] || 0) + 1;
      months[new Date(d).getMonth()]++;
    });
    var topAuthor = Object.keys(authors).sort(function (a, b) {
      return authors[b] - authors[a];
    })[0] || '';
    return { year: y, finished: finished.length, pages: pages,
      highlights: highlights, topAuthor: topAuthor, months: months,
      titles: finished.map(function (b) { return String(b.title || ''); }).slice(0, 50) };
  }

  var api = { captureAnchor: captureAnchor, reanchor: reanchor,
    reanchorHighlights: reanchorHighlights, migrateHighlights: migrateHighlights,
    parseAuthorNotes: parseAuthorNotes, notesForPassage: notesForPassage,
    libbyRoute: libbyRoute, borrowStatus: borrowStatus,
    cleanBorrows: cleanBorrows, addBorrow: addBorrow, borrowList: borrowList,
    cleanControls: cleanControls, applyTextControls: applyTextControls,
    applyAudioControls: applyAudioControls, mediaAction: mediaAction,
    tagsForBook: tagsForBook, imageAction: imageAction,
    filterCatalogue: filterCatalogue, readerPlan: readerPlan,
    yearReview: yearReview, DEFAULT_CONTROLS: DEFAULT_CONTROLS, MAX_JSON: MAX_JSON };
  root.CompetitorWatch = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  function store(key, value) {
    try {
      if (value === undefined) return JSON.parse(localStorage.getItem(key) || 'null');
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { return null; }
  }
  function loadControls() { return cleanControls(store('anfbooks.contentControls')); }
  function loadNotes() {
    var saved = store('anfbooks.authorNotes');
    return Array.isArray(saved) ? saved : [];
  }
  function loadBorrows() { return cleanBorrows(store('anfbooks.borrows')); }
  api.loadControls = loadControls;
  api.audioText = function (text) { return applyAudioControls(text, loadControls()).text; };

  var originals = new WeakMap(); // text node -> unmasked text
  var passageOriginal = new WeakMap(); // passage node -> unmasked text
  var lastReader = null; // {session, nodes}
  api.audioSource = function (selection, node) {
    var source = selection || (node && (passageOriginal.get(node) || node.textContent)) || '';
    return applyAudioControls(source, loadControls()).text;
  };
  api.anchorFor = function (node, span, text) {
    if (!node) return captureAnchor(text || '', 0, String(text || '').length);
    var full = passageOriginal.get(node) || node.textContent;
    if (span && Number.isInteger(span.start)) return captureAnchor(full, span.start, span.end);
    var at = full.indexOf(String(text || '').trim());
    return captureAnchor(full, Math.max(0, at), Math.max(0, at) + String(text || '').trim().length);
  };
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function restorePassage(node) {
    var walker = document.createTreeWalker(node, 4), t;
    while ((t = walker.nextNode())) if (originals.has(t)) t.data = originals.get(t);
    node.style.display = '';
  }
  function maskPassage(node, maskedText) {
    var walker = document.createTreeWalker(node, 4), t, offset = 0;
    var full = passageOriginal.get(node) || '';
    while ((t = walker.nextNode())) {
      if (!originals.has(t))
        originals.set(t, full.slice(offset, offset + t.data.length) || t.data);
      var original = originals.get(t);
      t.data = maskedText.slice(offset, offset + original.length);
      offset += original.length;
    }
  }
  function applyImage(img, action) {
    img.style.filter = action === 'blur' ? 'blur(14px)' : '';
    img.style.display = action === 'hide' ? 'none' : '';
    if (action === 'blur' || action === 'hide')
      img.title = 'Image ' + (action === 'blur' ? 'blurred' : 'hidden') + ' by your content controls';
  }
  function applyReaderControls(session, nodes) {
    var controls = loadControls(), notes = loadNotes();
    var texts = nodes.map(function (n) {
      if (!passageOriginal.has(n)) passageOriginal.set(n, n.textContent);
      return passageOriginal.get(n);
    });
    var plan = readerPlan(texts, controls, notes, session && session.tags);
    var content = document.getElementById('reader-content');
    if (content) content.querySelectorAll('.cw-author-note,.cw-hidden-note,.cw-label')
      .forEach(function (n) { n.remove(); });
    nodes.forEach(function (node, i) {
      restorePassage(node);
      if (plan[i].hidden) {
        node.style.display = 'none';
        node.after(el('p', 'cw-hidden-note',
          'Passage hidden by your content controls.'));
      } else if (plan[i].masked) maskPassage(node, plan[i].text);
      plan[i].notes.forEach(function (n) {
        var aside = el('aside', 'cw-author-note',
          'Author note' + (n.author ? ' — ' + n.author : '') + ': ' + n.note);
        aside.style.cssText = 'border-left:3px solid currentColor;padding:.4em .8em;margin:.6em 0;opacity:.92';
        node.after(aside);
      });
    });
    if (content) {
      content.querySelectorAll('img').forEach(function (img) {
        applyImage(img, imageAction(session && session.tags, img.alt, controls));
      });
      var cats = tagsForBook(session && session.tags);
      if (cats.indexOf('aiGenerated') !== -1 &&
          (controls.text.aiGenerated === 'label' || controls.images.aiGenerated === 'label')) {
        var banner = el('p', 'cw-label',
          'Tagged AI-generated in metadata (tag label, not AI detection).');
        content.prepend(banner);
      }
    }
    return plan;
  }
  api.applyReaderControls = applyReaderControls;
  api.readerRendered = function (session, nodes, save) {
    if (!session || !nodes || !nodes.length) return null;
    lastReader = { session: session, nodes: nodes };
    var texts = nodes.map(function (n) { return n.textContent; });
    var result = migrateHighlights(session.highlights || [], texts, session.location);
    if (result.changed) {
      session.highlights = result.highlights;
      if (typeof save === 'function') save();
    }
    var receipt = (result.moved || result.orphaned.length)
      ? 'Smart highlights: ' + result.moved + ' re-anchored to their quote' +
        (result.orphaned.length
          ? ', ' + result.orphaned.length + ' orphaned (kept, not guessed)' : '') + '.'
      : '';
    queueMicrotask(function () {
      if (!lastReader || lastReader.nodes !== nodes) return;
      applyReaderControls(session, nodes);
      if (receipt) {
        var msg = document.getElementById('reader-message');
        if (msg) msg.textContent = receipt;
      }
    });
    return result;
  };
  api.decorateBook = function (button, book) {
    if (!button || !book) return;
    var controls = loadControls();
    var img = button.querySelector('img');
    if (img) applyImage(img, imageAction(book.tags, img.alt, controls));
    if (tagsForBook(book.tags).indexOf('aiGenerated') !== -1 &&
        controls.images.aiGenerated === 'label')
      button.appendChild(el('span', 'cw-ai-label', 'AI-generated (tag)'));
  };

  function field(labelText, input) {
    input.style.maxWidth = '100%'; input.style.boxSizing = 'border-box';
    var wrap = el('label', '', labelText + ' ');
    wrap.appendChild(input);
    return wrap;
  }
  function buildPanel() {
    var dlg = el('dialog'); dlg.id = 'competitor-watch-dialog';
    dlg.setAttribute('aria-label', 'Highlights, author notes, Libby, content controls and year review');
    dlg.style.cssText = 'width:min(660px,94vw);box-sizing:border-box';
    var box = el('div');
    box.style.cssText = 'max-height:85vh;overflow:auto;display:grid;gap:14px;padding:8px;box-sizing:border-box';
    box.appendChild(el('h2', '', 'Reading tools'));
    var out = el('p', '', ''); out.id = 'cw-receipt'; out.setAttribute('aria-live', 'polite');
    box.appendChild(out);

    // Smart highlights (stored ones migrate automatically in the reader)
    var quote = el('input'); quote.placeholder = 'Highlight quote';
    var chapter = el('textarea'); chapter.placeholder = 'Paste the re-imported chapter text'; chapter.rows = 4;
    var reBtn = el('button', 'secondary', 'Re-anchor highlight');
    reBtn.onclick = function () {
      var hit = reanchor({ quote: quote.value, prefix: '', suffix: '' }, chapter.value);
      out.textContent = hit
        ? 'Re-anchored by ' + hit.method + ' at characters ' + hit.start + '–' + hit.end +
          ' (confidence ' + hit.confidence + '): “' + chapter.value.slice(hit.start, hit.end) + '”'
        : 'Orphaned: that quote was not found in this text. The highlight is kept, not guessed.';
    };
    box.append(el('h3', '', 'Smart highlights'),
      el('p', '', 'Saved highlights re-anchor automatically when a chapter opens; orphans are kept and reported.'),
      field('Quote', quote), field('New chapter text', chapter), reBtn);

    // Author Notes: saved pack loads on open and surfaces in the reader
    var savedNotes = loadNotes();
    var notesIn = el('textarea'); notesIn.rows = 4;
    notesIn.placeholder = '{"title":"…","notes":[{"quote":"…","note":"…","author":"…"}]}';
    var notesState = el('p', '', savedNotes.length
      ? savedNotes.length + ' author note(s) saved; they appear beside matching reader passages.'
      : 'No author notes saved yet. Import a pack to see notes beside matching passages.');
    var passage = el('textarea'); passage.rows = 3; passage.placeholder = 'Passage you are reading';
    var notesBtn = el('button', 'secondary', 'Import pack / show notes for passage');
    notesBtn.onclick = function () {
      var notes = savedNotes;
      if (notesIn.value.trim()) {
        var pack = parseAuthorNotes(notesIn.value);
        if (!pack.ok) {
          out.textContent = 'Author Notes pack not imported (' + pack.reason +
            (pack.reason === 'too-large' ? ': packs are capped at 256 KB' : '') + ').';
          return;
        }
        notes = pack.notes; savedNotes = notes;
        store('anfbooks.authorNotes', notes);
        notesState.textContent = notes.length +
          ' author note(s) saved; they appear beside matching reader passages.';
        if (lastReader) applyReaderControls(lastReader.session, lastReader.nodes);
      }
      var found = notesForPassage(notes, passage.value);
      out.textContent = notes.length + ' author note(s) saved. ' +
        (found.length ? found.map(function (n) {
          return (n.author ? n.author + ': ' : '') + n.note;
        }).join(' | ') : 'No author note is anchored to this passage.');
    };
    var notesClear = el('button', 'secondary', 'Clear saved author notes');
    notesClear.onclick = function () {
      savedNotes = []; store('anfbooks.authorNotes', []);
      notesState.textContent = 'Saved author notes cleared.';
      if (lastReader) applyReaderControls(lastReader.session, lastReader.nodes);
    };
    box.append(el('h3', '', 'Author Notes'), notesState,
      field('Notes pack (JSON, max 256 KB)', notesIn),
      field('Passage', passage), notesBtn, notesClear);

    // Libby route + borrow tracker
    var lTitle = el('input'); lTitle.placeholder = 'Title';
    var lAuthor = el('input'); lAuthor.placeholder = 'Author';
    var lSlug = el('input'); lSlug.placeholder = 'Library slug (optional, from your Libby library page)';
    var lDue = el('input'); lDue.type = 'date'; lDue.setAttribute('aria-label', 'Due date');
    var lBtn = el('button', 'secondary', 'Build Libby route');
    var lLink = el('a', '', ''); lLink.target = '_blank'; lLink.rel = 'noopener noreferrer';
    lBtn.onclick = function () {
      var r = libbyRoute({ title: lTitle.value, author: lAuthor.value, librarySlug: lSlug.value });
      lLink.href = r.url; lLink.textContent = 'Open Libby catalogue: ' + r.url;
      out.textContent = r.steps.join(' ');
    };
    var borrowHost = el('div'); borrowHost.id = 'cw-borrows';
    function renderBorrows() {
      borrowHost.replaceChildren(el('h4', '', 'Borrow tracker'));
      var list = borrowList(loadBorrows());
      if (!list.length) {
        borrowHost.appendChild(el('p', '', 'No borrows tracked yet. Add one with its due date.'));
        return;
      }
      list.forEach(function (b) {
        var row = el('p', '');
        var due = b.dueAt ? new Date(b.dueAt).toLocaleDateString() : 'no due date (hold)';
        var state = b.status.state + (b.status.daysLeft == null ? ''
          : b.status.daysLeft < 0 ? ' by ' + (-b.status.daysLeft) + ' day(s)'
          : ', ' + b.status.daysLeft + ' day(s) left');
        row.textContent = b.title + (b.author ? ' — ' + b.author : '') +
          ' · due ' + due + ' · ' + state + ' ';
        var done = el('button', 'secondary', 'Returned / remove');
        done.onclick = function () {
          store('anfbooks.borrows',
            loadBorrows().filter(function (x) { return x.id !== b.id; }));
          renderBorrows();
          out.textContent = 'Removed “' + b.title + '” from the borrow tracker.';
        };
        row.appendChild(done);
        borrowHost.appendChild(row);
      });
    }
    var borrowBtn = el('button', 'secondary', 'Track this borrow');
    borrowBtn.onclick = function () {
      var dueAt = lDue.value ? new Date(lDue.value + 'T12:00:00').getTime() : 0;
      var result = addBorrow(loadBorrows(), { title: lTitle.value,
        author: lAuthor.value, librarySlug: lSlug.value, dueAt: dueAt });
      if (!result.ok) { out.textContent = 'Enter a title to track a borrow.'; return; }
      store('anfbooks.borrows', result.borrows);
      renderBorrows();
      var s = borrowStatus(result.record);
      out.textContent = 'Tracking “' + result.record.title + '” — ' + s.state +
        (s.daysLeft == null ? ' (no due date yet)' : ', ' + s.daysLeft + ' day(s) left') + '.';
    };
    box.append(el('h3', '', 'Borrow with Libby'), field('Title', lTitle),
      field('Author', lAuthor), field('Library', lSlug), field('Due date', lDue),
      lBtn, lLink, borrowBtn, borrowHost);
    renderBorrows();

    // Content controls: full granular grid, applied to the open reader
    var controls = loadControls(), selects = {};
    box.append(el('h3', '', 'Content controls'),
      el('p', '', 'Reader mask/hide, narration mute/skip, image blur/hide. Word lists/tags only — not AI detection.'));
    ['text', 'audio', 'images'].forEach(function (kind) {
      CATEGORIES.forEach(function (cat) {
        var sel = el('select');
        ALLOWED[kind].forEach(function (v) {
          var o = el('option', '', v); o.value = v; sel.appendChild(o);
        });
        sel.value = controls[kind][cat];
        selects[kind + '.' + cat] = sel;
        box.appendChild(field(kind + ' · ' + cat, sel));
      });
    });
    var custom = el('input');
    custom.placeholder = 'Custom words to mask/mute, comma-separated';
    custom.value = controls.customWords.join(', ');
    var sample = el('textarea'); sample.rows = 3; sample.placeholder = 'Text to check against your controls';
    var cBtn = el('button', 'secondary', 'Save controls and apply');
    cBtn.onclick = function () {
      Object.keys(selects).forEach(function (k) {
        var parts = k.split('.'); controls[parts[0]][parts[1]] = selects[k].value;
      });
      controls.customWords = custom.value.split(',');
      controls = cleanControls(controls);
      store('anfbooks.contentControls', controls);
      if (lastReader) applyReaderControls(lastReader.session, lastReader.nodes);
      var r = applyTextControls(sample.value, controls);
      var a = applyAudioControls(sample.value, controls);
      out.textContent = 'Controls saved on this device and applied to the open reader. ' +
        'Word-list masking is not AI detection. ' +
        (r.hidden ? 'This text is hidden by your controls.'
          : 'Masked ' + r.masked + ' word(s): ' + r.text) +
        (a.skipped ? ' Narration would skip this passage.'
          : a.muted ? ' Narration would mute ' + a.muted + ' word(s).' : '');
    };
    box.append(field('Custom words', custom), field('Sample text', sample), cBtn);

    // Year review: aggregator over the live library + spoken stats
    var yBtn = el('button', 'secondary', 'My year in review');
    yBtn.onclick = function () {
      var parts = [];
      if (typeof root.yearReviewData === 'function') {
        var r = root.yearReviewData();
        if (r) parts.push(r.year + ': ' + r.finished + ' book(s) finished, ' +
          r.pages + ' pages, ' + r.highlights + ' highlights' +
          (r.topAuthor ? ', most-read author ' + r.topAuthor : '') +
          (r.titles.length ? '. Finished: ' + r.titles.join('; ') : '') + '.');
      }
      ['booksFinishedThisYear', 'pagesReadThisYear', 'readingStreak'].forEach(function (name) {
        if (typeof root[name] === 'function') parts.push(root[name]());
      });
      out.textContent = parts.length ? parts.join(' ')
        : 'Year review needs the library loaded first.';
    };
    box.append(el('h3', '', 'Year in review'), yBtn);
    var close = el('button', 'secondary', 'Close');
    close.onclick = function () { dlg.close(); };
    box.appendChild(close);
    dlg.appendChild(box);
    document.body.appendChild(dlg);
    return dlg;
  }
  function wire() {
    var host = document.querySelector('.sidebar-bottom');
    if (!host || document.getElementById('competitor-watch-open')) return;
    var btn = el('button', 'text-button', '✦ Reading tools');
    btn.id = 'competitor-watch-open'; btn.type = 'button';
    var dlg = null;
    btn.onclick = function () {
      if (!dlg) dlg = buildPanel();
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else dlg.setAttribute('open', '');
    };
    host.appendChild(btn);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wire);
  } else wire();
})(typeof window !== 'undefined' ? window : globalThis);
