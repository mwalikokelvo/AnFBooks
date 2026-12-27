/* Voice Studio — original. Catalog/preview of voices already on this device,
   a manual external-render planner (no upload, no automation), and labelled
   import of audio the user rendered elsewhere. Stock/clone audio is never
   labelled as a personal voice pack, and nothing here sends text anywhere. */
(function (root) {
  'use strict';

  var SAMPLES = {
    en: 'The quick brown fox jumps over the lazy dog, then settles in for one more chapter.',
    es: 'El zorro marrón rápido salta sobre el perro perezoso y luego escucha un capítulo más.',
    sw: 'Sura hii inasomwa kwa sauti tulivu, neno baada ya neno.',
    fr: 'Le renard brun rapide saute par-dessus le chien paresseux, puis écoute un chapitre de plus.'
  };

  function sampleFor(lang) {
    var code = String(lang || 'en').toLowerCase().split(/[-_]/)[0];
    return SAMPLES[code] || SAMPLES.en;
  }

  /* Honest source label. A device/stock/clone voice must never borrow the
     name or trust of a personal pack. */
  function truthLabel(kind) {
    if (kind === 'stock') return 'Stock synthetic voice — not your pack';
    if (kind === 'clone') return 'Voice clone — labelled clone, not an original recording';
    if (kind === 'own') return 'Your own recording';
    return 'Device voice — installed on this device, not your pack';
  }

  function filterVoices(voices, query, lang, localOnly) {
    var q = String(query || '').trim().toLowerCase();
    return (voices || []).filter(function (v) {
      if (localOnly && v.localService === false) return false;
      if (lang && String(v.lang || '').toLowerCase().indexOf(String(lang).toLowerCase()) !== 0) return false;
      if (!q) return true;
      return (String(v.name || '') + ' ' + String(v.lang || '')).toLowerCase().indexOf(q) !== -1;
    });
  }

  /* Sentence-aware chunks for manual external rendering. Default cap stays
     under the strictest common free-box limit found in the Dec 2026 study
     (2,000 chars); the user pastes each chunk themselves. */
  function splitChunks(text, cap) {
    cap = Math.max(200, Math.min(20000, Number(cap) || 1900));
    var clean = String(text || '').replace(/\r\n?/g, '\n').trim();
    if (!clean) return [];
    var sentences = clean.match(/[^.!?…\n]+[.!?…]+["')\]]*\s*|\n+|[^.!?…\n]+$/g) || [clean];
    var chunks = [], cur = '';
    function push() { if (cur.trim()) chunks.push(cur.trim()); cur = ''; }
    sentences.forEach(function (s) {
      if (s.length > cap) {
        push();
        var rest = s.trim();
        while (rest.length > cap) {
          var cut = rest.lastIndexOf(' ', cap);
          if (cut < cap * 0.5) cut = cap;
          chunks.push(rest.slice(0, cut).trim());
          rest = rest.slice(cut).trim();
        }
        cur = rest;
      } else if ((cur + s).length > cap) { push(); cur = s; }
      else cur += s;
    });
    push();
    return chunks;
  }

  /* Import gate: kind is required, clones need explicit consent, and no
     import may claim to be a personal pack. */
  function validateImport(meta) {
    meta = meta || {};
    var errors = [];
    if (['stock', 'clone', 'own'].indexOf(meta.kind) === -1) errors.push('Choose what this audio is: stock, clone, or your own recording.');
    if (!String(meta.title || '').trim()) errors.push('Give the audio a title.');
    if (/\bpack\b/i.test(String(meta.title || ''))) errors.push('Imported audio cannot be named as a voice pack.');
    if (meta.kind === 'clone' && meta.consent !== true) errors.push('A clone needs your confirmation that the voice is yours or you have permission.');
    if (meta.kind === 'stock' && !String(meta.service || '').trim()) errors.push('Name the service that rendered this stock audio, for the licence receipt.');
    return { ok: errors.length === 0, errors: errors };
  }

  function receipt(meta, chunks) {
    return {
      kind: meta.kind, label: truthLabel(meta.kind), title: String(meta.title || ''),
      service: String(meta.service || ''), termsUrl: String(meta.termsUrl || ''),
      language: String(meta.language || ''), consent: meta.consent === true,
      chunkCount: meta.chunkCount != null ? meta.chunkCount : (chunks || []).length,
      totalChars: meta.totalChars != null ? meta.totalChars
        : (chunks || []).reduce(function (n, c) { return n + c.length; }, 0),
      recordedAt: new Date().toISOString(),
      note: 'Rendered manually by the user outside this app. No text was uploaded by this app.'
    };
  }

  var api = { sampleFor: sampleFor, truthLabel: truthLabel, filterVoices: filterVoices,
              splitChunks: splitChunks, validateImport: validateImport, receipt: receipt };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.ThingsVoiceStudio = api;

  /* ---------- browser UI (self-injecting, textContent only) ---------- */
  function el(tag, text, cls) {
    var n = document.createElement(tag);
    if (text) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }
  function field(labelText, input) {
    var wrap = el('label', null, 'vs-field');
    wrap.appendChild(el('span', labelText));
    wrap.appendChild(input);
    return wrap;
  }

  var DB = 'things-voice-studio', STORE = 'imports';
  function db() {
    return new Promise(function (res, rej) {
      var req = indexedDB.open(DB, 1);
      req.onupgradeneeded = function () { req.result.createObjectStore(STORE, { keyPath: 'id' }); };
      req.onsuccess = function () { res(req.result); };
      req.onerror = function () { rej(req.error); };
    });
  }
  function store(mode) {
    return db().then(function (d) { return d.transaction(STORE, mode).objectStore(STORE); });
  }
  function idb(req) {
    return new Promise(function (res, rej) {
      req.onsuccess = function () { res(req.result); };
      req.onerror = function () { rej(req.error); };
    });
  }

  function build() {
    if (document.getElementById('voice-studio')) return;
    var details = el('details', null, 'reader-narration vs');
    details.id = 'voice-studio';
    details.appendChild(el('summary', 'Voice studio — catalog, manual renders, labelled imports'));
    var body = el('div', null, 'narration-options');
    details.appendChild(body);
    body.appendChild(el('p',
      'Every voice below says what it really is. Device and stock voices are never your pack, ' +
      'clones are labelled clones, and this studio never uploads your text or book anywhere.', 'fine'));

    /* --- catalog --- */
    body.appendChild(el('h3', 'Voices on this device'));
    var search = el('input'); search.type = 'search'; search.placeholder = 'Search voices…';
    search.setAttribute('aria-label', 'Search voices');
    var langSel = el('select'); langSel.setAttribute('aria-label', 'Language');
    var localOnly = el('input'); localOnly.type = 'checkbox'; localOnly.checked = true;
    var localWrap = el('label'); localWrap.appendChild(localOnly);
    localWrap.appendChild(el('span', ' Offline voices only'));
    var catalog = el('div', null, 'vs-catalog');
    var catStatus = el('p', '', 'fine'); catStatus.setAttribute('role', 'status');
    body.append(field('Search', search), field('Language', langSel), localWrap, catStatus, catalog);

    function voices() {
      try { return (window.speechSynthesis && speechSynthesis.getVoices()) || []; }
      catch (e) { return []; }
    }
    function renderCatalog() {
      var all = voices();
      var langs = Array.from(new Set(all.map(function (v) { return v.lang; }).filter(Boolean))).sort();
      var keep = langSel.value;
      langSel.replaceChildren(el('option', 'All languages'));
      langSel.firstChild.value = '';
      langs.forEach(function (l) { var o = el('option', l); o.value = l; langSel.appendChild(o); });
      langSel.value = langs.indexOf(keep) !== -1 ? keep : '';
      var shown = filterVoices(all, search.value, langSel.value, localOnly.checked);
      catalog.replaceChildren();
      catStatus.textContent = all.length
        ? shown.length + ' of ' + all.length + ' device voices shown. ' + truthLabel('device') + '.'
        : 'No device voices reported yet. Open a book and use Voice help, or install an offline voice in system settings.';
      shown.slice(0, 60).forEach(function (v) {
        var card = el('div', null, 'vs-card');
        card.appendChild(el('strong', v.name));
        card.appendChild(el('span', ' ' + (v.lang || '') + (v.localService ? ' · offline' : ' · online'), 'fine'));
        var hear = el('button', '▶ Hear', 'secondary'); hear.type = 'button';
        hear.onclick = function () {
          if (!window.speechSynthesis) return;
          speechSynthesis.cancel();
          var u = new SpeechSynthesisUtterance(sampleFor(v.lang));
          u.voice = v; u.lang = v.lang;
          speechSynthesis.speak(u);
        };
        var use = el('button', 'Use for narration', 'secondary'); use.type = 'button';
        use.onclick = function () {
          var sel = document.getElementById('narrator-voice');
          var wanted = 'device:' + v.voiceURI;
          var hit = sel && Array.from(sel.options).some(function (o) { return o.value === wanted; });
          if (hit) { sel.value = wanted; sel.dispatchEvent(new Event('change')); catStatus.textContent = 'Narration voice set to ' + v.name + '.'; }
          else catStatus.textContent = v.name + ' is not in the narration list on this platform, so it cannot be selected here.';
        };
        card.append(hear, use);
        catalog.appendChild(card);
      });
      if (shown.length > 60) catalog.appendChild(el('p', 'Showing first 60 — search or pick a language to narrow.', 'fine'));
    }
    search.oninput = renderCatalog;
    langSel.onchange = renderCatalog;
    localOnly.onchange = renderCatalog;
    // Refresh on panel open instead of registering voiceschanged: the
    // reader owns that signal for the narration voice list.
    details.addEventListener('toggle', function () { if (details.open) renderCatalog(); });
    renderCatalog();

    /* --- manual render planner --- */
    body.appendChild(el('h3', 'Plan a manual external render'));
    body.appendChild(el('p',
      'For a stock service you choose yourself: paste your own script, get numbered chunks under the ' +
      'free-box limit, and paste each chunk there by hand. Text you paste into another service leaves ' +
      'this device — never paste pack samples, private notes, or book text you do not have rights to.', 'fine'));
    var script = el('textarea'); script.rows = 5;
    script.placeholder = 'Your own script (public or yours to publish)…';
    var cap = el('input'); cap.type = 'number'; cap.value = '1900'; cap.min = '200'; cap.max = '20000';
    var planBtn = el('button', 'Split into chunks', 'secondary'); planBtn.type = 'button';
    var planOut = el('div', null, 'vs-chunks');
    var planStatus = el('p', '', 'fine'); planStatus.setAttribute('role', 'status');
    var lastChunks = [];
    planBtn.onclick = function () {
      lastChunks = splitChunks(script.value, Number(cap.value));
      planOut.replaceChildren();
      planStatus.textContent = lastChunks.length
        ? lastChunks.length + ' chunk(s), ' + lastChunks.reduce(function (n, c) { return n + c.length; }, 0) + ' characters total.'
        : 'Nothing to split yet.';
      lastChunks.forEach(function (chunk, i) {
        var row = el('div', null, 'vs-card');
        row.appendChild(el('strong', 'Chunk ' + (i + 1) + ' · ' + chunk.length + ' chars'));
        row.appendChild(el('p', chunk, 'fine'));
        var copy = el('button', 'Copy chunk', 'secondary'); copy.type = 'button';
        copy.onclick = function () {
          var done = function () { copy.textContent = 'Copied ✓'; };
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(chunk).then(done, done);
          else done();
        };
        row.appendChild(copy);
        planOut.appendChild(row);
      });
    };
    body.append(field('Script', script), field('Characters per chunk', cap), planBtn, planStatus, planOut);

    /* --- labelled import --- */
    body.appendChild(el('h3', 'Import audio you rendered elsewhere'));
    var title = el('input'); title.placeholder = 'e.g. Chapter 1 — stock narration';
    var kind = el('select');
    [['stock', truthLabel('stock')], ['clone', truthLabel('clone')], ['own', truthLabel('own')]]
      .forEach(function (pair) { var o = el('option', pair[1]); o.value = pair[0]; kind.appendChild(o); });
    var service = el('input'); service.placeholder = 'Service that rendered it (for stock)';
    var terms = el('input'); terms.placeholder = 'Terms / licence page URL (receipt)';
    var consent = el('input'); consent.type = 'checkbox';
    var consentWrap = el('label'); consentWrap.appendChild(consent);
    consentWrap.appendChild(el('span', ' Clone only: this is my voice, or I have permission to clone it'));
    var file = el('input'); file.type = 'file'; file.accept = 'audio/*';
    var importBtn = el('button', 'Import with label', 'secondary'); importBtn.type = 'button';
    var importStatus = el('p', '', 'fine'); importStatus.setAttribute('role', 'status');
    var list = el('div', null, 'vs-imports');
    body.append(field('Title', title), field('What is this audio?', kind), field('Service', service),
                field('Terms URL', terms), consentWrap, field('Audio file', file),
                importBtn, importStatus, list);

    function renderImports() {
      store('readonly').then(function (s) { return idb(s.getAll()); }).then(function (rows) {
        list.replaceChildren();
        if (!rows.length) { list.appendChild(el('p', 'No imported narration yet.', 'fine')); return; }
        rows.sort(function (a, b) { return b.created - a.created; }).forEach(function (row) {
          var card = el('div', null, 'vs-card');
          card.appendChild(el('strong', row.title));
          card.appendChild(el('p', truthLabel(row.kind) +
            (row.service ? ' · rendered by ' + row.service : '') +
            (row.termsUrl ? ' · terms: ' + row.termsUrl : ''), 'fine'));
          var audio = el('audio'); audio.controls = true;
          audio.src = URL.createObjectURL(row.blob);
          var del = el('button', 'Delete', 'secondary'); del.type = 'button';
          del.onclick = function () {
            store('readwrite').then(function (s) { return idb(s.delete(row.id)); }).then(renderImports);
          };
          var dl = el('button', 'Download receipt', 'secondary'); dl.type = 'button';
          dl.onclick = function () {
            var blob = new Blob([JSON.stringify(receipt(row), null, 2)], { type: 'application/json' });
            var a = el('a'); a.href = URL.createObjectURL(blob);
            a.download = 'voice-receipt.json'; a.click();
          };
          card.append(audio, dl, del);
          list.appendChild(card);
        });
      }).catch(function () {
        list.replaceChildren(el('p', 'Imported audio storage is unavailable in this browser.', 'fine'));
      });
    }
    importBtn.onclick = function () {
      var meta = { title: title.value, kind: kind.value, service: service.value,
                   termsUrl: terms.value, consent: consent.checked };
      var verdict = validateImport(meta);
      if (!verdict.ok) { importStatus.textContent = verdict.errors.join(' '); return; }
      if (!file.files || !file.files[0]) { importStatus.textContent = 'Choose the audio file first.'; return; }
      if (file.files[0].type && file.files[0].type.indexOf('audio/') !== 0) {
        importStatus.textContent = 'That file is not audio.'; return;
      }
      var row = Object.assign({}, meta, {
        id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())),
        blob: file.files[0], created: Date.now(),
        chunkCount: lastChunks.length,
        totalChars: lastChunks.reduce(function (n, c) { return n + c.length; }, 0)
      });
      store('readwrite').then(function (s) { return idb(s.put(row)); }).then(function () {
        importStatus.textContent = 'Imported as: ' + truthLabel(meta.kind) + '.';
        renderImports();
      }).catch(function () { importStatus.textContent = 'Import failed — storage unavailable or full.'; });
    };
    renderImports();

    var style = el('style');
    style.textContent =
      '.vs .vs-field{display:block;margin:.5rem 0}.vs .vs-field span{display:block;font-size:.85em;opacity:.8}' +
      '.vs input,.vs select,.vs textarea{max-width:100%;box-sizing:border-box}' +
      '.vs textarea{width:100%}.vs-card{border:1px solid currentColor;border-radius:.6rem;' +
      'padding:.6rem;margin:.5rem 0;display:flex;flex-wrap:wrap;gap:.5rem;align-items:center}' +
      '.vs-card p{flex-basis:100%;margin:.2rem 0;overflow-wrap:anywhere}.vs-card audio{max-width:100%}';
    details.appendChild(style);

    var anchor = document.getElementById('reader-narration-details');
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(details, anchor.nextSibling);
    else document.body.appendChild(details);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})(typeof window !== 'undefined' ? window : this);
