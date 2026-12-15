/* Safe routes: clean links + honest article import.
   Clean-link strips tracking parameters, keeping functional ones.
   Article import parses HTML as text only: page scripts never run, and a
   paywalled page fails honestly instead of being bypassed. Source link
   (cleaned) and date are kept with the text. Original code, no deps. */
(function (root) {
  'use strict';
  var TRACKERS = { fbclid:1, gclid:1, dclid:1, msclkid:1, mc_cid:1, mc_eid:1,
    igshid:1, si:1, feature:1, ref_src:1, ref_url:1, yclid:1, twclid:1 };
  function cleanLink(raw) {
    var u;
    try { u = new URL(String(raw || '').trim()); } catch (e) { return ''; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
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
      .replace(/&quot;/gi, '"').replace(/\s+/g, ' ').trim();
  }
  var PAYWALL = /subscribe to (continue|read)|this (article|content) is (for|available to) subscribers|paywall|sign in to continue reading|you have reached your (free )?article limit/i;
  function extractArticle(html, sourceUrl) {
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
  var api = { cleanLink: cleanLink, extractArticle: extractArticle };
  if (typeof module !== 'undefined') module.exports = api;
  root.ThingsSafeLinks = api;
})(typeof window !== 'undefined' ? window : globalThis);
