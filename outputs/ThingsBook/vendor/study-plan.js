'use strict';
/* 10-Day / 7-Topic Study Plan engine — original code, local-only.
   Honest frame: ten days starts a practice; it does not transform a person.
   Method follows the two high-utility techniques in Dunlosky et al. (2013):
   practice testing (retrieval) and distributed practice (spacing).
   No copyrighted text is bundled; readings are named, prompts are original.
   Nothing here is coursework help for any AI-barred course. */
(function (root) {
  var TOPICS = [
    { id:'persuasion', name:'Persuasion psychology', field:'intelligence',
      claim:'Influence tactics (reciprocity, social proof, authority, scarcity) are real but context-bound; effects shrink outside the original settings.',
      source:'Cialdini, Influence (1984/2021) — named only, not bundled; check claims against replications.',
      read:'One chapter or a primary paper abstract; note where the tactic fails.',
      practice:'Spot one tactic in an ad or pitch today; write how you would answer it honestly.',
      recall:'Name four influence principles and one limit of each, closed-book.' },
    { id:'ai', name:'AI literacy', field:'skills',
      claim:'Models predict plausible text; fluency is not truth. Verification, not prompting tricks, is the durable skill.',
      source:'Model cards and primary docs of the tools you use; test outputs against sources you can check.',
      read:'One model card or system doc; list what it does not guarantee.',
      practice:'Take one AI answer and verify every factual claim against a primary source.',
      recall:'Explain, closed-book, why a confident answer can still be wrong.' },
    { id:'nervous', name:'Nervous system & stress', field:'education',
      claim:'Sleep, exercise, slow breathing and daylight have decent evidence; popular polyvagal framing is scientifically contested (Grossman 2023).',
      source:'Grossman (2023), Biological Psychology — critique of polyvagal premises; sleep/exercise reviews.',
      read:'One review on sleep or exercise and mood; skip miracle-regulation claims.',
      practice:'Ten minutes of daylight walk + slow breathing; note state before/after.',
      recall:'List three regulation habits with evidence and one popular claim that is contested.' },
    { id:'money', name:'Financial literacy', field:'money',
      claim:'Teaching alone barely moves money behaviour (Fernandes et al. 2014: ~0.1% of variance); just-in-time learning tied to a real decision works better.',
      source:'Fernandes, Lynch & Netemeyer (2014), Management Science 60(8).',
      read:'Your own last month of spending; one concept (interest, fees, or compounding) from a credible source.',
      practice:'Make one concrete money decision today and write the reasoning. Money ideas belong in the Business chat.',
      recall:'Explain compound interest and one fee trap, closed-book, with numbers.' },
    { id:'stoicism', name:'Stoicism & resilience', field:'intelligence',
      claim:'Small trials of Stoic training show reduced rumination and higher self-efficacy (MacLellan & Derakshan 2021, n=45); not a cure, not suppression.',
      source:'Epictetus, Enchiridion and Marcus Aurelius, Meditations (public domain); MacLellan & Derakshan (2021).',
      read:'Enchiridion §§1–10 (public domain); mark what is and is not in your control.',
      practice:'One dichotomy-of-control journal entry on a real irritation today.',
      recall:'State the dichotomy of control and apply it to yesterday, closed-book.' },
    { id:'communication', name:'Communication', field:'skills',
      claim:'Listening accuracy and clear structure beat charisma tricks; teach-back exposes gaps rhetoric hides.',
      source:'Primary communication research and your own recorded practice; measure understanding, not applause.',
      read:'One piece on listening or explanation; extract a structure you can reuse.',
      practice:'Explain yesterday\u2019s topic aloud in 3 minutes; note every place you stumbled.',
      recall:'Reproduce your explanation structure closed-book, then check it.' },
    { id:'values', name:'Self-awareness & values', field:'education',
      claim:'Written values only help when tied to scheduled behaviour; insight without a calendar entry decays.',
      source:'Your own journal data over time; compare stated values with where hours actually went.',
      read:'Your last week\u2019s calendar against the life you say you want.',
      practice:'Write three values and one scheduled act for each this week.',
      recall:'Name your three values and their scheduled acts, closed-book.' }
  ];
  /* Adjacent set from the 15-day variants of the same meme — included, labelled. */
  var EXTENSION = [
    { id:'branding', name:'Personal branding (15-day variant)', field:'skills',
      claim:'Trust compounds from kept promises made visible; branding without substance is decoration.',
      source:'Your own published work and feedback, not guru claims.',
      read:'Audit what a stranger would conclude from your public work.',
      practice:'Publish or polish one proof-of-work artefact.',
      recall:'State your one-line promise and its proof, closed-book.' },
    { id:'eq', name:'Emotional intelligence (15-day variant)', field:'intelligence',
      claim:'Emotion labelling and pause-before-reply are trainable; trait-EQ scores are weaker evidence than behaviour.',
      source:'Affect-labelling studies; your own conflict log.',
      read:'One study on affect labelling.',
      practice:'Name the feeling before replying in one hard exchange today.',
      recall:'List the pause-label-choose steps closed-book.' },
    { id:'vision', name:'The life you actually want (15-day variant)', field:'education',
      claim:'A written direction helps only when reviewed against actual weeks.',
      source:'Your calendar and journal, reviewed monthly.',
      read:'Re-read your Day-7 values entry.',
      practice:'Draft a one-page direction and one next physical step.',
      recall:'Recite the direction and next step closed-book.' }
  ];
  var FIELDS = ['intelligence','memory','education','skills','money'];
  var SPACING = [1,3,7,14,30]; /* days after first study: distributed practice */

  function buildPlan(startISO, opts) {
    opts = opts || {};
    var start = startISO ? new Date(startISO + 'T00:00:00') : new Date();
    var days = [];
    function iso(d){ var m = d.getMonth() + 1, day = d.getDate();
      return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day; }
    function add(d,n){ var x=new Date(d); x.setDate(x.getDate()+n); return x; }
    TOPICS.forEach(function(t,i){
      days.push({ day:i+1, date:iso(add(start,i)), kind:'topic', topic:t.id,
        title:t.name, field:t.field, claim:t.claim, source:t.source,
        read:t.read, practice:t.practice, recall:t.recall,
        abstractField:FIELDS[i % FIELDS.length],
        reviews: SPACING.map(function(s){ return iso(add(start,i+s)); }) });
    });
    days.push({ day:8, date:iso(add(start,7)), kind:'retrieval',
      title:'Interleaved retrieval — all 7 topics, closed-book', field:'memory',
      claim:'Mixing topics forces you to choose the idea, not just repeat it (interleaving, moderate utility).',
      source:'Dunlosky et al. (2013) utility ratings.',
      read:'No new reading. Shuffle the seven recall prompts.',
      practice:'Answer all seven recall prompts aloud or on paper before checking anything.',
      recall:'Score each topic 0–2 honestly; the lowest two get tomorrow\u2019s first hour.',
      abstractField:FIELDS[7 % FIELDS.length], reviews:[iso(add(start,14)), iso(add(start,30))] });
    days.push({ day:9, date:iso(add(start,8)), kind:'teachback',
      title:'Teach-back day — explain it to a person', field:'skills',
      claim:'Teaching exposes gaps that rereading hides; confidence after rereading is a known illusion.',
      source:'Roediger & Karpicke (2006) testing-effect experiments.',
      read:'Only what your teach-back proved you do not know.',
      practice:'Teach your two weakest topics to someone (or record yourself) for 10 minutes each.',
      recall:'Write what the listener asked that you could not answer.',
      abstractField:FIELDS[8 % FIELDS.length], reviews:[iso(add(start,16)), iso(add(start,30))] });
    days.push({ day:10, date:iso(add(start,9)), kind:'review',
      title:'Values review + next 30 days', field:'education',
      claim:'Day 10 is a checkpoint, not a transformation. Retention is decided by the spacing queue you keep.',
      source:'Cepeda et al. distributed-practice meta-analysis (317 experiments).',
      read:'Your ten days of recall scores and journal entries.',
      practice:'Schedule the 14- and 30-day reviews in a real calendar; pick the next book per topic from your library.',
      recall:'Closed-book: the one idea per topic you will still use in a month.',
      abstractField:FIELDS[9 % FIELDS.length], reviews:[iso(add(start,23)), iso(add(start,39))] });
    if (opts.extension15) {
      EXTENSION.forEach(function(t,i){
        days.push({ day:11+i, date:iso(add(start,10+i)), kind:'extension', topic:t.id,
          title:t.name, field:t.field, claim:t.claim, source:t.source, read:t.read,
          practice:t.practice, recall:t.recall, abstractField:FIELDS[(10+i)%FIELDS.length],
          reviews: SPACING.map(function(s){ return iso(add(start,10+i+s)); }) });
      });
      days.push({ day:14, date:iso(add(start,13)), kind:'retrieval',
        title:'Extension retrieval — branding, EQ, vision', field:'memory',
        claim:'Same rule: closed-book first, check after.', source:'Dunlosky et al. (2013).',
        read:'No new reading.', practice:'Answer the three extension recall prompts.',
        recall:'Score 0–2 each.', abstractField:FIELDS[13%FIELDS.length],
        reviews:[iso(add(start,20)), iso(add(start,43))] });
      days.push({ day:15, date:iso(add(start,14)), kind:'review',
        title:'15-day close — keep or drop each practice', field:'education',
        claim:'Keep only practices with evidence in your own log.', source:'Your ten/fifteen days of scores.',
        read:'Your full log.', practice:'Keep, shrink, or drop each daily practice in writing.',
        recall:'The kept list, closed-book.', abstractField:FIELDS[14%FIELDS.length],
        reviews:[iso(add(start,29)), iso(add(start,44))] });
    }
    return days;
  }

  function abstractPrompt(day) {
    return 'Daily abstract (' + day.abstractField + '): in 5–8 lines, what did today\u2019s study change in how you will act? ' +
      (day.abstractField === 'money' ? 'Money ideas go to the Business chat. ' : '') +
      'End with one question you still cannot answer.';
  }

  /* Conflated-set gate: the actual video file in this lane showed a free
     on-device voice-cloning model (ZONOS3-Mini by Zyphra). Labelled honestly;
     this is an evaluation checklist, never a bundled model or a pack substitute. */
  var VOICE_CLONE_GATE = {
    label:'Actual-file set (conflated): free on-device voice cloning — evaluation gate only',
    facts:['ZONOS3-Mini by Zyphra, released 9 Nov 2026; weights Apache 2.0, code MIT (commercial use allowed).',
      '43 languages listed; text normalisation covers only 9 — numbers/dates may read badly elsewhere.',
      '800M total / ~100M active params (sparse MoE); browser WebGPU download ~920 MB; GGUF ~660 MB.',
      'Vendor-reported speed: <570 ms first audio Pixel 9 browser, <150 ms M3 MacBook Air — not independently reproduced.',
      'Vendor benchmark (ZTTS2-Eval) is self-run; treat rankings as claims, not verdicts.'],
    gates:['Consent: clone only your own voice or a voice with clear permission. Licence does not grant voice rights.',
      'Pack truth: a clone is labelled clone, never presented as the original voice pack.',
      'Ears gate: original-vs-clone listening verdict by the user before any narration wiring.',
      'Size gate: state download/RAM plainly before fetching; nothing bundled silently.',
      'Offline gate: prove no audio/text leaves the device in the chosen runtime.']
  };


  /* Progress shape, validated wherever it comes from (sealed store or
     the earlier plain-storage copy): only a start date, the extension
     flag and per-day done ticks survive; anything else is dropped, and
     a non-object is corruption, never silently an empty plan. */
  function cleanState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var out = { extension15: raw.extension15 === true, done: {} };
    if (typeof raw.start === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.start)) {
      var parts = raw.start.split('-').map(Number);
      var probe = new Date(parts[0], parts[1] - 1, parts[2]);
      if (probe.getFullYear() === parts[0] && probe.getMonth() === parts[1] - 1 &&
          probe.getDate() === parts[2]) out.start = raw.start;
    }
    if (raw.done && typeof raw.done === 'object' && !Array.isArray(raw.done)) {
      Object.keys(raw.done).forEach(function(k){
        if (/^\d{1,2}$/.test(k) && raw.done[k] === true) out.done[k] = true;
      });
    }
    return out;
  }
  /* The pre-fix copy in plain local storage. Absent is fine; present but
     unreadable is reported as corrupt so the caller can surface it and
     leave the raw copy untouched instead of overwriting it. */
  function parseLegacy(raw) {
    if (raw == null) return null;
    var parsed;
    try { parsed = JSON.parse(raw); } catch (e) { return { corrupt: true }; }
    var state = cleanState(parsed);
    return state ? { state: state } : { corrupt: true };
  }
  /* Merging a plain-storage copy into sealed progress never loses a
     tick: done days union; start/extension prefer the sealed copy. */
  function mergeProgress(sealed, legacy) {
    var out = { extension15: !!(sealed.extension15 || legacy.extension15), done: {} };
    var start = sealed.start || legacy.start;
    if (start) out.start = start;
    [legacy, sealed].forEach(function(part){
      Object.keys(part.done || {}).forEach(function(k){ out.done[k] = true; });
    });
    return out;
  }

  var api = { TOPICS:TOPICS, EXTENSION:EXTENSION, FIELDS:FIELDS, SPACING:SPACING,
    buildPlan:buildPlan, abstractPrompt:abstractPrompt, VOICE_CLONE_GATE:VOICE_CLONE_GATE,
    cleanState:cleanState, parseLegacy:parseLegacy, mergeProgress:mergeProgress };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  root.StudyPlan = api;

  /* ---- Browser wiring: nav entry in the library journey ---- */
  if (typeof document === 'undefined') return;
  /* Progress lives sealed with the library key through the app bridge
     (ThingsStudyPlanStore, the syllabus/share-queue pattern): readable
     only while this library is unlocked, never plain global storage.
     The earlier plain copy (LEGACY_KEY) is never auto-migrated or
     auto-deleted: the dialog offers a verified move, and an unreadable
     copy is surfaced and left untouched until the user discards it. */
  var LEGACY_KEY = 'anfbooks.studyPlan.v1';
  var visit = 0; // every dialog visit owns its asynchronous receipts
  var generation = 0; // bumped on lock: pending loads/saves must not resurrect progress
  var saveChain = Promise.resolve(); // saves serialize: two quick ticks cannot revert each other

  function mk(tag, text, style) {
    var node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (style) node.style.cssText = style;
    return node;
  }
  function labelled(label, control) {
    var wrap = mk('label', label + ' ');
    wrap.append(control);
    return wrap;
  }

  async function openPlan(initialStatus) {
    var gen = generation, visitId = ++visit;
    var previous = document.getElementById('study-plan-dialog');
    if (previous) previous.remove();
    var bridge = root.ThingsStudyPlanStore;
    var owner = bridge && typeof bridge.owner === 'function' ? bridge.owner() : null;
    var locked = !bridge || !owner, dialogMounted = false;
    function current() {
      return gen === generation && visitId === visit && bridge === root.ThingsStudyPlanStore
        && (!bridge || typeof bridge.owner !== 'function' || bridge.owner() === owner)
        && (!dialogMounted || (dlg.open && document.getElementById('study-plan-dialog') === dlg));
    }
    // Wait for an already-started write before loading a fresh same-owner view.
    await saveChain;
    if (!current()) return;
    var sealed = null, sealedError = false, legacy = null, legacyCorrupt = false;
    if (!locked) {
      try {
        var rawSealed = await bridge.load(owner);
        if (!current()) return;
        sealed = rawSealed == null ? null : cleanState(rawSealed);
        if (rawSealed != null && !sealed) sealedError = true;
      } catch (e) { if (!current()) return; sealedError = true; }
    }
    var legacyRaw;
    if (!locked) try {
      legacyRaw = localStorage.getItem(LEGACY_KEY);
      var parsed = parseLegacy(legacyRaw);
      if (parsed) { if (parsed.corrupt) legacyCorrupt = true; else legacy = parsed.state; }
    } catch (e) { legacyCorrupt = true; }
    var state = sealed || legacy || { extension15: false, done: {} };
    /* Editing is allowed only when the save target is unambiguous:
       unlocked, sealed copy readable, and no plain copy waiting to be
       moved in (that move is one explicit click, so nothing diverges). */
    var editable = !locked && !sealedError && !legacyCorrupt && !(!sealed && legacy);
    var ext = !!state.extension15;
    var plan = buildPlan(state.start || new Date().toISOString().slice(0,10), { extension15: ext });
    var dlg = document.getElementById('study-plan-dialog');
    if (dlg) dlg.remove();
    dlg = document.createElement('dialog');
    dlg.id = 'study-plan-dialog';
    dlg.style.cssText = 'max-width:760px;width:94vw;max-height:90vh;overflow:auto;border-radius:16px;padding:20px;';
    var statusNode = mk('p', '', 'font-weight:600');
    statusNode.id = 'sp-status';
    statusNode.setAttribute('aria-live', 'polite');
    function setStatus(text) { if (current()) statusNode.textContent = text; }
    function legacyMatches() {
      try { return current() && typeof legacyRaw === 'string' && localStorage.getItem(LEGACY_KEY) === legacyRaw; }
      catch (e) { return false; }
    }
    function removeCapturedLegacy() {
      if (!legacyMatches()) return false;
      try { localStorage.removeItem(LEGACY_KEY); return true; } catch (e) { return false; }
    }

    /* Save through the sealed bridge, computing the next state inside
       the serialized job. Resolves true only on a real receipt; on
       failure the caller reverts its control and the saved progress
       is unchanged — a tick is never shown saved when it was not. */
    function persist(mutator) {
      var job = function() {
        if (!current()) return false;
        var next = mutator(state);
        return bridge.save(next, owner).then(function(){
          if (!current()) return false;
          state = next;
          setStatus('Progress saved — sealed with your library key.');
          return true;
        }, function(){
          if (!current()) return false;
          setStatus('Could not save — your saved progress is unchanged. Check free space and try again.');
          return false;
        });
      };
      var p = saveChain.then(job, job);
      saveChain = p.catch(function(){});
      return p;
    }
    /* Move/merge the plain copy into sealed storage: save sealed first,
       read it back and require every tick present, and only then remove
       the plain copy. Any failure leaves the plain copy untouched. */
    function moveLegacy(mutator, doneText) {
      var job = function() {
        if (!legacyMatches()) { setStatus('The plain copy changed or cannot be read. Nothing was moved; reopen the plan.'); return false; }
        var next = mutator(state);
        return bridge.save(next, owner).then(function(){
          if (!current()) return null;
          return bridge.load(owner);
        }).then(function(back){
          if (!current()) return false;
          var clean = cleanState(back);
          var ok = clean && Object.keys(next.done).every(function(k){ return clean.done[k]; }) &&
            (!next.start || clean.start === next.start) && clean.extension15 === next.extension15;
          if (!ok) throw new Error('verify');
          var removed = removeCapturedLegacy();
          state = clean;
          refreshAfterPending(removed ? doneText : 'Progress saved and verified in sealed storage, but the plain copy changed or could not be removed. It was left untouched.');
          return true;
        }).catch(function(){
          if (!current()) return false;
          setStatus('Could not move your progress into sealed storage — the plain copy is untouched. Check free space and try again.');
          return false;
        });
      };
      var p = saveChain.then(job, job);
      saveChain = p.catch(function(){});
      return p;
    }
    function banner(text, buttonText, onClick) {
      var box = mk('section', undefined, 'border:1px solid #b58900;border-radius:12px;padding:12px;margin:10px 0');
      box.append(mk('p', text, 'margin:0 0 8px'));
      if (buttonText) {
        var btn = mk('button', buttonText);
        btn.type = 'button';
        btn.addEventListener('click', onClick);
        box.append(btn);
      }
      return box;
    }

    var close = mk('button', 'Close', 'float:right');
    close.id = 'sp-close';
    close.addEventListener('click', function(){ if (current()) { ++visit; dlg.close(); } });
    dlg.addEventListener('close', function(){ if (current()) ++visit; });
    // Internal refresh waits for every already accepted edit in this visit.
    // The existing current-visit check is unchanged for manual close/reopen.
    function refreshAfterPending(note) {
      var pending = saveChain;
      pending.then(function(){
        if (!current()) return;
        if (pending !== saveChain) { refreshAfterPending(note); return; }
        dlg.close();
        openPlan(note);
      });
    }
    var startInput = mk('input');
    startInput.type = 'date'; startInput.id = 'sp-start'; startInput.value = state.start || plan[0].date;
    startInput.disabled = !editable;
    startInput.addEventListener('change', function(){
      var wanted = startInput.value;
      persist(function(s){ var n = cleanState(s); n.start = wanted; return n; }).then(function(ok){
        if (!current()) return;
        if (ok) refreshAfterPending(); else startInput.value = state.start || plan[0].date;
      });
    });
    var extInput = mk('input');
    extInput.type = 'checkbox'; extInput.id = 'sp-ext'; extInput.checked = ext;
    extInput.disabled = !editable;
    extInput.addEventListener('change', function(){
      var wanted = extInput.checked;
      persist(function(s){ var n = cleanState(s); n.extension15 = wanted; return n; }).then(function(ok){
        if (!current()) return;
        if (ok) refreshAfterPending(); else extInput.checked = !!state.extension15;
      });
    });
    dlg.append(
      mk('h2', '10-Day / 7-Topic Study Plan', 'margin-top:0'),
      mk('p', 'Ten days starts a practice — it does not make you unrecognisable. ' +
        'Method: closed-book retrieval + spaced reviews (the two high-utility techniques, Dunlosky et al. 2013). ' +
        'Each day pairs with your daily abstract ritual (intelligence · memory · education · skills · money). ' +
        'Progress is sealed with your library key and readable only while your library is open.'),
      labelled('Start', startInput), document.createTextNode(' '),
      labelled('Include 15-day variant topics (branding, emotional intelligence, vision)', extInput),
      close, statusNode, mk('hr'));
    if (locked) {
      dlg.append(banner('Open your library to see and save study progress. The plan itself is below; ' +
        'progress is sealed with your library key, so it cannot be read or changed while locked.'));
    } else if (sealedError && legacy) {
      dlg.append(banner('Your sealed study progress could not be read, so nothing was changed. ' +
        'An earlier plain-storage copy is still here and is shown below.',
        'Replace the unreadable sealed progress with this copy',
        function(){ moveLegacy(function(){ return legacy; }, 'Progress moved into sealed storage; the plain copy was removed after verification.'); }));
    } else if (sealedError) {
      dlg.append(banner('Your sealed study progress could not be read, so nothing was changed and ' +
        'progress cannot be edited. Starting fresh replaces the unreadable copy' +
        (legacyCorrupt ? ' and discards the unreadable plain-storage copy' : '') + '.',
        'Start fresh — replace unreadable progress',
        function(){
          persist(function(){ return { extension15: false, done: {} }; }).then(function(ok){
            if (!ok || !current()) return;
            if (legacyCorrupt && !removeCapturedLegacy()) { setStatus('Saved sealed progress; the unreadable plain copy was left untouched.'); return; }
            dlg.close(); openPlan();
          });
        }));
    } else if (legacyCorrupt && sealed) {
      dlg.append(banner('An earlier plain-storage copy of your progress is unreadable; your sealed ' +
        'progress below is intact and editable. The unreadable copy is left untouched unless you discard it.',
        'Discard the unreadable plain copy',
        function(){
          if (!removeCapturedLegacy()) { setStatus('Could not remove the captured unreadable plain copy. Your sealed progress is unchanged.'); return; }
          dlg.close(); openPlan();
        }));
    } else if (legacyCorrupt) {
      dlg.append(banner('Your earlier plain-storage progress is unreadable, so it was left untouched ' +
        'and progress cannot be edited. Starting fresh discards that unreadable copy.',
        'Discard unreadable progress and start fresh',
        function(){
          persist(function(){ return { extension15: false, done: {} }; }).then(function(ok){
            if (!ok || !current()) return;
            if (!removeCapturedLegacy()) { setStatus('Saved sealed progress; the unreadable plain copy was left untouched.'); return; }
            dlg.close(); openPlan();
          });
        }));
    } else if (legacy && !sealed) {
      dlg.append(banner('Your progress below was saved by an earlier version in plain browser storage, ' +
        'readable while your library is locked. Move it into sealed library storage to keep editing it; ' +
        'the plain copy is removed only after the sealed copy is verified.',
        'Move progress into sealed storage',
        function(){ moveLegacy(function(){ return legacy; }, 'Progress moved into sealed storage; the plain copy was removed after verification.'); }));
    } else if (legacy && sealed) {
      dlg.append(banner('An earlier plain-storage copy of your progress is also on this device. ' +
        'Merging keeps every tick from both copies in sealed storage, then removes the plain copy.',
        'Merge plain copy into sealed progress',
        function(){ moveLegacy(function(s){ return mergeProgress(s, legacy); }, 'Progress merged into sealed storage; the plain copy was removed after verification.'); }));
    }
    plan.forEach(function(d){
      var section = mk('section', undefined, 'border:1px solid #8884;border-radius:12px;padding:12px;margin:10px 0');
      var find = mk('button', 'Find books for this in my library');
      find.setAttribute('data-sp-find', d.title);
      find.addEventListener('click', function(){
        if (!current()) return;
        var search = document.getElementById('search');
        dlg.close();
        if (search) {
          search.value = d.title.split('—')[0].trim();
          search.dispatchEvent(new Event('input', { bubbles:true }));
          search.focus();
        }
      });
      var doneInput = mk('input');
      doneInput.type = 'checkbox';
      doneInput.setAttribute('data-sp-done', String(d.day));
      doneInput.checked = !!(state.done && state.done[d.day]);
      doneInput.disabled = !editable;
      doneInput.addEventListener('change', function(){
        var wanted = doneInput.checked;
        persist(function(s){
          var n = cleanState(s);
          if (wanted) n.done[d.day] = true; else delete n.done[d.day];
          return n;
        }).then(function(ok){ if (!ok && current()) doneInput.checked = !wanted; });
      });
      section.append(
        mk('h3', 'Day ' + d.day + ' · ' + d.date + ' — ' + d.title, 'margin:0'),
        mk('p', 'Honest claim: ' + d.claim),
        mk('p', 'Source: ' + d.source),
        mk('p', 'Read: ' + d.read),
        mk('p', 'Practice: ' + d.practice),
        mk('p', 'Closed-book recall: ' + d.recall),
        mk('p', abstractPrompt(d)),
        mk('p', 'Spaced reviews: ' + d.reviews.join(' · ')),
        find, document.createTextNode(' '), labelled('Done', doneInput));
      dlg.append(section);
    });
    var gate = mk('section', undefined, 'border:1px dashed #8888;border-radius:12px;padding:12px;margin:10px 0');
    var facts = mk('ul');
    VOICE_CLONE_GATE.facts.forEach(function(f){ facts.append(mk('li', f)); });
    var gates = mk('ul');
    VOICE_CLONE_GATE.gates.forEach(function(g){ gates.append(mk('li', g)); });
    gate.append(mk('h3', VOICE_CLONE_GATE.label, 'margin:0'), facts,
      mk('b', 'Gates before any use:'), gates);
    dlg.append(gate);
    if (initialStatus) setStatus(initialStatus);
    document.body.appendChild(dlg);
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open','');
    dialogMounted = true;
  }

  function mount() {
    var btn = document.getElementById('study-plan-nav');
    if (!btn || btn.dataset.studyPlanBound) return;
    btn.dataset.studyPlanBound = '1';
    btn.addEventListener('click', openPlan);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
  root.StudyPlan.open = openPlan;
  /* Locking drops in-flight loads/saves and the dialog: a different
     library must never see, or save over, this progress. */
  root.StudyPlan.reset = function() {
    generation++;
    visit++;
    saveChain = Promise.resolve();
    var dlg = document.getElementById('study-plan-dialog');
    if (dlg) dlg.remove();
  };
})(typeof window !== 'undefined' ? window : globalThis);
