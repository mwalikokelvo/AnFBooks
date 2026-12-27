/* Offline survival library: planner + browser (original).
   Lesson adopted Dec 26, 2026 from studying Lastbook (MIT desktop app;
   patterns only, no code, content, packs or wording copied, nothing
   downloaded from it): guides first, a catalogue of manuals / books /
   videos / encyclopedias / maps, pack tiers sized to real storage,
   a region map pack the person picks (never location-detected),
   local AI that must cite library pages, gaps named out loud, and
   checked files swapped in only after verification.
   Honest limits: this app downloads nothing and bundles no survival
   content. It plans and browses material the user already owns or
   legally obtains themselves, and says so. No network, no ports,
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
     laptop or a phone, so this catalogue wires to the 4B-class
     phone-brain models instead and says what that costs in quality:
     answers are a starting point and must cite library pages. */
  var MODELS = [
    { id: 'gemma-4b', name: 'Gemma 4B-class (default phone brain)', gb: 2.6, ramGb: 4, note: 'Runs on a phone / 8 GB laptop. Weaker than a 26B; citations carry the trust, not the model.' },
    { id: 'qwen3-1.7b', name: 'Qwen3 1.7B (small option)', gb: 1.1, ramGb: 2.5, note: 'For tight storage. Extractive, cited answers only; expect short replies.' },
    { id: 'none', name: 'No model — search only', gb: 0, ramGb: 0, note: 'Chat still finds and cites the right pages; it just does not phrase an answer.' }
  ];

  function clean(s, n) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n || 200); }
  function num(v, lo, hi) { var n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo; }

  function normalizeEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var title = clean(raw.title);
    if (!title) return null;
    var kind = KINDS.indexOf(raw.kind) >= 0 ? raw.kind : 'book';
    var topic = TOPICS.some(function (t) { return t[0] === raw.topic; }) ? raw.topic : '';
    var sha = clean(raw.sha256, 64).toLowerCase();
    return {
      id: clean(raw.id, 80) || (kind + ':' + title.toLowerCase()),
      title: title, kind: kind, topic: topic,
      sizeMB: num(raw.sizeMB, 0, 1e6),
      pages: Math.round(num(raw.pages, 0, 1e6)),
      source: clean(raw.source), licence: clean(raw.licence, 120),
      sha256: /^[0-9a-f]{64}$/.test(sha) ? sha : '',
      present: raw.present !== false,
      excerpt: clean(raw.excerpt, 2000),
      moments: (Array.isArray(raw.moments) ? raw.moments : []).slice(0, 50).map(function (m) {
        return { name: clean(m && m.name, 80), atSeconds: Math.round(num(m && m.atSeconds, 0, 1e6)) };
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
  /* Guides first: every topic, what the catalogue holds for it, and
     the gap named when it holds nothing. */
  function guideShelf(entries) {
    var list = normalizeCatalogue(entries);
    return TOPICS.map(function (t) {
      var held = list.filter(function (e) { return e.topic === t[0] && e.present; });
      return { topic: t[0], name: t[1], held: held,
        gap: held.length ? '' : 'Nothing held for ' + t[1] + ' yet — add a manual, book or video you own, while internet works.' };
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

  /* Cited answer contract: extractive only. Returns the catalogue
     passages that match, each with its citation; no match = a plain
     refusal, never an invented answer. With a local model present,
     promptPacket() hands it these sources and nothing else. */
  function citedAnswer(entries, question) {
    var words = clean(question).toLowerCase().split(/[^a-z0-9]+/)
      .filter(function (w) { return w.length > 3; });
    if (!words.length) return { answer: 'Ask in plain words — for example, "how do I make water safe to drink?"', citations: [] };
    var hits = normalizeCatalogue(entries).filter(function (e) { return e.present && e.excerpt; })
      .map(function (e) {
        var hay = (e.title + ' ' + e.excerpt).toLowerCase();
        var score = words.filter(function (w) { return hay.indexOf(w) >= 0; }).length;
        return { e: e, score: score };
      }).filter(function (h) { return h.score > 0; })
      .sort(function (a, b) { return b.score - a.score; }).slice(0, 3);
    if (!hits.length) return {
      answer: 'Nothing in your offline catalogue covers that yet. That gap is named, not filled with a guess — add a source you trust while internet works.',
      citations: [] };
    return {
      answer: hits.map(function (h) { return h.e.excerpt; }).join(' '),
      citations: hits.map(function (h) {
        return h.e.title + (h.e.pages ? ', p. 1 of ' + h.e.pages : '') +
          (h.e.kind === 'video' && h.e.moments.length
            ? ', at ' + h.e.moments[0].atSeconds + 's (' + h.e.moments[0].name + ')' : '');
      })
    };
  }
  function promptPacket(entries, question, modelId) {
    var found = citedAnswer(entries, question);
    var model = MODELS.filter(function (m) { return m.id === modelId; })[0] || MODELS[0];
    return {
      model: model.id, question: clean(question, 500),
      sources: found.citations,
      instruction: 'Answer only from the sources below. Cite the title (and page or timestamp) for every claim. If the sources do not cover it, say so plainly. This is not clinically reviewed and does not replace trained care.',
      extractiveAnswer: found.answer
    };
  }

  /* Manifest: the pack record the user keeps beside their files.
     Export/import is plain JSON; import validates every entry and
     never trusts a checksum it cannot read. */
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
    return { entries: entries, gaps: gaps(entries),
      unverified: entries.filter(function (e) { return !e.sha256; }).length };
  }
  var SWAP_CHECKLIST = [
    'Unpack / copy the new pack beside the old one — never over it.',
    'Check every file against the manifest checksum (SHA-256) before use.',
    'Reject unsafe paths, links and sizes that do not match the manifest.',
    'Switch to the new pack in one step only after checks pass.',
    'Keep the old pack until the new one opens offline; a failure leaves the old library as it was.',
    'Test once with Wi-Fi off: open a guide, a manual page, a video moment, the map, and ask one cited question.'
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
    el.append(h('p', 'Guides first, then manuals, books, videos, encyclopedias and maps — planned to your storage, browsed offline. This app downloads nothing and bundles no survival content: it organises material you own or may legally keep. No account, no telemetry, nothing sent anywhere.'));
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
      var line = h('p', g.name + ': ' + (g.held.length
        ? g.held.map(function (e) { return e.title; }).join('; ') : g.gap));
      el.append(line);
    });
    var q = h('input'); q.placeholder = 'Ask your offline catalogue…';
    q.setAttribute('aria-label', 'Ask your offline catalogue');
    var askOut = h('p'); askOut.setAttribute('role', 'status');
    var askBtn = h('button', 'Ask (cited)'); askBtn.type = 'button';
    askBtn.onclick = function () {
      var r = citedAnswer(entries, q.value);
      askOut.textContent = r.answer + (r.citations.length ? ' Sources: ' + r.citations.join('; ') + '.' : '');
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
