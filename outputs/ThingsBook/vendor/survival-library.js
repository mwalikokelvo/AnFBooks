/* Offline survival library: planner + browser (original).
   Lesson adopted Dec 26, 2026 from studying Lastbook (MIT desktop app;
   patterns only, no code, content, packs or wording copied, nothing
   downloaded from it): guides first, a catalogue of manuals / books /
   videos / encyclopedias / maps, pack tiers sized to real storage,
   a region map pack the person picks (never location-detected),
   planned local AI with verified citations, gaps named out loud, and
   checked files swapped in only after verification.
   Honest limits: this app downloads nothing and bundles no survival
   content. It plans and browses catalogue records for material the user
   owns or legally obtains themselves, and says so. No file verification or
   passage extraction is connected here. No network, no ports,
   no telemetry, no account. Lazy-loaded on first use. */
(function (root) {
  'use strict';

  var TOPICS = [
    ['hurt', 'Hurt / first aid'], ['water', 'Water'], ['food', 'Food'],
    ['grow', 'Growing food'], ['preserve', 'Preserving food'],
    ['shelter', 'Shelter'], ['power', 'Power & energy'],
    ['repair', 'Repair & tools'], ['sanitation', 'Sanitation'],
    ['health', 'Health & care'], ['comms', 'Communication'],
    ['disaster', 'Disaster response'], ['land', 'Land & weather'],
    ['care', 'Care for others']
  ];
  var KINDS = ['guide', 'manual', 'book', 'video', 'encyclopedia', 'map'];

  /* Planning tiers. Sizes are targets for the user's own legally held
     material, in the same classes as published offline-library packs
     (small ~8 GB, medium ~68 GB, all ~388 GB) plus a pocket tier for
     a phone. Nothing here is a download; the app fetches nothing. */
  var TIERS = [
    { id: 'pocket', name: 'Pocket', gb: 2, holds: 'Guides, first-aid/water/food mini-manuals, a small encyclopedia slice, base map. Fits a phone.' },
    { id: 'small', name: 'Small', gb: 7.7, holds: 'Guides + the manuals they point to, a few dozen essential videos, medical + practical encyclopedias, base map.' },
    { id: 'medium', name: 'Medium', gb: 67.5, holds: 'Every manual, hundreds of videos in the urgent topics, three encyclopedias, one detailed region map.' },
    { id: 'all', name: 'All', gb: 387.9, holds: 'The whole catalogue: thousands of videos, full encyclopedia set, whole-country detailed maps. Needs a big drive.' }
  ];
  var ADDONS = [
    { id: 'extra-video', name: 'Extra video set', gb: 93.1, note: 'Optional add-on pack; merges into the catalogue by id, removable the same way.' },
    { id: 'field-video', name: 'Field-skills video set', gb: 4.6, note: 'Optional add-on pack; same merge/remove rule.' }
  ];
  /* Map packs replace, never merge: one detailed region at a time on
     top of the base map. Sizes are planning estimates; the real pack
     size is whatever the user's chosen source publishes. */
  var MAP_PACKS = [
    { id: 'base', name: 'Base map only', gb: 1.4, layers: ['world + country outline', 'major roads', 'place names'] },
    { id: 'region', name: 'One region / state (you pick it)', gb: 2.9, layers: ['local streets', 'buildings', 'terrain', 'water points', 'medical & shelter points', 'offline address search in that region'] },
    { id: 'country', name: 'Whole country detailed', gb: 80.5, layers: ['local streets everywhere', 'terrain', 'water / help / resource points', 'address search'] }
  ];

  /* Local AI, honestly sized. The studied app offers a 26B model
     (~17 GB download, ~18 GB memory) — that does not fit an 8 GB
     laptop or a phone, so this planner budgets for smaller models.
     These are planning choices only; this panel cannot run a model
     or retrieve verified library passages. */
  var MODELS = [
    { id: 'gemma-4b', name: 'Gemma 4B-class (default phone brain)', gb: 2.6, ramGb: 4, note: 'Budget estimate only. No model download or verified passage search here.' },
    { id: 'qwen3-1.7b', name: 'Qwen3 1.7B (small option)', gb: 1.1, ramGb: 2.5, note: 'Smaller budget estimate; not a measured device requirement.' },
    { id: 'none', name: 'No model — search only', gb: 0, ramGb: 0, note: 'Catalogue title search does not require a model.' }
  ];

  function clean(s, n) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n || 200); }
  function num(v, lo, hi) { var n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo; }

  function normalizeEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var title = clean(raw.title);
    if (!title) return null;
    var kind = KINDS.indexOf(raw.kind) >= 0 ? raw.kind : 'book';
    var topic = TOPICS.some(function (t) { return t[0] === raw.topic; }) ? raw.topic : '';
    // An expected digest is metadata, not a comparison against file bytes.
    var sha = typeof raw.sha256 === 'string' ? raw.sha256.toLowerCase() : '';
    return {
      id: clean(raw.id, 80) || (kind + ':' + title.toLowerCase()),
      title: title, kind: kind, topic: topic,
      sizeMB: num(raw.sizeMB, 0, 1e6),
      pages: Math.round(num(raw.pages, 0, 1e6)),
      source: clean(raw.source), licence: clean(raw.licence, 120),
      sha256: sha.length === 64 && /^[0-9a-f]{64}$/.test(sha) ? sha : '',
      present: raw.present === true,
      excerpt: clean(raw.excerpt, 2000),
      moments: (Array.isArray(raw.moments) ? raw.moments : []).slice(0, 50).filter(function (m) {
        return m && Number.isSafeInteger(m.atSeconds) && m.atSeconds >= 0 && m.atSeconds <= 1e6;
      }).map(function (m) {
        return { name: clean(m.name, 80), atSeconds: m.atSeconds };
      }).filter(function (m) { return m.name; })
    };
  }
  function normalizeCatalogue(raw) {
    var seen = {}, out = [];
    (Array.isArray(raw) ? raw : []).forEach(function (r) {
      var e = normalizeEntry(r);
      if (e && !seen[e.id]) { seen[e.id] = 1; out.push(e); }
    });
    return out.slice(0, 20000);
  }
  /* The user's own books join the catalogue as book entries. */
  function booksToEntries(books) {
    return normalizeCatalogue((Array.isArray(books) ? books : []).map(function (b) {
      return { title: b && b.title, kind: 'book', sizeMB: (Number(b && b.size) || 0) / 1048576,
        pages: b && b.pages, excerpt: b && b.excerpt, source: 'This library' };
    }));
  }
  function searchCatalogue(entries, query, kind, topic) {
    var q = clean(query).toLowerCase();
    return normalizeCatalogue(entries).filter(function (e) {
      return (!kind || e.kind === kind) && (!topic || e.topic === topic) &&
        (!q || (e.title + ' ' + e.excerpt).toLowerCase().indexOf(q) >= 0);
    });
  }
  /* Guides first: catalogue records by topic, not verified coverage. */
  function guideShelf(entries) {
    var list = normalizeCatalogue(entries);
    return TOPICS.map(function (t) {
      var records = list.filter(function (e) { return e.topic === t[0]; });
      return { topic: t[0], name: t[1], records: records,
        gap: records.length ? '' : 'No catalogue record for ' + t[1] + ' yet — gather material you own while internet works.' };
    });
  }
  function gaps(entries) {
    return guideShelf(entries).filter(function (g) { return g.gap; })
      .map(function (g) { return g.name; });
  }

  /* Pack planner: largest tier that fits free space after the map
     pack, the chosen model, add-ons and a headroom reserve. */
  function planPack(opts) {
    opts = opts || {};
    var freeGb = num(opts.freeGb, 0, 1e6);
    var reservePct = num(opts.reservePct == null ? 10 : opts.reservePct, 0, 90);
    var map = MAP_PACKS.filter(function (m) { return m.id === opts.mapId; })[0] || MAP_PACKS[0];
    var model = MODELS.filter(function (m) { return m.id === opts.modelId; })[0] || MODELS[0];
    var addons = ADDONS.filter(function (a) { return (opts.addonIds || []).indexOf(a.id) >= 0; });
    var fixedGb = map.gb + model.gb + addons.reduce(function (n, a) { return n + a.gb; }, 0);
    var usable = freeGb * (1 - reservePct / 100);
    var fits = TIERS.filter(function (t) { return t.gb + fixedGb <= usable; });
    var tier = fits.length ? fits[fits.length - 1] : null;
    var totalGb = tier ? tier.gb + fixedGb : fixedGb;
    return {
      freeGb: freeGb, reservePct: reservePct, usableGb: Math.round(usable * 10) / 10,
      map: map, model: model, addons: addons, tier: tier,
      totalGb: Math.round(totalGb * 10) / 10,
      headroomGb: Math.round((freeGb - totalGb) * 10) / 10,
      region: clean(opts.region, 80),
      verdict: !tier
        ? 'Even the Pocket tier plus map and model (' + (TIERS[0].gb + fixedGb).toFixed(1) +
          ' GB) does not fit ' + freeGb + ' GB free with ' + reservePct + '% kept back. Free space, drop the model, or use the base map only.'
        : tier.name + ' tier fits: about ' + totalGb.toFixed(1) + ' GB of ' + freeGb +
          ' GB free (' + tier.gb + ' library + ' + map.gb + ' map + ' + model.gb + ' model' +
          (addons.length ? ' + add-ons' : '') + '), keeping ' + reservePct + '% back. ' +
          'This app downloads nothing — gather material you own or may legally keep, check each licence, then verify offline.',
      nextStep: !tier ? 'Free space or shrink the fixed parts first.'
        : 'Gather the ' + tier.name + ' material, record each item below with its source and licence, verify checksums, then test with Wi-Fi off.'
    };
  }

  /* The catalogue has metadata, not retrieved source passages. Neither a
     declared checksum/presence nor an excerpt/page/moment is evidence of
     the corresponding file and location. No citation or answer can be
     issued here. Offer title matches only as navigation, not as evidence. */
  function citedAnswer(entries, question) {
    var words = clean(question).toLowerCase().split(/[^a-z0-9]+/)
      .filter(function (w) { return w.length > 2; });
    var hits = normalizeCatalogue(entries).filter(function (e) {
      var titleWords = e.title.toLowerCase().split(/[^a-z0-9]+/);
      return words.some(function (w) { return titleWords.indexOf(w) >= 0; });
    }).slice(0, 3);
    return {
      answer: 'Cited answers are unavailable: this panel has no verified file passages or locations. ' +
        (words.length ? (hits.length ? 'Look for the matching title in your own material and check the source.' : 'No matching catalogue title; coverage is unknown.') : 'Enter a word from a catalogue title to find a record.'),
      citations: [],
      matches: hits.map(function (e) { return e.title; })
    };
  }
  function promptPacket(entries, question, modelId) {
    var found = citedAnswer(entries, question);
    var model = MODELS.filter(function (m) { return m.id === modelId; })[0] || MODELS[0];
    return {
      model: model.id, question: clean(question, 500), available: false,
      sources: found.citations,
      instruction: 'No verified passages are available. Do not generate an answer from this packet. This is not clinically reviewed and does not replace trained care.',
      extractiveAnswer: found.answer
    };
  }

  /* Manifest: expected checksums are stored, never verified by this panel.
     Parsing JSON does not inspect any of the listed files. */
  function manifest(entries, plan) {
    var list = normalizeCatalogue(entries);
    return {
      format: 'anfbooks-survival-library', version: 1,
      tier: plan && plan.tier ? plan.tier.id : '',
      region: plan ? plan.region : '',
      totalMB: Math.round(list.reduce(function (n, e) { return n + e.sizeMB; }, 0)),
      gaps: gaps(list),
      entries: list
    };
  }
  function parseManifest(text) {
    var data;
    try { data = JSON.parse(String(text || '')); } catch (e) { return { error: 'That is not a survival-library manifest (not JSON).' }; }
    if (!data || data.format !== 'anfbooks-survival-library') return { error: 'That JSON is not a survival-library manifest.' };
    var entries = normalizeCatalogue(data.entries);
    return { entries: entries, gaps: gaps(entries), unverified: entries.length,
      missingChecksum: entries.filter(function (e) { return !e.sha256; }).length };
  }
  var SWAP_CHECKLIST = [
    'Unpack / copy the new pack beside the old one — never over it.',
    'Check every file against the manifest checksum (SHA-256) before use.',
    'Reject unsafe paths, links and sizes that do not match the manifest.',
    'Switch to the new pack in one step only after checks pass.',
    'Keep the old pack until the new one opens offline; a failure leaves the old library as it was.',
    'Test once with Wi-Fi off: open a guide, a manual page, a video moment and the map. Cited answers require verified passages, not just a manifest.'
  ];

  /* --- Panel (browser only; pure functions above are the contract) --- */
  function renderPanel(el, books, store) {
    if (!el || typeof document === 'undefined') return;
    var entries = booksToEntries(books);
    try {
      var saved = store && JSON.parse(store.getItem('anfbooks-survival-v1') || '[]');
      entries = normalizeCatalogue(entries.concat(saved || []));
    } catch (e) { /* saved catalogue unreadable: books still show */ }
    function h(tag, text) { var n = document.createElement(tag); if (text) n.textContent = text; return n; }
    el.textContent = '';
    el.append(h('p', 'Guides first, then manuals, books, videos, encyclopedias and maps — planned to your storage. This panel browses catalogue records; file availability and checksums are not verified here. It downloads nothing and bundles no survival content. No account, no telemetry, nothing sent anywhere.'));
    var free = h('input'); free.type = 'number'; free.min = '0'; free.value = '32';
    free.setAttribute('aria-label', 'Free space in GB');
    var region = h('input'); region.placeholder = 'Region / state for the detailed map (you pick; never detected)';
    region.setAttribute('aria-label', 'Map region');
    var out = h('p'); out.setAttribute('role', 'status');
    var planBtn = h('button', 'Plan my pack'); planBtn.type = 'button';
    planBtn.onclick = function () {
      var plan = planPack({ freeGb: Number(free.value), region: region.value, mapId: 'region', modelId: 'gemma-4b' });
      out.textContent = plan.verdict + ' Next: ' + plan.nextStep;
    };
    var row = h('div'); row.append(h('label', 'Free GB '), free, region, planBtn);
    el.append(row, out);
    guideShelf(entries).forEach(function (g) {
      var line = h('p', g.name + ': ' + (g.records.length
        ? 'Catalogue records (files not checked): ' + g.records.map(function (e) { return e.title; }).join('; ') : g.gap));
      el.append(line);
    });
    var q = h('input'); q.placeholder = 'Find catalogue titles…';
    q.setAttribute('aria-label', 'Find catalogue titles');
    var askOut = h('p'); askOut.setAttribute('role', 'status');
    var askBtn = h('button', 'Find titles'); askBtn.type = 'button';
    askBtn.onclick = function () {
      var r = citedAnswer(entries, q.value);
      askOut.textContent = r.answer + (r.matches.length ? ' Catalogue titles (not sources checked): ' + r.matches.join('; ') + '.' : '');
    };
    var askRow = h('div'); askRow.append(q, askBtn);
    el.append(askRow, askOut);
    var swap = h('details'); swap.append(h('summary', 'Safe pack swap checklist'));
    SWAP_CHECKLIST.forEach(function (s) { swap.append(h('p', '• ' + s)); });
    el.append(swap);
  }

  var api = { TOPICS: TOPICS, KINDS: KINDS, TIERS: TIERS, ADDONS: ADDONS,
    MAP_PACKS: MAP_PACKS, MODELS: MODELS, SWAP_CHECKLIST: SWAP_CHECKLIST,
    normalizeEntry: normalizeEntry, normalizeCatalogue: normalizeCatalogue,
    booksToEntries: booksToEntries, searchCatalogue: searchCatalogue,
    guideShelf: guideShelf, gaps: gaps, planPack: planPack,
    citedAnswer: citedAnswer, promptPacket: promptPacket,
    manifest: manifest, parseManifest: parseManifest, renderPanel: renderPanel };
  root.SurvivalLibrary = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
