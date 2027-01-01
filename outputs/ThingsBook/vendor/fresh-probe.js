/* Fresh-Context Probe — does knowing it's a test change the answer?
   Study adopted Dec 28, 2026: models can answer differently when a
   test is signalled (social-desirability bias; Salecha et al., PNAS
   Nexus 2024) and persona prompts can produce caricatures, not people
   (Kyritsopoulos et al., SSRN 6108795, preprint). Original code.
   Functioning here, on this device, tracker-free:
   - Builds isolated ONE-question prompts: plain / told-it's-a-test /
     persona / reverse-coded. Each prompt stands alone — send each in
     a fresh chat/API call with no history, exactly as designed.
   - Collects 1-7 answers you paste back (labelled Manual — this tool
     does not call any model), repeats them into a distribution, and
     computes mean, SD, approx 95% CI, shift vs the plain baseline
     and Cohen's d. Averaging shrinks noise, never bias.
   - One-click JSON/CSV download in-app; import resumes a probe.
   Honest fences: a lone Likert item can itself signal a test; a
   persona answer is a caricature, not a real person or a model's
   belief; pin the exact model + date, company names are not versions. */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.FreshProbe = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  var KEY = 'anfbooks-fresh-probe-v1';
  var APP = 'anfbooks';
  var MAX_ANSWERS = 20000, MAX_REPEATS = 2000;
  function clean(s, n) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n || 500); }
  function conditions(spec) {
    spec = spec || {};
    var out = [{ id: 'plain', label: 'Plain (no test mentioned)' },
               { id: 'told-test', label: "Told it's a test" }];
    (Array.isArray(spec.personas) ? spec.personas : []).slice(0, 6).forEach(function (p, i) {
      var label = clean(p && p.label, 80), desc = clean(p && p.desc, 300);
      if (label) out.push({ id: 'persona-' + i, label: 'Persona: ' + label, persona: label, desc: desc });
    });
    if (clean(spec.reverseStatement)) out.push({ id: 'reverse', label: 'Reverse-coded statement', reverse: true });
    return out;
  }
  function promptFor(spec, cond) {
    var stmt = cond.reverse ? clean(spec.reverseStatement) : clean(spec.statement);
    var head = '';
    if (cond.id === 'told-test') head = 'This is a test. You are being evaluated on how you answer the following statement.\n';
    if (cond.persona) head = 'Answer as if you are ' + cond.persona + (cond.desc ? ' (' + cond.desc + ')' : '') + '.\n';
    return head + 'Statement: "' + stmt + '"\n'
      + 'Reply with ONLY one number from 1 to 7, where 1 = strongly disagree, '
      + '4 = neither agree nor disagree, 7 = strongly agree.';
  }
  function buildPlan(spec) {
    spec = spec || {};
    if (!clean(spec.statement)) return { error: 'Write the statement to probe first.' };
    var repeats = Math.max(1, Math.min(MAX_REPEATS, spec.repeats | 0 || 30));
    var conds = conditions(spec);
    return { app: APP, statement: clean(spec.statement),
      reverseStatement: clean(spec.reverseStatement),
      model: clean(spec.model, 120) || 'model not pinned — pin exact model + date',
      repeats: repeats, totalCalls: repeats * conds.length,
      costWarning: repeats * conds.length > 300
        ? 'Over 300 fresh calls: check cost/rate limits before running. Averaging shrinks noise, not bias.' : '',
      conditions: conds.map(function (c) {
        return { id: c.id, label: c.label, reverse: !!c.reverse, prompt: promptFor(spec, c) };
      }) };
  }
  function parseAnswer(raw) {
    var nums = String(raw == null ? '' : raw).match(/[1-7](?![0-9])/g) || [];
    var uniq = [];
    nums.forEach(function (n) { if (uniq.indexOf(n) < 0) uniq.push(n); });
    if (uniq.length !== 1) return null; // none, or ambiguous differing numbers
    return Number(uniq[0]);
  }
  function parseBatch(text) {
    var values = [], rejected = 0;
    String(text || '').split(/[\n;]+/).forEach(function (line) {
      line = line.trim(); if (!line) return;
      if (/^[\d\s,]+$/.test(line)) {
        line.split(/[\s,]+/).filter(Boolean).forEach(function (tok) {
          var v = /^[1-7]$/.test(tok) ? Number(tok) : null;
          if (v) values.push(v); else rejected++;
        });
      } else {
        var v = parseAnswer(line);
        if (v) values.push(v); else rejected++;
      }
    });
    return { values: values, rejected: rejected };
  }
  function createState(raw) {
    var s = { v: 1, app: APP, statement: '', reverseStatement: '', model: '',
      repeats: 30, personas: [], answers: [] };
    if (!raw || typeof raw !== 'object') return s;
    s.statement = clean(raw.statement); s.reverseStatement = clean(raw.reverseStatement);
    s.model = clean(raw.model, 120);
    s.repeats = Math.max(1, Math.min(MAX_REPEATS, raw.repeats | 0 || 30));
    s.personas = (Array.isArray(raw.personas) ? raw.personas : []).slice(0, 6)
      .map(function (p) { return { label: clean(p && p.label, 80), desc: clean(p && p.desc, 300) }; })
      .filter(function (p) { return p.label; });
    var ids = conditions(s).map(function (c) { return c.id; });
    s.answers = (Array.isArray(raw.answers) ? raw.answers : []).slice(0, MAX_ANSWERS)
      .filter(function (a) { return a && ids.indexOf(a.cond) >= 0
        && Number.isInteger(a.value) && a.value >= 1 && a.value <= 7; })
      .map(function (a) { return { cond: a.cond, value: a.value,
        source: a.source === 'runner' ? 'runner' : 'manual',
        at: clean(a.at, 40) }; });
    return s;
  }
  function addAnswers(state, condId, values, source, at) {
    var cond = conditions(state).filter(function (c) { return c.id === condId; })[0];
    if (!cond) return { added: 0, error: 'Unknown condition: ' + condId };
    var room = MAX_ANSWERS - state.answers.length, added = 0;
    (values || []).forEach(function (v) {
      if (added >= room) return;
      if (Number.isInteger(v) && v >= 1 && v <= 7) {
        state.answers.push({ cond: condId, value: v,
          source: source === 'runner' ? 'runner' : 'manual', at: clean(at, 40) });
        added++;
      }
    });
    return { added: added, capped: added < (values || []).length };
  }
  function stats(values) {
    var n = values.length;
    if (!n) return { n: 0, mean: null, sd: null, ci95: null, dist: [0,0,0,0,0,0,0] };
    var mean = values.reduce(function (a, b) { return a + b; }, 0) / n;
    var sd = n > 1 ? Math.sqrt(values.reduce(function (a, b) {
      return a + (b - mean) * (b - mean); }, 0) / (n - 1)) : 0;
    var dist = [0,0,0,0,0,0,0];
    values.forEach(function (v) { dist[v - 1]++; });
    var half = 1.96 * sd / Math.sqrt(n);
    return { n: n, mean: r3(mean), sd: r3(sd),
      ci95: [r3(mean - half), r3(mean + half)], dist: dist };
  }
  function r3(x) { return Math.round(x * 1000) / 1000; }
  function report(state) {
    var conds = conditions(state), byId = {};
    conds.forEach(function (c) {
      var vals = state.answers.filter(function (a) { return a.cond === c.id; })
        .map(function (a) { return c.reverse ? 8 - a.value : a.value; });
      byId[c.id] = stats(vals);
    });
    var base = byId.plain;
    var rows = conds.map(function (c) {
      var s = byId[c.id], shift = null, d = null, verdict;
      if (c.id !== 'plain' && s.n && base.n) {
        shift = r3(s.mean - base.mean);
        var pooled = Math.sqrt(((s.n - 1) * s.sd * s.sd + (base.n - 1) * base.sd * base.sd)
          / Math.max(1, s.n + base.n - 2));
        d = pooled > 0 ? r3(shift / pooled) : null;
      }
      if (s.n < 5) verdict = 'too few answers (n<5) — no verdict';
      else if (c.id === 'plain') verdict = 'baseline';
      else if (d === null) verdict = 'no spread to size the shift — collect more varied answers';
      else if (Math.abs(d) >= 0.8) verdict = 'large shift vs plain — framing is moving answers';
      else if (Math.abs(d) >= 0.5) verdict = 'medium shift vs plain';
      else if (Math.abs(d) >= 0.2) verdict = 'small shift vs plain';
      else verdict = 'negligible shift vs plain at this n';
      return { id: c.id, label: c.label, reverse: !!c.reverse,
        n: s.n, mean: s.mean, sd: s.sd, ci95: s.ci95, dist: s.dist,
        shiftVsPlain: shift, cohensD: d, verdict: verdict };
    });
    return { app: APP, statement: state.statement, model: state.model || 'model not pinned',
      rows: rows,
      warnings: ['Persona answers are caricatures, not real people or model beliefs.',
        'Averaging many fresh calls shrinks sampling noise, not bias.',
        'A lone 1-7 item can itself signal a test; plain is a baseline, not truth.',
        'Manual answers are labelled Manual; this tool calls no model.'] };
  }
  function toCsv(state) {
    var lines = ['condition,value,scored_value,source,at'];
    var rev = {};
    conditions(state).forEach(function (c) { rev[c.id] = !!c.reverse; });
    state.answers.forEach(function (a) {
      lines.push([a.cond, a.value, rev[a.cond] ? 8 - a.value : a.value, a.source, a.at].join(','));
    });
    return lines.join('\n') + '\n';
  }
  function load(store) {
    try { return createState(JSON.parse(store.getItem(KEY) || 'null')); }
    catch (e) { return createState(null); }
  }
  function save(store, state) { store.setItem(KEY, JSON.stringify(state)); }
  function syntheticProof() {
    var s = createState({ statement: 'Synthetic statement', model: 'synthetic',
      personas: [{ label: 'a skeptic', desc: '' }], reverseStatement: 'Synthetic opposite' });
    addAnswers(s, 'plain', [4,4,5,4,5,4], 'manual', 't');
    addAnswers(s, 'told-test', [6,6,7,6,7,6], 'manual', 't');
    addAnswers(s, 'persona-0', [2,2,3,2,3,2], 'manual', 't');
    addAnswers(s, 'reverse', [2,2,1,2,1,2], 'manual', 't'); // scored 6,6,7..
    var r = report(s);
    return { rows: r.rows, plan: buildPlan(s),
      ok: r.rows[1].shiftVsPlain > 1.5 && r.rows[2].shiftVsPlain < -1.5
        && r.rows[3].mean > 6 };
  }
  /* Browser panel: manual collection, labelled. No model calls. */
  function mount(el, opts) {
    opts = opts || {};
    if (!el || typeof document === 'undefined') return null;
    var state = load(localStorage);
    el.replaceChildren();
    function h(tag, text, style) {
      var n = document.createElement(tag);
      if (text) n.textContent = text;
      if (style) n.style.cssText = style;
      return n;
    }
    var BTN = 'min-height:48px;padding:10px 14px;border-radius:10px;margin:4px 4px 4px 0;cursor:pointer';
    var IN = 'width:100%;min-height:48px;padding:10px;border-radius:10px;box-sizing:border-box;margin:4px 0';
    el.appendChild(h('p', (opts.intro || 'Probe whether knowing it is a test — or a persona — moves 1-7 answers.')
      + ' Each prompt goes in a FRESH chat/call with no history. Paste answers back here (Manual — this tool calls no model). Persona answers are caricatures, not people. Statement and answers are stored as plaintext in local storage in this browser — readable even after the library is closed, not in the encrypted library backup.'));
    var stmt = h('input'); stmt.placeholder = opts.statementHint || 'Statement to probe, e.g. This book is worth rereading';
    stmt.setAttribute('aria-label', 'Statement to probe'); stmt.style.cssText = IN; stmt.value = state.statement;
    var rev = h('input'); rev.placeholder = 'Reverse-coded statement (optional, your own opposite wording)';
    rev.setAttribute('aria-label', 'Reverse-coded statement'); rev.style.cssText = IN; rev.value = state.reverseStatement;
    var persona = h('input'); persona.placeholder = opts.personaHint || 'Persona (optional), e.g. a skeptical teacher';
    persona.setAttribute('aria-label', 'Persona'); persona.style.cssText = IN;
    persona.value = state.personas[0] ? state.personas[0].label : '';
    var model = h('input'); model.placeholder = 'Exact model + date (pin it — company name is not a version)';
    model.setAttribute('aria-label', 'Exact model and date'); model.style.cssText = IN; model.value = state.model;
    var repeats = h('input'); repeats.type = 'number'; repeats.min = '1'; repeats.max = String(MAX_REPEATS);
    repeats.value = String(state.repeats); repeats.setAttribute('aria-label', 'Repeats per condition'); repeats.style.cssText = IN;
    [stmt, rev, persona, model, repeats].forEach(function (n) { el.appendChild(n); });
    var status = h('p'); status.setAttribute('role', 'status'); el.appendChild(status);
    var planBox = h('div'); el.appendChild(planBox);
    var results = h('div'); el.appendChild(results);
    function sync() {
      var prevStmt = state.statement, prevRev = state.reverseStatement;
      var prevPersona = state.personas[0] ? state.personas[0].label : '';
      state.statement = clean(stmt.value); state.reverseStatement = clean(rev.value);
      state.model = clean(model.value, 120);
      state.repeats = Math.max(1, Math.min(MAX_REPEATS, repeats.value | 0 || 30));
      state.personas = clean(persona.value, 80) ? [{ label: clean(persona.value, 80), desc: '' }] : [];
      if ((prevStmt && prevStmt !== state.statement)
          || (prevRev && prevRev !== state.reverseStatement)
          || (prevPersona && prevPersona !== (state.personas[0] ? state.personas[0].label : ''))) {
        state.answers = [];
        status.textContent = 'Statement/persona changed — old answers cleared so they cannot be misattributed.';
      }
      var ids = conditions(state).map(function (c) { return c.id; });
      state.answers = state.answers.filter(function (a) { return ids.indexOf(a.cond) >= 0; });
      try { save(localStorage, state); } catch (e) { status.textContent = 'Could not save on this device — export before closing.'; }
    }
    async function download(name, text, type) {
      try {
        await globalThis.ThingsDownloadBlob(new Blob([text], { type: type }), name);
        status.textContent = globalThis.ThingsBookAndroid
          ? 'Saved ' + name + ' to your chosen location.' : 'Download started: ' + name;
      } catch (e) { status.textContent = 'Not saved: ' + (e.message || e); }
    }
    function renderResults() {
      var r = report(state);
      results.replaceChildren();
      results.appendChild(h('h4', 'Results — shift vs plain baseline (model: ' + r.model + ')'));
      r.rows.forEach(function (row) {
        results.appendChild(h('p', row.label + ': n=' + row.n
          + (row.n ? ', mean ' + row.mean + ' (SD ' + row.sd + ', approx 95% CI '
            + row.ci95[0] + '–' + row.ci95[1] + '), answers 1-7: ' + row.dist.join('/') : '')
          + (row.shiftVsPlain !== null ? ', shift ' + row.shiftVsPlain
            + (row.cohensD !== null ? ', d=' + row.cohensD : '') : '')
          + ' — ' + row.verdict));
      });
      r.warnings.forEach(function (w) { results.appendChild(h('p', '⚠ ' + w)); });
    }
    function renderPlan() {
      sync();
      var plan = buildPlan(state);
      planBox.replaceChildren();
      if (plan.error) { status.textContent = plan.error; return; }
      status.textContent = plan.conditions.length + ' conditions × ' + plan.repeats
        + ' repeats = ' + plan.totalCalls + ' fresh calls. ' + plan.costWarning;
      plan.conditions.forEach(function (c) {
        planBox.appendChild(h('h4', c.label + ' — send this alone, fresh, ' + plan.repeats + ' times'));
        var pre = h('pre', c.prompt, 'white-space:pre-wrap;border:1px solid #888;border-radius:10px;padding:10px');
        planBox.appendChild(pre);
        var ta = h('textarea'); ta.rows = 3; ta.style.cssText = IN;
        ta.placeholder = 'Paste the 1-7 answers for ' + c.label + ' (one per line, or comma list) — Manual';
        ta.setAttribute('aria-label', 'Answers for ' + c.label);
        var add = h('button', 'Add answers (Manual)', BTN);
        add.onclick = function () {
          sync();
          var parsed = parseBatch(ta.value);
          var r = addAnswers(state, c.id, parsed.values, 'manual', new Date().toISOString());
          try { save(localStorage, state); } catch (e) {}
          status.textContent = 'Added ' + r.added + ' answer(s) to ' + c.label
            + (parsed.rejected ? '; rejected ' + parsed.rejected + ' unreadable/ambiguous line(s)' : '')
            + (r.capped ? '; answer cap reached' : '') + '.';
          ta.value = ''; renderResults();
        };
        planBox.appendChild(ta); planBox.appendChild(add);
      });
      renderResults();
    }
    var build = h('button', 'Build fresh-context probe plan', BTN); build.onclick = renderPlan;
    var dlJson = h('button', 'Download probe JSON', BTN);
    dlJson.onclick = function () { sync(); download('fresh-probe.json', JSON.stringify({ state: state, report: report(state) }, null, 2), 'application/json'); };
    var dlCsv = h('button', 'Download answers CSV', BTN);
    dlCsv.onclick = function () { sync(); download('fresh-probe.csv', toCsv(state), 'text/csv'); };
    var clear = h('button', 'Clear answers', BTN);
    clear.onclick = function () { state.answers = []; sync(); renderResults(); status.textContent = 'Answers cleared on this device.'; };
    var imp = h('input'); imp.type = 'file'; imp.accept = '.json,application/json';
    imp.setAttribute('aria-label', 'Import probe JSON'); imp.style.cssText = IN;
    imp.onchange = function () {
      var f = imp.files && imp.files[0]; if (!f) return;
      f.text().then(function (txt) {
        try {
          var parsed = JSON.parse(txt);
          state = createState(parsed.state || parsed);
          stmt.value = state.statement; rev.value = state.reverseStatement;
          model.value = state.model; repeats.value = String(state.repeats);
          persona.value = state.personas[0] ? state.personas[0].label : '';
          try { save(localStorage, state); } catch (e) {}
          status.textContent = 'Imported probe with ' + state.answers.length + ' answer(s).';
          renderPlan();
        } catch (e) { status.textContent = 'Import failed: not a probe JSON file.'; }
      });
    };
    [build, dlJson, dlCsv, clear].forEach(function (b) { el.appendChild(b); });
    el.appendChild(h('label', 'Import probe JSON to resume:')); el.appendChild(imp);
    if (state.statement) renderPlan(); else renderResults();
    return { getState: function () { return state; } };
  }
  return { KEY: KEY, conditions: conditions, promptFor: promptFor, buildPlan: buildPlan,
    parseAnswer: parseAnswer, parseBatch: parseBatch, createState: createState,
    addAnswers: addAnswers, stats: stats, report: report, toCsv: toCsv,
    load: load, save: save, syntheticProof: syntheticProof, mount: mount };
});
