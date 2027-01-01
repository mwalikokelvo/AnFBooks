/* Voice Studio — original. Catalog/preview of voices already on this device,
   a manual external-render planner (no upload, no automation), and labelled
   import of audio the user rendered elsewhere. Stock/clone audio is never
   labelled as a personal voice pack, and nothing here sends text anywhere.
   Imports are sealed with the library key through the app bridge
   (ThingsVoiceImportStore): this module's database holds only ciphertext
   (sealed metadata + chunked sealed audio, the audiobook pattern), readable
   only by the library that imported them. Earlier unencrypted imports are
   never auto-migrated or auto-deleted: the panel shows only their count and
   offers a verified move into sealed storage. Locking revokes playback
   URLs and blanks the list. */
(function (root) {
  'use strict';
  /* One panel, one closure: a second script load must not replace the
     api object with a fresh closure whose build() then early-returns. */
  if (typeof document !== 'undefined' && root.ThingsVoiceStudio) return;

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

  var DB = 'things-voice-studio', STORE = 'imports', CHUNKS = 'importchunks';
  var generation = 0; // bumped on lock: pending loads must not resurrect imports
  var objectUrls = [];
  function db() {
    return new Promise(function (res, rej) {
      var req = indexedDB.open(DB, 2);
      req.onupgradeneeded = function () {
        var d = req.result;
        if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: 'id' });
        if (!d.objectStoreNames.contains(CHUNKS)) d.createObjectStore(CHUNKS, { keyPath: ['book', 'index'] });
      };
      req.onsuccess = function () { res(req.result); };
      req.onerror = function () { rej(req.error); };
      req.onblocked = function () { rej(new Error('blocked')); };
    });
  }
  function idb(req) {
    return new Promise(function (res, rej) {
      req.onsuccess = function () { res(req.result); };
      req.onerror = function () { rej(req.error); };
    });
  }
  function txDone(tx) {
    return new Promise(function (res, rej) {
      tx.oncomplete = function () { res(); };
      tx.onerror = function () { rej(tx.error); };
      tx.onabort = function () { rej(tx.error || new Error('aborted')); };
    });
  }
  function allRows() {
    return db().then(function (d) {
      return idb(d.transaction(STORE, 'readonly').objectStore(STORE).getAll());
    });
  }
  function putRow(row) {
    return db().then(function (d) {
      var tx = d.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(row);
      return txDone(tx);
    });
  }
  function putChunk(part) {
    return db().then(function (d) {
      var tx = d.transaction(CHUNKS, 'readwrite');
      tx.objectStore(CHUNKS).put(part);
      return txDone(tx);
    });
  }
  function getChunk(id, index) {
    return db().then(function (d) {
      return idb(d.transaction(CHUNKS, 'readonly').objectStore(CHUNKS).get([id, index]));
    });
  }
  function deleteImport(id) {
    return db().then(function (d) {
      var tx = d.transaction([STORE, CHUNKS], 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.objectStore(CHUNKS).delete(IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]));
      return txDone(tx);
    });
  }
  /* Sealed import bridge, in this lazy module (not eager app.js):
     metadata and chunked audio sealed with the library key; every
     seal/unseal fenced to the owner unlocked when the action started. */
  root.ThingsVoiceImportStore = {
    owner: function () { return typeof key !== 'undefined' ? key : null; },
    sealMeta: async function (m, o) { var k = key; if (!k || o !== k) throw new Error('Locked');
      var v = await ThingsVault.sealJSON(m, k); if (key !== k) throw new Error('Changed'); return v; },
    readMeta: async function (r, o) { var k = key; if (!k || o !== k) throw new Error('Locked');
      var m = await ThingsVault.readJSON(r, k); if (key !== k) throw new Error('Changed'); return m; },
    writeAudio: async function (f, id, o, put) { var k = key; if (!k || o !== k) throw new Error('Locked');
      var c = await ThingsChunks.write(f, k, id, put); if (key !== k) throw new Error('Changed'); return c; },
    readAudio: async function (r, o, get) { var k = key; if (!k || o !== k) throw new Error('Locked');
      var pieces = await ThingsChunks.read(r, k, get); if (key !== k) throw new Error('Changed'); return pieces; }
  };
  function bridge() { return root.ThingsVoiceImportStore || null; }
  function owner() {
    var b = bridge();
    return b && typeof b.owner === 'function' ? b.owner() : null;
  }
  function revokeUrls() {
    objectUrls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
    objectUrls = [];
  }
  /* Locking (called from app.js): playback URLs die, the list blanks,
     and any load still in flight is fenced by the generation bump. */
  var refreshImportsFn = null, clearDraftFn = null;
  /* After lock blanked the list, the next library render refills it for
     the newly unlocked owner. Defined here, not in build(), so a second
     script load cannot replace the api object and lose it. */
  api.refresh = function () { if (refreshImportsFn) refreshImportsFn(); };
  api.reset = function () {
    generation++;
    revokeUrls();
    var list = document.getElementById('vs-imports');
    if (list) list.replaceChildren();
    var host = document.getElementById('voice-studio');
    if (host) {
      host.querySelectorAll('audio').forEach(function (a) { a.pause(); a.removeAttribute('src'); });
      /* No draft survives lock: a previous owner's title/service/terms,
         planner text or chosen file must never be visible to, or sealed
         into, the next library. */
      host.querySelectorAll('input, textarea, select').forEach(function (f) {
        if (f.type === 'checkbox') f.checked = f.defaultChecked;
        else f.value = '';
      });
      host.querySelectorAll('[role="status"]').forEach(function (n) { n.textContent = ''; });
      var chunks = host.querySelector('.vs-chunks'); if (chunks) chunks.replaceChildren();
      var catalog = host.querySelector('.vs-catalog'); if (catalog) catalog.replaceChildren();
    }
    if (clearDraftFn) clearDraftFn();
  };

  function build() {
    if (document.getElementById('voice-studio')) return;
    var details = el('details', null, 'reader-narration vs');
    details.id = 'voice-studio';
    details.appendChild(el('summary', 'Voice studio — catalog, manual renders, labelled imports'));
    var body = el('div', null, 'narration-options');
    var refreshImports = null;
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
    details.addEventListener('toggle', function () { if (details.open) { renderCatalog(); if (refreshImports) refreshImports(); } });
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
    clearDraftFn = function () { lastChunks = []; };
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

    /* --- labelled import (sealed with the library key) --- */
    body.appendChild(el('h3', 'Import audio you rendered elsewhere'));
    body.appendChild(el('p',
      'Imported audio and its label are encrypted with your library key on this device. ' +
      'They can be played only while this library is open, and another library on this device cannot read them.', 'fine'));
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
    var list = el('div', null, 'vs-imports'); list.id = 'vs-imports';
    body.append(field('Title', title), field('What is this audio?', kind), field('Service', service),
                field('Terms URL', terms), consentWrap, field('Audio file', file),
                importBtn, importStatus, list);

    /* Seal one import: chunked sealed audio first, sealed metadata last
       (a crash before the metadata leaves only orphan ciphertext, never
       a readable half-import). Any failure cleans up its own pieces. */
    function sealImport(meta, blob, own) {
      var id = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + '-' + Math.random());
      var b = bridge();
      return b.writeAudio(blob, id, own, putChunk).then(function (chunks) {
        return b.sealMeta(meta, own).then(function (sealed) {
          return putRow({ id: id, meta: sealed, chunks: chunks });
        });
      }).then(function () { return id; }, function (err) {
        return deleteImport(id).catch(function () {}).then(function () { throw err; });
      });
    }
    /* Read back and fully decrypt a sealed import; migration trusts
       nothing less before the unencrypted copy is removed. */
    function verifySealed(id, own) {
      return allRows().then(function (rows) {
        var row = rows.filter(function (r) { return r.id === id; })[0];
        if (!row || !row.meta) throw new Error('missing');
        return bridge().readMeta(row.meta, own).then(function () {
          return bridge().readAudio(row, own, function (i) { return getChunk(id, i); });
        });
      });
    }

    function renderImports() {
      var gen = generation;
      var own = owner();
      revokeUrls();
      if (!own) {
        list.replaceChildren(el('p',
          'Open your library to see imported narration. Imports are sealed with your library key.', 'fine'));
        return;
      }
      allRows().then(function (rows) {
        if (gen !== generation) return null;
        var legacy = rows.filter(function (r) { return r && r.blob && !r.meta; });
        var sealedRows = rows.filter(function (r) { return r && r.meta; });
        return Promise.all(sealedRows.map(function (row) {
          return bridge().readMeta(row.meta, own).then(
            function (meta) { return { row: row, meta: meta }; },
            function () { return { row: row, meta: null }; });
        })).then(function (read) {
          if (gen !== generation) return;
          list.replaceChildren();
          var mine = read.filter(function (r) { return r.meta; });
          var foreign = read.length - mine.length;
          if (legacy.length) {
            var box = el('div', null, 'vs-card');
            box.appendChild(el('p',
              legacy.length + ' earlier import(s) on this device are stored unencrypted, readable while ' +
              'your library is locked. Their titles and audio stay hidden here. Move them into sealed ' +
              'storage for this library; each unencrypted copy is removed only after its sealed copy ' +
              'is verified. If they belong to another library, open that library and move them there instead.', 'fine'));
            var move = el('button', 'Move into sealed storage', 'secondary'); move.type = 'button';
            move.onclick = function () { if (gen !== generation || owner() !== own) return; moveLegacy(legacy, mine, own, gen); };
            var drop = el('button', 'Delete unencrypted copies', 'secondary'); drop.type = 'button';
            drop.onclick = function () {
              if (gen !== generation || owner() !== own) return;
              Promise.all(legacy.map(function (r) { return deleteImport(r.id); })).then(function () {
                if (gen !== generation) return;
                importStatus.textContent = 'Unencrypted copies deleted. Sealed imports are unchanged.';
                renderImports();
              }, function () {
                if (gen === generation) importStatus.textContent = 'Could not delete the unencrypted copies.';
              });
            };
            box.append(move, drop);
            list.appendChild(box);
          }
          if (!mine.length && !legacy.length) {
            list.appendChild(el('p', 'No imported narration yet.', 'fine'));
          }
          mine.sort(function (a, b) { return (b.meta.created || 0) - (a.meta.created || 0); })
            .forEach(function (entry) { list.appendChild(importCard(entry.row, entry.meta, own, gen)); });
          if (foreign) {
            list.appendChild(el('p',
              foreign + ' sealed import(s) on this device belong to another library or are unreadable here; ' +
              'they were left untouched.', 'fine'));
          }
        });
      }).catch(function () {
        if (gen === generation) {
          list.replaceChildren(el('p', 'Imported audio storage is unavailable in this browser.', 'fine'));
        }
      });
    }
    refreshImports = renderImports;
    /* A populated list is left alone so playback URLs survive renders. */
    refreshImportsFn = function () { if (!list.childElementCount) renderImports(); };

    function importCard(row, meta, own, gen) {
      var card = el('div', null, 'vs-card');
      card.appendChild(el('strong', meta.title));
      card.appendChild(el('p', truthLabel(meta.kind) +
        (meta.service ? ' · rendered by ' + meta.service : '') +
        (meta.termsUrl ? ' · terms: ' + meta.termsUrl : ''), 'fine'));
      var play = el('button', '▶ Load audio', 'secondary'); play.type = 'button';
      play.onclick = function () {
        if (gen !== generation || owner() !== own) return;
        play.disabled = true;
        bridge().readAudio(row, own, function (i) { return getChunk(row.id, i); }).then(function (pieces) {
          if (gen !== generation) return;
          var url = URL.createObjectURL(new Blob(pieces, { type: meta.mime || 'audio/mpeg' }));
          objectUrls.push(url);
          var audio = el('audio'); audio.controls = true; audio.src = url;
          play.replaceWith(audio);
          audio.play().catch(function () {});
        }, function () {
          if (gen !== generation) return;
          play.disabled = false;
          importStatus.textContent = 'That import could not be decrypted here. It was left untouched.';
        });
      };
      var del = el('button', 'Delete', 'secondary'); del.type = 'button';
      del.onclick = function () {
        if (gen !== generation || owner() !== own) return;
        deleteImport(row.id).then(function () {
          if (gen !== generation) return;
          importStatus.textContent = 'Import deleted.';
          renderImports();
        }, function () {
          if (gen === generation) importStatus.textContent = 'Could not delete that import.';
        });
      };
      var dl = el('button', 'Download receipt', 'secondary'); dl.type = 'button';
      dl.onclick = async function () {
        if (gen !== generation || owner() !== own) return;
        try {
          await root.ThingsDownloadBlob(
            new Blob([JSON.stringify(receipt(meta), null, 2)], { type: 'application/json' }),
            'voice-receipt.json');
          if (gen === generation && owner() === own) importStatus.textContent =
            root.ThingsBookAndroid ? 'Receipt saved to your chosen location.'
              : 'Receipt download started.';
        } catch (e) {
          if (gen === generation && owner() === own)
            importStatus.textContent = 'Not saved: ' + (e.message || e);
        }
      };
      card.append(play, dl, del);
      return card;
    }

    /* Explicit migration of unencrypted imports, one at a time: seal,
       verify by full decryption, only then delete the plain copy. A
       failure stops the move and leaves the rest untouched; imports
       already sealed (same legacy id) are verified, not duplicated. */
    function moveLegacy(legacy, mine, own, gen) {
      var doneIds = {};
      mine.forEach(function (e) { if (e.meta.legacyId) doneIds[e.meta.legacyId] = e.row.id; });
      var moved = 0;
      var chain = Promise.resolve();
      legacy.forEach(function (row) {
        chain = chain.then(function () {
          if (gen !== generation) throw new Error('locked');
          if (doneIds[row.id]) {
            return verifySealed(doneIds[row.id], own).then(function () { return deleteImport(row.id); });
          }
          var meta = { title: String(row.title || 'Imported audio'), kind: row.kind || 'own',
            service: String(row.service || ''), termsUrl: String(row.termsUrl || ''),
            consent: row.consent === true, created: row.created || Date.now(),
            chunkCount: row.chunkCount || 0, totalChars: row.totalChars || 0,
            mime: (row.blob && row.blob.type) || 'audio/mpeg', legacyId: row.id };
          return sealImport(meta, row.blob, own).then(function (id) {
            return verifySealed(id, own).then(function () { return deleteImport(row.id); });
          });
        }).then(function () { moved++; });
      });
      chain.then(function () {
        if (gen !== generation) return;
        importStatus.textContent = 'Moved ' + moved + ' import(s) into sealed storage; unencrypted copies removed after verification.';
        renderImports();
      }, function () {
        if (gen !== generation) return;
        importStatus.textContent = moved
          ? 'Moved ' + moved + ' import(s), then stopped: the rest are still unencrypted and untouched. Check free space and try again.'
          : 'Could not move the unencrypted imports — they are untouched. Check free space and try again.';
        renderImports();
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
      var own = owner(), gen = generation;
      if (!own) {
        importStatus.textContent = 'Open your library first — imports are sealed with your library key.';
        return;
      }
      var full = Object.assign({}, meta, {
        created: Date.now(), mime: file.files[0].type || 'audio/mpeg',
        chunkCount: lastChunks.length,
        totalChars: lastChunks.reduce(function (n, c) { return n + c.length; }, 0)
      });
      importBtn.disabled = true;
      sealImport(full, file.files[0], own).then(function () {
        importBtn.disabled = false;
        if (gen !== generation) return;
        importStatus.textContent = 'Imported and sealed as: ' + truthLabel(meta.kind) + '.';
        renderImports();
      }, function () {
        importBtn.disabled = false;
        if (gen !== generation) return;
        importStatus.textContent = 'Import failed — nothing was kept. Storage may be unavailable or full, or the library closed.';
      });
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
