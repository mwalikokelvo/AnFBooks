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
    function iso(d){ return d.toISOString().slice(0,10); }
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

  var api = { TOPICS:TOPICS, EXTENSION:EXTENSION, FIELDS:FIELDS, SPACING:SPACING,
    buildPlan:buildPlan, abstractPrompt:abstractPrompt, VOICE_CLONE_GATE:VOICE_CLONE_GATE };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  root.StudyPlan = api;

  /* ---- Browser wiring: nav entry in the library journey ---- */
  if (typeof document === 'undefined') return;
  var KEY = 'anfbooks.studyPlan.v1';
  function load(){ try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch(e){ return {}; } }
  function save(s){ try { localStorage.setItem(KEY, JSON.stringify(s)); } catch(e){} }
  function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }

  function openPlan() {
    var state = load();
    var ext = !!state.extension15;
    var plan = buildPlan(state.start || new Date().toISOString().slice(0,10), { extension15: ext });
    var dlg = document.getElementById('study-plan-dialog');
    if (dlg) dlg.remove();
    dlg = document.createElement('dialog');
    dlg.id = 'study-plan-dialog';
    dlg.style.cssText = 'max-width:760px;width:94vw;max-height:90vh;overflow:auto;border-radius:16px;padding:20px;';
    var html = '<h2 style="margin-top:0">10-Day / 7-Topic Study Plan</h2>' +
      '<p>Ten days starts a practice — it does not make you unrecognisable. ' +
      'Method: closed-book retrieval + spaced reviews (the two high-utility techniques, Dunlosky et al. 2013). ' +
      'Each day pairs with your daily abstract ritual (intelligence · memory · education · skills · money).</p>' +
      '<label>Start <input type="date" id="sp-start" value="' + esc(state.start || plan[0].date) + '"></label> ' +
      '<label><input type="checkbox" id="sp-ext"' + (ext ? ' checked' : '') + '> Include 15-day variant topics (branding, emotional intelligence, vision)</label> ' +
      '<button id="sp-close" style="float:right">Close</button><hr>';
    plan.forEach(function(d){
      var done = state.done && state.done[d.day];
      html += '<section style="border:1px solid #8884;border-radius:12px;padding:12px;margin:10px 0">' +
        '<h3 style="margin:0">Day ' + d.day + ' · ' + esc(d.date) + ' — ' + esc(d.title) + '</h3>' +
        '<p><b>Honest claim:</b> ' + esc(d.claim) + '<br><b>Source:</b> ' + esc(d.source) + '</p>' +
        '<p><b>Read:</b> ' + esc(d.read) + '<br><b>Practice:</b> ' + esc(d.practice) +
        '<br><b>Closed-book recall:</b> ' + esc(d.recall) + '</p>' +
        '<p><b>' + esc(abstractPrompt(d)) + '</b></p>' +
        '<p>Spaced reviews: ' + d.reviews.map(esc).join(' · ') + '</p>' +
        '<button data-sp-find="' + esc(d.title) + '">Find books for this in my library</button> ' +
        '<label><input type="checkbox" data-sp-done="' + d.day + '"' + (done ? ' checked' : '') + '> Done</label>' +
        '</section>';
    });
    html += '<section style="border:1px dashed #8888;border-radius:12px;padding:12px;margin:10px 0">' +
      '<h3 style="margin:0">' + esc(VOICE_CLONE_GATE.label) + '</h3><ul>' +
      VOICE_CLONE_GATE.facts.map(function(f){ return '<li>' + esc(f) + '</li>'; }).join('') + '</ul><b>Gates before any use:</b><ul>' +
      VOICE_CLONE_GATE.gates.map(function(g){ return '<li>' + esc(g) + '</li>'; }).join('') + '</ul></section>';
    dlg.innerHTML = html;
    document.body.appendChild(dlg);
    dlg.querySelector('#sp-close').addEventListener('click', function(){ dlg.close(); });
    dlg.querySelector('#sp-start').addEventListener('change', function(e){
      state.start = e.target.value; save(state); dlg.close(); openPlan();
    });
    dlg.querySelector('#sp-ext').addEventListener('change', function(e){
      state.extension15 = e.target.checked; save(state); dlg.close(); openPlan();
    });
    dlg.querySelectorAll('[data-sp-done]').forEach(function(cb){
      cb.addEventListener('change', function(){
        state.done = state.done || {}; state.done[cb.getAttribute('data-sp-done')] = cb.checked; save(state);
      });
    });
    dlg.querySelectorAll('[data-sp-find]').forEach(function(btn){
      btn.addEventListener('click', function(){
        var search = document.getElementById('search');
        dlg.close();
        if (search) {
          search.value = btn.getAttribute('data-sp-find').split('—')[0].trim();
          search.dispatchEvent(new Event('input', { bubbles:true }));
          search.focus();
        }
      });
    });
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open','');
  }

  function mount() {
    if (document.getElementById('study-plan-nav')) return;
    var anchor = document.getElementById('finished-filter');
    if (!anchor || !anchor.parentNode) return;
    var btn = document.createElement('button');
    btn.id = 'study-plan-nav';
    btn.className = 'nav-item';
    btn.innerHTML = '<span>✦</span> 10-Day Study Plan';
    btn.addEventListener('click', openPlan);
    anchor.parentNode.insertBefore(btn, anchor.nextSibling);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
  root.StudyPlan.open = openPlan;
})(typeof window !== 'undefined' ? window : globalThis);
