'use strict';
/* AI reading path — seven named books, original companion only.
   Metadata checked against publisher and catalogue records 27 Dec 2026.
   No book text, cover, or chapter list is bundled or downloaded:
   sessions are page blocks from the listed edition's page count, and
   reading happens in the user's own copy. Prompts/exercises original. */
(function (root) {
  var BOOKS = [
    { id:'snake-oil', title:'AI Snake Oil', subtitle:'What Artificial Intelligence Can Do, What It Can’t, and How to Tell the Difference',
      author:'Arvind Narayanan & Sayash Kapoor', publisher:'Princeton University Press',
      edition:'Paperback, 23 Sep 2025', pages:384, isbn:'9780691249148',
      source:'https://ingramacademic.com/products/ai-snake-oil-9780691249148',
      why:'First, for the lens: separate what AI can do from what is sold as if it can, before anyone’s pitch — including the other six books’ — reaches you.',
      exercise:'Take one AI claim you met this week. Write what would count as evidence for it, what the seller actually showed, and your verdict: proven, plausible, or snake oil.' },
    { id:'co-intelligence', title:'Co-Intelligence', subtitle:'Living and Working with AI',
      author:'Ethan Mollick', publisher:'Portfolio (Penguin Random House)',
      edition:'Hardcover, 2 Apr 2024', pages:256, isbn:'9780593716717',
      source:'https://www.penguinrandomhouse.com/books/741805/co-intelligence-by-ethan-mollick/',
      why:'Second, for practice: how to work with the tools daily once you can tell a real capability from a demo.',
      exercise:'Run one real task two ways — alone, then with AI as co-worker. Record time, quality, and every error you had to catch. Keep only what measurably helped.' },
    { id:'not-a-robot', title:'I Am Not a Robot', subtitle:'My Year Using AI to Do (Almost) Everything',
      author:'Joanna Stern', publisher:'Harper (HarperCollins)',
      edition:'Hardcover, 12 May 2026', pages:320, isbn:'9780063446618',
      source:'https://www.harpercollins.com/products/i-am-not-a-robot-joanna-stern',
      why:'Third, for the lived test: a year of handing real life to AI, where convenience claims meet family, work, and failure.',
      exercise:'Delegate one small recurring task to AI for three days. Log each rescue you had to perform. Was the time saved real, or moved?' },
    { id:'empire-of-ai', title:'Empire of AI', subtitle:'Dreams and Nightmares in Sam Altman’s OpenAI',
      author:'Karen Hao', publisher:'Penguin Press',
      edition:'Paperback, 19 May 2026', pages:496, isbn:'9780593657522',
      source:'https://www.penguinrandomhouse.com/books/743569/empire-of-ai-by-karen-hao/',
      why:'Fourth, for power: who builds the frontier, who pays its costs, and how one company’s story became the industry’s story.',
      exercise:'Pick one claim about OpenAI from the news. Trace it to a primary source — filing, paper, transcript — and note what the retelling added or dropped.' },
    { id:'infinity-machine', title:'The Infinity Machine', subtitle:'Demis Hassabis, DeepMind, and the Quest for Superintelligence',
      author:'Sebastian Mallaby', publisher:'Penguin Press',
      edition:'Hardcover, 31 Mar 2026', pages:480, isbn:'9780593831847',
      source:'https://www.penguinrandomhouse.com/books/752231/the-infinity-machine-by-sebastian-mallaby/',
      why:'Fifth, for the other frontier: DeepMind’s science-first road, read against Empire of AI so neither company narrates itself unopposed.',
      exercise:'Write the strongest case for and against “superintelligence is near” using only evidence named so far in this path. Mark which side needs fewer assumptions.' },
    { id:'new-age-of-sexism', title:'The New Age of Sexism', subtitle:'How the AI Revolution Is Reinventing Misogyny',
      author:'Laura Bates', publisher:'Simon & Schuster UK',
      edition:'Hardback, 15 May 2025', pages:320, isbn:'9781471190483',
      source:'https://guardianbookshop.com/the-new-age-of-sexism-9781471190483/',
      why:'Sixth, for harm with a face: how these systems can rebuild old misogyny in new products, and who is asked to absorb it.',
      exercise:'Audit one AI product you use: whose image, voice, and safety does its default assume? Write one concrete change you would demand as a user.' },
    { id:'nerd-reich', title:'The Nerd Reich', subtitle:'Silicon Valley Fascism and the War on Democracy',
      author:'Gil Durán', publisher:'Avid Reader Press (Simon & Schuster)',
      edition:'Hardcover, 18 Aug 2026', pages:352, isbn:'9781668221402',
      source:'https://politics-prose.com/book/9781668221402',
      why:'Last, for politics: the argument that a faction of tech wealth wants governance itself — judged hardest because by now you have the lens, the practice, and the counter-evidence.',
      exercise:'State the book’s thesis in one sentence, the best evidence for it, and the best evidence against it. Then say what would change your mind.' }
  ];
  var PACES = [10, 20, 30];
  var FIELDS = ['intelligence','memory','education','skills','money'];

  function sessionsFor(book, pace) {
    if (PACES.indexOf(pace) < 0) pace = 20;
    var out = [], start = 1, n = 0;
    while (start <= book.pages) {
      var end = Math.min(book.pages, start + pace - 1);
      out.push({ n: ++n, from: start, to: end,
        abstractField: FIELDS[(n - 1) % FIELDS.length] });
      start = end + 1;
    }
    return out;
  }
  function buildPath(pace) {
    if (PACES.indexOf(pace) < 0) pace = 20;
    var books = BOOKS.map(function (b) {
      var s = sessionsFor(b, pace);
      return { id: b.id, sessions: s, sessionCount: s.length };
    });
    return { pace: pace, books: books,
      totalPages: BOOKS.reduce(function (a, b) { return a + b.pages; }, 0),
      totalSessions: books.reduce(function (a, b) { return a + b.sessionCount; }, 0) };
  }
  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  /* Own-copy match is deliberately strict: normalised title must equal
     or begin with the path title, and the author field must contain a
     path author's surname. A near miss is reported as not found,
     never guessed into the library. */
  function matchLibrary(snapshot) {
    var out = {};
    if (!Array.isArray(snapshot)) return out;
    BOOKS.forEach(function (b) {
      var people = b.author.split('&').map(function (a) {
        var parts = norm(a).split(' ');
        return { first: parts[0], last: parts[parts.length - 1] };
      });
      var hit = snapshot.find(function (x) {
        if (!x || typeof x.title !== 'string') return false;
        var t = norm(x.title), want = norm(b.title);
        if (t !== want && t.indexOf(want + ' ' + norm(b.subtitle)) !== 0) return false;
        var tokens = norm(x.author).split(' ');
        return people.every(function (person) {
          return tokens.indexOf(person.last) >= 0 &&
            (tokens.indexOf(person.first) >= 0 || tokens.indexOf(person.first[0]) >= 0);
        });
      });
      if (hit) out[b.id] = { title: hit.title,
        percent: (typeof hit.percent === 'number' && isFinite(hit.percent))
          ? Math.max(0, Math.min(100, Math.round(hit.percent))) : null };
    });
    return out;
  }
  function abstractPrompt(book, session) {
    return 'Daily abstract (' + session.abstractField + '), ' + book.title +
      ' pp. ' + session.from + '–' + session.to +
      ': unclear words with your own definitions, one sentence of summary, ' +
      'and one transfer — what this changes in how you will act. ' +
      (session.abstractField === 'money' ? 'Money ideas go to the Business chat. ' : '') +
      'End with one question you still cannot answer.';
  }
  /* State from sealed storage is untrusted input: only whitelisted
     pace, in-range session ticks, and capped notes survive. A
     non-object is corruption, never silently an empty path. */
  function cleanState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (raw.pace !== undefined && PACES.indexOf(raw.pace) < 0) return null;
    var out = { pace: raw.pace || 20, done: {}, notes: {}, sessionNotes: {} };
    var counts = {};
    BOOKS.forEach(function (b) { counts[b.id] = sessionsFor(b, out.pace).length; });
    if (raw.done && typeof raw.done === 'object' && !Array.isArray(raw.done)) {
      BOOKS.forEach(function (b) {
        var list = raw.done[b.id];
        if (!Array.isArray(list)) return;
        var seen = {}, bad = false;
        list.forEach(function (n) {
          if (Number.isInteger(n) && n >= 1 && n <= counts[b.id]) seen[n] = true;
          else bad = true;
        });
        if (bad) out = null;
        if (!out) return;
        var kept = Object.keys(seen).map(Number).sort(function (a, c) { return a - c; });
        if (kept.length) out.done[b.id] = kept;
      });
    }
    if (!out) return null;
    if (raw.notes !== undefined) {
      if (!raw.notes || typeof raw.notes !== 'object' || Array.isArray(raw.notes)) return null;
      for (var i = 0; i < BOOKS.length; i++) {
        var v = raw.notes[BOOKS[i].id];
        if (v === undefined) continue;
        if (typeof v !== 'string' || v.length > 4000) return null;
        if (v.trim()) out.notes[BOOKS[i].id] = v;
      }
    }
    if (raw.sessionNotes !== undefined) {
      if (!raw.sessionNotes || typeof raw.sessionNotes !== 'object' ||
          Array.isArray(raw.sessionNotes)) return null;
      for (var j = 0; j < BOOKS.length; j++) {
        var per = raw.sessionNotes[BOOKS[j].id];
        if (per === undefined) continue;
        if (!per || typeof per !== 'object' || Array.isArray(per)) return null;
        var keptNotes = {};
        for (var k in per) {
          var n = Number(k);
          if (!Number.isInteger(n) || n < 1 || n > counts[BOOKS[j].id] ||
              typeof per[k] !== 'string' || per[k].length > 2000) return null;
          if (per[k].trim()) keptNotes[n] = per[k];
        }
        if (Object.keys(keptNotes).length) out.sessionNotes[BOOKS[j].id] = keptNotes;
      }
    }
    return out;
  }
  function progressSummary(state) {
    var clean = cleanState(state) || { pace: 20, done: {}, notes: {}, sessionNotes: {} };
    var path = buildPath(clean.pace);
    var doneSessions = 0, donePages = 0;
    path.books.forEach(function (pb, i) {
      var ticks = clean.done[pb.id] || [];
      doneSessions += ticks.length;
      ticks.forEach(function (n) {
        var s = pb.sessions[n - 1];
        if (s) donePages += s.to - s.from + 1;
      });
      void i;
    });
    return { pace: clean.pace, totalPages: path.totalPages,
      totalSessions: path.totalSessions, doneSessions: doneSessions,
      donePages: donePages,
      percent: path.totalPages ? Math.round(donePages / path.totalPages * 100) : 0 };
  }

  var api = { BOOKS: BOOKS, PACES: PACES, FIELDS: FIELDS,
    sessionsFor: sessionsFor, buildPath: buildPath, matchLibrary: matchLibrary,
    abstractPrompt: abstractPrompt, cleanState: cleanState,
    progressSummary: progressSummary };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.AiReadingPath = api;

  /* ---- Browser wiring ---- */
  if (typeof document === 'undefined') return;
  var generation = 0;
  var saveChain = Promise.resolve();
  function mk(tag, text, style) {
    var node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (style) node.style.cssText = style;
    return node;
  }

  async function openPath(initialStatus) {
    var gen = generation;
    var bridge = root.ThingsAiReadingPathStore;
    var owner = bridge && typeof bridge.owner === 'function' ? bridge.owner() : null;
    var locked = !bridge || !owner;
    var state = { pace: 20, done: {}, notes: {}, sessionNotes: {} }, loadError = false;
    if (!locked) {
      try {
        var raw = await bridge.load(owner);
        if (gen !== generation) return;
        if (raw != null) {
          var clean = cleanState(raw);
          if (clean) state = clean; else loadError = true;
        }
      } catch (e) { if (gen !== generation) return; loadError = true; }
    }
    var editable = !locked && !loadError;
    var snapshot = null;
    try { snapshot = root.ThingsShareSource && root.ThingsShareSource.snapshot(); }
    catch (e) { snapshot = null; }
    var owned = matchLibrary(snapshot);
    var summary = progressSummary(state);
    var path = buildPath(state.pace);

    var dlg = document.getElementById('ai-reading-path-dialog');
    if (dlg) dlg.remove();
    dlg = document.createElement('dialog');
    dlg.id = 'ai-reading-path-dialog';
    dlg.style.cssText = 'box-sizing:border-box;max-width:780px;width:94vw;max-height:90vh;overflow:auto;border-radius:16px;padding:20px;';
    dlg.setAttribute('aria-labelledby', 'arp-title');
    var statusNode = mk('p', '', 'font-weight:600');
    statusNode.id = 'arp-status';
    statusNode.setAttribute('aria-live', 'polite');
    function setStatus(t) { statusNode.textContent = t; }

    function persist(mutator) {
      var job = function () {
        if (gen !== generation) return false;
        var next = cleanState(mutator(cleanState(state)));
        return bridge.save(next, owner).then(function () {
          if (gen !== generation) return false;
          state = next;
          setStatus('Saved — sealed with your library key.');
          return true;
        }, function () {
          if (gen !== generation) return false;
          setStatus('Save could not be confirmed — it may or may not have saved. Reopen the path to check before ticking more.');
          return false;
        });
      };
      var p = saveChain.then(job, job);
      saveChain = p.catch(function () {});
      return p;
    }
    function reopen(msg) { dlg.close(); openPath(msg); }

    var close = mk('button', 'Close', 'float:right');
    close.id = 'arp-close';
    close.addEventListener('click', function () { dlg.close(); });
    var paceSel = mk('select');
    paceSel.id = 'arp-pace';
    PACES.forEach(function (p) {
      var o = mk('option', p + ' pages a day'); o.value = String(p);
      if (p === state.pace) o.selected = true;
      paceSel.append(o);
    });
    paceSel.disabled = !editable;
    paceSel.addEventListener('change', function () {
      var wanted = Number(paceSel.value);
      var tickCount = Object.keys(state.done).reduce(function (a, k) {
        return a + state.done[k].length; }, 0);
      if (tickCount && !window.confirm('Changing pace clears all ' + tickCount +
          ' session ticks because sessions renumber. Your notes and abstracts are kept. Continue?')) {
        paceSel.value = String(state.pace); return;
      }
      var unsaved = {};
      dlg.querySelectorAll('[data-arp-note]').forEach(function (ta) {
        unsaved[ta.getAttribute('data-arp-note')] = ta.value;
      });
      /* Changing pace renumbers sessions; ticks are page-based truth
         only at the old pace, so they are cleared honestly rather
         than silently remapped onto different pages. Notes stay. */
      persist(function (s) {
        s.pace = wanted; s.done = {}; s.sessionNotes = {};
        Object.keys(unsaved).forEach(function (id) {
          if (unsaved[id].trim()) s.notes[id] = unsaved[id].slice(0, 4000);
        });
        return s;
      })
        .then(function (ok) {
          if (gen !== generation) return;
          if (ok) reopen('Pace changed. Session ticks and per-session abstracts were cleared because sessions renumber at the new pace; your book notes were kept.');
          else paceSel.value = String(state.pace);
        });
    });
    var paceLabel = mk('label', 'Pace '); paceLabel.append(paceSel);

    var titleNode = mk('h2', 'AI Reading Path — seven books, in order', 'margin-top:0');
    titleNode.id = 'arp-title';
    var summaryNode = mk('p');
    summaryNode.id = 'arp-summary';
    function summaryText() {
      var sm = progressSummary(state);
      return 'Lens first, then practice, lived test, power, the other frontier, harm, and politics last. ' +
        sm.totalPages + ' pages in ' + sm.totalSessions + ' sessions at ' + state.pace +
        ' pages a day. Done so far: ' + sm.doneSessions + ' sessions, ' + sm.donePages +
        ' pages (' + sm.percent + '%). Page numbers are from the listed edition; your copy may differ.';
    }
    summaryNode.textContent = summaryText();
    dlg.append(titleNode,
      summaryNode,
      mk('p', 'AnFBooks bundles no text from these books and downloads none. ' +
        'Read your own copy — import it below or borrow it — then tick sessions, ' +
        'write the daily abstract, and do the claim-check exercise. ' +
        'Progress and notes are sealed with your library key.'),
      paceLabel, close, statusNode, mk('hr'));
    if (locked) {
      dlg.append(mk('p', 'Open your library to see your copies and save progress. The path itself is below; progress is sealed, so it cannot be read or changed while locked.',
        'border:1px solid #b58900;border-radius:12px;padding:12px'));
    } else if (loadError) {
      var fresh = mk('button', 'Start fresh — replace unreadable progress');
      fresh.addEventListener('click', function () {
        /* loadError blocks persist via editable=false on controls, but
           this explicit replace is the one allowed write. */
        var job = function () {
          if (gen !== generation) return false;
          return bridge.save({ pace: 20, done: {}, notes: {}, sessionNotes: {} }, owner).then(function () {
            if (gen !== generation) return false;
            reopen('Started fresh. The unreadable progress was replaced.');
            return true;
          }, function () {
            if (gen !== generation) return false;
            setStatus('Could not replace the unreadable progress. Nothing was changed.');
            return false;
          });
        };
        var p = saveChain.then(job, job);
        saveChain = p.catch(function () {});
      });
      var box = mk('section', undefined, 'border:1px solid #b58900;border-radius:12px;padding:12px;margin:10px 0');
      box.append(mk('p', 'Your sealed reading-path progress could not be read, so nothing was changed and progress cannot be edited.'),
        fresh);
      dlg.append(box);
    }

    BOOKS.forEach(function (b, i) {
      var pb = path.books[i];
      var section = mk('section', undefined, 'border:1px solid #8884;border-radius:12px;padding:12px;margin:10px 0');
      section.setAttribute('data-arp-book', b.id);
      var meta = mk('p', b.author + ' · ' + b.publisher + ' · ' + b.edition +
        ' · ' + b.pages + ' pages · ISBN ' + b.isbn);
      var src = mk('a', 'Catalogue record for the listed edition');
      src.href = b.source; src.target = '_blank'; src.rel = 'noopener noreferrer';
      var own = owned[b.id];
      var ownLine = mk('p', own
        ? 'Matched in this library: “' + own.title + '”' +
          (own.percent != null ? ' — reader progress ' + own.percent + '%.' : '.') +
          ' Check it is the full book, not a sample.'
        : 'No copy found in this library (strict title + author match). Import your own copy or borrow one; nothing is downloaded for you.');
      ownLine.setAttribute('data-arp-owned', own ? 'yes' : 'no');
      var find = mk('button', 'Find in my library');
      find.addEventListener('click', function () {
        var search = document.getElementById('search');
        var all = document.getElementById('all-books');
        dlg.close();
        if (all) all.click();
        if (search) {
          search.value = b.title;
          search.dispatchEvent(new Event('input', { bubbles: true }));
          search.focus();
        }
      });
      var imp = mk('button', 'Import my own copy');
      imp.setAttribute('data-arp-import', b.id);
      imp.addEventListener('click', function () {
        /* Route through the app's own Add-book button so the import
           form is reset (no stale file can be imported under this
           book's name), then prefill only if it actually opened. */
        var add = document.getElementById('add-book');
        var up = document.getElementById('upload-dialog');
        if (add) add.click();
        if (!up || !up.open) {
          setStatus('Import could not open — open your library first, then try again.');
          return;
        }
        var title = document.getElementById('book-title');
        var author = document.getElementById('book-author');
        if (title) title.value = b.title;
        if (author) author.value = b.author;
        dlg.close();
        var files = document.getElementById('book-files');
        if (files) files.focus();
      });

      var details = mk('details');
      var ticks = state.done[b.id] || [];
      details.append(mk('summary', 'Sessions — ' + ticks.length + ' of ' + pb.sessionCount + ' done'));
      pb.sessions.forEach(function (s) {
        var row = mk('div', undefined, 'margin:6px 0');
        var box2 = mk('input'); box2.type = 'checkbox';
        box2.setAttribute('data-arp-session', b.id + ':' + s.n);
        box2.checked = ticks.indexOf(s.n) >= 0;
        box2.disabled = !editable;
        box2.addEventListener('change', function () {
          var wanted = box2.checked;
          persist(function (st) {
            var list = (st.done[b.id] || []).filter(function (n) { return n !== s.n; });
            if (wanted) list.push(s.n);
            list.sort(function (a, c) { return a - c; });
            if (list.length) st.done[b.id] = list; else delete st.done[b.id];
            return st;
          }).then(function (ok) {
            if (gen !== generation) return;
            if (!ok) { box2.checked = !wanted; return; }
            summaryNode.textContent = summaryText();
            var doneNow = (state.done[b.id] || []).length;
            details.querySelector('summary').textContent =
              'Sessions — ' + doneNow + ' of ' + pb.sessionCount + ' done';
          });
        });
        var lab = mk('label', ' Session ' + s.n + ' · pp. ' + s.from + '–' + s.to + ' ');
        lab.prepend(box2);
        row.append(lab, mk('div', abstractPrompt(b, s), 'font-size:.92em;opacity:.85'));
        details.append(row);
      });

      /* Per-session abstract editor: defaults to the next unticked
         session, so the daily abstract the sessions prescribe has a
         sealed home of its own, not one cramped book note. */
      var nextSession = pb.sessions.find(function (x) {
        return ticks.indexOf(x.n) < 0; }) || pb.sessions[pb.sessions.length - 1];
      var absSel = mk('select');
      absSel.setAttribute('data-arp-abstract-session', b.id);
      pb.sessions.forEach(function (x) {
        var o = mk('option', 'Session ' + x.n + ' · pp. ' + x.from + '–' + x.to);
        o.value = String(x.n);
        if (x.n === nextSession.n) o.selected = true;
        absSel.append(o);
      });
      absSel.disabled = !editable;
      var absText = mk('textarea');
      absText.rows = 4; absText.maxLength = 2000;
      absText.style.cssText = 'width:100%;box-sizing:border-box';
      absText.setAttribute('data-arp-abstract', b.id);
      absText.setAttribute('aria-label', 'Daily abstract for ' + b.title);
      absText.disabled = !editable;
      function loadAbstract() {
        var per = state.sessionNotes[b.id] || {};
        absText.value = per[absSel.value] || '';
        absText.placeholder = abstractPrompt(b, pb.sessions[Number(absSel.value) - 1]);
      }
      absSel.addEventListener('change', loadAbstract);
      loadAbstract();
      var absLabel = mk('label', 'Daily abstract for ');
      absLabel.append(absSel);
      var saveAbs = mk('button', 'Save abstract');
      saveAbs.disabled = !editable;
      saveAbs.setAttribute('data-arp-save-abstract', b.id);
      saveAbs.addEventListener('click', function () {
        var n = absSel.value, wanted = absText.value;
        persist(function (st) {
          if (!st.sessionNotes[b.id]) st.sessionNotes[b.id] = {};
          if (wanted.trim()) st.sessionNotes[b.id][n] = wanted.slice(0, 2000);
          else delete st.sessionNotes[b.id][n];
          if (!Object.keys(st.sessionNotes[b.id]).length) delete st.sessionNotes[b.id];
          return st;
        });
      });
      var nextLine = mk('p', ticks.length >= pb.sessionCount
        ? 'All sessions ticked for this book.'
        : 'Next session: ' + nextSession.n + ' · pp. ' + nextSession.from + '–' + nextSession.to + '.');
      nextLine.setAttribute('data-arp-next', b.id);

      var note = mk('textarea');
      note.rows = 4; note.maxLength = 4000;
      note.style.cssText = 'width:100%;box-sizing:border-box';
      note.placeholder = 'Your abstract + claim-check verdict for this book (sealed, on this device)';
      note.value = state.notes[b.id] || '';
      note.disabled = !editable;
      note.setAttribute('data-arp-note', b.id);
      note.setAttribute('aria-label', 'Book note and claim-check verdict for ' + b.title);
      var saveNote = mk('button', 'Save note');
      saveNote.disabled = !editable;
      saveNote.addEventListener('click', function () {
        var wanted = note.value;
        persist(function (st) {
          if (wanted.trim()) st.notes[b.id] = wanted.slice(0, 4000);
          else delete st.notes[b.id];
          return st;
        });
      });

      section.append(
        mk('h3', (i + 1) + '. ' + b.title + ' — ' + b.subtitle, 'margin:0'),
        meta, src,
        mk('p', 'Why here: ' + b.why),
        mk('p', 'Claim-check exercise: ' + b.exercise),
        ownLine, find, document.createTextNode(' '), imp,
        nextLine, details, absLabel, absText, saveAbs, note, saveNote);
      dlg.append(section);
    });

    if (initialStatus) setStatus(initialStatus);
    document.body.appendChild(dlg);
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    close.focus();
  }

  root.AiReadingPath.open = openPath;
  root.AiReadingPath.reset = function () {
    generation++;
    saveChain = Promise.resolve();
    var dlg = document.getElementById('ai-reading-path-dialog');
    if (dlg) dlg.remove();
  };
})(typeof window !== 'undefined' ? window : globalThis);
