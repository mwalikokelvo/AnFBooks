/* Book Writing Studio — original, local-first.
   Honesty rules: the built-in "local scaffold" is deterministic templates,
   NOT an AI brain and never labelled as one. Real drafting help comes only
   from a brain the user configures (BYOK, key held in memory for the
   session, sent only to the endpoint the user typed). Exports carry an
   authorship/AI-assistance disclosure. Nothing is uploaded by this panel. */
(function (root) {
  'use strict';
  const STORE_KEY = 'anfbooks.bookStudio.v1';
  const STRUCTURES = {
    'three-act': ['Opening hook', 'The world as it is', 'First turning point', 'Rising stakes', 'Midpoint reversal', 'Deepening conflict', 'Darkest moment', 'Climax', 'Resolution', 'What it means'],
    'how-to': ['The promise', 'Where readers start', 'Core idea 1', 'Core idea 2', 'Core idea 3', 'Worked example', 'Common failures', 'Practice plan', 'Going further'],
    'memoir': ['A scene that still burns', 'Before', 'The turn', 'What it cost', 'What I tried', 'Who helped', 'What changed', 'What remains', 'Letter to the reader'],
    'argument': ['The claim', 'Why it matters now', 'Evidence 1', 'Evidence 2', 'The strongest objection', 'Answering it', 'What follows', 'Call to act'],
  };
  const uid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const words = (t) => (String(t || '').trim().match(/\S+/g) || []).length;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function outlineFromIdea(idea, structure) {
    const beats = STRUCTURES[structure] || STRUCTURES['three-act'];
    const topic = String(idea || '').trim() || 'Untitled idea';
    return beats.map((beat, i) => ({
      id: uid() + i, title: beat,
      purpose: `${beat} — in service of: ${topic}`,
      draft: '', goal: 1200, status: 'planned', sources: [],
    }));
  }
  function newProject({ title, idea, structure, goalWords }) {
    return {
      id: uid(), title: String(title || 'Untitled book').slice(0, 200),
      idea: String(idea || '').slice(0, 2000), structure: STRUCTURES[structure] ? structure : 'three-act',
      goalWords: Math.max(1000, Math.min(500000, Number(goalWords) || 40000)),
      chapters: outlineFromIdea(idea, structure), snapshots: [], aiUsed: false,
      created: new Date().toISOString(), updated: new Date().toISOString(),
    };
  }
  function projectWords(p) { return p.chapters.reduce((n, c) => n + words(c.draft), 0); }
  function progress(p) {
    const w = projectWords(p);
    return { words: w, goal: p.goalWords, pct: Math.min(100, Math.round((w / p.goalWords) * 100)),
      chaptersDone: p.chapters.filter((c) => c.status === 'done').length, chapters: p.chapters.length };
  }
  /* Deterministic scaffold: prompts + sentence starters from the user's own
     idea/purpose. Labelled scaffold everywhere; it writes no prose for you. */
  function scaffold(p, ch) {
    return [
      `[Scaffold — prompts, not prose. Delete as you write.]`,
      `Chapter: ${ch.title}. Purpose: ${ch.purpose}`,
      `Open with a concrete moment or claim tied to your idea: "${p.idea}"`,
      `Then: (1) what the reader must understand here, (2) one example or piece of evidence (add its source note below), (3) the turn that makes the next chapter necessary.`,
      `Close by naming what changed. Word goal for this chapter: ${ch.goal}.`,
    ].join('\n\n');
  }
  function snapshot(p, label) {
    const snap = { id: uid(), label: String(label || 'Snapshot').slice(0, 120), at: new Date().toISOString(),
      words: projectWords(p), chapters: p.chapters.map((c) => ({ id: c.id, title: c.title, draft: c.draft, status: c.status })) };
    p.snapshots = [snap, ...(p.snapshots || [])].slice(0, 30);
    return snap;
  }
  function restoreSnapshot(p, snapId) {
    const snap = (p.snapshots || []).find((s) => s.id === snapId);
    if (!snap) return { ok: false, reason: 'snapshot not found' };
    snapshot(p, 'Before restore ' + new Date().toISOString().slice(0, 16));
    for (const sc of snap.chapters) {
      const ch = p.chapters.find((c) => c.id === sc.id);
      if (ch) { ch.draft = sc.draft; ch.status = sc.status; ch.title = sc.title; }
    }
    p.updated = new Date().toISOString();
    return { ok: true, words: projectWords(p) };
  }
  /* Claim-check: sentences carrying numbers, superlatives or citations must
     have a source note on their chapter, else they list as unchecked. */
  const CLAIM_RE = /(\d|%|\b(first|best|only|never|always|proven|study|research|according to)\b)/i;
  function claimCheck(p) {
    const unchecked = [], checked = [];
    for (const ch of p.chapters) {
      const sentences = stripScaffold(ch.draft).split(/(?<=[.!?])\s+/).filter(Boolean);
      for (const s of sentences) {
        if (!CLAIM_RE.test(s)) continue;
        const hasSource = (ch.sources || []).length > 0;
        (hasSource ? checked : unchecked).push({ chapter: ch.title, sentence: s.slice(0, 240) });
      }
    }
    return { unchecked, checked };
  }
  /* Plagiarism guard: long verbatim runs shared with a pasted source note. */
  function overlapRuns(draft, sourceText, n = 12) {
    const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
    const d = norm(draft), s = new Set();
    const sw = norm(sourceText);
    for (let i = 0; i + n <= sw.length; i++) s.add(sw.slice(i, i + n).join(' '));
    let hits = 0;
    for (let i = 0; i + n <= d.length; i++) if (s.has(d.slice(i, i + n).join(' '))) hits++;
    return hits;
  }
  function disclosure(p) {
    return `Authorship disclosure: ${p.aiUsed ? 'Parts of this book were drafted with AI assistance configured by the author (bring-your-own-key). The author is responsible for reviewing, editing, and verifying every line before publication.' : 'No AI drafting was used through this writing tool; text pasted in from elsewhere is the author\'s responsibility to disclose. Outlining scaffolds are prompts, not book text, and are stripped from exports.'} Factual claims need sources; any claim without a source note must be verified by the author before publication.`;
  }
  const stripScaffold=(t)=>String(t||'').replace(/\[Scaffold[\s\S]*?(?=\n\n(?![A-Z][a-z]+:|Then:|Close by|Open with)|$)/g,'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').trim();
  function toMarkdown(p) {
    const lines = [`# ${p.title}`, '', `> ${p.idea}`, ''];
    p.chapters.forEach((c, i) => {
      lines.push(`## Chapter ${i + 1}: ${c.title}`, '', stripScaffold(c.draft) || '_(not yet written)_', '');
      if ((c.sources || []).length) { lines.push('Sources:', ...c.sources.map((s) => `- ${s}`), ''); }
    });
    lines.push('---', '', disclosure(p), '');
    return lines.join('\n');
  }
  function toText(p) { return toMarkdown(p).replace(/^#{1,2} /gm, '').replace(/^> /gm, ''); }
  function toPrintHtml(p) {
    const body = p.chapters.map((c, i) =>
      `<h2>Chapter ${i + 1}: ${esc(c.title)}</h2>` +
      String(stripScaffold(c.draft) || '(not yet written)').split(/\n{2,}/).map((para) => `<p>${esc(para)}</p>`).join('') +
      ((c.sources || []).length ? `<p class="src">Sources: ${c.sources.map(esc).join('; ')}</p>` : '')
    ).join('');
    return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(p.title)}</title>` +
      `<style>body{font-family:Georgia,serif;max-width:42em;margin:3em auto;line-height:1.6;padding:0 1em}h1{text-align:center}h2{page-break-before:always}.src{font-size:.85em;color:#444}@media print{.noprint{display:none}}</style></head>` +
      `<body><h1>${esc(p.title)}</h1><p><em>${esc(p.idea)}</em></p>${body}<hr><p>${esc(disclosure(p))}</p>` +
      `<p class="noprint">PDF-ready: use your browser's Print → Save as PDF. This file itself is HTML, not a PDF.</p></body></html>`;
  }
  /* Minimal EPUB: stored (uncompressed) ZIP with CRC32, mimetype first. */
  const CRC_TABLE = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(bytes) { let c = 0xffffffff; for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  function zipStore(files) {
    const enc = new TextEncoder(); const chunks = []; const central = []; let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name); const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const crc = crc32(data);
      const head = new DataView(new ArrayBuffer(30));
      head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint32(14, crc, true);
      head.setUint32(18, data.length, true); head.setUint32(22, data.length, true); head.setUint16(26, name.length, true);
      chunks.push(new Uint8Array(head.buffer), name, data);
      const cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true);
      cen.setUint32(16, crc, true); cen.setUint32(20, data.length, true); cen.setUint32(24, data.length, true);
      cen.setUint16(28, name.length, true); cen.setUint32(42, offset, true);
      central.push(new Uint8Array(cen.buffer), name);
      offset += 30 + name.length + data.length;
    }
    const cenSize = central.reduce((n, c) => n + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cenSize, true); end.setUint32(16, offset, true);
    const all = [...chunks, ...central, new Uint8Array(end.buffer)];
    const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0));
    let pos = 0; for (const c of all) { out.set(c, pos); pos += c.length; }
    return out;
  }
  function toEpub(p) {
    const id = 'urn:uuid:' + (root.crypto?.randomUUID ? root.crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,(c)=>{const r=Math.random()*16|0;return (c==='x'?r:(r&0x3|0x8)).toString(16)}));
    const items = p.chapters.map((c, i) => ({ id: 'ch' + i, href: 'ch' + i + '.xhtml', title: c.title }));
    const manifest = '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>' + items.map((it) => `<item id="${it.id}" href="${it.href}" media-type="application/xhtml+xml"/>`).join('');
    const spine = items.map((it) => `<itemref idref="${it.id}"/>`).join('');
    const files = [
      { name: 'mimetype', data: 'application/epub+zip' },
      { name: 'META-INF/container.xml', data: '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>' },
      { name: 'OEBPS/nav.xhtml', data: `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol>${items.map((it,i)=>`<li><a href="${it.href}">Chapter ${i+1}: ${esc(it.title)}</a></li>`).join('')}</ol></nav></body></html>` },
      { name: 'OEBPS/content.opf', data: `<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">${esc(id)}</dc:identifier><dc:title>${esc(p.title)}</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta></metadata><manifest>${manifest}</manifest><spine>${spine}</spine></package>` },
      ...p.chapters.map((c, i) => ({ name: 'OEBPS/ch' + i + '.xhtml',
        data: `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>${esc(c.title)}</title></head><body><h1>Chapter ${i + 1}: ${esc(c.title)}</h1>` +
          String(stripScaffold(c.draft) || '(not yet written)').split(/\n{2,}/).map((para) => `<p>${esc(para)}</p>`).join('') +
          ((c.sources||[]).length ? `<p>Sources: ${c.sources.map(esc).join('; ')}</p>` : '') + (i === p.chapters.length - 1 ? `<hr/><p>${esc(disclosure(p))}</p>` : '') + '</body></html>' })),
    ];
    return zipStore(files);
  }
  /* BYOK brain: OpenAI-compatible chat endpoint the user types. Key lives in
     memory only (never stored), request goes only to that endpoint. */
  async function brainDraft({ endpoint, apiKey, model, project, chapter, instruction }, fetchFn) {
    const url = String(endpoint || '').trim();
    let parsed; try { parsed = new URL(url); } catch { return { ok: false, reason: 'Endpoint is not a valid URL. Nothing was sent.' }; }
    const local = parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (parsed.protocol !== 'https:' && !local)
      return { ok: false, reason: 'Endpoint must be https (or exact localhost/127.0.0.1 for a local brain). Nothing was sent.' };
    if (!apiKey && !local)
      return { ok: false, reason: 'No API key entered. Nothing was sent.' };
    const f = fetchFn || root.fetch;
    try {
      const res = await f(url.replace(/\/$/, '') + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(apiKey ? { Authorization: 'Bearer ' + apiKey } : {}) },
        body: JSON.stringify({ model: model || 'default', messages: [
          { role: 'system', content: 'You help an author draft their own book. Write original prose only; never reproduce copyrighted text. Flag factual claims that need sources with [source needed].' },
          { role: 'user', content: `Book idea: ${project.idea}\nChapter: ${chapter.title}\nPurpose: ${chapter.purpose}\nInstruction: ${instruction || 'Draft this chapter.'}\nExisting draft:\n${chapter.draft || '(empty)'}` },
        ] }),
      });
      if (!res.ok) return { ok: false, reason: 'Brain endpoint answered ' + res.status + '. Draft unchanged.' };
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content;
      if (!text) return { ok: false, reason: 'Brain returned no text. Draft unchanged.' };
      return { ok: true, text: String(text) };
    } catch (e) { return { ok: false, reason: 'Could not reach the brain endpoint (' + (e.message || e) + '). Draft unchanged.' }; }
  }
  function load(store) {
    try { const raw = store.getItem(STORE_KEY); const v = raw ? JSON.parse(raw) : []; return Array.isArray(v) ? v : []; }
    catch { try{const raw=store.getItem(STORE_KEY); if(raw) store.setItem(STORE_KEY+'.corrupt-backup',raw);}catch{} return []; }
  }
  function save(store, projects) { store.setItem(STORE_KEY, JSON.stringify(projects)); }

  const core = { STRUCTURES, words, newProject, outlineFromIdea, projectWords, progress, scaffold,
    snapshot, restoreSnapshot, claimCheck, overlapRuns, disclosure, toMarkdown, toText, toPrintHtml,
    toEpub, zipStore, crc32, brainDraft, load, save, STORE_KEY };
  if (typeof module !== 'undefined' && module.exports) module.exports = core;
  root.BookStudio = core;

  /* ---------- Panel ---------- */
  if (typeof document === 'undefined') return;
  let sessionKey = ''; // memory only, never persisted
  // Via the app save path: Android picker awaited to a real save (a blob
  // anchor saves nothing there); browser keeps its anchor download.
  async function download(name, data, type) {
    await root.ThingsDownloadBlob(new Blob([data], { type }), name);
  }
  function open() {
    document.getElementById('book-studio-dialog')?.remove();
    const store = root.localStorage;
    let projects = load(store);
    let current = projects[0] || null;
    let chapterIdx = 0;
    const dlg = document.createElement('dialog');
    dlg.id = 'book-studio-dialog'; dlg.setAttribute('aria-labelledby', 'bs-title');
    dlg.style.cssText = 'max-width:min(960px,96vw);width:960px;max-height:92vh;overflow:auto';
    const persist = () => { if (current) current.updated = new Date().toISOString(); try { save(store, projects); return true; } catch(e) { render('Save failed ('+(e.message||e)+') — storage may be full. Export your book now; nothing was silently dropped from this screen.'); return false; } };
    function render(msg) {
      const p = current; const ch = p?.chapters[chapterIdx];
      const prog = p ? progress(p) : null;
      const claims = p ? claimCheck(p) : { unchecked: [], checked: [] };
      // DOM-built panel: user text only ever lands in textContent/value,
      // never markup (untrusted-content guard).
      const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
      const field = (label, control) => { const l = el('label', label + ' '); l.append(control); return l; };
      const input = (id, value, attrs) => { const n = el('input'); n.id = id; if (value != null) n.value = value; Object.assign(n, attrs || {}); return n; };
      const area = (id, value, rows, placeholder) => { const n = el('textarea'); n.id = id; n.rows = rows; n.style.width = '100%'; n.value = value || ''; if (placeholder) n.placeholder = placeholder; return n; };
      const btn = (id, text) => { const n = el('button', text, 'secondary'); n.type = 'button'; n.id = id; return n; };
      const opt = (value, text, selected) => { const n = el('option', text); n.value = value; n.selected = !!selected; return n; };
      const nodes = [];
      const heading = el('div', null, 'dialog-heading');
      const headText = el('div'); headText.append(el('p', 'WRITE YOUR OWN BOOK', 'eyebrow'));
      const title = el('h2', 'Book Writing Studio'); title.id = 'bs-title'; headText.append(title);
      const close = el('button', '×', 'close'); close.type = 'button'; close.id = 'bs-close'; close.setAttribute('aria-label', 'Close writing studio');
      heading.append(headText, close); nodes.push(heading);
      const intro = el('p', null, 'fine');
      intro.append('Idea → outline → chapter drafts, on this device. The built-in scaffold is prompts, ');
      intro.append(el('strong', 'not an AI brain'));
      intro.append('. Real drafting help needs a brain you configure below. Asking it sends your idea, chapter purpose, instruction, and the full current draft to that endpoint — only click if you accept that. Key kept in memory only. Drafts live as plaintext in this browser\'s local storage — readable after library lock, not in the encrypted library backup; export to keep them. Exports carry an authorship disclosure. Original writing only: never paste in someone else\'s text as your own.');
      nodes.push(intro);
      if (msg) { const s = el('p'); s.setAttribute('role', 'status'); s.append(el('strong', msg)); nodes.push(s); }
      const form = el('form'); form.id = 'bs-new';
      const structure = el('select'); structure.id = 'bs-structure';
      Object.keys(STRUCTURES).forEach((s) => structure.append(opt(s, s)));
      const create = el('button', 'Create book + outline', 'primary'); create.type = 'submit';
      form.append(
        field('Title', input('bs-title-in', '', { required: true, maxLength: 200, placeholder: 'Working title' })),
        field('Idea', input('bs-idea', '', { required: true, maxLength: 2000, placeholder: 'One or two sentences: what is this book?' })),
        field('Structure', structure),
        field('Word goal', input('bs-goal', '40000', { type: 'number', min: '1000', max: '500000' })),
        create);
      nodes.push(form);
      if (projects.length) {
        const pick = el('select'); pick.id = 'bs-pick';
        projects.forEach((x) => pick.append(opt(x.id, `${x.title} (${projectWords(x)} words)`, p && x.id === p.id)));
        nodes.push(field('Your books', pick));
      } else nodes.push(el('p', 'No book yet — create one above.'));
      if (p) {
        nodes.push(el('h3', p.title));
        const status = el('p', `${prog.words.toLocaleString()} / ${prog.goal.toLocaleString()} words (${prog.pct}%) · ${prog.chaptersDone}/${prog.chapters} chapters done`);
        status.setAttribute('role', 'status'); nodes.push(status);
        const chSel = el('select'); chSel.id = 'bs-ch';
        p.chapters.forEach((c, i) => chSel.append(opt(String(i), `${i + 1}. ${c.title} — ${words(c.draft)}/${c.goal} words (${c.status})`, i === chapterIdx)));
        nodes.push(field('Chapter', chSel));
        nodes.push(field('Chapter title', input('bs-ch-title', ch.title, { maxLength: 200 })));
        nodes.push(field('Purpose', input('bs-ch-purpose', ch.purpose, { maxLength: 500 })));
        nodes.push(field('Draft', area('bs-draft', ch.draft, 14)));
        const count = el('p', `${words(ch.draft)} words in this chapter (goal ${ch.goal})`, 'fine'); count.id = 'bs-count'; nodes.push(count);
        const actions = el('div');
        actions.append(btn('bs-save', 'Save chapter'), btn('bs-scaffold', 'Insert scaffold prompts (not AI)'),
          btn('bs-done', 'Mark chapter done'), btn('bs-addch', 'Add chapter'));
        nodes.push(actions);
        nodes.push(field('Source notes for this chapter (one per line — claims need these)',
          area('bs-sources', (ch.sources || []).join('\n'), 3)));
        nodes.push(field('Paste source text to check verbatim overlap (12+ word runs)',
          area('bs-overlap-src', '', 3, 'Paste a source passage; checking stays on this device')));
        const overlapOut = el('span'); overlapOut.id = 'bs-overlap-out'; overlapOut.setAttribute('role', 'status');
        nodes.push(btn('bs-overlap', 'Check overlap'), overlapOut);
        nodes.push(el('h4', 'Claim-check'));
        nodes.push(el('p', `${claims.unchecked.length} unchecked claim sentence(s), ${claims.checked.length} with a source note on their chapter.` +
          (claims.unchecked.length ? ' Unchecked claims must be verified before publication:' : '')));
        if (claims.unchecked.length > 10) nodes.push(el('p', `Showing 10 of ${claims.unchecked.length} unchecked.`, 'fine'));
        claims.unchecked.slice(0, 10).forEach((u) => nodes.push(el('p', `• [${u.chapter}] ${u.sentence}`, 'fine')));
        nodes.push(el('h4', 'Brain (optional, bring your own key)'));
        nodes.push(el('p', 'Allowed by this app\'s security policy: local brain http://localhost:11434/v1 (Ollama) or http://127.0.0.1:3001, or https://api.groq.com/openai/v1, https://api.cerebras.ai/v1, https://openrouter.ai/api/v1. Other endpoints are blocked by the page policy and will fail honestly. Your key is held in memory for this session only and sent only to the endpoint you type. AI-drafted text marks the book\'s disclosure.', 'fine'));
        const endpoint = input('bs-endpoint', '', { placeholder: 'https://…/v1 or http://localhost:…/v1' }); endpoint.style.width = '100%';
        nodes.push(field('Endpoint', endpoint));
        nodes.push(field('Model', input('bs-model', '', { placeholder: 'model name' })));
        nodes.push(field('API key (session only)', input('bs-key', '', { type: 'password', autocomplete: 'off', placeholder: 'session only, not saved' })));
        const instr = input('bs-instr', '', { placeholder: 'Draft this chapter / continue / tighten' }); instr.style.width = '100%';
        nodes.push(field('Instruction', instr));
        nodes.push(btn('bs-brain', 'Ask brain to draft (sends draft text)'), btn('bs-clearkey', 'Clear key'));
        nodes.push(el('h4', 'Snapshots'));
        nodes.push(btn('bs-snap', 'Take snapshot'));
        (p.snapshots || []).forEach((s) => {
          const row = el('p', `${s.at.slice(0, 16)} · ${s.label} · ${s.words} words `, 'fine');
          const restore = btn('', 'Restore'); restore.removeAttribute('id'); restore.dataset.restore = s.id;
          row.append(restore); nodes.push(row);
        });
        nodes.push(el('h4', 'Export'));
        const exportsRow = el('div');
        exportsRow.append(btn('bs-epub', 'EPUB'), btn('bs-md', 'Markdown'), btn('bs-txt', 'Plain text'),
          btn('bs-print', 'PDF-ready HTML (print to PDF)'));
        nodes.push(exportsRow);
      }
      dlg.replaceChildren(...nodes);
      wire();
    }
    function readChapter() {
      const ch = current.chapters[chapterIdx];
      ch.title = dlg.querySelector('#bs-ch-title').value.trim() || ch.title;
      ch.purpose = dlg.querySelector('#bs-ch-purpose').value;
      ch.draft = dlg.querySelector('#bs-draft').value;
      ch.sources = dlg.querySelector('#bs-sources').value.split('\n').map((s) => s.trim()).filter(Boolean);
      if (ch.status === 'planned' && words(ch.draft) > 0) ch.status = 'drafting';
    }
    function wire() {
      dlg.querySelector('#bs-close').onclick = () => { if(current&&dlg.querySelector('#bs-draft')){readChapter();persist();} sessionKey=''; dlg.close(); };
      dlg.querySelector('#bs-new').onsubmit = (e) => {
        e.preventDefault(); if(current&&dlg.querySelector('#bs-draft'))readChapter();
        current = newProject({ title: dlg.querySelector('#bs-title-in').value, idea: dlg.querySelector('#bs-idea').value,
          structure: dlg.querySelector('#bs-structure').value, goalWords: dlg.querySelector('#bs-goal').value });
        projects = [current, ...projects]; chapterIdx = 0; persist();
        render(`Outline created: ${current.chapters.length} chapters. Scaffold prompts are not AI prose.`);
      };
      const pick = dlg.querySelector('#bs-pick');
      if (pick) pick.onchange = () => { if(current&&dlg.querySelector('#bs-draft')){readChapter();persist();} current = projects.find((x) => x.id === pick.value); chapterIdx = 0; render(); };
      if (!current) return;
      dlg.querySelector('#bs-ch').onchange = (e) => { readChapter(); persist(); chapterIdx = Number(e.target.value); render(); };
      dlg.querySelector('#bs-draft').oninput = (e) => {
        dlg.querySelector('#bs-count').textContent = `${words(e.target.value)} words in this chapter (goal ${current.chapters[chapterIdx].goal})`;
      };
      dlg.querySelector('#bs-save').onclick = () => { readChapter(); persist(); render('Chapter saved on this device.'); };
      dlg.querySelector('#bs-scaffold').onclick = () => {
        readChapter(); const ch = current.chapters[chapterIdx];
        ch.draft = (ch.draft ? ch.draft + '\n\n' : '') + scaffold(current, ch); persist();
        render('Scaffold prompts inserted — prompts, not prose. Replace them with your writing.');
      };
      dlg.querySelector('#bs-done').onclick = () => { readChapter(); current.chapters[chapterIdx].status = 'done'; persist(); render('Chapter marked done.'); };
      dlg.querySelector('#bs-addch').onclick = () => {
        readChapter();
        current.chapters.push({ id: uid(), title: 'New chapter', purpose: '', draft: '', goal: 1200, status: 'planned', sources: [] });
        chapterIdx = current.chapters.length - 1; persist(); render('Chapter added.');
      };
      dlg.querySelector('#bs-brain').onclick = async () => {
        readChapter(); persist();
        const targetProject = current, targetChapter = current.chapters[chapterIdx];
        const btn = dlg.querySelector('#bs-brain'); btn.disabled = true; btn.textContent = 'Asking brain…';
        sessionKey = dlg.querySelector('#bs-key').value;
        const res = await brainDraft({ endpoint: dlg.querySelector('#bs-endpoint').value, apiKey: sessionKey,
          model: dlg.querySelector('#bs-model').value, project: targetProject, chapter: targetChapter,
          instruction: dlg.querySelector('#bs-instr').value });
        if (!res.ok) { render(res.reason); return; }
        targetChapter.draft = (targetChapter.draft ? targetChapter.draft + '\n\n' : '') + res.text;
        targetProject.aiUsed = true; persist();
        render('Brain draft appended and marked AI-assisted in the disclosure. Review every line; verify [source needed] claims.');
      };
      dlg.querySelector('#bs-overlap').onclick = () => { readChapter(); const hits=overlapRuns(current.chapters[chapterIdx].draft, dlg.querySelector('#bs-overlap-src').value); dlg.querySelector('#bs-overlap-out').textContent = hits ? hits+' verbatim run(s) of 12+ words shared with that source — quote with attribution or rewrite.' : 'No 12+ word verbatim runs shared with that source.'; };
      dlg.querySelector('#bs-clearkey').onclick = () => { sessionKey=''; dlg.querySelector('#bs-key').value=''; };
      dlg.querySelector('#bs-snap').onclick = () => { readChapter(); const s = snapshot(current, 'Manual'); persist(); render(`Snapshot taken (${s.words} words).`); };
      dlg.querySelectorAll('[data-restore]').forEach((b) => b.onclick = () => { readChapter();
        const r = restoreSnapshot(current, b.dataset.restore); persist();
        render(r.ok ? `Restored (${r.words} words). A before-restore snapshot was kept.` : r.reason);
      });
      const slug = current.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'book';
      // Generate AFTER readChapter: evaluating toEpub(current) as an
      // argument would export the pre-edit draft while claiming Saved.
      const exp = (name, make, type) => { readChapter(); persist();
        download(name, make(), type).then(
          () => { if (dlg.isConnected) render(root.ThingsBookAndroid
            ? 'Saved ' + name + ' to your chosen location.' : 'Download started: ' + name); },
          e => { if (dlg.isConnected) render('Not saved: ' + (e.message || e)); }); };
      dlg.querySelector('#bs-epub').onclick = () => exp(slug + '.epub', () => toEpub(current), 'application/epub+zip');
      dlg.querySelector('#bs-md').onclick = () => exp(slug + '.md', () => toMarkdown(current), 'text/markdown');
      dlg.querySelector('#bs-txt').onclick = () => exp(slug + '.txt', () => toText(current), 'text/plain');
      dlg.querySelector('#bs-print').onclick = () => exp(slug + '-print.html', () => toPrintHtml(current), 'text/html');
    }
    document.body.append(dlg);
    render();
    dlg.showModal();
  }
  core.open = open;
})(typeof window !== 'undefined' ? window : globalThis);
