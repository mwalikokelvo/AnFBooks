'use strict';
/*
 * Writing desk (original code, on-device).
 *
 * Helps the user polish their own writing: stock-phrase detection with a
 * named plainer replacement for every banned phrase (correction -> check:
 * each ban names its replacement), sentence-rhythm and readability maths,
 * a fact-preservation check (numbers, dates, names, quotes, links) between
 * a draft and a rewrite, a word-level diff, seven original rewrite prompts
 * to copy, an honestly-labelled mechanical cleanup, and an optional
 * explicit-tap rewrite through the user's own OpenRouter key or a local
 * Ollama. Nothing is sent anywhere unless the user taps send; a key given
 * here is held in memory by the page only and never stored by this module.
 *
 * Honest scope: writing quality only. This is not a tool for disguising
 * machine-written text or beating a detector, and it must not be used for
 * coursework where AI help is barred.
 */
const ThingsWritingDesk = (() => {
  const COURSEWORK_WARNING =
    'Writing quality only — this desk helps you polish your own words. ' +
    'It is not for disguising machine-written text or evading an AI detector, ' +
    'and never use it for coursework or any writing where AI help is barred ' +
    '(including Patristics). If the rules say the work must be yours alone, ' +
    'write it yourself and use only what those rules allow.';
  const DIFF_WORD_CAP = 800;

  // Every banned stock phrase names its plainer replacement. Longest first
  // at match time, so a long phrase is never also counted as its parts.
  const PHRASES = [
    ['in spite of the fact that', 'although'],
    ['despite the fact that', 'although'],
    ['owing to the fact that', 'because'],
    ['in view of the fact that', 'because'],
    ['considering the fact that', 'since'],
    ['given the fact that', 'since'],
    ['due to the fact that', 'because'],
    ['for the reason that', 'because'],
    ['it is important to note that', 'note that'],
    ["it's important to note that", 'note that'],
    ['it should be noted that', 'note that'],
    ['it goes without saying that', 'plainly,'],
    ['it is important to remember that', 'remember that'],
    ['in today\'s fast-paced world', 'today'],
    ['in today\'s society', 'today'],
    ['in modern society', 'today'],
    ['since the dawn of time', 'for ages'],
    ['when all is said and done', 'in the end'],
    ['for all intents and purposes', 'in practice'],
    ['all things considered', 'all told'],
    ['at the end of the day', 'in the end'],
    ['at this point in time', 'now'],
    ['at the present time', 'now'],
    ['in the near future', 'soon'],
    ['first and foremost', 'first'],
    ['last but not least', 'finally'],
    ['each and every', 'every'],
    ['plays a crucial role', 'matters a lot'],
    ['plays a vital role', 'matters a lot'],
    ['plays an important role', 'matters'],
    ['stands as a testament to', 'shows'],
    ['is a testament to', 'is proof of'],
    ['a testament to', 'proof of'],
    ['navigate the complexities of', 'handle'],
    ['unlock the power of', 'get more from'],
    ['harness the power of', 'use'],
    ['dive deep into', 'look closely at'],
    ['delve into', 'look at'],
    ['deep dive', 'close look'],
    ['in the realm of', 'in'],
    ['a wide range of', 'many'],
    ['a variety of', 'many kinds of'],
    ['a large number of', 'many'],
    ['the majority of', 'most'],
    ['rich tapestry', 'mix'],
    ['tapestry of', 'mix of'],
    ['ever-evolving', 'changing'],
    ['cutting-edge', 'new'],
    ['state-of-the-art', 'latest'],
    ['game-changer', 'big change'],
    ['paradigm shift', 'big change'],
    ['think outside the box', 'think differently'],
    ['low-hanging fruit', 'easy wins'],
    ['shed light on', 'clarify'],
    ['boils down to', 'comes down to'],
    ['in a nutshell', 'in short'],
    ['in conclusion', 'to close'],
    ['to summarize', 'in short'],
    ['in summary', 'in short'],
    ['when it comes to', 'for'],
    ['in a world where', 'where'],
    ['needless to say', 'clearly'],
    ['as mentioned earlier', 'as noted'],
    ['as previously mentioned', 'as noted'],
    ['having said that', 'still'],
    ['that being said', 'still'],
    ['on the other hand', 'yet'],
    ['keep in mind that', 'remember that'],
    ['bear in mind', 'remember'],
    ['reach out to', 'contact'],
    ['touch base', 'check in'],
    ['circle back', 'come back'],
    ['moving forward', 'from here'],
    ['going forward', 'from here'],
    ['in accordance with', 'following'],
    ['with regard to', 'about'],
    ['with respect to', 'about'],
    ['in connection with', 'about'],
    ['on account of', 'because of'],
    ['in light of', 'given'],
    ['in the event that', 'if'],
    ['for the purpose of', 'for'],
    ['with the aim of', 'to'],
    ['in order to', 'to'],
    ['in order for', 'for'],
    ['so as to', 'to'],
    ['by means of', 'by'],
    ['take into consideration', 'consider'],
    ['take into account', 'consider'],
    ['give consideration to', 'consider'],
    ['come to the conclusion that', 'conclude that'],
    ['reach a conclusion', 'conclude'],
    ['make a decision', 'decide'],
    ['in close proximity to', 'near'],
    ['on a daily basis', 'daily'],
    ['on a regular basis', 'regularly'],
    ['various different', 'various'],
    ['future plans', 'plans'],
    ['past history', 'history'],
    ['true fact', 'fact'],
    ['free gift', 'gift'],
    ['end result', 'result'],
    ['final outcome', 'outcome'],
    ['basic fundamentals', 'basics'],
    ['join together', 'join'],
    ['repeat again', 'repeat'],
    ['return back', 'return'],
    ['advance planning', 'planning'],
    ['whether or not', 'whether'],
    ['the reason why', 'why'],
    ['the fact that', 'that'],
    ['is able to', 'can'],
    ['has the ability to', 'can'],
    ['prior to', 'before'],
    ['subsequent to', 'after'],
    ['ensure that', 'make sure'],
    ['more and more', 'increasingly'],
    ['throughout history', 'over time'],
    ['as a result', 'so'],
    ['in other words', 'that is'],
    ['for instance', 'say'],
    ['in addition', 'also'],
    ['furthermore', 'also'],
    ['moreover', 'also'],
    ['additionally', 'also'],
    ['in fact', 'actually'],
    ['ultimately', 'in the end'],
    ['essentially', 'at bottom'],
    ['seamlessly', 'smoothly'],
    ['utilize', 'use'],
    // 'leverage' the noun (financial leverage) must not become 'use';
    // only clear verb contexts are banned, each naming its replacement.
    ['leverage the', 'use the'],
    ['leverage a', 'use a'],
    ['leverage our', 'use our'],
    ['leverage your', 'use your'],
    ['leverage it', 'use it'],
    ['leverage this', 'use this'],
    ['leveraging the', 'using the'],
    ['leveraging a', 'using a'],
    ['facilitate', 'help'],
    ['numerous', 'many'],
    ['approximately', 'about'],
    ['pivotal', 'key'],
    ['robust', 'strong'],
    ['enhance', 'improve'],
    ['streamline', 'simplify'],
    ['optimize', 'improve'],
    ['holistic', 'whole'],
  ].map(([phrase, replacement]) => ({ phrase, replacement }));

  const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const phraseRe = phrase => new RegExp(
    '(?<![A-Za-z0-9])' + escapeRe(phrase).replace(/'/g, "['\\u2019]") + '(?![A-Za-z0-9])', 'gi');
  const byLength = [...PHRASES].sort((a, b) => b.phrase.length - a.phrase.length);

  // Spans that must never be rewritten or re-spaced: links (full URLs,
  // www. hosts, bare domains like example.com, emails) and, on request,
  // quoted text. A bare domain needs a known ending so a missing space
  // after a full stop ("sat.then") is still treated as two sentences.
  const TLD = 'com|org|net|edu|gov|mil|int|io|co|ke|info|biz|me|app|dev|ai|uk|us|ca|au|de|fr|es|it|nl|za|ng|gh|tz|ug|rw|et|in|jp|cn|br|mx|tv|cc|xyz|online|site|blog|news|fm|am|gg|ly|to|sh|is';
  const LINK_SOURCE = 'https?:\/\/[^\\s<>"\')\\]]+|www\\.[^\\s<>"\')\\]]+' +
    '|[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)+' +
    '|(?:[A-Za-z0-9-]+\\.)+(?:' + TLD + ')\\b(?:\/[^\\s<>"\')\\]]*)?';
  function protectSpans(text, options) {
    const spans = [];
    const source = (options && options.quotes)
      ? '"[^"\\n]{2,}"|\u201c[^\u201d\\n]{2,}\u201d|\u2018[^\u2019\\n]{2,}\u2019|' + LINK_SOURCE
      : LINK_SOURCE;
    const masked = String(text || '').replace(new RegExp(source, 'gi'), match => {
      let core = match, trail = '';
      if (!/^["\u201c\u2018]/.test(match)) {
        const t = match.match(/[.,;:!?]+$/);
        if (t) { trail = t[0]; core = match.slice(0, -trail.length); }
      }
      spans.push(core);
      return '\uE000' + (spans.length - 1) + '\uE001' + trail;
    });
    return {
      masked,
      restore: out => String(out).replace(/\uE000(\d+)\uE001/g,
        (m, i) => spans[Number(i)] !== undefined ? spans[Number(i)] : m),
    };
  }

  // Coursework guard: wording that marks the draft as coursework blocks
  // copy/send/apply in the UI and any remote rewrite here. Analysis of
  // the user's own words (rhythm, facts, diff) stays available.
  const COURSEWORK_RE = /\b(?:patristics?|church fathers?|coursework|course work|schoolwork|assignments?|homework|thesis|dissertation|essays?|term paper|research paper|course paper|class paper|homily for (?:class|school|the course|a grade)|class homily|for my (?:class|course)|my (?:class|course) (?:paper|essay|assignment|homily))\b/i;
  function courseworkFlag() {
    const joined = [...arguments].filter(Boolean).join('\n');
    const matches = [...new Set((joined.match(new RegExp(COURSEWORK_RE.source, 'gi')) || [])
      .map(x => x.toLowerCase()))];
    return {
      flagged: matches.length > 0, matches,
      warning: matches.length
        ? 'Blocked: this mentions ' + matches.join(', ') + ', which looks like coursework. ' +
          'This desk must not write or rewrite coursework or any writing where AI help is ' +
          'barred (including Patristics), so prompt copy, sending and applying replacements ' +
          'are blocked. Checking your own words (analyse, fact check, diff) still works; ' +
          'write the coursework yourself and use only what its rules allow.'
        : '',
    };
  }

  function detectGeneric(text) {
    let masked = protectSpans(text, { quotes: true }).masked;
    const hits = [];
    for (const { phrase, replacement } of byLength) {
      const found = masked.match(phraseRe(phrase));
      if (!found) continue;
      hits.push({ phrase, replacement, count: found.length });
      masked = masked.replace(phraseRe(phrase), m => ' '.repeat(m.length));
    }
    hits.sort((a, b) => b.count - a.count || a.phrase.localeCompare(b.phrase));
    return { hits, total: hits.reduce((n, h) => n + h.count, 0) };
  }

  function applyReplacements(text) {
    const guard = protectSpans(text, { quotes: true });
    let out = guard.masked;
    const applied = [];
    for (const { phrase, replacement } of byLength) {
      let count = 0;
      out = out.replace(phraseRe(phrase), match => {
        count++;
        if (!replacement) return replacement;
        return /^[A-Z]/.test(match)
          ? replacement.charAt(0).toUpperCase() + replacement.slice(1)
          : replacement;
      });
      if (count) applied.push({ phrase, replacement, count });
    }
    out = guard.restore(out.replace(/[ \t]{2,}/g, ' ').replace(/ ([,.;:!?])/g, '$1'));
    return { text: out, applied, total: applied.reduce((n, a) => n + a.count, 0) };
  }

  // Honest mechanical cleanup only: spacing and sentence capitals. It
  // deliberately never deletes a doubled word: "had had", "that that",
  // "very very" and "ha ha" are legitimate, and a mechanical pass cannot
  // tell them from a typo. It does not reword anything and cannot make
  // writing sound human by itself; the label in the UI says exactly that.
  // Links, bare domains and emails are protected spans, so example.com
  // can never become "example. Com".
  const NO_CAPITAL_AFTER = new Set(('e.g i.e etc dr mr mrs ms st vs approx fig vol pp ed al no u.s u.k a.m p.m ph.d m.d b.a m.a').split(' '));
  function mechanicalCleanup(text) {
    const changes = [];
    const guard = protectSpans(text);
    let out = guard.masked;
    const step = (label, re, fn) => {
      let n = 0;
      out = out.replace(re, (...args) => {
        const next = fn(...args);
        if (next !== args[0]) n++;
        return next;
      });
      if (n) changes.push({ label, count: n });
    };
    step('trimmed line-end spaces', /[ \t]+$/gm, () => '');
    step('collapsed repeated spaces', /[ \t]{2,}/g, () => ' ');
    step('removed space before punctuation', / +([,.;:!?])/g, (m, p) => p);
    // Space after sentence punctuation, but never inside a link or file
    // name: "example.org/list" must survive untouched.
    step('added space after sentence punctuation', /(\w{2,})([.!?])([A-Za-z])(?![\w-]*[./])/g,
      (m, word, punct, ch) => word + punct + ' ' + ch);
    step('capitalised a sentence start', /(^|[.!?]\s+)([a-z])/g,
      (m, lead, ch, offset, whole) => {
        if (lead.charAt(0) === '.') {
          const before = whole.slice(0, offset);
          const token = (before.match(/([A-Za-z]+(?:\.[A-Za-z]+)*)$/) || [])[1] || '';
          if (token.length === 1 || NO_CAPITAL_AFTER.has(token.toLowerCase())) return m;
        }
        return lead + ch.toUpperCase();
      });
    out = guard.restore(out.replace(/\n{3,}/g, '\n\n').trim());
    return { text: out, changes };
  }

  const wordsOf = text => (String(text || '').match(/[A-Za-z0-9]+(?:['\u2019-][A-Za-z0-9]+)*/g) || []);
  function splitSentences(text) {
    // Mask the full stops that do not end a sentence (Dr., e.g., 3.50,
    // example.com, URLs, initials) before splitting, then restore them.
    // "etc." before a capital still ends a sentence.
    const guardRe = new RegExp(LINK_SOURCE +
      '|\\b(?:Dr|Mr|Mrs|Ms|St|vs|approx|fig|vol|pp|ed|al|No|e\\.g|i\\.e|a\\.m|p\\.m|U\\.S\\.A|U\\.S|U\\.K|Ph\\.D|M\\.D)\\.' +
      '|\\betc\\.(?!\\s+[A-Z])|\\b[A-Z]\\.|\\d+(?:\\.\\d+)+', 'gi');
    const masked = String(text || '').replace(guardRe, match => {
      const isLink = /:\/\//.test(match) || match.includes('@') || /^www\./i.test(match) ||
        new RegExp('\\.(?:' + TLD + ')\\b', 'i').test(match);
      let core = match, trail = '';
      if (isLink) {
        const t = match.match(/[.,;:!?]+$/);
        if (t) { trail = t[0]; core = match.slice(0, -trail.length); }
      }
      return core.replace(/\./g, '\uE000') + trail;
    });
    return (masked.match(/[^.!?\n]+[.!?]+["'\u201d)]*|[^.!?\n]+$/g) || [])
      .map(s => s.replace(/\uE000/g, '.').trim()).filter(s => wordsOf(s).length);
  }

  function rhythm(text) {
    const lengths = splitSentences(text).map(s => wordsOf(s).length);
    const n = lengths.length;
    const mean = n ? lengths.reduce((a, b) => a + b, 0) / n : 0;
    const variance = n ? lengths.reduce((a, b) => a + (b - mean) ** 2, 0) / n : 0;
    const stdev = Math.sqrt(variance);
    const cv = mean ? stdev / mean : 0;
    return {
      lengths, sentences: n, mean, variance, stdev, cv,
      min: n ? Math.min(...lengths) : 0, max: n ? Math.max(...lengths) : 0,
      monotony: n >= 4 && cv < 0.25,
      verdict: !n ? 'No sentences yet.'
        : n < 4 ? 'Too few sentences to judge rhythm; write a few more lines.'
        : cv < 0.25 ? 'Monotonous: sentences are all about the same length. Mix a short one in, then let one run longer.'
        : cv < 0.45 ? 'Fairly even rhythm. A short sentence here and there would add life.'
        : 'Varied rhythm: short and long sentences are mixing well.',
    };
  }

  function syllables(word) {
    let w = word.toLowerCase().replace(/[^a-z]/g, '');
    if (!w) return 0;
    if (w.length <= 3) return 1;
    w = w.replace(/(?:[^laeiouy]e|ed|es)$/, '');
    const groups = w.match(/[aeiouy]+/g);
    return Math.max(1, groups ? groups.length : 1);
  }

  function readability(text) {
    const words = wordsOf(text);
    const sentences = Math.max(1, splitSentences(text).length);
    const syll = words.reduce((n, w) => n + syllables(w), 0);
    if (!words.length) return { words: 0, sentences: 0, syllables: 0, flesch: null, grade: null };
    const wps = words.length / sentences, spw = syll / words.length;
    return {
      words: words.length, sentences, syllables: syll,
      flesch: 206.835 - 1.015 * wps - 84.6 * spw,
      grade: 0.39 * wps + 11.8 * spw - 15.59,
    };
  }

  const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December';
  const STARTERS = new Set(('the a an it its he she they we i you this that these those in on for but and so as at by to from with after before when if note remember consider clearly still yet also however then there here what who why how all each every many most some one two first finally overall today now furthermore moreover additionally consequently therefore nevertheless nonetheless meanwhile instead otherwise similarly likewise indeed certainly').split(' '));

  function extractFacts(text) {
    let rest = String(text || '');
    const take = re => {
      const found = [];
      rest = rest.replace(re, m => { found.push(m.trim()); return ' '.repeat(m.length); });
      return found;
    };
    const urls = take(/https?:\/\/[^\s<>"')\]]+|www\.[^\s<>"')\]]+/gi)
      .map(u => u.replace(/[.,;:]+$/, ''));
    const quotes = take(/"[^"\n]{2,}"|\u201c[^\u201d\n]{2,}\u201d/g)
      .map(q => q.slice(1, -1).trim());
    const dates = take(new RegExp(
      '\\b(?:' + MONTHS + ')\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}\\b' +
      '|\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:' + MONTHS + ')\\s+\\d{4}\\b' +
      '|\\b\\d{4}-\\d{2}-\\d{2}\\b|\\b\\d{1,2}/\\d{1,2}/\\d{2,4}\\b', 'gi'));
    // Signed numbers keep their sign (-5 is not 5; a range 3-5 stays two
    // unsigned numbers because the minus there follows a digit).
    const digitNumbers = take(/(?<![\w.])[-+\u2212][$\u00a3\u20ac]?\d[\d,]*(?:\.\d+)?%?|\b(?:minus|negative)\s+[$\u00a3\u20ac]?\d[\d,]*(?:\.\d+)?%?|[$\u00a3\u20ac]?\d[\d,]*(?:\.\d+)?%?/gi)
      .map(n => n.replace(/,/g, '').replace(/^\u2212/, '-')
        .replace(/^(?:minus|negative)\s+/i, '-').replace(/\s+/g, ''));
    // Spelled-out numbers count as the same fact as their digits, so
    // dropping "twelve" is caught and twelve -> 12 still passes. The
    // pronoun "one" (sentence opener, "the one", "one of") is not a fact.
    const NUMBER_WORDS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
      six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
      thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
      eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
      sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100,
      thousand: 1000, million: 1000000, billion: 1000000000 };
    const spelled = [];
    const NUMWORD = Object.keys(NUMBER_WORDS).join('|');
    rest = rest.replace(new RegExp(
      '\\b(?:(minus|negative)\\s+)?(?:' + NUMWORD + ')' +
      '(?:(?:\\s+and\\s+|\\s+|-)(?:' + NUMWORD + '))*\\b', 'gi'),
      (match, neg, offset, whole) => {
        const words = match.toLowerCase().replace(/^(?:minus|negative)\s+/, '')
          .split(/[\s-]+/).filter(w => w && w !== 'and');
        if (words.length === 1 && words[0] === 'one' && !neg) {
          const before = whole.slice(0, offset).trimEnd();
          const prev = (before.match(/([A-Za-z]+)$/) || [])[1] || '';
          const sentenceStart = !before || /[.!?\n]$/.test(before);
          if (sentenceStart || /^(?:the|this|that|each|every|another|which)$/i.test(prev) ||
              /^\s+of\b/i.test(whole.slice(offset + match.length))) return match;
        }
        let total = 0, current = 0;
        for (const w of words) {
          const v = NUMBER_WORDS[w];
          if (v === 100) current = (current || 1) * 100;
          else if (v >= 1000) { total += (current || 1) * v; current = 0; }
          else current += v;
        }
        spelled.push(String((neg ? -1 : 1) * (total + current)));
        return ' '.repeat(match.length);
      });
    const numbers = [...digitNumbers, ...spelled];
    const names = [];
    const nameRe = /\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b|\b[A-Z]{2,}\b/g;
    let m;
    while ((m = nameRe.exec(rest))) {
      const name = m[0];
      const first = name.split(/\s+/)[0].toLowerCase();
      if (new RegExp('^(?:' + MONTHS + ')$', 'i').test(name)) continue;
      const before = rest.slice(0, m.index).trimEnd();
      const sentenceStart = !before || /[.!?\n]$/.test(before);
      if (sentenceStart && !name.includes(' ') && STARTERS.has(first)) continue;
      if (name === 'I') continue;
      names.push(name);
    }
    return { numbers, dates, names, quotes, urls };
  }

  function factCheck(before, after) {
    const a = extractFacts(before), b = extractFacts(after);
    const categories = {};
    let ok = true;
    for (const key of ['numbers', 'dates', 'names', 'quotes', 'urls']) {
      const pool = [...b[key]];
      const missing = [];
      for (const item of a[key]) {
        const i = pool.indexOf(item);
        if (i === -1) missing.push(item); else pool.splice(i, 1);
      }
      categories[key] = { before: a[key], after: b[key], missing, added: pool };
      if (missing.length || pool.length) ok = false;
    }
    return { ok, verdict: ok ? 'PASS' : 'CHECK', categories };
  }

  // Seven original rewrite modes. Wording is ours; each mode states what to
  // change and the guardrails that never move (facts, no invented life).
  const MODES = [
    { id: 'plain-voice', label: 'Plain voice — strip the stiff, machine-like tone',
      instruction: 'Rewrite in plain, direct language a person would actually use. Prefer short, concrete words over grand ones, cut filler, and let the sentences breathe. Keep the writer\'s point exactly as it stands.' },
    { id: 'real-person', label: 'Like a real person wrote it',
      instruction: 'Rewrite so it reads the way a thoughtful person writes when they mean it: natural word order, the odd contraction where it fits, no brochure language, no lecture voice. Sound like one human talking to another.' },
    { id: 'friend-note', label: 'Warm, like a note to a friend',
      instruction: 'Rewrite with the warmth of a note to a good friend: friendly, unhurried, a little personal in tone, but never gushing and never adding feelings or events that are not in the draft.' },
    { id: 'cut-stock', label: 'Cut the stock phrases',
      instruction: 'Hunt down stock phrases, cliches and padding and replace each with plain words or cut it. If a sentence says nothing once the padding is gone, drop the sentence and say so in a note after the rewrite.' },
    { id: 'personal-touch', label: 'Personal touch — only true details the writer supplies',
      instruction: 'Rewrite with a personal touch using ONLY the true details the writer supplied below. Weave one in where it honestly fits. If no detail was supplied, add none: leave a bracketed gap [your own detail here] where a real detail would help, so the writer fills it with something true.' },
    { id: 'rhythm-flow', label: 'Sentence flow and rhythm',
      instruction: 'Rewrite for flow: vary sentence length on purpose, a short one for punch, a longer one to carry a thought, and smooth the joins between sentences so each hands over to the next. Read it aloud in your head before answering.' },
    { id: 'keep-meaning', label: 'Polish without losing meaning',
      instruction: 'Polish gently and faithfully: same meaning, same facts, same intent, same order of ideas. Change wording only where it is stiff or unclear, and never strengthen, soften or add a claim.' },
  ];

  function buildPrompt(modeId, text, details) {
    const mode = MODES.find(x => x.id === modeId) || MODES[0];
    const d = details || {};
    const facts = extractFacts(text);
    const factLines = [
      ...facts.numbers.map(x => 'number: ' + x),
      ...facts.dates.map(x => 'date: ' + x),
      ...facts.names.map(x => 'name: ' + x),
      ...facts.quotes.map(x => 'exact quote: "' + x + '"'),
      ...facts.urls.map(x => 'link: ' + x),
    ];
    // The draft sits between triple-quote delimiters; a draft containing
    // its own triple quotes must not be able to break out of them.
    const dequote = value => String(value).replace(/"{3,}/g, '"\u200b""');
    const supplied = [];
    if (d.ownDetail && d.ownDetail.trim()) supplied.push('A true detail from my own life you may use: ' + dequote(d.ownDetail.trim()));
    if (d.audience && d.audience.trim()) supplied.push('Who will read this: ' + dequote(d.audience.trim()));
    if (d.toneNote && d.toneNote.trim()) supplied.push('Tone I want: ' + dequote(d.toneNote.trim()));
    const prompt = [
      'Please rewrite the draft below.',
      '',
      'How to rewrite it: ' + mode.instruction,
      '',
      'Rules that do not move:',
      '- Keep every fact, number, date, name, quote and link exactly as written. Do not add, drop or alter any of them.',
      '- Never invent experiences, memories, feelings, examples or details about my life. If a personal touch would help and I have not supplied a true detail below, leave a bracketed gap for me instead of making one up.',
      '- Keep my meaning and intent; do not add new claims or advice.',
      '- Return only the rewritten text, then a short list headed "Facts kept" naming each fact above that appears in your rewrite. If you could not keep one, say which and why.',
      factLines.length ? '\nFacts that must survive word for word:\n' + factLines.map(x => '- ' + x).join('\n') : '',
      supplied.length ? '\nFrom me (true, and the only personal material you may use):\n' + supplied.map(x => '- ' + x).join('\n') : '',
      '',
      'Draft:',
      '"""',
      dequote(text || ''),
      '"""',
    ].filter(x => x !== '').join('\n');
    return { mode: mode.id, prompt, facts, courseworkWarning: COURSEWORK_WARNING,
      coursework: courseworkFlag(text, d.ownDetail, d.audience, d.toneNote) };
  }

  function diffWords(before, after) {
    const a = String(before || '').split(/\s+/).filter(Boolean);
    const b = String(after || '').split(/\s+/).filter(Boolean);
    if (a.length > DIFF_WORD_CAP || b.length > DIFF_WORD_CAP) {
      return { tooLarge: true, cap: DIFF_WORD_CAP, beforeWords: a.length, afterWords: b.length, ops: [] };
    }
    const dp = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
    for (let i = a.length - 1; i >= 0; i--) {
      for (let j = b.length - 1; j >= 0; j--) {
        dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const raw = [];
    let i = 0, j = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { raw.push({ type: 'same', text: a[i] }); i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) { raw.push({ type: 'del', text: a[i] }); i++; }
      else { raw.push({ type: 'ins', text: b[j] }); j++; }
    }
    while (i < a.length) raw.push({ type: 'del', text: a[i++] });
    while (j < b.length) raw.push({ type: 'ins', text: b[j++] });
    const ops = [];
    for (const op of raw) {
      const last = ops[ops.length - 1];
      if (last && last.type === op.type) last.text += ' ' + op.text;
      else ops.push({ ...op });
    }
    return {
      tooLarge: false, cap: DIFF_WORD_CAP, beforeWords: a.length, afterWords: b.length, ops,
      added: raw.filter(o => o.type === 'ins').length,
      removed: raw.filter(o => o.type === 'del').length,
    };
  }

  // Explicit-tap rewrite routes. The caller owns the key in memory; this
  // module stores nothing. OpenRouter: text leaves the device to that
  // service under the user's own key, data collection denied in the body.
  // Ollama: loopback only, text stays on this machine.
  async function rewriteRemote(options) {
    const o = options || {};
    const fetchImpl = o.fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
    if (!fetchImpl) throw new Error('No network route is available in this browser.');
    if (!o.prompt || !String(o.prompt).trim()) throw new Error('Build a prompt first.');
    const flag = courseworkFlag(o.prompt);
    if (flag.flagged) throw new Error(flag.warning);
    if (!o.model || !String(o.model).trim()) throw new Error('Name a model first.');
    let res;
    if (o.route === 'ollama') {
      res = await fetchImpl('http://127.0.0.1:11434/api/chat', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model: o.model.trim(), stream: false,
          messages: [{ role: 'user', content: o.prompt }] }),
      });
      if (!res.ok) throw new Error('Local Ollama answered ' + res.status + '. Is it running on 127.0.0.1:11434 with that model pulled?');
      const data = await res.json();
      const text = data && data.message && data.message.content;
      if (!text) throw new Error('Local Ollama returned no text.');
      return { text, route: 'ollama' };
    }
    if (o.route !== 'openrouter') throw new Error('Choose OpenRouter (your key) or local Ollama.');
    if (!o.key || !String(o.key).trim()) throw new Error('Paste your own OpenRouter key first; none is bundled or stored.');
    res = await fetchImpl('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + o.key.trim() },
      body: JSON.stringify({ model: o.model.trim(),
        provider: { data_collection: 'deny' },
        messages: [{ role: 'user', content: o.prompt }] }),
    });
    if (!res.ok) throw new Error('OpenRouter answered ' + res.status + '. Check the key and model name; nothing was stored here.');
    const data = await res.json();
    const text = data && data.choices && data.choices[0] && data.choices[0].message &&
      data.choices[0].message.content;
    if (!text) throw new Error('OpenRouter returned no text.');
    return { text, route: 'openrouter' };
  }

  return {
    COURSEWORK_WARNING, DIFF_WORD_CAP, PHRASES, MODES,
    detectGeneric, applyReplacements, mechanicalCleanup, courseworkFlag,
    splitSentences, rhythm, readability, syllables,
    extractFacts, factCheck, buildPrompt, diffWords, rewriteRemote,
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = ThingsWritingDesk;
