/* Paved Paths — watch what you actually do, then pave it.
   Study adopted Dec 28, 2026 from a 43s clip: "Don't design the
   system. Watch people… let them walk through the grass, let them
   have the dirt… then pave the dirt paths, because those are where
   people are going to be. That is the least friction environment."
   Original implementation; no clip text/art/code copied.
   How it works here, honestly:
   - On this device only, it counts taps on named destinations
     (buttons/links with an id). It never records typed text, book
     or message content, and it makes no network calls at all.
   - A "dirt path" emerges after 3 uses in 14 days. You get one
     suggestion: Pave it (pin a one-tap shortcut) or Not now
     (suppressed until use doubles — no nagging).
   - Paved paths jump in one tap. Manual paths you add by hand are
     labelled Manual, never dressed up as learned.
   - Safety fence the clip omits: a worn path to a destructive,
     sending or paying action is never paved. Those destinations
     are not recorded and cannot be replayed from here.
   - Recording can be turned off; Clear wipes everything; Export
     is a one-click download of your own counts. */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.PavedPaths = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  var KEY = 'anf-books-paved-paths-v1';
  var APP = 'anfbooks';
  var DAY = 86400000;
  var UNSAFE = /(delete|remove|erase|destroy|pay|buy|purchase|checkout|send|submit|reset|uninstall|sign.?out|log.?out|clear|wipe|archive|block|report|publish|post|share|upload|download|install|update|merge|release|approve|reject|confirm)/i;
  var ID_OK = /^[A-Za-z][A-Za-z0-9_.:-]{0,79}$/;

  function cleanLabel(s) {
    return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, 80);
  }
  function isSafeTarget(id, label) {
    if (!ID_OK.test(String(id || ''))) return false;
    return !UNSAFE.test(String(id) + ' ' + cleanLabel(label));
  }
  function createState(raw) {
    var s = { v: 1, recording: true, paths: {} };
    if (!raw || typeof raw !== 'object') return s;
    if (raw.recording === false) s.recording = false;
    var paths = raw.paths && typeof raw.paths === 'object' ? raw.paths : {};
    Object.keys(paths).slice(0, 200).forEach(function (id) {
      var p = paths[id];
      if (!p || typeof p !== 'object' || !isSafeTarget(id, p.label)) return;
      var uses = Array.isArray(p.uses) ? p.uses.filter(function (t) {
        return typeof t === 'number' && isFinite(t) && t > 0;
      }).slice(-50) : [];
      s.paths[id] = {
        label: cleanLabel(p.label) || id,
        uses: uses,
        total: Math.max(uses.length, Math.min(100000, p.total | 0)),
        paved: p.paved === true,
        manual: p.manual === true,
        dismissedAt: Math.max(0, p.dismissedAt | 0),
        pavedAtTotal: Math.max(0, p.pavedAtTotal | 0),
        steps: Math.max(1, Math.min(20, p.steps | 0 || 3))
      };
    });
    return s;
  }
  function load(store) {
    try { return createState(JSON.parse(store.getItem(KEY) || 'null')); }
    catch (e) { return createState(null); }
  }
  function save(store, state) { store.setItem(KEY, JSON.stringify(state)); }

  function recordUse(state, id, label, at, steps) {
    if (!state.recording) return { recorded: false, reason: 'recording-off' };
    if (!isSafeTarget(id, label)) return { recorded: false, reason: 'unsafe-or-unnamed' };
    var t = typeof at === 'number' && isFinite(at) ? at : Date.now();
    var p = state.paths[id];
    if (!p) {
      if (Object.keys(state.paths).length >= 200)
        return { recorded: false, reason: 'path-cap' };
      p = state.paths[id] = { label: cleanLabel(label) || id, uses: [],
        total: 0, paved: false, manual: false, dismissedAt: 0, pavedAtTotal: 0,
        steps: Math.max(1, Math.min(20, steps | 0 || 3)) };
    }
    if (label) p.label = cleanLabel(label) || p.label;
    p.uses.push(t); if (p.uses.length > 50) p.uses = p.uses.slice(-50);
    p.total += 1;
    return { recorded: true, total: p.total };
  }
  function recentUses(p, now, days) {
    var cut = now - (days || 14) * DAY;
    return p.uses.filter(function (t) { return t >= cut && t <= now + DAY; }).length;
  }
  function score(p, now) {
    var s = 0;
    p.uses.forEach(function (t) {
      var age = Math.max(0, (now - t) / DAY);
      s += Math.pow(0.5, age / 14);
    });
    return Math.round(s * 100) / 100;
  }
  function suggestions(state, now) {
    now = now || Date.now();
    return Object.keys(state.paths).filter(function (id) {
      var p = state.paths[id];
      if (p.paved || p.manual) return false;
      if (recentUses(p, now, 14) < 3) return false;
      if (p.dismissedAt && p.total < p.dismissedAt * 2) return false;
      return true;
    }).map(function (id) {
      var p = state.paths[id];
      return { id: id, label: p.label, total: p.total,
        recent: recentUses(p, now, 14), score: score(p, now),
        lastUsed: Math.max.apply(null, p.uses.concat([0])),
        stepsSavedEstimate: Math.max(0, p.total - (p.pavedAtTotal||0)) * Math.max(0, p.steps - 1) };
    }).sort(function (a, b) { return b.score - a.score; });
  }
  function pavedList(state, now) {
    now = now || Date.now();
    return Object.keys(state.paths).filter(function (id) {
      return state.paths[id].paved;
    }).map(function (id) {
      var p = state.paths[id];
      var last = Math.max.apply(null, p.uses.concat([0]));
      return { id: id, label: p.label, total: p.total, manual: p.manual,
        lastUsed: last, score: score(p, now),
        stale: !p.manual && last > 0 && now - last > 30 * DAY,
        stepsSavedEstimate: Math.max(0, p.total - (p.pavedAtTotal||0)) * Math.max(0, p.steps - 1) };
    }).sort(function (a, b) { return b.score - a.score || b.total - a.total; });
  }
  function pave(state, id) {
    var p = state.paths[id];
    if (!p || !isSafeTarget(id, p.label)) return false;
    p.paved = true; p.dismissedAt = 0; p.pavedAtTotal = p.total; return true;
  }
  function unpave(state, id) {
    var p = state.paths[id]; if (!p) return false;
    p.paved = false; return true;
  }
  function dismiss(state, id) {
    var p = state.paths[id]; if (!p) return false;
    p.dismissedAt = Math.max(1, p.total); return true;
  }
  function addManual(state, id, label) {
    if (!isSafeTarget(id, label)) return { ok: false, reason: 'unsafe-or-unnamed' };
    if (!state.paths[id] && Object.keys(state.paths).length >= 200)
      return { ok: false, reason: 'path-cap' };
    var p = state.paths[id] || (state.paths[id] = { label: '', uses: [],
      total: 0, paved: false, manual: false, dismissedAt: 0, pavedAtTotal: 0, steps: 3 });
    p.label = cleanLabel(label) || id; p.manual = true; p.paved = true; p.pavedAtTotal = p.total;
    return { ok: true };
  }
  function setRecording(state, on) { state.recording = on === true; return state.recording; }
  function clearAll(state) { state.paths = {}; return state; }
  function exportData(state) {
    return JSON.stringify({ app: APP, kind: 'paved-paths', v: 1,
      exportedAt: new Date().toISOString(), state: state }, null, 2);
  }
  function importData(state, text) {
    var data;
    try { data = JSON.parse(String(text)); } catch (e) {
      return { ok: false, reason: 'not-json' };
    }
    if (!data || data.kind !== 'paved-paths' || !data.state)
      return { ok: false, reason: 'not-paved-paths' };
    var fresh = createState(data.state);
    state.recording = fresh.recording; state.paths = fresh.paths;
    return { ok: true, paths: Object.keys(fresh.paths).length };
  }
  function syntheticProof() {
    var now = 1767225600000, s = createState(null), i;
    for (i = 0; i < 4; i++) recordUse(s, 'open-reader', 'Open reader', now - i * DAY, 4);
    recordUse(s, 'delete-book', 'Delete book', now);
    recordUse(s, 'settings', 'Settings', now);
    var sug = suggestions(s, now);
    pave(s, 'open-reader');
    recordUse(s, 'open-reader', 'Open reader', now, 4);
    recordUse(s, 'open-reader', 'Open reader', now, 4);
    return { suggestions: sug.map(function (x) { return x.id; }),
      paved: pavedList(s, now).map(function (x) { return x.id; }),
      unsafeRecorded: !!s.paths['delete-book'],
      stepsSavedEstimate: pavedList(s, now)[0].stepsSavedEstimate };
  }

  /* ---- UI (browser only) ---- */
  function mount(doc) {
    doc = doc || document;
    if (doc.getElementById('paved-paths')) return null;
    var store;
    try { store = window.localStorage; store.getItem(KEY); }
    catch (e) { return null; }
    var state = load(store);
    function persist() { try { save(store, state); } catch (e) { note('Could not save on this device (storage full or blocked).'); } }
    function el(tag, text) {
      var e = doc.createElement(tag);
      if (text != null) e.textContent = text;
      return e;
    }
    function btn(text, label) {
      var b = el('button', text); b.type = 'button';
      b.setAttribute('aria-label', label || text);
      b.style.cssText = 'min-height:48px;min-width:48px;padding:10px 14px;' +
        'border-radius:10px;border:1px solid #c9a227;background:#0d2b1f;' +
        'color:#f5edd6;cursor:pointer;margin:4px';
      return b;
    }
    var box = el('section');
    box.id = 'paved-paths';
    box.setAttribute('aria-label', 'Paved Paths');
    box.style.cssText = 'border:1px solid #c9a227;border-radius:14px;' +
      'padding:14px;margin:12px;background:#0d2b1f;color:#f5edd6';
    var head = el('h2', 'Paved Paths — your shortcuts, learned from use');
    head.style.cssText = 'margin:0 0 6px;font-size:20px';
    var sub = el('p', 'Watching only which named places you open, on this ' +
      'device. No content, no network, no trackers. After 3 visits in ' +
      '14 days a dirt path appears here — pave it for a one-tap jump. ' +
      'Destructive, sending and paying actions are never recorded or paved. ' +
      'Counts are stored as plaintext in this browser local storage — readable after library lock, not in the encrypted library backup.');
    var status = el('p'); status.setAttribute('role', 'status');
    var pavedBox = el('div'), sugBox = el('div'), ctrlBox = el('div');
    function note(m) { status.textContent = m; }
    function jump(id) {
      var target = doc.getElementById(id);
      if (!target || box.contains(target)) {
        note('That place is not on this screen right now, so nothing was ' +
          'faked. Open it once the long way, or unpave the path.');
        return;
      }
      if (!isSafeTarget(id, target.textContent)) {
        note('That destination is not safe to replay, so it was not tapped.');
        return;
      }
      if (target.tagName === 'A') {
        var href = target.getAttribute('href') || '';
        if (/^(https?:)?\/\//i.test(href) &&
            href.indexOf(window.location.origin) !== 0) {
          note('That path leads off this app, so it was not followed from here.');
          return;
        }
      }
      target.scrollIntoView({ block: 'center' });
      if (target.tagName === 'BUTTON' || target.tagName === 'A') target.click();
      else if (target.focus) target.focus();
      note('One tap, straight there.');
    }
    function render() {
      pavedBox.textContent = ''; sugBox.textContent = ''; ctrlBox.textContent = '';
      var paved = pavedList(state);
      pavedBox.appendChild(el('h3', paved.length ? 'Paved — one tap' :
        'Nothing paved yet. Walk your usual routes; dirt paths will show here.'));
      paved.forEach(function (p) {
        var row = el('div');
        var go = btn(p.label + (p.manual ? ' · Manual' : ' · Paved from use'),
          'Go to ' + p.label);
        go.addEventListener('click', function () { jump(p.id); });
        var un = btn('Unpave', 'Unpave ' + p.label);
        un.addEventListener('click', function () {
          unpave(state, p.id); persist(); render();
          note('Unpaved. The counts stay unless you clear them.');
        });
        row.appendChild(go); row.appendChild(un);
        row.appendChild(el('span', ' used ' + p.total + '×' +
          (p.stale ? ' · grass growing back (unused 30+ days)' : '') +
          (p.stepsSavedEstimate ? ' · ≈' + p.stepsSavedEstimate +
            ' steps saved (estimate)' : '')));
        pavedBox.appendChild(row);
      });
      suggestions(state).forEach(function (s) {
        var row = el('div');
        row.appendChild(el('p', 'Dirt path: “' + s.label + '” — ' + s.recent +
          ' visits in 14 days (' + s.total + ' total). Pave it?'));
        var yes = btn('Pave it', 'Pave ' + s.label);
        yes.addEventListener('click', function () {
          pave(state, s.id); persist(); render();
          note('Paved. One tap from here now.');
        });
        var no = btn('Not now', 'Dismiss paving ' + s.label);
        no.addEventListener('click', function () {
          dismiss(state, s.id); persist(); render();
          note('Left as dirt. I will not ask again until use doubles.');
        });
        row.appendChild(yes); row.appendChild(no);
        sugBox.appendChild(row);
      });
      var rec = btn(state.recording ? 'Recording: on — tap to stop' :
        'Recording: off — tap to resume', 'Toggle path recording');
      rec.addEventListener('click', function () {
        setRecording(state, !state.recording); persist(); render();
        note(state.recording ? 'Recording named destinations again, on-device only.' :
          'Recording stopped. Nothing new is counted.');
      });
      var exp = btn('Export my paths (download)', 'Export paved paths as a file');
      exp.addEventListener('click', async function () {
        try {
          await globalThis.ThingsDownloadBlob(
            new Blob([exportData(state)], { type: 'application/json' }),
            APP + '-paved-paths.json');
          note(globalThis.ThingsBookAndroid
            ? 'Saved to your chosen location — your counts, your file.'
            : 'Download started — your counts, your file.');
        } catch (e) { note('Not saved: ' + (e.message || e)); }
      });
      var impLabel = el('label', ' Import: ');
      var imp = el('input'); imp.type = 'file'; imp.accept = 'application/json';
      imp.setAttribute('aria-label', 'Import paved paths file');
      imp.style.minHeight = '48px';
      imp.addEventListener('change', function () {
        var f = imp.files && imp.files[0]; if (!f) return;
        f.text().then(function (text) {
          var r = importData(state, text);
          if (r.ok) { persist(); render(); note('Imported ' + r.paths + ' paths.'); }
          else note('That file was not imported (' + r.reason + '). Nothing changed.');
        });
      });
      impLabel.appendChild(imp);
      var clr = btn('Clear all counts', 'Clear all paved path counts');
      clr.addEventListener('click', function () {
        clearAll(state); persist(); render();
        note('Cleared. Every count and paved path on this device is gone.');
      });
      var mLabel = el('input');
      mLabel.placeholder = 'Manual path name'; mLabel.maxLength = 80;
      mLabel.setAttribute('aria-label', 'Manual path name');
      mLabel.style.cssText = 'min-height:48px;margin:4px;padding:10px;border-radius:10px';
      var mId = el('input');
      mId.placeholder = 'Destination id on this page'; mId.maxLength = 80;
      mId.setAttribute('aria-label', 'Manual path destination id');
      mId.style.cssText = mLabel.style.cssText;
      var mAdd = btn('Add manual path', 'Add manual paved path');
      mAdd.addEventListener('click', function () {
        var id = mId.value.trim();
        if (!doc.getElementById(id)) {
          note('No place with that id is on this page, so no manual path was added.');
          return;
        }
        var r = addManual(state, id, mLabel.value);
        if (r.ok) { persist(); render(); note('Manual path added and labelled Manual.'); }
        else note('Not added (' + r.reason + '). Unsafe destinations cannot be paved.');
      });
      [rec, exp, impLabel, clr, mLabel, mId, mAdd].forEach(function (n) {
        ctrlBox.appendChild(n);
      });
    }
    box.appendChild(head); box.appendChild(sub); box.appendChild(status);
    box.appendChild(pavedBox); box.appendChild(sugBox); box.appendChild(ctrlBox);
    var host = doc.getElementById('paved-paths-app');
    if (host) host.appendChild(box);
    else if (doc.body) doc.body.insertBefore(box, doc.body.firstChild);
    doc.addEventListener('click', function (ev) {
      if (!state.recording || box.contains(ev.target)) return;
      var t = ev.target.closest ? ev.target.closest('button,a,[data-path]') : null;
      if (!t || box.contains(t)) return;
      var id = t.getAttribute('data-path') || t.id;
      var label = t.getAttribute('aria-label') || t.textContent;
      var before = suggestions(state).length;
      var r = recordUse(state, id, label, Date.now());
      if (r.recorded) { persist();
        if (suggestions(state).length !== before) render(); }
    }, true);
    render();
    return box;
  }
  return { KEY: KEY, createState: createState, load: load, save: save,
    recordUse: recordUse, recentUses: recentUses, score: score,
    suggestions: suggestions, pavedList: pavedList, pave: pave,
    unpave: unpave, dismiss: dismiss, addManual: addManual,
    setRecording: setRecording, clearAll: clearAll,
    exportData: exportData, importData: importData,
    isSafeTarget: isSafeTarget, syntheticProof: syntheticProof, mount: mount };
});
