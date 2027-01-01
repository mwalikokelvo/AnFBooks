/* Safe routes: clean links + honest article import.
   Clean-link strips tracking parameters, keeping functional ones.
   Article import parses HTML as text only: page scripts never run, and a
   paywalled page fails honestly instead of being bypassed. Source link
   (cleaned) and date are kept with the text. Original code, no deps. */
(function (root) {
  'use strict';
  // Invisible/format characters (zero-width, bidi controls, tag
  // characters, variation selectors, soft hyphen, BOM): stripped from
  // imported text, and a source host carrying them is refused below.
  var INVISIBLE = /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff0-\ufff8]|\udb40[\udc00-\udfff]/g;
  function stripInvisible(text) { return String(text == null ? '' : text).replace(INVISIBLE, ''); }
  // RFC 3492 punycode decode for one label, so an encoded look-alike
  // host (xn--...) is judged on the characters it displays as, not
  // waved through because the raw label is plain ASCII.
  function punyDecode(label) {
    var body = label.slice(4), out = [], i, n = 128, idx = 0, bias = 72;
    var basic = body.lastIndexOf('-');
    var rest = basic < 0 ? body : body.slice(basic + 1);
    if (basic > 0) for (i = 0; i < basic; i++) out.push(body.charCodeAt(i));
    var adapt = function (delta, num, first) {
      delta = first ? Math.floor(delta / 700) : delta >> 1;
      delta += Math.floor(delta / num);
      var k = 0;
      while (delta > 455) { delta = Math.floor(delta / 35); k += 36; }
      return k + Math.floor(37 * delta / (delta + 38));
    };
    var digit = function (c) {
      if (c >= 48 && c <= 57) return c - 22;
      if (c >= 65 && c <= 90) return c - 65;
      if (c >= 97 && c <= 122) return c - 97;
      return 36;
    };
    var pos = 0;
    while (pos < rest.length) {
      var old = idx, w = 1;
      for (var k = 36; ; k += 36) {
        if (pos >= rest.length) return '';
        var d = digit(rest.charCodeAt(pos++));
        if (d >= 36) return '';
        idx += d * w;
        var t = k <= bias ? 1 : (k >= bias + 26 ? 26 : k - bias);
        if (d < t) break;
        w *= 36 - t;
        if (idx > 0x10ffff) return '';
      }
      var len = out.length + 1;
      bias = adapt(idx - old, len, old === 0);
      if (Math.floor(idx / len) > 0x10ffff - n) return '';
      n += Math.floor(idx / len);
      idx %= len;
      out.splice(idx, 0, n);
      idx++;
    }
    return String.fromCodePoint.apply(null, out);
  }
  var SCRIPTS = [
    ['latin', /[A-Za-z\u00c0-\u024f]/], ['cyrillic', /[\u0400-\u04ff]/],
    ['greek', /[\u0370-\u03ff]/], ['armenian', /[\u0530-\u058f]/],
    ['georgian', /[\u10a0-\u10ff]/], ['hebrew', /[\u0590-\u05ff]/],
    ['arabic', /[\u0600-\u06ff]/],
    // Han + kana legitimately mix in one Japanese label: one group.
    ['cjk', /[\u3040-\u30ff\u3400-\u9fff]/], ['hangul', /[\uac00-\ud7af]/]
  ];
  // Homograph guard for a source link: a host label mixing scripts
  // (Latin + Cyrillic look-alike letters is the classic), fullwidth
  // host characters, invisible characters in the host, or embedded
  // credentials (real-host@look-alike) is refused, never cleaned
  // into something that looks trusted. A single-script
  // internationalised host, raw or punycode, still passes.
  function inspectSourceLink(raw) {
    var text = String(raw || '').trim();
    var authority = (text.match(/^[a-z][a-z0-9+.-]*:\/\/([^/?#]*)/i) || [])[1] || '';
    if (stripInvisible(authority) !== authority) return { ok: false, reason: 'suspicious-source' };
    var u;
    try { u = new URL(stripInvisible(text)); } catch (e) { return { ok: false, reason: 'bad-source' }; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false, reason: 'bad-source' };
    if (u.username || u.password) return { ok: false, reason: 'suspicious-source', host: u.hostname };
    var host = authority.slice(authority.lastIndexOf('@') + 1).replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
    try { host = decodeURIComponent(host); } catch (e) { /* judged as written */ }
    if (/[\uff01-\uff5e]/.test(host)) return { ok: false, reason: 'suspicious-source', host: u.hostname };
    var labels = host.split('.');
    for (var i = 0; i < labels.length; i++) {
      var label = labels[i].toLowerCase();
      if (label.indexOf('xn--') === 0) {
        label = punyDecode(label);
        if (!label) return { ok: false, reason: 'suspicious-source', host: u.hostname };
      }
      var seen = SCRIPTS.filter(function (pair) { return pair[1].test(label); });
      if (seen.length > 1) return { ok: false, reason: 'suspicious-source', host: u.hostname };
    }
    return { ok: true, host: u.hostname };
  }
  var TRACKERS = { fbclid:1, gclid:1, dclid:1, msclkid:1, mc_cid:1, mc_eid:1,
    igshid:1, si:1, feature:1, ref_src:1, ref_url:1, yclid:1, twclid:1 };
  function cleanLink(raw) {
    if (!inspectSourceLink(raw).ok) return '';
    var u;
    try { u = new URL(stripInvisible(String(raw || '').trim())); } catch (e) { return ''; }
    var drop = [];
    u.searchParams.forEach(function (_v, k) {
      var key = k.toLowerCase();
      if (TRACKERS[key] || key.indexOf('utm_') === 0) drop.push(k);
    });
    drop.forEach(function (k) { u.searchParams.delete(k); });
    return u.toString();
  }
  function textOf(html) {
    return String(html || '')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&#39;|&apos;/gi, "'")
      .replace(/&quot;/gi, '"')
      .replace(/&#(x[0-9a-f]+|\d+);/gi, function (_m, code) {
        var n = code[0] === 'x' || code[0] === 'X' ? parseInt(code.slice(1), 16) : Number(code);
        return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
      })
      .replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
  }
  var PAYWALL = /subscribe to (continue|read)|this (article|content) is (for|available to) subscribers|paywall|sign in to continue reading|you have reached your (free )?article limit/i;
  function extractArticle(html, sourceUrl) {
    if (inspectSourceLink(sourceUrl).reason === 'suspicious-source') {
      return { ok: false, reason: 'suspicious-source',
        message: 'That source address looks like a look-alike (mixed-script or disguised host), so it was not imported. Type the address of the real site yourself, or import a file you own.' };
    }
    var source = cleanLink(sourceUrl);
    if (!source) return { ok: false, reason: 'bad-source', message: 'That link is not a web page we can import.' };
    var raw = String(html || '');
    if (PAYWALL.test(textOf(raw))) {
      return { ok: false, reason: 'paywalled', source: source,
        message: 'This page is behind a paywall, so it was not imported. Open it at the source with your own subscription, or import a file you own.' };
    }
    var title = textOf((raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
    var date = (raw.match(/<meta[^>]+(?:article:published_time|datePublished)[^>]+content=["']([^"']+)["']/i) || [])[1] || '';
    var paras = [];
    var re = /<p[^>]*>([\s\S]*?)<\/p>/gi, m;
    while ((m = re.exec(raw)) && paras.length < 500) {
      var t = textOf(m[1]);
      if (t.length >= 40) paras.push(t);
    }
    if (!paras.length) return { ok: false, reason: 'no-article', source: source,
      message: 'No article text was found on that page, so nothing was imported.' };
    return { ok: true, title: title || 'Untitled article', date: date,
      source: source, paragraphs: paras };
  }
  // Reading handoff, restored on reopen from what the library
  // already holds: exact place in the half-finished chapter, open
  // questions from the book's notes, the next three reads, and this
  // session's failed imports with why. Nothing invented.
  function readingHandoff(books, failedImports) {
    var list = Array.isArray(books) ? books : [];
    var recent = list.filter(function (b) {
      return b && b.lastRead && b.status !== 'finished' && (!b.progress || b.progress.percent !== 100);
    }).sort(function (a, b) { return b.lastRead - a.lastRead; })[0];
    if (!recent) return 'You have no books in progress.';
    var by = recent.author && recent.author !== 'Unknown author' ? ' by ' + recent.author : '';
    var parts = ['You were reading ' + recent.title + by + ', ' +
      Math.round((recent.progress && recent.progress.percent) || 0) + ' percent read.'];
    var place = recent.progress || {};
    if (Number.isSafeInteger(place.location)) {
      parts.push('You stopped in chapter ' + (place.location + 1) +
        (Number.isSafeInteger(place.paragraph) ? ', passage ' + (place.paragraph + 1) : '') + '.');
    }
    var notes = String(recent.notes || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    var questions = notes.filter(function (l) { return l.endsWith('?'); }).slice(-3);
    if (questions.length) parts.push('Open questions: ' + questions.join(' '));
    else if (notes.length) parts.push('Latest note: ' + notes[notes.length - 1]);
    var next = list.filter(function (b) {
      return b && b !== recent && b.status !== 'finished' && (!b.progress || b.progress.percent !== 100);
    }).sort(function (a, b) {
      return (b.lastRead || 0) - (a.lastRead || 0) || (b.added || 0) - (a.added || 0);
    }).slice(0, 3).map(function (b) { return b.title; });
    if (next.length) parts.push('Next reads: ' + next.join('; ') + '.');
    var failed = Array.isArray(failedImports) ? failedImports : [];
    if (failed.length) {
      parts.push('Failed imports: ' + failed.map(function (f) {
        return f.name + ' — ' + f.message;
      }).join('; '));
    }
    return parts.join(' ');
  }
  function failedImports(failed) {
    return (Array.isArray(failed) ? failed : []).slice(0, 10).map(function (f) {
      return { name: f.file.name, message: f.message };
    });
  }
  // Handoff globals for the app shell (keeps eager app.js lean):
  // the button calls readingHandoff(), import records failures here,
  // lock clears them. Books are read at call time, never captured.
  root.lastFailedImports = root.lastFailedImports || [];
  root.readingHandoff = function () {
    return readingHandoff(typeof books !== 'undefined' ? books : [], root.lastFailedImports);
  };
  var api = { cleanLink: cleanLink, extractArticle: extractArticle, inspectSourceLink: inspectSourceLink, stripInvisible: stripInvisible, readingHandoff: readingHandoff, failedImports: failedImports };
  if (typeof module !== 'undefined') module.exports = api;
  root.ThingsSafeLinks = api;
})(typeof window !== 'undefined' ? window : globalThis);
