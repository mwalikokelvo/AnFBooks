'use strict';
/* All imported book markup is rebuilt from a small inert whitelist. */
const ReaderCore = {
  // UTF-8, UTF-16 (BOM or not), else windows-1252.
  decodeText(data) {
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    if (bytes[0] === 255 && bytes[1] === 254) return new TextDecoder('utf-16le').decode(bytes);
    if (bytes[0] === 254 && bytes[1] === 255) return new TextDecoder('utf-16be').decode(bytes);
    let le = 0, be = 0, pairs = 0;
    for (let i = 0; i + 1 < Math.min(bytes.length, 4096); i += 2) { pairs++; if (!bytes[i + 1] && bytes[i]) le++; if (!bytes[i] && bytes[i + 1]) be++; }
    if (pairs > 1 && le / pairs > 0.7) return new TextDecoder('utf-16le').decode(bytes);
    if (pairs > 1 && be / pairs > 0.7) return new TextDecoder('utf-16be').decode(bytes);
    try { return new TextDecoder('utf-8', {fatal: true}).decode(bytes); }
    catch { return new TextDecoder('windows-1252').decode(bytes); }
  },
  textParts(text) {
    const heading = /^(?:chapter|part|book)\s+(?:\d+|[ivxlc]+)\b[^\n]{0,80}$/i;
    const chapters = []; let title = '', lines = [];
    const flush = () => { const paras = ReaderCore.paragraphs(lines.join('\n')); if (paras.length) chapters.push({title, paras}); lines = []; };
    for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
      if (heading.test(line.trim())) { flush(); title = line.trim().slice(0, 120); lines = [line]; }
      else lines.push(line);
    }
    flush();
    const titled = chapters.filter(c => c.title).length >= 2;
    const source = titled ? chapters : [{title: '', paras: ReaderCore.paragraphs(text)}], parts = [];
    for (const c of source) for (let i = 0; i < c.paras.length; i += 40) parts.push({title: c.title, paras: c.paras.slice(i, i + 40)});
    return parts.length ? parts : [{title: '', paras: ['This file contains no text.']}];
  },
  speechChunks(text, limit = 600) {
    const chunks = []; let rest = text.trim();
    while (rest.length > limit) {
      const prefix = rest.slice(0,limit), endings = [...prefix.matchAll(/[.!?]["'”’)]*\s+/g)];
      let end = endings.length ? endings[endings.length-1].index + endings[endings.length-1][0].length : 0;
      if (end < limit / 2) end = prefix.lastIndexOf(' ');
      if (end < limit / 2) end = limit;
      if (/^[\uD800-\uDBFF]$/.test(rest[end-1])) end--;
      chunks.push(rest.slice(0,end).trim()); rest = rest.slice(end).trim();
    }
    if (rest) chunks.push(rest); return chunks;
  },
  // XML declarations no book needs: an ENTITY, or a DOCTYPE with an
  // internal subset (where entities live — the expansion/"billion laughs"
  // surface). A bare DOCTYPE stays allowed on purpose: ordinary EPUB 2
  // and 3 chapters carry one, DOMParser fetches no external DTD, and
  // refusing it would break real books for no safety. Import metadata
  // (container/package) is stricter still, in vendor/import.js.
  unsafeXml(text) { return /<!\s*ENTITY\b|<!\s*DOCTYPE[^>\[]*\[/i.test(text); },
  cleanPath(base, relative) {
    let plain;try{plain=decodeURIComponent(relative.split('#')[0].split('?')[0]);}catch{return null;}
    if (/^(?:[a-z]+:|\/|\\)/i.test(plain) || plain.includes('\\')) return null;
    const pieces = base.split('/').slice(0,-1);
    for (const piece of plain.split('/')) { if (!piece || piece === '.') continue; if (piece === '..') { if (!pieces.length) return null; pieces.pop(); } else pieces.push(piece); }
    return pieces.join('/');
  },
  // there is one (never mid-sentence unless a single sentence runs past 1000 characters).
  paragraphs(text) { return text.replace(/\r\n?/g,'\n').split(/\n\s*\n/).map(t => t.trim()).filter(Boolean).flatMap(t => ReaderCore.sentenceSplit(t)); },
  sentenceSplit(t, limit = 650) {
    if (t.length <= limit) return [t]; const output = []; let rest = t;
    const ends = window => { let stop = -1; for (const m of window.matchAll(/[.!?\u2026]["'\u201d\u2019)\]]*\s+(?=["'\u201c\u2018(\[]?[A-Z0-9\u00c0-\u024f])/g)) stop = m.index + m[0].length; return stop; };
    while (rest.length > limit) {
      let stop = ends(rest.slice(0,limit));
      if (stop < limit / 3) { const later = rest.slice(limit,1000).search(/[.!?\u2026]["'\u201d\u2019)\]]*\s+/); if (later >= 0) stop = limit + later + rest.slice(limit + later).match(/^[.!?\u2026]["'\u201d\u2019)\]]*\s+/)[0].length; }
      if (stop < limit / 3) stop = rest.lastIndexOf(' ',limit); if (stop < 200) stop = limit;
      if (rest.length - stop < 80 && rest.length <= 1000) break;
      output.push(rest.slice(0,stop).trim()); rest = rest.slice(stop).trim();
    }
    if (rest) output.push(rest); return output;
  },
  // Rebuild PDF page text from item positions: pieces of one word are joined without a space, a line
  // larger gaps, instead of adding a space after every text piece.
  pdfText(items) {
    const lines = []; let line = null, eol = false;
    for (const item of items) {
      if (!item || typeof item.str !== 'string') continue;
      const t = item.transform || [1,0,0,1,0,0], x = t[4], y = t[5], size = Math.max(1,Math.hypot(t[2],t[3]) || item.height || 10), width = Number(item.width) || 0;
      if (!item.str) { if (item.hasEOL) eol = true; continue; }
      const same = line && !eol && Math.abs(y - line.y) < size * .55 && x > line.end - size * 2;
      if (!same) { line = {x, y, size, end:x + width, text:''}; lines.push(line); }
      else if (!/\s$/.test(line.text) && !/^\s/.test(item.str) && x - line.end > size * .12) line.text += ' ';
      line.text += item.str; line.end = Math.max(line.end, x + width); line.size = Math.max(line.size, size); eol = !!item.hasEOL;
    }
    const rows = lines.map(l => ({...l, text:l.text.replace(/\s+/g,' ').trim()})).filter(l => l.text);
    if (!rows.length) return '';
    const gaps = rows.slice(1).map((l,i) => Math.abs(rows[i].y - l.y)).filter(g => g > 0).sort((a,b) => a - b), gap = gaps[Math.floor(gaps.length / 2)] || rows[0].size * 1.2;
    const xs = rows.map(l => l.x).sort((a,b) => a - b), left = xs[Math.floor(xs.length * .2)], right = Math.max(...rows.map(l => l.end));
    let out = rows[0].text;
    for (let i = 1; i < rows.length; i++) {
      const prev = rows[i-1], cur = rows[i], dy = Math.abs(prev.y - cur.y);
      const breaks = dy > gap * 1.45 || cur.x > left + cur.size * .8 || prev.end < right - cur.size * 4 || prev.size > cur.size * 1.15;
      if (breaks) out += '\n\n' + cur.text;
      else if (/[A-Za-z\u00c0-\u024f]-$/.test(out) && /^[a-z\u00df-\u024f]/.test(cur.text)) out = out.slice(0,-1) + cur.text;
      else out += ' ' + cur.text;
    }
    return out;
  },
  archive(data) {
    let total = 0, count = 0;
    const files = ThingsArchiveLib.unzipSync(new Uint8Array(data),{filter:entry => {
      // max(declared unpacked, stored/compressed): fflate copies a stored
      // entry at `size` bytes whatever the header claims, and overlapping
      // entries can each claim ten bytes over the same large blob (the
      // shared guard in vendor/epub-writer.js explains it in full).
      const size = Math.max(entry.originalSize, entry.size);
      if (++count > 6000 || !Number.isSafeInteger(size) || entry.originalSize < 0 || entry.size < 0 || size > 40 * 1024 * 1024 || (total += size) > 180 * 1024 * 1024) throw new Error('This EPUB is too large when unpacked.');
      if (entry.name.includes('\\') || entry.name.split('/').includes('..') || entry.name.startsWith('/')) throw new Error('This EPUB contains invalid file paths.');
      return !entry.name.endsWith('/');
    }});
    return files;
  },
  epub(data) {
    const files = ReaderCore.archive(data), decode = path => { if (!files[path]) throw new Error('A required EPUB file is missing.');const bytes=files[path];const encoding=bytes[0]===255&&bytes[1]===254?'utf-16le':bytes[0]===254&&bytes[1]===255?'utf-16be':'utf-8';return new TextDecoder(encoding).decode(bytes); };
    const safeXml = path => { const text = decode(path); if (ReaderCore.unsafeXml(text)) throw new Error('This EPUB uses unsupported XML declarations.'); return text; };
    const parser = new DOMParser(), container = parser.parseFromString(safeXml('META-INF/container.xml'),'application/xml');
    const root = [...container.getElementsByTagName('*')].find(n => n.localName === 'rootfile');
    const opfPath = root?.getAttribute('full-path'); if (!opfPath || opfPath.split('/').includes('..')) throw new Error('The EPUB package is invalid.');
    const packageDoc = parser.parseFromString(safeXml(opfPath),'application/xml');
    const manifest = new Map(); for (const n of packageDoc.getElementsByTagName('*')) if (n.localName === 'item') manifest.set(n.getAttribute('id'),n);
    // Chapter names come from the book's table of contents (EPUB 3 nav, else the EPUB 2 NCX) when it
    // names that file; reading order is always the spine's, as the EPUB standard requires.
    const tocTitles = new Map(), all = doc => [...doc.getElementsByTagName('*')];
    try {
      const navItem = [...manifest.values()].find(n => (n.getAttribute('properties') || '').split(/\s+/).includes('nav')), navPath = navItem && ReaderCore.cleanPath(opfPath,navItem.getAttribute('href') || '');
      if (navPath && files[navPath]) {
        const doc = parser.parseFromString(safeXml(navPath),'application/xhtml+xml'), navs = all(doc).filter(n => n.localName === 'nav');
        const toc = navs.find(n => /\btoc\b/.test(n.getAttribute('epub:type') || n.getAttributeNS?.('http://www.idpf.org/2007/ops','type') || '')) || navs[0];
        for (const a of toc ? all(toc).filter(n => n.localName === 'a') : []) { const target = ReaderCore.cleanPath(navPath,a.getAttribute('href') || ''), label = a.textContent.replace(/\s+/g,' ').trim(); if (target && label && !tocTitles.has(target)) tocTitles.set(target,label); }
      }
      const spine = all(packageDoc).find(n => n.localName === 'spine'), ncxItem = manifest.get(spine?.getAttribute('toc')) || [...manifest.values()].find(n => n.getAttribute('media-type') === 'application/x-dtbncx+xml'), ncxPath = !tocTitles.size && ncxItem && ReaderCore.cleanPath(opfPath,ncxItem.getAttribute('href') || '');
      if (ncxPath && files[ncxPath]) for (const point of all(parser.parseFromString(safeXml(ncxPath),'application/xml')).filter(n => n.localName === 'navPoint')) {
        const label = all(point).find(n => n.localName === 'text')?.textContent.replace(/\s+/g,' ').trim(), content = all(point).find(n => n.localName === 'content'), target = content && ReaderCore.cleanPath(ncxPath,content.getAttribute('src') || '');
        if (target && label && !tocTitles.has(target)) tocTitles.set(target,label);
      }
    } catch {}
    // in the manifest, non-linear and unreadable ones included).
    const chapters = []; let spine = 0, skipped = 0;
    for (const n of packageDoc.getElementsByTagName('*')) if (n.localName === 'itemref') {
      const item = manifest.get(n.getAttribute('idref')); if (!item) continue; spine++; if (n.getAttribute('linear') === 'no') continue;
      const path = ReaderCore.cleanPath(opfPath,item.getAttribute('href') || ''); if (!path || !files[path]) continue;
      const source=decode(path);if(ReaderCore.unsafeXml(source)){skipped++;continue;}let html=parser.parseFromString(source,'application/xhtml+xml');
      const bodyOf=doc=>[...doc.getElementsByTagName('*')].find(node=>node.localName.toLowerCase()==='body');
      if(html.getElementsByTagName('parsererror').length||!bodyOf(html))html=parser.parseFromString(source.replace(/<title(\s[^>]*)?\s*\/>/gi,'<title$1></title>'),'text/html');
      const body=bodyOf(html);if(!body)continue;
      const heading=[...body.getElementsByTagName('*')].find(node=>['h1','h2','h3'].includes(node.localName.toLowerCase()));
      const headTitle=[...html.getElementsByTagName('*')].find(node=>node.localName.toLowerCase()==='title');
      const title=tocTitles.get(path)||heading?.textContent.replace(/\s+/g,' ').trim()||headTitle?.textContent.trim()||`Chapter ${chapters.length+1}`;
      chapters.push({path,title:title.slice(0,160),html,body,fragment:spine});
    }
    if (!chapters.length) throw new Error(skipped ? 'No readable chapters were found: this EPUB uses unsupported XML declarations.' : 'No readable chapters were found. This EPUB may be protected or damaged.');
    return {files,chapters,skipped};
  },
  safeChapter(chapter, files, urls) {
    const host = document.createElement('article'); host.className = 'reading-article';
    const allowed = new Set(['P','DIV','SECTION','ARTICLE','H1','H2','H3','H4','H5','H6','SPAN','EM','STRONG','B','I','U','BR','HR','UL','OL','LI','BLOCKQUOTE','PRE','CODE','TABLE','THEAD','TBODY','TR','TD','TH','SUP','SUB','FIGURE','FIGCAPTION','A']);
    const denied = new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','FORM','INPUT','BUTTON','TEXTAREA','SELECT','LINK','META','SVG','MATH','AUDIO','VIDEO']);
    // Depth/node budget: a chapter nested thousands of elements deep is
    // refused plainly instead of overflowing the stack. Real chapters
    // sit far below both numbers.
    let nodes = 0;
    function copy(node, parent, depth = 0) {
      if (depth > 1000 || ++nodes > 500000) throw new Error('This chapter is nested too deeply or has too many pieces to read safely.');
      if (node.nodeType === Node.TEXT_NODE) { parent.append(document.createTextNode(node.textContent)); return; }
      const tag=(node.localName||node.tagName||'').toUpperCase();
      if (node.nodeType !== Node.ELEMENT_NODE || denied.has(tag)) return;
      if (tag === 'IMG') {
        const path = ReaderCore.cleanPath(chapter.path,node.getAttribute('src') || ''), bytes = path && files[path];
        if (!bytes || bytes.length > 12 * 1024 * 1024) return;
        const ext = path.split('.').pop().toLowerCase(), mime = {png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp'}[ext]; if (!mime) return;
        const image = document.createElement('img'), url = URL.createObjectURL(new Blob([bytes],{type:mime})); urls.push(url); image.decoding = 'async'; image.src = url; image.alt = node.getAttribute('alt') || ''; parent.append(image); return;
      }
      const next = document.createElement(allowed.has(tag) ? tag.toLowerCase() : 'span');
      const id=node.getAttribute('id');if(id)next.id='epub-'+id;
      if (tag === 'A') { const href=node.getAttribute('href')||'';if(href.includes('#')&&!/^(?:[a-z]+:|\/\/)/i.test(href)){next.href=href.startsWith('#')?'#epub-'+href.slice(1):'#';next.onpointerenter=()=>window.ThingsResearch?.peek(href,chapter.path);next.onclick=e=>{e.preventDefault();if(window.ThingsResearch?.peek(href,chapter.path))return;if(href.startsWith('#'))host.querySelector(`[id="${CSS.escape('epub-'+href.slice(1))}"]`)?.scrollIntoView({block:'start'});};} }

      for (const child of node.childNodes) copy(child,next,depth + 1); parent.append(next);
    }
    for (const child of chapter.body.childNodes) copy(child,host);
    return host;
  }
};

const ThingsReader = (() => {
  const personalBridge=()=>window.ThingsBookDesktop||window.ThingsAndroidNeural;
  const q = id => document.getElementById(id);
  let session = null, epoch = 0, voiceOptions = [], voiceLoadEpoch = 0, speechEpoch = 0, utterance, audio, audioUrl, audioBlob, sleepTimer, fadeTimer, sleepDeadline=0, sleepTotal=0, fadeLevel=1;
  let passageAudio=null;
  let playing = false, paused = false, speechController = null, completedSpeechEpoch = -1, selectionNarration = null, preparedNarration = null, preparedQueue=[], preparationEpoch=0;
  // A desktop voice list that never answers must not stall the click (3 s, then read with
  // the voices already known), and a device voice that never starts must say so (5 s).
  const DESKTOP_VOICE_TIMEOUT_MS=3000, DEVICE_VOICE_START_TIMEOUT_MS=5000;
  // The free offline Piper voice (read-aloud rebuild, round 1). Offered whenever the
  // desktop bridge exists; a missing Piper install fails visibly on first use, with
  // install instructions, never silently.
  const PIPER_VOICE_ID='piper:en_US-lessac-medium';
  const PIPER_VOICE={id:PIPER_VOICE_ID,label:'Piper — free offline voice (en_US-lessac-medium)'};
  const withPiperVoice=list=>!window.ThingsBookDesktop||list.some(v=>v.id===PIPER_VOICE_ID)?list:[...list,PIPER_VOICE];
  // The live Piper pipeline for the passage being read: scheduler, cache, engine and
  // position store. Rebuilt when passage, voice or book changes; cancelled by
  // clearSpeech and dropped by stop().
  let piperSession=null;
  // The pronunciation dictionary, loaded once per reader session from the
  // profile and cached: entries are {word, say}, applied whole-word and
  // case-insensitively. Loading never throws — a missing bridge or a bad
  // stored value means no substitutions, not a broken read-aloud. The
  // editor clears the cache when it saves, so an edit takes effect on the
  // next passage.
  let pronunciationEntries=null;
  async function loadPronunciationEntries(){
    if(pronunciationEntries)return pronunciationEntries;
    pronunciationEntries=[];
    try{
      const stored=await window.ThingsPronunciation?.load?.();
      if(stored&&typeof ThingsReadAloudPronunciation!=='undefined')pronunciationEntries=ThingsReadAloudPronunciation.normalizeEntries(stored);
    }catch{}
    return pronunciationEntries;
  }
  async function applyPronunciationTo(text){
    if(typeof ThingsReadAloudPronunciation==='undefined')return {text,map:null};
    const entries=await loadPronunciationEntries();
    if(!entries.length)return {text,map:null};
    const applied=ThingsReadAloudPronunciation.applyPronunciation(text,entries);
    return {text:applied.text,map:applied.map};
  }
  // The offset map of the chunk now being spoken, spoken text back to the
  // displayed text: word-boundary events (system speech and Android) report
  // positions in the spoken text, and the saved place must stay in
  // displayed-text coordinates. Set by speakCurrent, cleared by clearSpeech.
  let spokenBoundaryMap=null;
  // The free voice's pipeline for one passage: clean the text, apply the
  // pronunciation dictionary, split it into sentences and group them into
  // synthesis chunks — one speaker per chunk, so quoted speech is read in
  // its character's voice and narration in the narrator voice (round 4).
  // The same pipeline live narration uses (speakCurrent) and the bookmark
  // jump and the offline download use to translate a reader chunk back into
  // a pipeline chunk, so the three never disagree about where a word is.
  async function piperPipelineFor(passageText){
    if(typeof ThingsReadAloudCleaner==='undefined'||typeof ThingsReadAloudChunker==='undefined'||typeof ThingsReadAloudPronunciation==='undefined')throw new Error('The free offline voice engine did not load. Install the latest AnF Books update.');
    const cleaned=ThingsReadAloudCleaner.cleanText(passageText);
    const pronounced=ThingsReadAloudPronunciation.applyPronunciation(cleaned.text,await loadPronunciationEntries());
    let chunks, speakers=[], assignment=null;
    if(typeof ThingsReadAloudCharacters!=='undefined'){
      // Character voices: detect who speaks each quoted line, cast them to
      // distinct free voices (the book's saved assignments win), and split
      // the sentences into one-speaker chunks. A passage with no dialogue
      // groups exactly as before.
      const cast=ThingsReadAloudCharacters.voiceChunks(pronounced.text,{sentenceSplit:text=>ReaderCore.sentenceSplit(text),groupSentences:items=>ThingsReadAloudChunker.groupSentences(items),offsetsFor:(text,sentences)=>chunkOffsets(text,sentences),saved:characterAssignments(),narratorVoiceId:'piper:'+ThingsReadAloudPiper.DEFAULT_VOICE_ID});
      chunks=cast.chunks;speakers=cast.speakers;assignment=cast.assignment;
      // A character met for the first time keeps the voice they were cast
      // to: save the casting with the book, so chapter 2 does not recast
      // someone chapter 1 already gave a voice. The next save persists it;
      // nothing is written here, so narration never saves mid-passage.
      if(session&&cast.speakers.length){
        const saved=characterAssignments();
        let changed=false;
        for(const speaker of cast.speakers){if(!saved[speaker]){saved[speaker]=cast.assignment.voices[speaker];changed=true;}}
        if(changed)session.progress.characterVoices=saved;
      }
    }else{
      const sentences=ReaderCore.sentenceSplit(pronounced.text);
      const sentenceOffsets=chunkOffsets(pronounced.text,sentences);
      chunks=ThingsReadAloudChunker.groupSentences(sentences.map((sentence,i)=>({text:sentence,offset:sentenceOffsets[i]})));
    }
    return {cleanText:cleaned.text,cleanMap:cleaned.map,pronMap:pronounced.map,spokenText:pronounced.text,chunks,speakers,assignment,stripped:cleaned.stripped};
  }
  // The per-book character→voice assignments, stored with the book in
  // session.progress.characterVoices and cleaned on the way in: a stored
  // voice that is not in the catalogue (or the narrator voice) is dropped,
  // never guessed at.
  function characterAssignments(){
    if(typeof ThingsReadAloudCharacters==='undefined')return {};
    return ThingsReadAloudCharacters.normalizeAssignments(session?.progress?.characterVoices,{narratorVoiceId:'piper:'+ThingsReadAloudPiper.DEFAULT_VOICE_ID});
  }
  // Character voices whose model files are not installed: each line is read
  // with the narrator voice instead (the scheduler falls back and caches
  // under the narrator voice), and the reader says so — once per voice, the
  // first time a line of theirs is read.
  let missingCharacterVoices=new Set(), announcedMissingCharacterVoices=new Set();
  function noteMissingCharacterVoice(voiceId){missingCharacterVoices.add(voiceId);}
  function missingCharacterVoiceNote(){
    const fresh=[...missingCharacterVoices].filter(v=>!announcedMissingCharacterVoices.has(v));
    if(!fresh.length)return '';
    for(const v of fresh)announcedMissingCharacterVoices.add(v);
    const names=fresh.map(v=>v.slice('piper:'.length)).join(', ');
    return ` The character voice${fresh.length===1?'':'s'} ${names} ${fresh.length===1?'is':'are'} not installed — those lines are read with the narrator voice. Download the free Piper voice in the app (Pronunciation & offline narration) to hear them.`;
  }
  function piperReadingMessage(){return 'Reading with the free offline voice.'+missingCharacterVoiceNote();}
  // The per-book character→voice editor: the characters heard in this
  // chapter, each with a voice picker. A change saves with the book, drops
  // the live pipeline so the next play uses the new voice, and never
  // touches the page text. Only the free offline voice has character
  // voices, so the row stays hidden without the desktop bridge.
  function renderCharacterVoices(){
    const host=q('narrator-characters');
    if(!host)return;
    host.replaceChildren();
    q('narrator-characters-status').textContent='';
    if(!session||!window.ThingsBookDesktop||typeof ThingsReadAloudCharacters==='undefined')return;
    const text=passages().map(p=>p.textContent).join('\n');
    const speakers=ThingsReadAloudCharacters.collectSpeakers(ThingsReadAloudCharacters.detectSegments(text));
    if(!speakers.length){q('narrator-characters-status').textContent='No characters speak in this chapter — narration uses the narrator voice throughout.';return;}
    const saved=characterAssignments();
    const cast=ThingsReadAloudCharacters.assignVoices(speakers,{saved,narratorVoiceId:ThingsReadAloudCharacters.NARRATOR_VOICE_ID});
    const options=[{voiceId:ThingsReadAloudCharacters.NARRATOR_VOICE_ID,label:'Narrator voice (en_US-lessac-medium)'},...ThingsReadAloudCharacters.CHARACTER_VOICES.map(v=>({voiceId:ThingsReadAloudCharacters.voiceIdForModel(v.model),label:`${v.name} (${v.model})`}))];
    for(const speaker of speakers){
      const row=document.createElement('div');
      const label=document.createElement('label');
      label.textContent=ThingsReadAloudCharacters.displayName(speaker);
      const select=document.createElement('select');
      select.setAttribute('aria-label','Voice for '+ThingsReadAloudCharacters.displayName(speaker));
      for(const option of options){const el=document.createElement('option');el.value=option.voiceId;el.textContent=option.label;select.append(el);}
      // A character met before keeps their saved voice; a new one shows the
      // voice the passage was cast to, so the picker never disagrees with
      // what is heard.
      select.value=saved[speaker]||cast.voices[speaker]||ThingsReadAloudCharacters.NARRATOR_VOICE_ID;
      select.onchange=()=>{if(!session)return;const next=characterAssignments();next[speaker]=select.value;session.progress.characterVoices=next;piperSession=null;q('narrator-characters-status').textContent=`${ThingsReadAloudCharacters.displayName(speaker)} will read with ${select.selectedOptions[0]?.textContent||select.value} from the next passage.`;scheduleSave();};
      row.append(label,' ',select);
      host.append(row);
    }
  }
  // The free voice's engine and disk cache, built once from the desktop
  // bridge. Live narration and the offline download share them, so a
  // download never synthesises what live narration already cached. The
  // cache is keyed by voice + text fingerprint, so it is the same cache
  // whichever book is open. The pair is tied to the bridge object that
  // built it: a new bridge (a reinstall, or a test swapping the bridge)
  // rebuilds the engine, so the voice never keeps calling a bridge that
  // is no longer there.
  let piperEngineCache=null;
  function piperEngineAndCache(){
    if(piperEngineCache&&piperEngineCache.bridge===window.ThingsBookDesktop)return piperEngineCache;
    if(typeof window.ThingsBookDesktop.readaloudCacheGet!=='function'||typeof window.ThingsBookDesktop.readaloudCachePut!=='function'||typeof window.ThingsBookDesktop.readaloudCacheDelete!=='function'||typeof window.ThingsBookDesktop.readaloudCacheKeys!=='function')throw new Error('The free offline voice cache is not available. Install the latest AnF Books update.');
    const fileStore={get:key=>window.ThingsBookDesktop.readaloudCacheGet(key),put:(key,audio)=>window.ThingsBookDesktop.readaloudCachePut(key,audio),delete:key=>window.ThingsBookDesktop.readaloudCacheDelete(key),keys:()=>window.ThingsBookDesktop.readaloudCacheKeys()};
    const cache=ThingsReadAloudCache.createCache(fileStore);
    const engine=ThingsReadAloudPiper.createPiperEngine({bridge:window.ThingsBookDesktop,voiceId:ThingsReadAloudPiper.DEFAULT_VOICE_ID});
    piperEngineCache={bridge:window.ThingsBookDesktop,engine,cache,byVoice:new Map()};
    return piperEngineCache;
  }
  // The engine for one voice id: the narrator engine for the narrator
  // voice, a character engine (which reports a missing model file as a
  // fallback to the narrator voice) for any other Piper voice. One engine
  // per voice, kept with the bridge that built it.
  function piperEngineFor(voiceId){
    const {engine}=piperEngineAndCache();
    if(!voiceId||voiceId===engine.id)return engine;
    const cached=piperEngineCache.byVoice.get(voiceId);
    if(cached)return cached;
    const character=ThingsReadAloudPiper.createCharacterEngine({bridge:window.ThingsBookDesktop,voiceId:voiceId.slice('piper:'.length),fallbackVoiceId:engine.id});
    piperEngineCache.byVoice.set(voiceId,character);
    return character;
  }
  // The offline download running for this book, if any: sequential,
  // cancellable, never on screen. Starting narration or stopping cancels
  // it; closing the book cancels it too.
  let narrationDownload=null;
  // The last bookmark jumped to, when it carries a narration chunk: the next
  // play resumes there instead of at whatever chunk happens to be on screen.
  // Consumed by playPause; a jump to a highlight or an old bookmark (no chunk
  // recorded) sets nothing, so those keep the usual rule.
  let bookmarkJump=null;
  function piperActive(){return spokenVoice().startsWith('piper:')&&!!piperSession&&piperSession.session===session&&piperSession.location===session.location&&piperSession.paragraph===session.paragraph;}
  let voiceStartWatchdog=null,pendingVoiceChoice=null;
  // An optional action (for example "Recognize this page") is offered right beside the message.
  const say = (text, action) => { const host=q('reader-message');host.textContent = text; if(action&&typeof document.createElement==='function'&&host.append)for(const item of [].concat(action)){const button=document.createElement('button');button.type='button';button.className='text-button reader-message-action';button.textContent=item.label;button.onclick=()=>item.run();host.append(' ',button);} };
  function sayVoiceNotice(text,migration=false){
    const host=q('reader-message');
    if(migration&&host.querySelector('.reader-voice-migration')&&host.textContent===text)return;
    const notice=document.createElement('span');notice.className='reader-voice-notice'+(migration?' reader-voice-migration':'');notice.textContent=text;host.replaceChildren(notice);
  }
  const spokenText = text => window.ThingsSpeechText?.spoken(text) ?? text;
  const listeningLevel=()=>window.ListeningCore?.level(q('narrator-volume')?.value,1)??1;
  // Short personal phrases start sooner; saved text offsets are remapped on resume.
  function speechLimit(text,location=session?.location,paragraph=session?.paragraph){if(q('narrator-voice').value.startsWith('custom:'))return 100;const saved=session?.progress.listening;if(saved&&saved.location===location&&saved.paragraph===paragraph&&saved.fingerprint===window.ListeningCore?.fingerprint(text))return [100,220].includes(saved.chunkLimit)?saved.chunkLimit:600;return 600;}
  const narrationChunks=(text,location,paragraph)=>ReaderCore.speechChunks(text,speechLimit(text,location,paragraph));
  // WebView owns media audio focus. A second native focus request competes with
  // Chromium and makes Android send our own player a pause at startup.
  // Native system TTS acquires its focus separately in MainActivity.speak().
  async function playAudio(){await audio.play();}
  function releaseAudioUrl(url){if(!url)return;if(url.startsWith('thingsbook:')||url.startsWith('/personal-audio?'))personalBridge()?.releaseCustomStream?.(url);else URL.revokeObjectURL(url);}
  function discardSlot(slot){if(slot){slot.cancelled=true;releaseAudioUrl(slot.url);}}
  function discardPrepared(){preparationEpoch++;for(const slot of preparedQueue)discardSlot(slot);preparedQueue=[];preparedNarration=null;}
  // Moments (9.5 KB) loads on first narration or Moments tap, not every start.
  let momentsPromise;
  function momentsLoad(){if(window.ThingsMoments)return Promise.resolve();if(!momentsPromise)momentsPromise=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='vendor/listening-moments.js';s.onload=()=>resolve();s.onerror=()=>{momentsPromise=null;s.remove();reject(new Error('Moments did not load.'));};document.head.append(s);});return momentsPromise;}
  function momentsNote(){if(window.ThingsMoments)window.ThingsMoments.note();else momentsLoad().then(()=>window.ThingsMoments?.note?.()).catch(()=>{});}
  let momentsOpening=false;
  if(typeof document!=='undefined')document.querySelector?.('#narrator-moments')?.addEventListener('click',()=>{if(window.ThingsMoments||momentsOpening)return;momentsOpening=true;momentsLoad().then(()=>document.querySelector('#narrator-moments')?.click()).catch(()=>{}).finally(()=>{momentsOpening=false;});});
  function captureListening(){if(!session||selectionNarration||!playing)return;momentsNote();if(piperActive()){piperSession.positionStore.save({location:session.location,paragraph:session.paragraph,chunk:piperSession.index,character:0},piperSession.cleanText);return;}const text=passages()[session.paragraph]?.textContent||'';const saved=window.ListeningCore?.checkpoint({location:session.location,paragraph:session.paragraph,chunk:session.narrationChunk||0,character:session.narrationChar||0},text);if(saved){saved.chunkLimit=speechLimit(text);if(audio&&Number.isFinite(audio.currentTime))saved.audioSeconds=Math.max(0,audio.currentTime);session.progress.listening=saved;}}
  function resumeListening(){if(!session)return {chunk:0,character:0};const text=passages()[session.paragraph]?.textContent||'',at={location:session.location,paragraph:session.paragraph};let saved=session.progress.listening;const chunks=narrationChunks(text);if(q('narrator-voice').value.startsWith('custom:')&&saved&&saved.chunkLimit!==100&&window.ListeningCore?.rechunk){const oldChunks=ReaderCore.speechChunks(text,saved.chunkLimit===220?220:600);const mapped=window.ListeningCore.rechunk(saved,at,text,oldChunks,chunks);if(mapped!==saved){saved={...mapped,chunkLimit:100};session.progress.listening=saved;}}const position=window.ListeningCore?.resume(saved,at,text,chunks)||{chunk:0,character:0};return {...position,checkpoint:!!saved&&saved.location===session.location&&saved.paragraph===session.paragraph,audioSeconds:position.valid&&position.chunk===saved?.chunk&&saved?.location===session.location&&saved?.paragraph===session.paragraph&&Number.isFinite(saved?.audioSeconds)?Math.max(0,saved.audioSeconds):0};}
  function volumeChanged(){if(audio)audio.volume=listeningLevel()*fadeLevel;if(utterance)utterance.volume=listeningLevel()*fadeLevel;if(window.ThingsBookAndroid?.setSpeechVolume)window.ThingsBookAndroid.setSpeechVolume(listeningLevel()*fadeLevel);scheduleSave();}
  function observeAudio(expected,resumeSeconds=0,node,text){const player=audio;const active=()=>player===audio&&expected===speechEpoch&&playing&&!paused;player.onwaiting=player.onstalled=()=>{if(active()){window.ThingsSanctuary?.narrationStopped();say('Preparing the next words in your voice… Reading continues automatically.');q('reader-dialog').dataset.narration='buffering';}};player.onplaying=()=>{if(active()){window.ThingsSanctuary?.narrating(node,text);say(readingMessage()||(q('narrator-voice').value.startsWith('piper:')?piperReadingMessage():'Reading with your offline Windows voice.'));q('reader-dialog').dataset.narration='playing';}};player.volume=listeningLevel()*fadeLevel;player.onloadedmetadata=()=>{if(player!==audio||expected!==speechEpoch)return;if(resumeSeconds&&Number.isFinite(player.duration))player.currentTime=Math.min(resumeSeconds,Math.max(0,player.duration-.05));window.ThingsListening?.stateChanged();};player.ondurationchange=()=>{if(player===audio&&expected===speechEpoch)window.ThingsListening?.stateChanged();};player.ontimeupdate=()=>{if(player===audio&&expected===speechEpoch){captureListening();const sec=Math.floor(player.currentTime);if(player._waveSec!==sec){player._waveSec=sec;window.ThingsListening?.stateChanged();}}};window.ThingsListening?.stateChanged();}
  function seekSeconds(seconds){if(!audio||!Number.isFinite(audio.duration)){say('Time seeking is available while generated audio is playing. Use passage controls with device voices.');return false;}audio.currentTime=Math.max(0,Math.min(audio.duration-.05,audio.currentTime+seconds));captureListening();scheduleSave();return true;}
  async function restartListening(){captureListening();const next=resumeListening();await speakCurrent(next.chunk,next.character,next.audioSeconds);}
  function progress() {
    if (!session) return;
    captureListening();
    const scrollHost=session.pdf&&q('reader-layout').value==='concurrent'?(session.pdfTranscript?.parentElement||q('reader-content')):q('reader-content');const count = session.count; let fraction = Math.max(0,Math.min(1,scrollHost[isPaged()?'scrollLeft':'scrollTop'] / Math.max(1,isPaged()?scrollHost.scrollWidth-scrollHost.clientWidth:scrollHost.scrollHeight-scrollHost.clientHeight)));
    const scrolled=fraction;if(playing)fraction=(session.paragraph/Math.max(1,passages().length));
    const percent = session.completed ? 100 : Math.min(100,Math.round(100 * (session.location + fraction) / count));
    session.progress = {...session.progress,passageScheme:2,location:session.location,paragraph:session.paragraph,scroll:scrolled,percent,theme:q('reader-theme').value,fontSize:Number(q('reader-size').value),voice:(pendingVoiceChoice?.owner===session?pendingVoiceChoice.voice:q('narrator-voice').value),voiceChosen:session.progress.voiceChosen===true,speed:Number(q('narrator-speed').value),layout:q('reader-layout').value,typeface:q('reader-typeface').value,lineHeight:Number(q('reader-spacing').value),follow:q('narrator-follow').checked,scope:q('narrator-scope').value,ocr:q('narrator-ocr').checked,sleep:/^chapter[23]?$/.test(q('narrator-sleep').value)?q('narrator-sleep').value:Number(q('narrator-sleep').value),pitch:window.ListeningCore?.pitch(q('narrator-pitch')?.value)||1,chapterQueue:window.ListeningCore?.sanitizeQueue(session.chapterQueue,session.count)||[],tracking:Number(q('reader-tracking').value),measure:Number(q('reader-measure').value),alignment:q('reader-alignment').value,volume:listeningLevel(),sleepFade:q('narrator-fade')?.checked!==false,updated:Date.now()};
    q('reader-progress').textContent = `${session.pdf ? 'Page' : 'Chapter'} ${session.location + 1} of ${count} · ${percent}%`;
  }
  function scheduleSave() { if (!session || session.disposing || session.loading) return; progress(); clearTimeout(session.saveTimer); const current = session; q('reader-save-status').textContent = 'Saving your place…'; current.saveTimer = setTimeout(() => persist(current).catch(() => {}),500); }
  async function persist(current) {
    clearTimeout(current.saveTimer); current.saveTimer = null;
    const snapshot = JSON.parse(JSON.stringify(current.progress));
    current.saveQueue = current.saveQueue.catch(() => {}).then(() => current.save({progress:snapshot,highlights:current.highlights,bookmarks:current.bookmarks,lastRead:Date.now()}));
    try { await current.saveQueue; if (session === current) q('reader-save-status').textContent = 'Your place is saved'; }
    catch { if (session === current) { q('reader-save-status').textContent = 'Could not save your place'; say('Your progress could not be saved. Check storage space before closing.'); } throw new Error('Could not save reader progress'); }
  }
  function applyTheme() { q('reader-dialog').dataset.theme = q('reader-theme').value; q('reader-content').style.setProperty('--reader-font-size',q('reader-size').value + 'px'); if(session&&!session.loading)applyLayout();scheduleSave(); }
  function passages() { return [...q('reader-content').querySelectorAll('.reader-passage')]; }
  function setPassage(index, offset = 0) { if (!session) return; clearHighlightCursor(); const nodes = passages(); session.paragraph = Math.max(0,Math.min(index,nodes.length-1)); nodes.forEach((n,i) => n.classList.toggle('speaking',playing && i === session.paragraph)); if (playing && q('narrator-follow').checked && q('reader-layout').value!=='fitpage') followText(nodes[session.paragraph],offset); updateScreen(); scheduleSave(); }
  function textRect(node, offset = 0) {
    if (!node || typeof document.createTreeWalker !== 'function' || !node.getClientRects) return null; const walker = document.createTreeWalker(node,4); let seen = 0;
    for (let t = walker.nextNode(); t; t = walker.nextNode()) { if (seen + t.data.length > offset) { const range = document.createRange(), at = Math.max(0,offset - seen); range.setStart(t,at); range.setEnd(t,Math.min(t.data.length,at + 1)); const rect = [...range.getClientRects()].find(r => r.width || r.height); if (rect) return rect; } seen += t.data.length; }
    const rect = node.getClientRects()[0]; return rect && (rect.width || rect.height) ? rect : null;
  }
  function viewRect() { return (session?.pdf && q('reader-layout').value === 'concurrent' && session.pdfTranscript ? session.pdfTranscript.parentElement : q('reader-content')).getBoundingClientRect(); }
  const onScreen = (rect, view = viewRect()) => !!rect && rect.bottom > view.top + 8 && rect.top < view.bottom - 8 && rect.right > view.left + 8 && rect.left < view.right - 8;
  // Character offset where each narration chunk starts inside its passage text.
  function chunkOffsets(text, chunks) { const offsets = []; let from = 0; for (const chunk of chunks) { const at = text.indexOf(chunk.slice(0,40), from); offsets.push(at >= 0 ? at : from); from = (at >= 0 ? at : from) + Math.max(1,chunk.length - 2); } return offsets; }
  // them, so the view never jumps back to the start of a long paragraph while it is read.
  function followText(node, offset = 0) {
    if (!node) return; const rect = textRect(node,offset); if (!rect) { revealPassage(node,true); return; }
    const view = viewRect(); if (rect.top >= view.top + 8 && rect.bottom <= view.bottom - Math.min(90,view.height * .12) && rect.left >= view.left && rect.right <= view.right) return;
    if (isPaged()) { const content = q('reader-content'), origin = content.getBoundingClientRect().left + parseFloat(getComputedStyle(content).paddingLeft) + content.clientLeft, span = pageSpan(); content.scrollTo({left:Math.max(0,Math.floor((rect.left - origin + content.scrollLeft + 2) / span) * span),behavior:'smooth'}); return; }
    const host = session.pdf && q('reader-layout').value === 'concurrent' && session.pdfTranscript ? session.pdfTranscript.parentElement : q('reader-content');
    host.scrollTo({top:Math.max(0,host.scrollTop + rect.top - view.top - view.height * .25),behavior:'smooth'});
  }
  // Word highlighting for the free voice: a translucent box over the word
  // being spoken. Piper gives no word timestamps, so the word is estimated
  // from playback time (vendor/readaloud-highlight.js); the box never
  // touches the passage text — it floats above it and ignores pointer
  // events, so saved highlights and text selection are never disturbed.
  // It is positioned from the word's on-screen rect and re-positioned on
  // every audio time update, on scroll and on resize; it hides when
  // narration stops. The box is fixed to the viewport and appended to the
  // reader dialog, so it never mutates the passage's positioning context
  // and stays visible in full screen.
  function wordHighlightBox(){let box=q('reader-word-highlight');if(!box){box=document.createElement('div');box.id='reader-word-highlight';box.setAttribute('aria-hidden','true');}const host=q('reader-dialog');if(box.parentElement!==host)host.append(box);return box;}
  function hideWordHighlight(){const box=q('reader-word-highlight');if(box)box.style.display='none';}
  // The on-screen rect of one word, from its start offset and length in the
  // passage's text. The word may run across text nodes (italics split it),
  // so the range is walked across them; a wrapped word gets the bounding box
  // of its lines.
  function wordRect(node,start,length){if(!node||length<=0||typeof document.createRange!=='function')return null;const walker=document.createTreeWalker(node,4);let seen=0,range=null;for(let t=walker.nextNode();t;t=walker.nextNode()){const from=Math.max(start,seen),to=Math.min(start+length,seen+t.data.length);if(to>from){if(!range){range=document.createRange();range.setStart(t,from-seen);}range.setEnd(t,to-seen);}seen+=t.data.length;if(seen>=start+length)break;}if(!range)return null;const rect=range.getBoundingClientRect();return rect&&(rect.width||rect.height)?rect:null;}
  function updatePiperWordHighlight(){
    if(!piperActive()||!audio||!Number.isFinite(audio.duration)||!audio.duration||!piperSession.highlight)return hideWordHighlight();
    const words=piperSession.highlight.words;
    const at=ThingsReadAloudHighlight.wordAtTime(words,audio.duration*1000,audio.currentTime*1000);
    if(at<0)return hideWordHighlight();
    const node=piperSession.highlight.node,offset=words[at].displayOffset;
    const rect=wordRect(node,offset,words[at].length);
    if(!rect)return hideWordHighlight();
    const box=wordHighlightBox();
    box.style.display='block';
    box.style.left=Math.max(0,rect.left)+'px';
    box.style.top=Math.max(0,rect.top)+'px';
    box.style.width=Math.max(2,rect.width)+'px';
    box.style.height=Math.max(2,rect.height)+'px';
    if(q('narrator-follow').checked&&!onScreen(rect))followText(node,offset);
  }
  // that does. Read aloud and page turns during narration start here.
  function visibleStart() {
    const nodes = passages(), view = viewRect(); if (!nodes.length || !view.height) return null;
    for (let i = 0; i < nodes.length; i++) {
      const box = nodes[i].getBoundingClientRect(); if (box.bottom < view.top || box.top > view.bottom || box.right < view.left || box.left > view.right) { if (box.top > view.bottom && !isPaged()) break; continue; }
      const text = selectionNarration || nodes[i].textContent, chunks = narrationChunks(text,session.location,i), offsets = chunkOffsets(text,chunks);
      for (let c = 0; c < chunks.length; c++) if (onScreen(textRect(nodes[i],offsets[c]),view)) return {paragraph:i,chunk:c};
    }
    return null;
  }
  // Whether the words narration would resume from (passage and chunk) are on screen.
  function startVisible(chunk = 0) { const node = passages()[session.paragraph]; if (!node) return true; const text = node.textContent, offsets = chunkOffsets(text,narrationChunks(text)), rect = textRect(node,offsets[Math.min(chunk,offsets.length-1)] || 0); return !rect || onScreen(rect); }
  function paragraphize(host) {
    let candidates = [...host.querySelectorAll('p,h1,h2,h3,h4,li,blockquote,pre')].filter(n => n.textContent.trim() && !n.querySelector('p,li,blockquote,pre'));
    if (!candidates.length && host.textContent.trim()) { const text = host.textContent; host.replaceChildren(); for (const p of ReaderCore.paragraphs(text)) { const node = document.createElement('p'); node.textContent = p; host.append(node); } candidates = [...host.children]; }
    candidates = candidates.flatMap(n => { if (n.textContent.length <= 20000) return [n]; const nodes = ReaderCore.paragraphs(n.textContent).map(text => { const p=document.createElement('p');p.textContent=text;return p; });n.replaceWith(...nodes);return nodes; });
    candidates.forEach((n,i) => { n.classList.add('reader-passage'); n.dataset.passage = i; n.onclick=()=>{if(!playing){setPassage(i);candidates.forEach((p,j)=>p.classList.toggle('selected-passage',i===j));}}; });
    return candidates;
  }
  async function showLocation(location, restore = false) {
    const current = session; if (!current || current.disposing) return; clearHighlightCursor();
    q('reader-recall')?.replaceChildren();q('reader-intent')?.replaceChildren();
    q('reader-reentry')?.remove();
    window.ThingsOCR?.cancel();current.pdfCanvas=null;current.pdfTranscript=null;q('ocr-language-controls').hidden=!current.pdf;q('reader-ocr').hidden=!current.pdf;q('narrator-ocr-label').hidden=!current.pdf;q('reader-ocr').disabled=true;q('reader-ocr-cancel').hidden=true;
    const requestEpoch = ++epoch; current.loading=true;current.completed=restore && current.progress.percent===100;current.location = Math.max(0,Math.min(location,current.count-1));
    let savedParagraph = restore ? current.progress.paragraph || 0 : 0;const savedScroll = restore ? current.progress.scroll || 0 : 0;
    current.paragraph = savedParagraph; q('reader-location').value = current.location;
    q('reader-previous').disabled = current.location === 0; q('reader-next').disabled = current.location === current.count-1;
    const staging=document.createElement('div'),previousUrls=current.urls.slice();let needsRecognition=false;q('reader-content').setAttribute('aria-busy','true');say('Opening your chapter…');
    if (current.renderTask) { current.renderTask.cancel(); try { await current.renderTask.promise; } catch {} current.renderTask = null; }
    if (current.pdf) {
      const page = await current.pdf.getPage(current.location+1); if (session !== current || requestEpoch !== epoch) return;
      const base = page.getViewport({scale:1}); const scale = Math.min(2,1300/base.width,Math.sqrt(4500000/(base.width*base.height)));
      const viewport = page.getViewport({scale}), canvas = document.createElement('canvas'); canvas.className='pdf-canvas';canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);canvas.setAttribute('aria-label',`Page ${current.location+1}`);staging.append(canvas);
      // New pages cancel prior renders. Hidden pages use print intent, without animation frames,
      // so narration continues even if the screen turns off mid-render.
      for (;;) {
        const print = !!document.hidden, task = page.render({canvasContext:canvas.getContext('2d'),viewport,...(print?{intent:'print'}:{})});current.renderTask = task;
        const hidden = () => { if (document.hidden && !print) { task.redraw = true; task.cancel(); } };document.addEventListener('visibilitychange',hidden);
        try { await task.promise; break; } catch (error) { if (task.redraw && session === current && requestEpoch === epoch) continue; if (error?.name === 'RenderingCancelledException' || session !== current || requestEpoch !== epoch) return; throw error; } finally { document.removeEventListener('visibilitychange',hidden); }
      }
      current.renderTask = null;
      const content = await page.getTextContent();page.cleanup?.(); if (session !== current || requestEpoch !== epoch) return;
      let text=ReaderCore.pdfText(content.items);current.blankPage=!text.trim()&&blankCanvas(canvas);
      const transcript=document.createElement('article');transcript.className='reading-article';const label=document.createElement('p');label.className='pdf-transcript-label';label.textContent='PAGE TEXT · SELECT, HIGHLIGHT OR LISTEN';const split=document.createElement('div'),visual=document.createElement('section'),textPane=document.createElement('section');split.className='reader-split-view';visual.className='reader-pane-visual';textPane.className='reader-pane-text';visual.setAttribute('aria-label','PDF page image');textPane.setAttribute('aria-label','Readable PDF text');visual.tabIndex=textPane.tabIndex=0;visual.append(canvas);textPane.append(label,transcript);split.append(visual,textPane);staging.replaceChildren(split);textPane.addEventListener('scroll',()=>{if(q('reader-layout').value==='concurrent'){scheduleSave();rememberVisiblePassage();}},{passive:true});
      current.pdfCanvas=canvas;current.pdfTranscript=transcript;current.pdfTextLabel=label;
      // Text recognized earlier is kept with the book; use it when this page was recognized before.
      if(!current.ocrPages?.has(current.location)&&typeof loadRecognizedPage==='function'){const saved=await loadRecognizedPage(current.id,current.location).catch(()=>null);if(session!==current||requestEpoch!==epoch)return;if(saved){current.ocrPages ||= new Map();current.ocrPages.set(current.location,saved);}}
      const cached=current.ocrPages?.get(current.location);if(cached){text=cached.text;label.textContent='RECOGNIZED PAGE TEXT · CHECK FOR RECOGNITION ERRORS';}
      for (const p of ReaderCore.paragraphs(text)) { const node=document.createElement('p');node.textContent=p;transcript.append(node); } paragraphize(transcript);
      if(text.trim())say(q('reader-layout').value==='fitpage'?'PDF page ready. Read aloud reads the text of this page.':'PDF page ready. Narration uses the page text shown below.');
      else if(current.blankPage)say('This page appears to be blank.');
      else say('This page is a scanned image. Read aloud will recognize it first, then read it.',[{label:'Recognize this page now',run:()=>{stop();recognizePage().catch(()=>{});}}]);
      needsRecognition=!text.trim()&&!current.blankPage&&q('narrator-ocr').checked&&!playing; // while narrating, speakCurrent recognizes once
    } else {
      let host;
      if (current.epub) host=ReaderCore.safeChapter(current.epub.chapters[current.location],current.epub.files,current.urls);
      else { host=document.createElement('article');host.className='reading-article';for (const text of current.textChapters[current.location]) { const p=document.createElement('p');p.textContent=text;host.append(p); } }
      const whole=paragraphize(host);if(restore&&current.epub&&current.progress.passageScheme!==2)savedParagraph=legacyPassage(whole,savedParagraph);staging.append(host);say('Your place is saved automatically. Tap a passage or select text to highlight it. Search finds text in this chapter or PDF page.');
    }
    if (session !== current || requestEpoch !== epoch) return;
    q('reader-content').replaceChildren(...staging.childNodes);q('reader-content').setAttribute('aria-busy','false');for(const url of previousUrls)URL.revokeObjectURL(url);current.urls=current.urls.filter(url=>!previousUrls.includes(url));if(!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)q('reader-content').animate?.([{opacity:.82},{opacity:1}],{duration:140,easing:'ease-out'});
    if(current.epub&&window.ThingsRadar?.aiControls(localStorage).recall!==false)import('./vendor/reader-recall.mjs').then(m=>{if(session===current&&epoch===requestEpoch)m.mount(q('reader-recall'),q('reader-content'));}).catch(()=>{});
    if(needsRecognition)await recognizePage(true);if(session!==current||requestEpoch!==epoch)return;
    const nodes=passages();current.paragraph=Math.max(0,Math.min(savedParagraph,nodes.length-1));window.CompetitorWatch?.readerRendered(current,nodes,scheduleSave);
    for (const mark of current.highlights) if (mark.location===current.location) markPassage(locateMark(nodes,mark),mark);renderPassageNoteControls(nodes);
    q('reader-content').scrollTo({top:savedScroll*Math.max(0,q('reader-content').scrollHeight-q('reader-content').clientHeight),behavior:restore?'instant':'auto'});current.loading=false;q('reader-ocr').disabled=!current.pdf;applyLayout(false);if(q('reader-layout').value==='concurrent'&&current.pdfTranscript)current.pdfTranscript.parentElement.scrollTop=savedScroll*Math.max(0,current.pdfTranscript.parentElement.scrollHeight-current.pdfTranscript.parentElement.clientHeight);const content=q('reader-content'),paged=isPaged(),offset=savedScroll*Math.max(0,paged?content.scrollWidth-content.clientWidth:content.scrollHeight-content.clientHeight),target=paged?Math.round(offset/pageSpan())*pageSpan():offset;content.scrollTo({[paged?'left':'top']:target,behavior:restore?'instant':'auto'});progress();renderNotes();if(q('reader-narration-details').open)renderCharacterVoices();updateScreen();scheduleSave();window.ThingsSanctuary?.locationChanged(current);
  }
  // A page with no text layer whose image is (almost) all one light colour is blank, not a scan.
  function blankCanvas(canvas){try{const w=64,h=Math.max(1,Math.round(64*canvas.height/Math.max(1,canvas.width))),small=document.createElement('canvas');small.width=w;small.height=h;const ctx=small.getContext('2d',{willReadFrequently:true});ctx.drawImage(canvas,0,0,w,h);const data=ctx.getImageData(0,0,w,h).data;let ink=0;for(let i=0;i<data.length;i+=4){if(data[i+3]>16&&(data[i]+data[i+1]+data[i+2])/3<225)ink++;}return ink/(w*h)<.003;}catch{return false;}}
  // count passages. Map an old passage number to the whole paragraph that now holds it.
  function legacyPassage(nodes,index){let old=0;for(let i=0;i<nodes.length;i++){const text=nodes[i].textContent;let count=1;if(text.length>650){count=0;for(const part of text.replace(/\r\n?/g,'\n').split(/\n\s*\n/).map(t=>t.trim()).filter(Boolean)){let rest=part;count++;while(rest.length>650){let stop=rest.lastIndexOf(' ',650);if(stop<200)stop=650;rest=rest.slice(stop).trim();if(rest)count++;}}count=Math.max(1,count);}if(index<old+count)return i;old+=count;}return Math.max(0,nodes.length-1);}
  function isPaged(){return !!session&&!session.pdf&&['paged','spread'].includes(q('reader-layout').value);}
  async function recognizePage(automatic=false) {
    const current=session,location=current?.location,requestEpoch=epoch;
    if(!current?.pdf||!current.pdfCanvas||current.disposing||(!automatic&&current.loading))return false;
    current.ocrError=null;if(!window.ThingsOCR){current.ocrError={location,message:'The offline text recognition engine is missing. Install the latest update.'};say(current.ocrError.message);return false;}
    const fresh=()=>session===current&&!current.disposing&&current.location===location&&epoch===requestEpoch;
    q('reader-ocr').disabled=true;q('reader-ocr-cancel').hidden=false;
    try {
      const result=await window.ThingsOCR.recognize(current.pdfCanvas,message=>{if(fresh())say(message);});
      if(!fresh())return false;
      if(!result.text){say('No '+result.languageName+' text was recognized on this page. The scan may be unclear or contain only an illustration.');return false;}
      if(result.text.length>40000){throw new Error('This page contains too much recognized text. Use a smaller page scan.');}const text=result.text;current.ocrPages ||= new Map();current.ocrPages.delete(location);current.ocrPages.set(location,{text,confidence:result.confidence});if(typeof saveRecognizedPage==='function')saveRecognizedPage(current.id,location,{text,confidence:result.confidence}).catch(()=>{});
      while(current.ocrPages.size>64)current.ocrPages.delete(current.ocrPages.keys().next().value);
      current.pdfTranscript.replaceChildren();for(const value of ReaderCore.paragraphs(text)){const p=document.createElement('p');p.textContent=value;current.pdfTranscript.append(p);}paragraphize(current.pdfTranscript);
      current.pdfTextLabel.textContent='RECOGNIZED PAGE TEXT · CHECK FOR RECOGNITION ERRORS';current.paragraph=0;
      window.CompetitorWatch?.readerRendered(current,passages(),scheduleSave);for(const mark of current.highlights)if(mark.location===location)markPassage(locateMark(passages(),mark),mark);
      applyLayout(false);scheduleSave();say(result.languageName+' text recognized privately. You can now search, highlight or read aloud. Recognition can make mistakes; check the transcript.');return true;
    } catch(error) {if(fresh()){const message=error.message||'Text recognition could not finish. Try again on a clearer page.';if(!message.includes('cancelled'))current.ocrError={location,message};say(message);}return false;}
    finally {if(fresh()){q('reader-ocr').disabled=false;q('reader-ocr-cancel').hidden=true;}}
  }
  function rememberVisiblePassage(){
    if(!session||session.loading||session.reentry||q('reader-reentry')?.open||playing||q('reader-layout').value==='fitpage')return;
    const rect=(session.pdf&&q('reader-layout').value==='concurrent'?session.pdfTranscript.parentElement:q('reader-content')).getBoundingClientRect(),nodes=passages();
    const visible=node=>{const box=node.getBoundingClientRect();return box.bottom>rect.top+22&&box.top<rect.bottom-22&&box.right>rect.left+22&&box.left<rect.right-22;};
    const index=nodes.findIndex(visible);
    // A paged screen holds several passages, so the first visible one is not
    // always the current one: the scroll from revealing a jumped-to,
    // bookmarked or checkpoint passage must not move the place back to an
    // earlier passage sharing the page. Only move back once the current
    // passage leaves the page. Scroll layout keeps first-visible tracking.
    if(index>=0&&!(isPaged()&&index<session.paragraph&&nodes[session.paragraph]&&visible(nodes[session.paragraph])))session.paragraph=index;
  }
  function pageSpan(){const content=q('reader-content'),style=getComputedStyle(content);return Math.max(1,content.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)+40);}
  function revealPassage(node,smooth=false){
    if(!node)return;
    if(!isPaged()){node.scrollIntoView({block:'center',behavior:smooth?'smooth':'auto'});return;}
    const content=q('reader-content'),rect=node.getClientRects()[0];if(!rect)return;
    const origin=content.getBoundingClientRect().left+parseFloat(getComputedStyle(content).paddingLeft)+content.clientLeft;
    const span=pageSpan(),left=Math.max(0,Math.floor((rect.left-origin+content.scrollLeft+2)/span)*span);
    content.scrollTo({left,behavior:smooth?'smooth':'auto'});
  }
  // updateScreen runs on every scroll event; counting words by splitting the
  // whole remaining chapter each time is the one expensive part (measured
  // 2.5 ms of a 12,000-word chapter on a fast VM, several times that on a
  // cheap phone, 60 times a second). A passage's text never changes while
  // its node lives -- highlights only wrap it -- so count each node once.
  const wordCounts=new WeakMap();
  function passageWords(node){let count=wordCounts.get(node);if(count===undefined){count=node.textContent.trim().split(/\s+/).length;wordCounts.set(node,count);}return count;}
  function updateScreen(){
    if(!session)return;const content=q('reader-content'),paged=isPaged(),size=paged?pageSpan():Math.max(1,content.clientHeight-32);
    const offset=paged?content.scrollLeft:content.scrollTop,total=paged?content.scrollWidth:content.scrollHeight;
    const screens=paged?Math.ceil(Math.max(0,total-content.clientWidth)/size)+1:Math.max(1,Math.ceil((total-32)/size)),screen=Math.min(screens,Math.floor((offset+2)/size)+1);
    q('reader-screen-status').textContent=session.pdf?'PDF page '+(session.location+1)+' of '+session.count:'Screen '+screen+' of '+screens;
    q('reader-screen-previous').disabled=offset<2&&session.location===0;
    q('reader-screen-next').disabled=offset+size>=total-2&&session.location===session.count-1;
    const remaining=passages().slice(session.paragraph).reduce((n,p)=>n+passageWords(p),0);
    q('reader-time').textContent=remaining?Math.max(1,Math.ceil(remaining/(180*Number(q('narrator-speed').value))))+' min left in '+(session.pdf?'page':'chapter'):'';
  }
  function applyLayout(preserve=true){
    if(!session)return;const dialog=q('reader-dialog'),content=q('reader-content');
    // Typeface and spacing only change text; a PDF shows its text only in page + text layout.
    for(const id of ['reader-typeface','reader-spacing','reader-tracking','reader-measure','reader-alignment']){const label=q(id)?.closest('label');if(label)label.hidden=!!session.pdf&&q('reader-layout').value!=='concurrent';}dialog.dataset.layout=q('reader-layout').value;dialog.dataset.typeface=q('reader-typeface').value;content.style.scrollBehavior=isPaged()?'auto':'';
    content.style.setProperty('--reader-leading',q('reader-spacing').value);content.style.setProperty('--reader-tracking',q('reader-tracking').value+'em');content.style.setProperty('--reader-measure',q('reader-measure').value+'ch');content.style.setProperty('--reader-alignment',q('reader-alignment').value);
    const padding= parseFloat(getComputedStyle(content).paddingLeft)+parseFloat(getComputedStyle(content).paddingRight);
    const height=content.clientHeight-parseFloat(getComputedStyle(content).paddingTop)-parseFloat(getComputedStyle(content).paddingBottom);
    const columns=q('reader-layout').value==='spread'&&content.clientWidth>=720?2:1;
    content.style.setProperty('--page-height',Math.max(80,height)+'px');content.style.setProperty('--column-width',Math.max(100,(content.clientWidth-padding-40*(columns-1))/columns)+'px');
    content.style.setProperty('--pdf-height',Math.max(80,height)+'px');
    if(preserve)revealPassage(passages()[session.paragraph]);else if(isPaged()){const span=pageSpan();content.scrollLeft=Math.round(content.scrollLeft/span)*span;}
    updateScreen();scheduleSave();
  }
  // Moving to another screen, page or chapter while reading aloud carries on reading from the first
  // words of the new screen instead of stopping. When paused or stopped it only moves.
  let moveEpoch=0;
  async function moveTo(action){
    if(!session)return;clearHighlightCursor();const resume=playing&&!paused&&!selectionNarration,move=++moveEpoch;
    if(!resume){stop();await action(false);return;}
    clearSpeech();passages().forEach(n=>n.classList.remove('speaking'));q('reader-dialog').dataset.narration='preparing';
    await action(true);if(!session||!playing||paused||move!==moveEpoch)return;
    const start=visibleStart();session.paragraph=start?.paragraph??0;session.progress.listening=null;await speakCurrent(start?.chunk||0);
  }
  function turnScreen(direction){return moveTo(reading=>turnScreenNow(direction,reading));}
  async function turnScreenNow(direction,reading=false){
    if(!session||session.loading)return;const content=q('reader-content'),paged=isPaged(),size=paged?pageSpan():Math.max(1,content.clientHeight-32),offset=paged?content.scrollLeft:content.scrollTop,total=paged?content.scrollWidth:content.scrollHeight;
    if((session.pdf&&q('reader-layout').value==='fitpage')||(direction>0?offset+size>=total-2:offset<2)){
      const next=session.location+direction;if(next<0||next>=session.count)return;await showLocation(next);
      if(direction<0&&!session.pdf)content[paged?'scrollLeft':'scrollTop']=Math.max(0,(paged?content.scrollWidth:content.scrollHeight)-size);
    }else content.scrollTo(paged?{left:Math.max(0,Math.round(offset/size)*size+direction*size),behavior:reading?'auto':'smooth'}:{top:Math.max(0,offset+direction*size),behavior:reading?'auto':'smooth'});
    updateScreen();scheduleSave();
  }
  // Truth gate (user's ears, Dec 23, 2026): a AnF pack voice never narrates
  // live — not through Pocket, not through a pitch/rate device voice under the
  // pack name. Pack entries are sample previews ("Hear this voice" plays the
  // original recording); pack narration is pre-rendered audio with a verified
  // receipt (Narrate with…). Device voices speak only under their own names.
  // A saved custom:pack-<id> from an older version is refused the same way.
  function packRefusal(){const chosen=q('narrator-voice').value;
    if(chosen.startsWith('pack:'))return window.ThingsVoicePack?.narrationRefusal(chosen)||'That pack voice cannot read live on this device.';
    if(chosen.startsWith('custom:pack-'))return 'That saved pack voice cannot read live on this device — no substitute will speak under that name. Choose a device voice under its own name, or queue a chapter with Narrate with… for pre-rendered narration.';
    return null;}
  function spokenVoice(){const chosen=q('narrator-voice').value;return packRefusal()?'unavailable':chosen;}
  function readingMessage(){if(q('narrator-voice').value.startsWith('custom:'))return 'Reading in your personal voice.';return null;}
  let sample=null;
  function updateSample(){const url=window.ThingsVoicePack?.sampleUrl(q('narrator-voice').value);q('narrator-sample').hidden=!url;if(!url&&sample){sample.pause();sample=null;q('narrator-sample').textContent='Hear this voice';}}
  function hearSample(){if(sample){sample.pause();sample=null;q('narrator-sample').textContent='Hear this voice';return;}const url=window.ThingsVoicePack?.sampleUrl(q('narrator-voice').value);if(!url)return;if(playing&&!paused)playPause().catch(()=>{});const player=new Audio(url);sample=player;q('narrator-sample').textContent='■ Stop sample';const done=()=>{if(sample===player){sample=null;q('narrator-sample').textContent='Hear this voice';}};player.onended=done;player.onerror=()=>{done();say('This voice sample could not be played.');};player.play().catch(()=>{done();say('This voice sample could not be played.');});}
  function nativeVoices() { try { return JSON.parse(window.ThingsBookAndroid?.getSpeechVoices() || '[]'); } catch {return [];} }
  function withTimeout(promise,ms,fallback){let timer;const timeout=new Promise(resolve=>{timer=setTimeout(()=>resolve(fallback),ms);});return Promise.race([promise,timeout]).then(value=>{clearTimeout(timer);return value;},()=>{clearTimeout(timer);return fallback;});}
  function withDeadline(promise,ms,label){let timer,ticker;const started=Date.now();const epoch=speechEpoch;ticker=typeof setInterval==='function'?setInterval(()=>{if(epoch===speechEpoch&&playing&&!paused)say(label+' Still preparing… '+Math.round((Date.now()-started)/1000)+'s. First use loads the voice model; later passages start faster.');},10000):null;const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(label+' timed out after '+Math.round(ms/1000)+' seconds. Try again, or choose an offline device voice.')),ms);});return Promise.race([promise,deadline]).finally(()=>{clearTimeout(timer);ticker&&clearInterval(ticker);});}
  function clearVoiceStartWatchdog(){if(voiceStartWatchdog){clearTimeout(voiceStartWatchdog);voiceStartWatchdog=null;}}
  function armVoiceStartWatchdog(expected){clearVoiceStartWatchdog();voiceStartWatchdog=setTimeout(()=>{voiceStartWatchdog=null;if(expected===speechEpoch&&playing&&!paused){stop();say('The device voice did not start. Try another installed voice.');}},DEVICE_VOICE_START_TIMEOUT_MS);}
  // Grouped, ordered voice picker: AnF pack first, personal/offline next,
  // book-language device voices, then the rest — with a search filter so a
  // long system list never means scrolling past dozens of voices. With no
  // saved choice the default is the AnF pack (or a book-language voice),
  // never whatever the system happens to list first.
  function bookLanguage(){const ocr=q('ocr-language')?.value;return ocr==='spa'?'es':ocr==='swa'?'sw':'en';}
  function renderVoiceOptions(choice,owner=session){
    const select=q('narrator-voice');select.replaceChildren();
    const ordered=window.ThingsVoicePack?.order(voiceOptions,bookLanguage())||voiceOptions;
    const pending=pendingVoiceChoice?.owner===owner?pendingVoiceChoice.voice:null;
    // A saved custom:pack-<id> (retired live clone) is migrated, not kept
    // pending forever: clear it, fall back to a speaking voice, say so once.
    const migrated=(pending||choice||'').startsWith('custom:pack-');
    if(migrated){
      pendingVoiceChoice=null;
      choice=window.ThingsVoicePack?.defaultVoice(voiceOptions,bookLanguage())||'unavailable';
      if(!ordered.some(v=>v.id===choice))ordered.push({id:choice,label:'No offline narrator available'});
      if(owner)owner.progress.voice=choice;
    }
    let wanted=pending&&ordered.some(v=>v.id===pending)?pending:choice;
    if(pending&&ordered.some(v=>v.id===pending))pendingVoiceChoice=null;
    else if(!pending&&wanted&&wanted!=='unavailable'&&!ordered.some(v=>v.id===wanted))pendingVoiceChoice={owner,voice:wanted};
    // Legacy books auto-saved the first system voice (e.g. Assamese) as if
    // chosen. Until the reader actually picks a voice (voiceChosen), a saved
    // system voice in another language than the book counts as unchosen.
    const wantedVoice=ordered.find(v=>v.id===wanted);
    if(wantedVoice&&owner&&!owner.progress.voiceChosen&&/^(android|windows|device):/.test(wanted)){
      const lang=window.ThingsVoicePack?.languageOf(wantedVoice)||'';
      if(lang&&!lang.startsWith(bookLanguage()))wanted=window.ThingsVoicePack?.defaultVoice(voiceOptions,bookLanguage())||wanted;
    }
    if(!wanted||!ordered.some(v=>v.id===wanted))wanted=window.ThingsVoicePack?.defaultVoice(voiceOptions,bookLanguage())||ordered[0]?.id||'';
    const query=(q('narrator-voice-search')?.value||'').trim().toLowerCase();
    let groupEl=null,groupName=null;
    for(const voice of ordered){
      if(query&&voice.id!==wanted&&!voice.label.toLowerCase().includes(query))continue;
      if(voice.group&&voice.group!==groupName){groupName=voice.group;groupEl=document.createElement('optgroup');groupEl.label=groupName;select.append(groupEl);}
      const option=document.createElement('option');option.value=voice.id;option.textContent=voice.label;(groupEl||select).append(option);
    }
    if(ordered.some(v=>v.id===wanted))select.value=wanted;
    updateSample();
    if(migrated||q('reader-message').querySelector('.reader-voice-migration')){
      const selected=ordered.find(v=>v.id===select.value&&v.id!=='unavailable'&&!v.id.startsWith('pack:'));
      sayVoiceNotice('That saved pack voice cannot read live on this device. '+(selected
        ? selected.label+' is selected.'
        : 'No offline narrator is available. Install an offline voice to read aloud.')
        +' Use Narrate with… for pre-rendered pack narration.',true);
    }
  }
  async function refreshVoices() {
    let selected=session?.progress.voice || q('narrator-voice').value;if(selected==='unavailable')selected='';
    const request=++voiceLoadEpoch,owner=session;
    const fresh=()=>request===voiceLoadEpoch&&owner===session&&!owner?.disposing;
    const populate=choice=>{if(!fresh())return;renderVoiceOptions(choice,owner);};
    const native=window.ThingsBookAndroid?.getSpeechVoices;
    if(window.ThingsBookDesktop){
      const recorded=await withTimeout(window.ThingsBookDesktop.customVoices(),DESKTOP_VOICE_TIMEOUT_MS,[]);if(!fresh())return;
      if(recorded.length){
        const personal=recorded.map(v=>({id:'custom:'+v.id,label:v.name})),own=personal.filter(v=>!v.id.startsWith('custom:pack-'));
        if(own.length&&owner&&!owner.progress.personalVoiceReady){if(!selected)selected=own.find(v=>v.id==='custom:always-forever')?.id||own[0].id;owner.progress.voice=selected;owner.progress.personalVoiceReady=true;}
        const saved=selected?.startsWith('windows:')?{id:selected,label:'Saved Windows voice'}:null;
        voiceOptions=withPiperVoice(saved?[...personal,saved]:personal);populate(selected);const warm=selected?.startsWith('custom:')&&!selected.startsWith('custom:pack-')?selected.slice(7):null;if(warm)window.ThingsBookDesktop.warmCustom?.(warm).catch(()=>{});
        // System enumeration can stall for 90 seconds. Personal voices are usable
        // immediately; late system results cannot change an active selection.
        window.ThingsBookDesktop.voices().then(voices=>{if(!fresh())return;const chosen=q('narrator-voice').value;const system=voices.map(v=>({id:'windows:'+v.id,label:v.name}));if(saved&&!system.some(v=>v.id===saved.id))system.unshift(saved);voiceOptions=withPiperVoice([...personal,...system]);populate(chosen);}).catch(()=>{});
        return;
      }
      // System enumeration can stall for 90 seconds. When no usable voice is known yet,
      // wait for it briefly, so a fast click does not fail with a false "no voice" error;
      // when voices are already known, let the fresh list arrive behind the click, keeping
      // the voice chosen when the refresh started if the current one is not in it.
      // Piper alone does not count as "known": a saved system voice that has not loaded
      // yet must get its brief wait, or the click would start with Piper and persist
      // the switch away from the saved voice.
      const selectedKnown=!!selected&&selected!=='unavailable'&&voiceOptions.some(v=>v.id===selected);
      const systemKnown=voiceOptions.some(v=>!v.id.startsWith('piper:')&&v.id!=='unavailable');
      if(!selectedKnown&&!systemKnown){
        const voices=await withTimeout(window.ThingsBookDesktop.voices(),DESKTOP_VOICE_TIMEOUT_MS,[]);if(!fresh())return;voiceOptions=withPiperVoice(voices.map(v=>({id:'windows:'+v.id,label:v.name})));
      }else window.ThingsBookDesktop.voices().then(voices=>{if(!fresh())return;const system=voices.map(v=>({id:'windows:'+v.id,label:v.name}));const chosen=q('narrator-voice').value;voiceOptions=withPiperVoice(system);populate(system.some(v=>v.id===chosen)?chosen:(system.some(v=>v.id===selected)?selected:chosen));}).catch(()=>{});
    }else if(window.ThingsAndroidNeural){
      const recorded=await withTimeout(window.ThingsAndroidNeural.customVoices(),DESKTOP_VOICE_TIMEOUT_MS,[]);if(!fresh())return;
      const personal=recorded.map(v=>({id:'custom:'+v.id,label:v.name})),own=personal.filter(v=>!v.id.startsWith('custom:pack-'));
      if(own.length&&owner&&!owner.progress.personalVoiceReady){if(!selected)selected=own.find(v=>v.id==='custom:always-forever')?.id||own[0].id;owner.progress.voice=selected;owner.progress.personalVoiceReady=true;}
      voiceOptions=[...personal,...nativeVoices().map(v=>({id:'android:'+v.id,label:v.name,language:v.language}))];
      populate(selected);
      const warm=selected?.startsWith('custom:')&&!selected.startsWith('custom:pack-')?selected.slice(7):null;if(warm)window.ThingsAndroidNeural.warmCustom(warm).catch(()=>{});
    }else voiceOptions = native ? nativeVoices().map(v=>({id:'android:'+v.id,label:v.name,language:v.language})) : (window.speechSynthesis?.getVoices() || []).filter(v=>v.localService).map(v=>({id:'device:'+v.voiceURI,label:v.name,voice:v}));
    if (!voiceOptions.length) voiceOptions.push({id:'unavailable',label:'No offline device voice installed'});
    if (!window.ThingsBookAndroid&&!window.ThingsBookDesktop) { try { const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),1200);let response;try{response=await fetch('/speech/status',{signal:controller.signal});}finally{clearTimeout(timer);}if(!fresh())return;if(response.ok){const status=await response.json();if(status.ready) for(const v of status.voices)voiceOptions.unshift({id:'custom:'+v.id,label:v.name});}}catch{} }
    populate(selected);
  }
  // Two bounded segments ahead prevent a short paragraph tail from delaying the
  // next page. Read inert text only; do not render or run OCR ahead — unless
  // the caller asks for it (options.recognizeScans), which only the offline
  // narration download does: a scanned page must be recognised before its
  // audio can be cached, and live narration never synthesises past it.
  // The one-line note a download status carries about its scanned pages.
  function downloadScanNote(scans){
    if(!scans||(!scans.recognized&&!scans.skipped))return '';
    return ` ${scans.recognized} scanned page${scans.recognized===1?'':'s'} recognised${scans.skipped?`, ${scans.skipped} could not be read`:''}.`;
  }
  // Offline download only: recognise one scanned PDF page ahead of time, so
  // its audio is cached like any other page. The page is rendered off screen
  // at the same scale the reader uses; a page that is (almost) all one light
  // colour is blank, not a scan, and is left alone. Returns the recognised
  // text, '' for a blank page, or null when the page could not be read — a
  // page the engine cannot read is skipped, never failing the book. The
  // recognised text is saved with the book, exactly as recognising the page
  // on screen does, so the page reads aloud and searches afterwards too.
  async function recognizeScannedPage(owner,location,page,cancelled){
    if(!window.ThingsOCR||cancelled?.())return null;
    try{
      const base=page.getViewport({scale:1}),scale=Math.min(2,1300/base.width,Math.sqrt(4500000/(base.width*base.height))),viewport=page.getViewport({scale}),canvas=document.createElement('canvas');
      canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
      await page.render({canvasContext:canvas.getContext('2d'),viewport,intent:'print'}).promise;
      if(cancelled?.())return null;
      if(blankCanvas(canvas))return '';
      const result=await window.ThingsOCR.recognize(canvas);
      if(cancelled?.())return null;
      if(!result.text||result.text.length>40000)return null;
      owner.ocrPages ||= new Map();
      owner.ocrPages.set(location,{text:result.text,confidence:result.confidence});
      if(typeof saveRecognizedPage==='function')saveRecognizedPage(owner.id,location,{text:result.text,confidence:result.confidence}).catch(()=>{});
      return result.text;
    }catch(error){
      // A page that cannot be rendered or recognised — a timeout, or a
      // Spanish/Kiswahili language chosen with no local .traineddata file —
      // is skipped, never failing the download. Cancellation still stops it.
      if(cancelled?.()||/cancelled/i.test(error?.message||''))throw error;
      return null;
    }
  }
  async function narrationTextAt(owner,location,options){const cw=t=>window.CompetitorWatch?.audioText(t)??t;
    if(location===owner.location)return passages().map(node=>({text:window.CompetitorWatch?.audioSource(null,node)??node.textContent,kind:/^H[1-6]$/.test(node.tagName)?'heading':'prose'}));
    if(owner.textChapters)return (owner.textChapters[location]||[]).map(text=>({text:cw(text),kind:'prose'}));
    if(owner.epub?.chapters){const urls=[];try{return paragraphize(ReaderCore.safeChapter(owner.epub.chapters[location],owner.epub.files,urls)).map(node=>({text:cw(node.textContent),kind:/^H[1-6]$/.test(node.tagName)?'heading':'prose'}));}finally{for(const url of urls)URL.revokeObjectURL(url);}}
    if(owner.pdf?.getPage){let text=owner.ocrPages?.get(location)?.text;if(!text){const page=await owner.pdf.getPage(location+1);try{const content=await page.getTextContent();text=ReaderCore.pdfText(content.items);if(!text.trim()&&options?.recognizeScans){owner.downloadScans ||= {recognized:0,skipped:0};const recognised=await recognizeScannedPage(owner,location,page,options.cancelled);if(recognised){text=recognised;owner.downloadScans.recognized++;}else if(recognised===null)owner.downloadScans.skipped++;}}finally{page.cleanup?.();}}return ReaderCore.paragraphs(text).map(text=>({text:cw(text),kind:'prose'}));}
    return [];
  }
  async function prepareNextNarration(selected){
    if(!personalBridge()||!session||!playing||selectionNarration)return;
    const owner=session,request=++preparationEpoch,expected=speechEpoch,targets=[];let location=owner.location,paragraph=owner.paragraph,chunk=(owner.narrationChunk||0)+1;
    while(targets.length<2){
      const rows=await narrationTextAt(owner,location);if(session!==owner||request!==preparationEpoch||expected!==speechEpoch||!playing)return;
      for(;paragraph<rows.length&&targets.length<2;paragraph++,chunk=0){const row=rows[paragraph],chunks=narrationChunks(row.text,location,paragraph);for(;chunk<chunks.length&&targets.length<2;chunk++)targets.push({owner,location,paragraph,chunk,text:chunks[chunk],kind:row.kind,selected});}
      if(targets.length===2||q('narrator-scope').value!=='book'||location+1>=owner.count)break;
      // An unread scanned page must wait for its own OCR; never synthesize past it.
      if(!rows.length&&location!==owner.location&&owner.pdf)break;
      location++;paragraph=0;chunk=0;
    }
    const previous=preparedQueue;preparedQueue=targets.map(target=>previous.find(slot=>!slot.cancelled&&slot.owner===owner&&slot.location===target.location&&slot.paragraph===target.paragraph&&slot.chunk===target.chunk&&slot.text===target.text&&slot.selected===selected&&slot.kind===target.kind)||target);preparedNarration=preparedQueue[0]||null;
    for(const slot of previous)if(!preparedQueue.includes(slot))discardSlot(slot);
    let submitted=Promise.resolve();for(const slot of preparedQueue){if(slot.result){submitted=slot.result;continue;}const earlier=submitted;slot.result=earlier.then(async()=>{
      if(slot.cancelled||session!==owner||!playing||(!slot.claimed&&!preparedQueue.includes(slot)))return null;
      const result=personalBridge().streamCustom?{url:await personalBridge().streamCustom(spokenText(slot.text),selected.slice(7),slot.kind,slot.engine)}:{bytes:await personalBridge().synthesizeCustom(spokenText(slot.text),selected.slice(7),slot.kind,slot.engine)};
      slot.url=result.url;if(slot.cancelled||session!==owner||!playing||(!slot.claimed&&!preparedQueue.includes(slot))){releaseAudioUrl(result.url);return null;}return result;
    }).catch(()=>null);submitted=slot.result;}
  }
  function clearSpeech(cancelGeneration=true) { passageAudio=null; clearVoiceStartWatchdog();hideWordHighlight();spokenBoundaryMap=null;captureListening();if(piperSession)piperSession.scheduler.cancel();speechEpoch++; speechController?.abort();speechController=null;window.speechSynthesis?.cancel();window.ThingsBookAndroid?.stopSpeech?.();if(cancelGeneration){discardPrepared();personalBridge()?.stopSpeech(!!session?.disposing);}if(audio){audio.onended=null;audio.onerror=null;audio.ontimeupdate=null;audio.onloadedmetadata=null;audio.ondurationchange=null;audio.onplaying=null;audio.onwaiting=null;audio.onstalled=null;audio.pause();audio.removeAttribute('src');audio.load();audio=null;}releaseAudioUrl(audioUrl);audioUrl=null;audioBlob=null;utterance=null; }
  // An offline download for this book: generate the free voice's narration
  // for every passage ahead of time, through the same pipeline live
  // narration uses, and keep it in the audio cache — so the book plays
  // offline with no synthesis at listen time. Chunks already cached are
  // never re-made. Sequential and cancellable; starting narration or
  // stopping cancels it, and it will not start while narration is playing.
  // The per-book state lives in session.progress.narrationDownload and is
  // shown in the reader; the cache may prune its oldest entries when it
  // fills up, so the reported counts are what the job saw, not a promise
  // about what is still on disk.
  function cancelNarrationDownload(){if(narrationDownload){narrationDownload.cancel();narrationDownload=null;}}
  async function startNarrationDownload(){
    if(!session)return;
    if(narrationDownload){cancelNarrationDownload();q('narrator-download').textContent='Download narration for offline use';q('narrator-download-status').textContent='Download stopped.';if(session)scheduleSave();return;}
    if(playing){say('Stop narration first — a download cannot run while the book is being read.');return;}
    if(!spokenVoice().startsWith('piper:')){say('Choose the free offline voice first — downloads are the free voice’s narration, saved for offline listening.');return;}
    if(typeof ThingsReadAloudDownload==='undefined'||typeof ThingsReadAloudChunker==='undefined'){say('The offline download engine did not load. Install the latest AnF Books update.');return;}
    const owner=session;
    owner.downloadScans={recognized:0,skipped:0};
    let engine,cache;
    try{({engine,cache}=piperEngineAndCache());}catch(e){say(e.message);return;}
    // The download speaks with the same voices live narration uses: a
    // character's lines are cached under that character's voice, and a
    // character voice whose files are not installed falls back to the
    // narrator voice (cached under the narrator voice, as live).
    let downloadFellBack=false;
    const scheduler=ThingsReadAloudScheduler.createScheduler({engine,cache,lookahead:0,engineFor:voiceId=>piperEngineFor(voiceId),onError:()=>{},onVoiceFallback:e=>{downloadFellBack=true;noteMissingCharacterVoice(e.voiceId);},onReady:()=>{}});
    const job=ThingsReadAloudDownload.createDownload({engine,cache,scheduler,
      pipelineText:async text=>{const pipeline=await piperPipelineFor(text);return {spokenText:pipeline.spokenText,chunks:pipeline.chunks};},
      splitSentences:text=>ReaderCore.sentenceSplit(text),
      groupSentences:sentences=>ThingsReadAloudChunker.groupSentences(sentences),
      offsetsFor:(text,sentences)=>chunkOffsets(text,sentences),
      textAt:location=>narrationTextAt(owner,location,{recognizeScans:true,cancelled:()=>!narrationDownload||session!==owner}),
      count:owner.count,voiceId:engine.id,
      onProgress:state=>{
        if(session!==owner)return;
        const done=state.done,ready=state.synthesized+state.alreadyCached,scans=owner.downloadScans||{recognized:0,skipped:0},scanNote=downloadScanNote(scans);
        session.progress.narrationDownload={voiceId:engine.id,total:state.totalChunks,ready,failed:state.failed,recognized:scans.recognized,skipped:scans.skipped,state:done?(state.complete?'complete':'partial'):'downloading',updatedAt:Date.now()};
        q('narrator-download-status').textContent=done
          ?(state.complete?`Offline narration ready: ${ready} of ${state.totalChunks} passages cached${state.failed?`, ${state.failed} could not be read`:''}.${scanNote}${downloadFellBack?' Some lines were read with the narrator voice because a character voice is not installed.':''}`:`Download stopped: ${ready} of ${state.totalChunks} passages cached.${scanNote}`)
          :`Downloading narration… ${ready} of ${state.totalChunks} passages ready.${scanNote}`;
        if(done){narrationDownload=null;q('narrator-download').textContent='Download narration for offline use';say(q('narrator-download-status').textContent);}
        scheduleSave();
      }});
    narrationDownload=job;
    q('narrator-download').textContent='Cancel download';
    q('narrator-download-status').textContent='Downloading narration…';
    try{await job.start();}catch(e){if(session===owner){narrationDownload=null;q('narrator-download').textContent='Download narration for offline use';q('narrator-download-status').textContent='The download could not start.';say(e.message||'The download could not start.');}}
  }
  // Export the cached narration as one audio file: the free voice's audio
  // for this book, joined into a single WAV you can keep and play anywhere.
  // Only what is already cached is exported — nothing is synthesised — so
  // a passage that was never downloaded or listened to is skipped and
  // counted, and the reader says how many were missing. MP3 is not offered
  // yet; this is a WAV file.
  async function startNarrationExport(){
    if(!session)return;
    if(playing){say('Stop narration first — an export cannot run while the book is being read.');return;}
    if(!spokenVoice().startsWith('piper:')){say('Choose the free offline voice first — exports are the free voice’s narration, saved as one audio file.');return;}
    if(typeof ThingsReadAloudExport==='undefined'||typeof ThingsReadAloudChunker==='undefined'){say('The export engine did not load. Install the latest AnF Books update.');return;}
    const owner=session;
    let engine,cache;
    try{({engine,cache}=piperEngineAndCache());}catch(e){say(e.message);return;}
    q('narrator-export-status').textContent='Gathering the cached narration…';
    const job=ThingsReadAloudExport.createExport({cache,
      pipelineText:async text=>{const pipeline=await piperPipelineFor(text);return {spokenText:pipeline.spokenText,chunks:pipeline.chunks};},
      splitSentences:text=>ReaderCore.sentenceSplit(text),
      groupSentences:sentences=>ThingsReadAloudChunker.groupSentences(sentences),
      offsetsFor:(text,sentences)=>chunkOffsets(text,sentences),
      textAt:location=>narrationTextAt(owner,location),
      count:owner.count,voiceId:engine.id});
    let result;
    try{result=await job.start();}catch(e){if(session===owner){q('narrator-export-status').textContent='';say(e.message||'The export could not start.');}return;}
    if(session!==owner)return;
    if(!result.wav){q('narrator-export-status').textContent='Nothing to export yet — download the narration or listen to the book first, and the audio is saved as you go.';say(q('narrator-export-status').textContent);return;}
    const title=(q('reader-title').textContent||'narration').trim()||'narration';
    const filename=title.replace(/[\\/:*?"<>|]/g,'-').replace(/\s+/g,' ').trim().slice(0,100)+'-narration.wav';
    try{
      const blob=new Blob([result.wav],{type:'audio/wav'});
      if(typeof window.downloadBlob==='function')await window.downloadBlob(blob,filename);
      else{const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
    }catch(e){q('narrator-export-status').textContent='The audio file could not be saved. Check free space and try again.';say(q('narrator-export-status').textContent);return;}
    q('narrator-export-status').textContent=`Exported ${result.exportedChunks} of ${result.totalChunks} passages as one WAV file${result.missingChunks?`, ${result.missingChunks} had no cached audio — download the narration for the whole book`:''}.`;
    say(q('narrator-export-status').textContent);
  }
  function stop() {if(playing&&session&&!session.disposing)say('Narration stopped. Your place is saved.');q('reader-dialog').dataset.narration='stopped';window.ThingsSanctuary?.narrationStopped();selectionNarration=null;window.ThingsOCR?.cancel();cancelNarrationDownload();clearSpeech();piperSession=null;playing=false;paused=false;clearTimeout(sleepTimer);if(typeof clearInterval==='function')clearInterval(fadeTimer);sleepDeadline=0;fadeLevel=1;window.ThingsSanctuary?.fadeAmbient?.(1);window.ThingsListening?.stateChanged();q('narrator-play').textContent='▶ Read aloud';passages().forEach(n=>n.classList.remove('speaking'));if(session)scheduleSave(); }
  async function nextPassage(expected) {
    if(sleepDeadline&&Date.now()>=sleepDeadline&&playing){stop();window.ThingsSanctuary?.sleepFinished?.();say('Sleep timer finished. Your place is saved.');return;}
    if(!session||!playing||paused||expected!==speechEpoch||completedSpeechEpoch===expected)return;completedSpeechEpoch=expected;
    const chunks=narrationChunks(selectionNarration||passages()[session.paragraph]?.textContent||'');
    // The free voice reads its own pipeline chunks, not the narration chunks above.
    const total=piperActive()?piperSession.chunks.length:chunks.length;
    if((session.narrationChunk||0)+1<total){await speakCurrent((session.narrationChunk||0)+1);return;}
    if(selectionNarration){stop();say('Selected text finished.');return;}
    const count=passages().length;if(session.paragraph+1<count){clearSpeech(false);session.paragraph++;await speakCurrent();return;}
    if(q('narrator-scope').value==='chapter'&&!session.sleepEndOfChapter&&!(session.chapterQueue||[]).length){stop();say('This chapter is finished. Choose Whole book to continue automatically.');return;}
    if(session.sleepEndOfChapter){const ended=window.ListeningCore?.chapterEnded(session.sleepChaptersLeft||1)||{stop:true,left:0};session.sleepChaptersLeft=ended.left;if(ended.stop){session.sleepEndOfChapter=false;const sel=q('narrator-sleep');if(sel)sel.value='0';stop();say('Sleep timer finished at the end of the chapter. Your place is saved. Press play to resume.');return;}say(`Sleep timer: ${ended.left} chapter${ended.left===1?'':'s'} left.`);}
    const queued=window.ListeningCore?.queueNext(session.chapterQueue,session.count);if(queued){const owner=session;session.chapterQueue=queued.queue;clearSpeech(false);piperSession=null;session.progress.listening=null;session.narrationChunk=session.narrationChar=0;await showLocation(queued.location);if(session!==owner||owner.disposing||owner.location!==queued.location)return;scheduleSave();window.ThingsListening?.stateChanged();if(playing&&!paused)await speakCurrent();return;}
    if(session.location+1<session.count){clearSpeech(false);await showLocation(session.location+1);if(playing&&!paused)await speakCurrent();}
    else{session.completed=true;stop();say('You reached the end of the book.');scheduleSave();}
  }
  async function speakCurrent(chunkIndex=0,startCharacter=0,resumeSeconds=0) {
    if(!session||!playing||paused)return;
    session.proof=null;const refusal=packRefusal();if(refusal){session.proof="pack-unavailable";stop();sayVoiceNotice(refusal);return;}
    clearSpeech(false);const myEpoch=speechEpoch;
    let node=passages()[session.paragraph];
    // Read aloud on a scanned page recognizes it first, then narrates —
    // no separate Recognize step and no checkbox to find first. Progress is
    // announced while recognition runs; failure says why and stops.
    const recognizeForNarration=async()=>{say('Recognizing this scanned page so I can read it aloud…');q('reader-dialog').dataset.narration='preparing';await recognizePage(true);return passages()[session.paragraph];};
    if(!node&&session.pdf&&!session.blankPage){node=await recognizeForNarration();if(!playing||paused||!session||myEpoch!==speechEpoch)return;}
    if(session.ocrError?.location===session.location){const message=session.ocrError.message;stop();say('Narration stopped on this page. '+message);return;}
    if(!node&&session.pdf&&!session.blankPage&&q('narrator-scope').value!=='book'){stop();say('No text could be recognized on this scanned page. Try a clearer page.');return;}
    let blankScans=0;
    while(!node&&q('narrator-scope').value==='book'&&session.location+1<session.count){if(session.pdf&&!session.blankPage&&blankScans++>=2){stop();say('No text was recognized on three scanned pages. Choose a clear text page before continuing.');return;}await showLocation(session.location+1);if(!playing||paused||!session||myEpoch!==speechEpoch)return;node=passages()[session.paragraph];if(!node&&session.pdf&&!session.blankPage){node=await recognizeForNarration();if(!playing||paused||!session||myEpoch!==speechEpoch)return;}if(session.ocrError?.location===session.location){const message=session.ocrError.message;stop();say('Narration stopped on this page. '+message);return;}}
    if(!node){stop();say('No readable text on this page. Move to a text page or choose another chapter.');return;}
    const chunks=narrationChunks(window.CompetitorWatch?.audioSource(selectionNarration,node)??(selectionNarration||node.textContent));session.narrationChunk=Math.min(chunkIndex,Math.max(0,chunks.length-1));
    const offsets=selectionNarration?[]:chunkOffsets(node.textContent,chunks);setPassage(session.paragraph,(offsets[session.narrationChunk]||0)+(startCharacter||0));const completeText=chunks[session.narrationChunk]||'';const character=window.ListeningCore?.safeOffset(completeText,startCharacter)||0;session.narrationChar=character;let text=completeText.slice(character);const displayText=text;session.spokenStart=character;if(!text.trim()){await nextPassage(myEpoch);return;}if(session.sleepEndOfChapter&&(session.sleepChaptersLeft||1)===1&&q('narrator-fade')?.checked!==false){const left=Math.max(0,passages().length-1-session.paragraph);fadeLevel=left>=3?1:0.35+0.65*(left/3);if(audio)audio.volume=listeningLevel()*fadeLevel;}const selected=spokenVoice(),rate=Number(q('narrator-speed').value);
    const replayOwner=session,replayLocation=session.location,replayParagraph=session.paragraph,replayChunk=session.narrationChunk,replayText=node.textContent;
    const rememberPassageAudio=()=>{
      // No guessed Piper, platform speech, preview, selection or transformed text.
      if(!selectionNarration&&text===displayText&&(!selected.startsWith('custom:')||spokenText(text)===text)&&session===replayOwner&&speechEpoch===myEpoch)
        passageAudio={player:audio,session:replayOwner,location:replayLocation,paragraph:replayParagraph,chunk:replayChunk,voice:selected,text:replayText,epoch:myEpoch,chunks,character};
    };
    // Preserve display offsets through pronunciation substitution.
    if(!selected.startsWith('piper:')){const spoken=await applyPronunciationTo(text);spokenBoundaryMap=spoken.map;text=spoken.text;}
    q('reader-dialog').dataset.narration='preparing';if(!selected.startsWith('piper:'))hideWordHighlight();if(/^(custom|windows):/.test(selected))window.ThingsSanctuary?.narrationStopped();else window.ThingsSanctuary?.narrating(node,displayText);
    try{
      if(selected.startsWith('windows:')){
        say('Preparing narration with your offline Windows voice…');const bytes=await withDeadline(window.ThingsBookDesktop.synthesize(text,selected.slice(8)),60000,'Preparing narration with your offline Windows voice…');if(myEpoch!==speechEpoch||!playing)return;audioBlob=new Blob([bytes],{type:'audio/wav'});audioUrl=URL.createObjectURL(audioBlob);audio=new Audio(audioUrl);rememberPassageAudio();audio.playbackRate=rate;observeAudio(myEpoch,resumeSeconds,node,displayText);audio.onended=()=>nextPassage(myEpoch).catch(e=>{stop();say(e.message);});audio.onerror=()=>{if(myEpoch===speechEpoch&&playing){stop();say('The generated narration could not play.');}};await playAudio();if(myEpoch===speechEpoch&&playing){session.proof='windows';say('Reading with your offline Windows voice.');}
      }else if(selected.startsWith('custom:')){
        say('Preparing '+(voiceOptions.find(v=>v.id===selected)?.label||'your selected voice')+' on this device…');const neuralDeadline=60000;let blob,sourceUrl;if(personalBridge()){
        const kind=/^H[1-6]$/.test(node.tagName)?'heading':'prose',prepared=preparedQueue.shift();preparedNarration=preparedQueue[0]||null;
        const match=prepared&&prepared.owner===session&&prepared.location===session.location&&prepared.paragraph===session.paragraph&&prepared.chunk===session.narrationChunk&&prepared.selected===selected;
        if(match)prepared.claimed=true;else if(prepared){discardSlot(prepared);discardPrepared();}
        const candidate=match?await withDeadline(prepared.result,neuralDeadline,'Preparing your selected voice on this device…'):null,ready=candidate&&prepared.text===text&&prepared.kind===kind?candidate:null;
        if(myEpoch!==speechEpoch||!playing){releaseAudioUrl(candidate?.url);return;}if(candidate&&!ready)releaseAudioUrl(candidate.url);
        if(ready?.url&&!resumeSeconds){sourceUrl=ready.url;}else if(!ready&&!resumeSeconds&&personalBridge().streamCustom){sourceUrl=await withDeadline(personalBridge().streamCustom(spokenText(text),selected.slice(7),kind),neuralDeadline,'Preparing your selected voice on this device…');}else{if(ready?.url)releaseAudioUrl(ready.url);const bytes=ready?.bytes||await withDeadline(personalBridge().synthesizeCustom(spokenText(text),selected.slice(7),kind),neuralDeadline,'Preparing your selected voice on this device…');blob=new Blob([bytes],{type:'audio/wav'});}}else{speechController=new AbortController();
        const response=await withDeadline(fetch('/speech/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({voice:selected.slice(7),text:spokenText(text)}),signal:speechController.signal}),60000,'Preparing your selected voice on this device…');
        if(!response.ok)throw new Error('The local custom voice engine is unavailable. Choose an installed device voice or start the voice pack.');
        blob=await response.blob();}if(myEpoch!==speechEpoch||!playing||paused){releaseAudioUrl(sourceUrl);return;}audioBlob=blob;audioUrl=sourceUrl||(blob?URL.createObjectURL(blob):null);audio=new Audio(audioUrl);rememberPassageAudio();audio.playbackRate=rate;observeAudio(myEpoch,resumeSeconds,node,displayText);audio.onended=()=>nextPassage(myEpoch).catch(e=>{stop();say(e.message);});audio.onerror=()=>{if(myEpoch===speechEpoch&&playing){stop();say('The generated audio could not be played.');}};await playAudio();if(myEpoch===speechEpoch&&playing){session.proof='personal';say(readingMessage()||'Reading in your personal voice.');prepareNextNarration(selected).catch(()=>{});}
      }else if(selected.startsWith('piper:')){
        if(typeof ThingsReadAloudPiper==='undefined'||typeof ThingsReadAloudScheduler==='undefined'||typeof ThingsReadAloudCache==='undefined'||typeof ThingsReadAloudChunker==='undefined'||typeof ThingsReadAloudCleaner==='undefined'||typeof ThingsReadAloudPosition==='undefined'||typeof ThingsReadAloudHighlight==='undefined'||typeof ThingsReadAloudPronunciation==='undefined')throw new Error('The free offline voice engine did not load. Install the latest AnF Books update.');
        const passageText=window.CompetitorWatch?.audioSource(selectionNarration,node)??(selectionNarration||node.textContent);
        const pipeline=await piperPipelineFor(passageText);
        const cleanText=pipeline.cleanText,cleanMap=pipeline.cleanMap,pronMap=pipeline.pronMap;
        const pipelineChunks=pipeline.chunks;
        if(!cleanText.trim()){await nextPassage(myEpoch);return;}
        if(!pipelineChunks.length){await nextPassage(myEpoch);return;}
        const engineId='piper:'+ThingsReadAloudPiper.DEFAULT_VOICE_ID;
        // Include casting in pipeline identity.
        const characterVoicesKey=JSON.stringify(pipeline.assignment?.voices||{});
        // Reuse the pipeline across chunk turns.
        const same=piperSession&&piperSession.session===session&&piperSession.location===session.location&&piperSession.paragraph===session.paragraph&&piperSession.voiceId===engineId&&piperSession.cleanText===cleanText&&piperSession.characterVoicesKey===characterVoicesKey;
        if(!same){
          const {engine,cache}=piperEngineAndCache();
          // The store writes the checkpoint into session.progress.listening; the
          // reader's scheduleSave flow persists it. set() must not call
          // scheduleSave() itself: scheduleSave runs progress(), which calls
          // captureListening(), which would save again — unbounded recursion.
          const positionStore=ThingsReadAloudPosition.createPositionStore({get:()=>session?.progress.listening??null,set:value=>{if(session)session.progress.listening=value;}},window.ListeningCore);
          piperSession={session,location:session.location,paragraph:session.paragraph,voiceId:engine.id,cleanText,cleanMap,pronMap,chunks:pipelineChunks,engine,cache,characterVoicesKey,scheduler:ThingsReadAloudScheduler.createScheduler({engine,cache,lookahead:2,engineFor:voiceId=>piperEngineFor(voiceId),onError:e=>say(e.message),onVoiceFallback:e=>noteMissingCharacterVoice(e.voiceId),onReady:()=>{}}),positionStore,index:0};
        }
        let index;
        if(same){
          // A continuation asks for the chunk after the one playing; any other
          // entry (speed change, voice re-select) restarts the chunk playing.
          index=chunkIndex===piperSession.index+1?chunkIndex:piperSession.index;
        }else{
          const resumed=piperSession.positionStore.load({location:session.location,paragraph:session.paragraph},cleanText,pipelineChunks);
          if(resumed.valid)index=resumed.chunk;
          else if(chunkIndex>0&&!selectionNarration){
            // For visible-screen starts map display offsets to cleaned, then spoken offsets.
            const at=offsets[chunkIndex];
            const cleanAt=typeof at==='number'?cleanMap.toCleaned(at):null;
            const spokenAt=typeof cleanAt==='number'?ThingsReadAloudPronunciation.toSpokenOffset(pronMap,cleanAt):null;
            let found=null;
            if(typeof spokenAt==='number')for(let i=0;i<pipelineChunks.length;i++){const c=pipelineChunks[i];if(spokenAt>=c.charOffset&&spokenAt<c.charOffset+c.charLength){found=i;break;}}
            index=found??0;
          }else index=0;
        }
        index=Math.max(0,Math.min(index,pipelineChunks.length-1));
        piperSession.index=index;
        session.narrationChunk=index;session.narrationChar=0;
        const chunkText=pipelineChunks[index].text;
        // Highlight displayed words, not pronunciation substitutions.
        const displayChunk=passageText.slice(cleanMap.toOriginal(ThingsReadAloudPronunciation.spokenToDisplayed(pronMap,pipelineChunks[index].charOffset)),cleanMap.toOriginal(ThingsReadAloudPronunciation.spokenToDisplayed(pronMap,pipelineChunks[index].charOffset+pipelineChunks[index].charLength)));
        // Map spoken offsets to displayed text.
        setPassage(session.paragraph,cleanMap.toOriginal(ThingsReadAloudPronunciation.spokenToDisplayed(pronMap,pipelineChunks[index].charOffset)));
        piperSession.highlight={node,words:ThingsReadAloudHighlight.wordsOf(chunkText).map(w=>{const start=cleanMap.toOriginal(ThingsReadAloudPronunciation.spokenToDisplayed(pronMap,pipelineChunks[index].charOffset+w.start)),end=cleanMap.toOriginal(ThingsReadAloudPronunciation.spokenToDisplayed(pronMap,pipelineChunks[index].charOffset+w.end));return {displayOffset:start,length:Math.max(1,end-start)};})};
        const stripped=ThingsReadAloudCleaner.summarizeStripped(pipeline.stripped);
        say(stripped?`Preparing the free offline voice… ${stripped}`:'Preparing the free offline voice…');
        piperSession.scheduler.setChunks(pipelineChunks,piperSession.engine.id);
        // get() starts lookahead after the first synthesis.
        const bytes=await withDeadline(piperSession.scheduler.get(index),60000,'Preparing the free offline voice…');
        if(myEpoch!==speechEpoch||!playing)return;
        audioBlob=new Blob([bytes],{type:'audio/wav'});audioUrl=URL.createObjectURL(audioBlob);
        audio=new Audio(audioUrl);audio.playbackRate=rate;
        observeAudio(myEpoch,0,node,displayChunk);
        const prevTimeUpdate=audio.ontimeupdate;
        audio.ontimeupdate=()=>{if(prevTimeUpdate)prevTimeUpdate();updatePiperWordHighlight();};
        audio.onended=()=>nextPassage(myEpoch).catch(e=>{stop();say(e.message);});
        audio.onerror=()=>{if(myEpoch===speechEpoch&&playing){stop();say('The generated narration could not play.');}};
        await playAudio();
        if(myEpoch===speechEpoch&&playing){session.proof=piperSession.scheduler.fallback(index)?'piper-narrator-fallback':'piper';say(piperReadingMessage());}
      }else if(selected.startsWith('android:')){
        volumeChanged();if(!window.ThingsBookAndroid.speak(text,selected.slice(8),rate,String(myEpoch),window.ListeningCore?.pitch(q('narrator-pitch')?.value)||1))throw new Error('Android narration is not ready. Install an offline voice in your device speech settings.');session.proof='android';say('Reading aloud with your offline Android voice.');
      }else{
        const option=voiceOptions.find(v=>v.id===selected);if(!option?.voice||!window.speechSynthesis)throw new Error('No offline narrator is available. Install a device voice in your speech settings.');
        utterance=new SpeechSynthesisUtterance(text);utterance.voice=option.voice;utterance.rate=rate;utterance.pitch=window.ListeningCore?.pitch(q('narrator-pitch')?.value)||1;utterance.volume=listeningLevel()*fadeLevel;utterance.onboundary=event=>{if(myEpoch===speechEpoch&&event.name==='word'){const displayedAt=spokenBoundaryMap?ThingsReadAloudPronunciation.spokenToDisplayed(spokenBoundaryMap,event.charIndex):event.charIndex;session.narrationChar=character+displayedAt;captureListening();window.ThingsSanctuary?.narrating(node,displayText,displayedAt,displayText.slice(displayedAt).match(/^\S+/)?.[0]?.length||event.charLength||1);}};utterance.onstart=()=>{if(myEpoch===speechEpoch&&playing)session.proof='device';clearVoiceStartWatchdog();};utterance.onend=()=>{clearVoiceStartWatchdog();nextPassage(myEpoch).catch(e=>{stop();say(e.message);});};utterance.onerror=e=>{clearVoiceStartWatchdog();if(myEpoch===speechEpoch&&e.error!=='canceled'&&e.error!=='interrupted'){stop();say('The device voice could not read this passage. Try another installed voice.');}};window.speechSynthesis.speak(utterance);armVoiceStartWatchdog(myEpoch);say('Reading aloud. Your text stays on this device.');
      }
    }catch(e){if(myEpoch===speechEpoch&&!paused){stop();say(e.message || 'Narration could not start.');}}
  }
  async function playPause() {
    if(!session)return;
    if(playing&&!paused){captureListening();paused=true;q('reader-dialog').dataset.narration='paused';if(audio)audio.pause();else if(/^(android|windows):/.test(spokenVoice()))clearSpeech();else if(speechController||personalBridge())clearSpeech();else window.speechSynthesis?.pause();q('narrator-play').textContent='▶ Resume';window.ThingsListening?.stateChanged();say('Narration paused.');scheduleSave();return;}
    if(playing&&paused){const refusal=packRefusal();if(refusal){session.proof="pack-unavailable";stop();sayVoiceNotice(refusal);return;}paused=false;if(audio)await playAudio();else if(utterance&&window.speechSynthesis?.paused)window.speechSynthesis.resume();else {const saved=resumeListening();await speakCurrent(saved.chunk,saved.character,saved.audioSeconds);}q('narrator-play').textContent='Ⅱ Pause';window.ThingsListening?.stateChanged();return;}
    // A checkpoint for this passage is the saved listening place: resume it (or
    // restart its top when stale) even when its chunk starts off screen, e.g.
    // on the next paged column after taller controls shrink the page. The
    // visible-screen start is only for when no checkpoint sits here; scrolling
    // or tapping to another passage moves session.paragraph, so it still applies.
    let saved=resumeListening();const fromBookmark=bookmarkJump&&bookmarkJump.location===session.location&&bookmarkJump.paragraph===session.paragraph;bookmarkJump=null;const checkpointHere=session.progress.listening?.location===session.location&&session.progress.listening?.paragraph===session.paragraph;if(!selectionNarration&&!fromBookmark&&!checkpointHere&&!saved.valid&&!saved.checkpoint&&!startVisible(saved.chunk)){const start=visibleStart();if(start){session.paragraph=start.paragraph;session.progress.listening=null;saved={chunk:start.chunk,character:0,audioSeconds:0};}}
    cancelNarrationDownload();
    playing=true;paused=false;q('narrator-play').textContent='Ⅱ Pause';setSleep();await speakCurrent(saved.chunk,saved.character,saved.audioSeconds);window.ThingsListening?.stateChanged();
  }
  
  function showReturnButton(){
    let btn=q('reader-return');
    if(!btn){
      btn=document.createElement('button');
      btn.id='reader-return';
      btn.className='secondary';
      btn.textContent='Back to previous spot';
      btn.setAttribute('aria-label','Return to the spot you jumped from');btn.style.cssText='position:absolute;right:1rem;bottom:1rem;z-index:6;box-shadow:0 2px 12px rgba(0,0,0,.35)';
      q('reader-dialog').append(btn);
      btn.onclick=async()=>{
        const pt=session?.returnPoint;
        if(!pt)return;
        stop();
        await showLocation(pt.location);
        setPassage(pt.paragraph);
        revealPassage(passages()[session.paragraph]);
        if(pt.scroll)q('reader-content').scrollTop=pt.scroll;
        delete session.returnPoint;
        btn.hidden=true;
      };
    }
    btn.hidden=!session?.returnPoint;
  }
  function markReturnPoint(){if(session){session.returnPoint={location:session.location,paragraph:session.paragraph,scroll:q('reader-content').scrollTop};showReturnButton();}}
function setSleep(){clearTimeout(sleepTimer);if(typeof clearInterval==='function')clearInterval(fadeTimer);fadeLevel=1;window.ThingsSanctuary?.fadeAmbient?.(1);const sleepVal=q('narrator-sleep').value;const chapters=window.ListeningCore?.sleepChapters(sleepVal)||0;if(chapters){sleepTotal=0;sleepDeadline=0;session.sleepChaptersLeft=chapters;session.sleepEndOfChapter=true;say(chapters===1?'Stopping at the end of this chapter.':`Stopping after ${chapters} chapters, with a fade in the last one.`);return;}session.sleepEndOfChapter=false;session.sleepChaptersLeft=0;const minutes=Number(sleepVal);sleepTotal=minutes*60000;sleepDeadline=playing&&minutes?Date.now()+sleepTotal:0;
    if(!sleepDeadline)return;
    if(typeof setInterval==='function')fadeTimer=setInterval(()=>{if(!sleepDeadline)return;fadeLevel=q('narrator-fade')?.checked===false?1:(window.ListeningCore?.fade(sleepDeadline-Date.now(),sleepTotal)||0);if(audio)audio.volume=listeningLevel()*fadeLevel;if(utterance)utterance.volume=listeningLevel()*fadeLevel;window.ThingsSanctuary?.fadeAmbient?.(fadeLevel);},250);
    sleepTimer=setTimeout(()=>{stop();window.ThingsSanctuary?.sleepFinished?.();say('Sleep timer finished. Your place is saved.');},sleepTotal);
  }
  // Where a bookmark is made, in reader-chunk coordinates — the chunks the
  // reader itself cuts the displayed passage into — whichever voice is
  // reading. The free voice reads its own pipeline chunks, so its pipeline
  // index is translated through the offset maps to the displayed offset of
  // the first word it is reading, and the reader chunk holding that offset
  // is the bookmark's chunk. The character is the displayed offset within
  // that chunk. The jump converts back the same way.
  function bookmarkNarrationPlace(){
    if(!playing)return null;
    const text=passages()[session.paragraph]?.textContent||'';
    if(piperActive()){
      const chunk=piperSession.chunks[piperSession.index];
      if(!chunk)return {chunk:session.narrationChunk||0,character:session.narrationChar||0};
      const displayedOffset=piperSession.cleanMap.toOriginal(ThingsReadAloudPronunciation.spokenToDisplayed(piperSession.pronMap,chunk.charOffset));
      const readerChunks=narrationChunks(text);
      const offsets=chunkOffsets(text,readerChunks);
      let at=0;
      for(let i=0;i<readerChunks.length;i++){if(displayedOffset>=offsets[i])at=i;else break;}
      return {chunk:at,character:Math.max(0,displayedOffset-(offsets[at]||0))};
    }
    return {chunk:session.narrationChunk||0,character:session.narrationChar||0};
  }
  // Jump to a saved narration place (a bookmark, or a fell-asleep moment):
  // show its chapter/page and passage and checkpoint the exact chunk, so
  // the next play resumes at those words. Shared so every voice converts
  // coordinates the same way.
  async function jumpToSavedPlace(item){const owner=session;if(!owner||owner.disposing)return false;markReturnPoint();stop();const pending=showLocation(item.location),visit=owner.highlightVisit;const active=()=>session===owner&&!owner.disposing&&owner.highlightVisit===visit&&!owner.loading;await pending;if(!active())return false;const nodes=passages(),probe=String(item.text||'').slice(0,60).trim(),found=probe&&!nodes[item.paragraph||0]?.textContent.includes(probe)?nodes.findIndex(n=>n.textContent.includes(probe)):-1;session.paragraph=found>=0?found:item.paragraph||0;const destination=passages()[session.paragraph],mark=[...(destination?.querySelectorAll?.('mark.saved-highlight-range')||[])].find(n=>n.dataset.highlight===item.id);revealPassage(mark||destination);
    // A bookmark keeps the narration chunk it was made at, so pressing play
    // after jumping resumes from the bookmarked words, not from where
    // reading stopped. A bookmark from before this change has no chunk and
    // starts at the top of its passage, as before.
    let atChunk=(found>=0&&found!==item.paragraph)?0:item.chunk||0,atChar=(found>=0&&found!==item.paragraph)?0:item.character||0;
    // Fingerprint over the text the voice about to resume will check the
    // checkpoint against: the cleaned text for the free voice (its resume
    // validates against the cleaned passage), the displayed text otherwise.
    // A checkpoint fingerprinted over the wrong text fails validation and
    // the reader falls back to where it stopped, not the bookmark.
    const passageText=passages()[session.paragraph]?.textContent||'';
    let fingerprintText=passageText;
    if(q('narrator-voice').value.startsWith('piper:')&&typeof item.chunk==='number'){
      // The bookmark's chunk is a reader chunk; the free voice resumes from
      // a pipeline chunk, so convert back: the reader chunk's first words,
      // displayed to cleaned to spoken, into the pipeline chunk holding
      // them. The checkpoint is fingerprinted over the cleaned text, which
      // is what the free voice's position store validates against, and the
      // character is the start of that chunk. If the pipeline cannot be
      // built, the bookmark still jumps to the passage top.
      try{
        const pipeline=await piperPipelineFor(passageText);
        fingerprintText=pipeline.cleanText;
        const readerChunks=narrationChunks(passageText);
        const readerOffsets=chunkOffsets(passageText,readerChunks);
        const displayedAt=readerOffsets[Math.min(atChunk,readerOffsets.length-1)]||0;
        const spokenAt=pipeline.pronMap?ThingsReadAloudPronunciation.toSpokenOffset(pipeline.pronMap,pipeline.cleanMap.toCleaned(displayedAt)):pipeline.cleanMap.toCleaned(displayedAt);
        let foundPipeline=null;
        for(let i=0;i<pipeline.chunks.length;i++){const c=pipeline.chunks[i];if(spokenAt>=c.charOffset&&spokenAt<c.charOffset+c.charLength){foundPipeline=i;break;}}
        atChunk=foundPipeline??0;atChar=0;
      }catch{atChunk=0;atChar=0;fingerprintText=typeof ThingsReadAloudCleaner!=='undefined'?ThingsReadAloudCleaner.cleanText(passageText).text:passageText;}
    }
    if(!active())return false;const saved=window.ListeningCore?.checkpoint({location:item.location,paragraph:session.paragraph,chunk:atChunk,character:atChar},fingerprintText);
    if(saved)session.progress.listening=saved;
    // A bookmark jump is explicit: the next play resumes at the bookmark,
    // not at whatever chunk happens to be on screen (playPause's usual
    // "start at the screen" rule would discard it).
    if(typeof item.chunk==='number')bookmarkJump={location:item.location,paragraph:session.paragraph};
    scheduleSave();return true;}
  function clearHighlightCursor(){if(session){session.highlightCursor=null;session.highlightVisit=(session.highlightVisit||0)+1;}}
  async function jumpHighlight(d){const owner=session;if(!owner||owner.disposing||owner.loading||owner.highlightPending)return;const L=[...owner.highlights].sort((a,b)=>a.location-b.location||(a.paragraph||0)-(b.paragraph||0)||(a.start||0)-(b.start||0)||(a.end||0)-(b.end||0)||(a.created||0)-(b.created||0));if(!L.length)return;const selected=L.findIndex(h=>h.id===owner.highlightCursor),c=h=>h.location-owner.location||(h.paragraph||0)-(owner.paragraph||0);let i=selected>=0?(selected+d+L.length)%L.length:L.findIndex(h=>c(h)>=0);if(selected<0&&d<0){i=L.length-1;while(i>=0&&c(L[i])>0)i--;}if(i<0)i=d>0?0:L.length-1;owner.highlightPending=true;try{const item=L[i];if(await jumpToSavedPlace(item)&&session===owner&&!owner.disposing&&owner.highlights.some(h=>h.id===item.id)){owner.highlightCursor=item.id;say(`Highlight ${i+1}/${L.length}`);}}finally{owner.highlightPending=false;}}
  function renderNotes(){const host=q('reader-saved-notes');host.replaceChildren();if(!session)return;
    if(session.highlights?.length){const owner=session,nav=document.createElement('div');for(const d of[-1,1]){const b=document.createElement('button');b.className='secondary';b.textContent=d<0?'← Prev highlight':'Next highlight →';b.onclick=()=>{if(session===owner)jumpHighlight(d).catch(e=>{if(session===owner&&!owner.disposing)say(e.message);});};nav.append(b);}host.append(nav);}for(const item of [...session.bookmarks.map(b=>({...b,kind:'bookmark'})),...session.highlights.map(h=>({...h,kind:'highlight'}))]){const row=document.createElement('div');row.className='saved-note';const jump=document.createElement('button');jump.className='secondary';jump.textContent=item.chapterTitle||`${session.pdf?'Page':'Chapter'} ${item.location+1}`;jump.onclick=()=>{jumpToSavedPlace(item);};const text=document.createElement('p');text.textContent=item.text||'Saved bookmark';const remove=document.createElement('button');remove.className='text-button danger';remove.textContent='Remove';remove.onclick=()=>{if(item.kind==='highlight')clearHighlightCursor();session[item.kind==='bookmark'?'bookmarks':'highlights']=session[item.kind==='bookmark'?'bookmarks':'highlights'].filter(n=>n.id!==item.id);renderNotes();{const nodes=passages();nodes.forEach(unmarkPassage);for(const h of session.highlights)if(h.location===session.location)markPassage(locateMark(nodes,h),h);}scheduleSave();};const content=document.createElement('div');content.className='note-content';const note=document.createElement('textarea');note.placeholder='Add a private note…';note.setAttribute('aria-label','Private note for '+item.kind+' on '+(session.pdf?'page ':'chapter ')+(item.location+1));note.maxLength=2000;note.value=item.note||'';note.oninput=()=>{const original=session[item.kind==='bookmark'?'bookmarks':'highlights'].find(n=>n.id===item.id);if(original){original.note=note.value;scheduleSave();}};content.append(text,note);if(item.kind==='highlight'){
  const link=document.createElement('button');link.type='button';link.className='secondary';link.textContent='Links';link.onclick=()=>window.ThingsResearch?.linkHighlight(session.id,item.id).catch(e=>say(e.message));content.append(link);
  const card=document.createElement('button');card.type='button';card.className='secondary';card.textContent='Quote card';card.onclick=async()=>{
    const blob = await makeQuoteCard(item);
    if (!blob) { say('Could not create quote card.'); return; }
    const url = URL.createObjectURL(blob);
    const dlg = document.createElement('dialog'); dlg.setAttribute('aria-label','Quote card preview');
    const img = document.createElement('img'); img.src = url; img.alt = 'Quote card preview'; img.style.maxWidth = '100%';
    const note = document.createElement('p'); note.textContent = (item.text || '').length > 180 ? 'Preview shows the first 180 characters of the quote.' : 'Nothing is saved until you tap Save.';
    const save = document.createElement('button'); save.type='button'; save.className='primary'; save.textContent='Save PNG';
    const cancel = document.createElement('button'); cancel.type='button'; cancel.className='secondary'; cancel.textContent='Cancel';
    const done = () => { dlg.close(); dlg.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
    cancel.onclick = () => { done(); say('Quote card cancelled. Nothing was saved.'); };
    save.onclick=async()=>{try{await window.ThingsDownloadBlob(blob,(session.title||'quote').replace(/[^a-z0-9]/gi,'_')+'-quote.png');done();say(window.ThingsBookAndroid?'Quote card saved to your chosen location.':'Quote card download started.');}catch(e){say('Not saved: '+(e.message||e));}};
    const share = document.createElement('button'); share.type='button'; share.className='secondary'; share.textContent='Share'; share.onclick=async()=>{try{const file=new File([blob],'quote.png',{type:'image/png'});if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:session.title||'Quote'});done();say('Quote card shared.');}else say('Sharing is not available here — use Save PNG.');}catch{say('Share cancelled. Nothing was saved.');}};
    dlg.append(img, note, save, ' ', share, ' ', cancel); document.body.append(dlg); dlg.showModal();
  };content.append(card);
  if(item.unplaced){const badge=document.createElement('p');badge.className='fine';badge.textContent='Unplaced after the text changed — kept safe here, not pinned to a wrong passage. Jump still opens its chapter.';content.append(badge);}
  if(window.ThingsRadar){const original=session.highlights.find(n=>n.id===item.id);const box=document.createElement('div');box.className='passage-commentary';
    const head=document.createElement('p');head.className='fine';head.textContent='Commentary on this passage (labelled by source; author/editor notes are ones you imported, never invented here):';box.append(head);
    for(const c of window.ThingsRadar.commentaryOf(original||item)){const row=document.createElement('p');row.textContent=(window.ThingsRadar.ROLES[c.role]||c.role)+': '+c.text;const del=document.createElement('button');del.type='button';del.className='text-button danger';del.textContent='Remove';del.onclick=()=>{if(original){original.commentary=window.ThingsRadar.commentaryOf(original).filter(x=>x.id!==c.id);scheduleSave();renderNotes();}};row.append(' ',del);box.append(row);}
    const role=document.createElement('select');role.setAttribute('aria-label','Commentary source');for(const [value,label] of Object.entries(window.ThingsRadar.ROLES)){const o=document.createElement('option');o.value=value;o.textContent=label;role.append(o);}role.value='reader';
    const draft=document.createElement('textarea');draft.placeholder='Add commentary…';draft.maxLength=4000;draft.setAttribute('aria-label','Commentary text');
    const add=document.createElement('button');add.type='button';add.className='secondary';add.textContent='Add commentary';
    add.onclick=()=>{if(!original)return;const made=window.ThingsRadar.addCommentary(original,{role:role.value,text:draft.value});if(!made){say('Write the commentary first.');return;}scheduleSave();renderNotes();const nodes=passages();renderPassageNoteControls(nodes);say('Commentary saved with this passage.');};
    box.append(role,draft,add);content.append(box);}
  const study = document.createElement('button');study.type='button';study.className='secondary';study.textContent='Copy as study card';study.onclick=async()=>{
    // A neutral manual draft only: blank question, the highlight, the book
    // title. The saved private note is never copied, and no language is
    // implied — the highlight may be in any language.
    const draft = 'Question: \nAnswer: ' + (item.text || '') + '\nSource: ' + (session.title || '');
    try { await navigator.clipboard.writeText(draft); say('Draft study card copied to clipboard.'); } catch { say('Could not copy the study card.'); }
  };content.append(study);
  const copyQuote = document.createElement('button');copyQuote.type='button';copyQuote.className='secondary';copyQuote.textContent='Copy quote';copyQuote.onclick=async()=>{
    try { await navigator.clipboard.writeText(item.text || ''); say('Quote copied.'); } catch { say('Could not copy the quote.'); }
  };content.append(copyQuote);
}row.append(jump,content,remove);host.append(row);}if(!host.children.length)host.textContent='Your saved bookmarks and highlighted passages will appear here.';}
  
  function updateSelectionWordCount() {
    const sel = window.getSelection();
    const text = (sel && sel.toString() || '').trim();
    const inBook = text && q('reader-content').contains(sel.anchorNode);
    const msg = q('reader-message');
    if (!msg) return;
    if (inBook && text) {
      let words;
      if (typeof Intl !== "undefined" && Intl.Segmenter) {
        const seg = new Intl.Segmenter(undefined, {granularity: "word"});
        words = [...seg.segment(text)].filter(s => s.isWordLike).length;
      } else {
        words = text.split(/\s+/).filter(Boolean).length;
      }
      msg.textContent = words + (words === 1 ? " word selected" : " words selected");
    } else if (/^\d+ words? selected$/.test(msg.textContent)) {
      msg.textContent = '';
    }
  }
  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('selectionchange', updateSelectionWordCount);
function addHighlight(){
    if(!session)return;const selection=window.getSelection();const selected=(selection?.toString()||(selection?.rangeCount&&!selection.isCollapsed?selection.getRangeAt(0).toString():'')).trim();
    const inBook=selected && q('reader-content').contains(selection.anchorNode);
    const node=inBook?(selection.anchorNode.nodeType===Node.ELEMENT_NODE?selection.anchorNode:selection.anchorNode.parentElement).closest('.reader-passage'):passages()[session.paragraph];
    const text=inBook?selected:node?.textContent.trim();if(!text){say('Choose a passage inside the book first.');return;}
    if(session.highlights.length>=200){say('This book already has 200 highlights. Remove one before adding more.');return;}
    const span=inBook?selectionSpan(node,selection):null,mark={id:crypto.randomUUID(),location:session.location,paragraph:Number(node?.dataset.passage)||0,text:text.slice(0,3000),...(span?{start:span.start,end:span.end}:{}),...(span&&node&&window.ThingsRadar?window.ThingsRadar.contextFor(node.textContent,span.start,span.end):{}),...(window.CompetitorWatch?{anchor:window.CompetitorWatch.anchorFor(node,span,text)}:{}),created:Date.now()};
    session.highlights.push(mark);markPassage(node,mark);selection?.removeAllRanges();renderNotes();scheduleSave();say('Highlight saved privately with this book.');
    offerIntent(mark);
  }
  function offerIntent(mark){
    const owner=session,at=epoch,host=q('reader-intent');if(!host||!owner)return;host.replaceChildren();
    import('./vendor/highlight-intent.mjs').then(m=>m.mount(host,mark,()=>session===owner&&epoch===at&&!owner.disposing&&!owner.loading&&owner.highlights.at(-1)===mark,scheduleSave)).catch(()=>{});
  }
  function findText(){if(!session)return;const needle=q('reader-search').value.trim().toLocaleLowerCase();if(!needle)return;const nodes=passages();const matches=nodes.map((node,index)=>({node,index})).filter(item=>item.node.textContent.toLocaleLowerCase().includes(needle));if(!matches.length){say('No match in this chapter or PDF page.');return;}const next=matches.find(item=>item.index>session.paragraph)||matches[0];markReturnPoint();stop();setPassage(next.index);nodes.forEach(node=>node.classList.remove('search-match'));next.node.classList.add('search-match');revealPassage(next.node,true);say(`${matches.length} matching passages in this chapter or PDF page.`);}
  async function openProof(){const owner=session,g=window.readingProofGate();const active=()=>!!owner&&session===owner&&!owner.disposing&&window.readingProofGate()===g&&g!==null;if(!active())return;try{if(!window.ReadingProof)await new Promise((res,rej)=>{const s=document.createElement("script");s.src="vendor/reading-proof.js";s.onload=res;s.onerror=rej;document.head.append(s)});if(active())window.ReadingProof.open(active,()=>owner.proof)}catch{if(active())say("Proof export unavailable.")}}
  function init(){q("reading-proof").onclick=openProof;for(const id of ['reader-tracking','reader-measure','reader-alignment'])q(id).onchange=()=>applyLayout();q('reader-ocr').onclick=async()=>{stop();await recognizePage();};q('reader-ocr-cancel').onclick=()=>{stop();say('Text recognition cancelled. Your place is saved.');};q('narrator-ocr').onchange=()=>{if(!q('narrator-ocr').checked)window.ThingsOCR?.cancel();scheduleSave();};if(window.ResizeObserver)new ResizeObserver(()=>{if(session&&!session.loading)applyLayout(false);}).observe(q('reader-content'));q('reader-content').addEventListener('scroll',rememberVisiblePassage,{passive:true});for(const type of ['wheel','pointerdown','touchstart','keydown'])q('reader-content').addEventListener(type,clearHighlightCursor,{passive:true,capture:true});document.addEventListener('scroll',updatePiperWordHighlight,{capture:true,passive:true});window.addEventListener('resize',updatePiperWordHighlight);q('reader-layout').onchange=()=>applyLayout();q('reader-typeface').onchange=()=>applyLayout();q('reader-spacing').onchange=()=>applyLayout();q('narrator-follow').onchange=scheduleSave;q('narrator-scope').onchange=scheduleSave;q('reader-screen-previous').onclick=()=>turnScreen(-1).catch(e=>say(e.message));q('reader-screen-next').onclick=()=>turnScreen(1).catch(e=>say(e.message));window.addEventListener('resize',()=>{if(session&&!session.loading)applyLayout();});q('reader-content').addEventListener('scroll',updateScreen,{passive:true});q('reader-content').onkeydown=e=>{if(!session||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;if(['ArrowRight','PageDown','ArrowLeft','PageUp'].includes(e.key)){e.preventDefault();turnScreen(['ArrowRight','PageDown'].includes(e.key)?1:-1).catch(error=>say(error.message));}};q('narrator-sample').onclick=hearSample;const voiceSearch=q('narrator-voice-search');if(voiceSearch)voiceSearch.oninput=()=>renderVoiceOptions(q('narrator-voice').value);q('narrator-settings').onclick=()=>{if(window.ThingsBookAndroid?.openSpeechSettings)window.ThingsBookAndroid.openSpeechSettings();else if(window.ThingsBookDesktop)say('Your personal neural narrators are included in the private voice edition. Choose one from Voice and use 1× for the original pitch. Headings, dialogue and punctuation guide delivery; the next passage is prepared while you listen. The installed model is English. Initial preparation and later pauses depend on your computer. Windows voices remain available below.');else say('Choose an installed offline device voice. Personal voices require a compatible local engine on this platform.');};q('reader-focus').onclick=()=>{const focus=q('reader-dialog').dataset.focus!=='true';q('reader-dialog').dataset.focus=String(focus);q('reader-focus').textContent=focus?'Controls':'Focus';q('reader-focus').setAttribute('aria-pressed',String(focus));applyLayout();};q('reader-find').onclick=findText;wireAsk();q('reader-search').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();findText();}};q('reader-earlier').onclick=()=>{
  if (session?.pdf) { say('Earlier mentions works in EPUB and text books, not PDF pages.'); return; }
  const sel = window.getSelection()?.toString().trim() || q('reader-search').value.trim();
  if (!sel) { say('Select a name or type it in the search box, then tap Earlier mentions.'); return; }
  const results = findEarlierMentions(sel);
  if (!results.length) { say('No earlier mentions of that name before here.'); return; }
  const host = q('reader-message'); host.replaceChildren(document.createTextNode('Earlier mentions before here (tap to jump): '));
  results.forEach((r, i) => { const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'secondary earlier-result'; btn.textContent = `${i+1}. Ch ${r.chapter+1}: ${r.text.slice(0,80)}…`; btn.onclick = async () => { try { await window.ThingsReader.jump(r.chapter, r.passage); say('Jumped to earlier mention. Back to previous spot returns you.'); } catch(e) { say(e.message || 'Could not jump there.'); } }; host.append(btn, ' '); }); const dismiss=document.createElement('button'); dismiss.type='button'; dismiss.className='secondary'; dismiss.textContent='Dismiss'; dismiss.onclick=()=>{host.replaceChildren();}; host.append(dismiss);

};q('reader-content').addEventListener('scroll',scheduleSave,{passive:true});q('reader-theme').onchange=applyTheme;q('reader-size').oninput=applyTheme;q('reader-previous').onclick=()=>{markReturnPoint();moveTo(()=>showLocation(session.location-1)).catch(e=>say(e.message));};q('reader-next').onclick=()=>{markReturnPoint();moveTo(()=>showLocation(session.location+1)).catch(e=>say(e.message));};q('reader-location').onchange=()=>{markReturnPoint();moveTo(()=>showLocation(Number(q('reader-location').value))).catch(e=>say(e.message));};q('narrator-play').onclick=async()=>{try{if(!playing){say('Preparing narration…');await refreshVoices();}await playPause();}catch(e){stop();say('Read aloud could not start. Try again.');}};q('narrator-stop').onclick=stop;q('narrator-download').onclick=()=>{startNarrationDownload().catch(e=>say(e.message||'The download could not start.'));};
  q('piper-download-row').hidden=!window.ThingsBookDesktop;
  q('reader-narration-details').addEventListener('toggle',()=>{if(!q('reader-narration-details').open||!window.ThingsBookDesktop||window.ThingsPiperDownload)return;const s=document.createElement('script');s.src='vendor/piper-download-ui.js';s.onload=()=>window.ThingsPiperDownload?.mount(()=>refreshVoices());document.head.append(s);});q('narrator-export').onclick=()=>{startNarrationExport().catch(e=>say(e.message||'The export could not start.'));};q('reader-narration-details').addEventListener('toggle',()=>{if(q('reader-narration-details').open)renderCharacterVoices();});q('narrator-pronunciation-save').onclick=async()=>{
    // One entry per line: "word = say it". Lines that do not match are
    // ignored and counted, never guessed at. The dictionary is profile-wide
    // and applies to the free offline voice and to device voices; the page
    // text itself never changes.
    const parsed=typeof ThingsReadAloudPronunciation==='undefined'?{entries:[],ignored:0}:ThingsReadAloudPronunciation.parseText(q('narrator-pronunciation').value);
    try{
      await window.ThingsPronunciation?.save?.(parsed.entries);
      pronunciationEntries=null;
      q('narrator-pronunciation-status').textContent=parsed.entries.length?`${parsed.entries.length} pronunciation${parsed.entries.length===1?'':'s'} saved${parsed.ignored?`, ${parsed.ignored} line${parsed.ignored===1?'':'s'} ignored`:''}. They apply the next time a passage is read.`:`No pronunciations saved${parsed.ignored?` — ${parsed.ignored} line${parsed.ignored===1?'':'s'} ignored`:''}.`;
      say(q('narrator-pronunciation-status').textContent);
    }catch(e){q('narrator-pronunciation-status').textContent='Pronunciations could not be saved.';say(e.message||'Pronunciations could not be saved.');}
  };for(const [id,step]of[['narrator-previous',-1],['narrator-next',1]])q(id).onclick=()=>{if(!session)return;const wasPlaying=playing;clearSpeech();setPassage(session.paragraph+step);if(wasPlaying){paused=false;speakCurrent();}};q('narrator-speed').onchange=()=>{scheduleSave();if(audio)audio.playbackRate=Number(q('narrator-speed').value);else if(playing&&!paused)restartListening();};q('narrator-voice').onchange=()=>{pendingVoiceChoice=null;if(session)session.progress.voiceChosen=true;updateSample();scheduleSave();const refusal=packRefusal();if(refusal)sayVoiceNotice(refusal);else if(q('reader-message').querySelector('.reader-voice-migration'))say('');if(playing&&!paused)restartListening();else{const chosen=q('narrator-voice').value;const warm=chosen.startsWith('custom:')&&!chosen.startsWith('custom:pack-')?chosen.slice(7):null;if(warm)personalBridge()?.warmCustom?.(warm).catch(()=>{});}};q('narrator-sleep').onchange=()=>{setSleep();scheduleSave();};q('reader-mark').onclick=addHighlight;q('reader-bookmark').onclick=()=>{if(!session)return;if(session.bookmarks.length>=100){say('This book already has 100 bookmarks.');return;}session.bookmarks.push({id:crypto.randomUUID(),location:session.location,paragraph:session.paragraph,chapterTitle:q('reader-location').selectedOptions?.[0]?.textContent||'',...(bookmarkNarrationPlace()||{}),text:passages()[session.paragraph]?.textContent.slice(0,100)||'Saved bookmark',created:Date.now()});renderNotes();scheduleSave();say('Bookmark saved.');};q('reader-fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await q('reader-dialog').requestFullscreen();applyLayout();}catch{say('Full screen is unavailable in this reading window.');}};document.addEventListener('fullscreenchange',()=>q('reader-fullscreen').setAttribute('aria-pressed',String(!!document.fullscreenElement)));window.speechSynthesis?.addEventListener?.('voiceschanged',refreshVoices);window.nativeSpeechReady=refreshVoices;window.nativeSpeechEnded=id=>nextPassage(Number(id)).catch(e=>{stop();say(e.message);});window.nativeSpeechBoundary=(id,start)=>{if(Number(id)!==speechEpoch||!session||!playing)return;const at=Math.max(0,Number(start)||0);session.narrationChar=(session.spokenStart||0)+(spokenBoundaryMap?ThingsReadAloudPronunciation.spokenToDisplayed(spokenBoundaryMap,at):at);captureListening();};window.nativeSpeechError=id=>{if(Number(id)!==speechEpoch)return;if(session)session.proof=null;stop();say('Android could not read this passage. Choose another offline voice.');};}
  async function close(){window.ReadingProof?.reset();window.ThingsNoteIntegrity?.clear();window.ThingsSanctuary?.closed();const current=session;if(!current)return;if(current.closing)return current.closing;current.disposing=true;clearHighlightCursor();q('reader-reentry')?.remove();q('reader-recall')?.replaceChildren();q('reader-intent')?.replaceChildren();window.ThingsOCR?.reset();progress();if(pendingVoiceChoice?.owner===current)pendingVoiceChoice=null;cancelNarrationDownload();stop();epoch++;current.closing=(async()=>{if(!current.failed)await persist(current);if(current.renderTask){current.renderTask.cancel();try{await current.renderTask.promise;}catch{}}if(current.pdf)await current.pdf.destroy();current.source?.close?.();for(const url of current.urls)URL.revokeObjectURL(url);window.ThingsResearch?.purge(current);for(const bytes of Object.values(current.epub?.files||{}))bytes.fill(0);current.textChapters=[];current.ocrCache?.clear();if(session===current)session=null;window.ThingsListening?.stateChanged();})().catch(e=>{current.disposing=false;current.closing=null;throw e;});return current.closing;}
  let pdfCompatibility;
  function askPdfPassword(incorrect){return new Promise((resolve,reject)=>{const dialog=q('pdf-password-dialog'),input=q('pdf-password');input.value='';q('pdf-password-message').textContent=incorrect?'That document password did not work. Try again.':'Enter the document password to open this PDF. It will not be saved.';let settled=false;const cancel=()=>{if(!settled){settled=true;input.value='';dialog.close();reject(new Error('Opening the password-protected PDF was cancelled.'));}};q('pdf-password-cancel').onclick=cancel;dialog.oncancel=e=>{e.preventDefault();cancel();};q('pdf-password-form').onsubmit=e=>{e.preventDefault();settled=true;const password=input.value;input.value='';dialog.close();resolve(password);};dialog.showModal();input.focus();});}
  // pdf.js (vendor/reader-libs.js, 463,581 bytes) is only needed to open or
  // inspect a PDF, so it loads on first PDF use instead of on every start,
  // the same way the compatibility engine, mammoth and marked already do.
  // One shared promise dedupes concurrent opens; a failed load is retried.
  let pdfEnginePromise;
  function pdfEngine(){
    if(typeof ThingsReaderLib!=='undefined')return Promise.resolve();
    if(!pdfEnginePromise)pdfEnginePromise=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='vendor/reader-libs.js';script.onload=()=>typeof ThingsReaderLib!=='undefined'?resolve():(pdfEnginePromise=null,script.remove(),reject(new Error('The PDF engine did not load. Update Android System WebView or Microsoft Edge, then reopen AnF Books.')));script.onerror=()=>{pdfEnginePromise=null;script.remove();reject(new Error('The PDF engine did not load. Update Android System WebView or Microsoft Edge, then reopen AnF Books.'));};document.head.append(script);});
    return pdfEnginePromise;
  }
  function localPdfEngine(){
    if(globalThis.pdfjsWorker?.WorkerMessageHandler)return Promise.resolve();
    if(!pdfCompatibility)pdfCompatibility=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='vendor/pdf-main-thread.js';script.onload=()=>resolve();script.onerror=()=>{pdfCompatibility=null;script.remove();reject(new Error('The bundled PDF compatibility engine could not load. Install the latest AnF Books update.'));};document.head.append(script);});
    return pdfCompatibility;
  }
  function selectionSpan(node,selection){if(!node||!selection?.rangeCount)return null;const range=selection.getRangeAt(0);if(!node.contains(range.startContainer)||!node.contains(range.endContainer))return null;
    const before=document.createRange();before.selectNodeContents(node);before.setEnd(range.startContainer,range.startOffset);let start=before.toString().length,end=start+range.toString().length;
    const text=node.textContent;while(start<end&&/\s/.test(text[start]))start++;while(end>start&&/\s/.test(text[end-1]))end--;return end>start?{start,end}:null;}
  // a highlight is found again by its text.
  function locateMark(nodes,mark){const node=nodes[mark.paragraph],probe=String(mark.text||'').slice(0,80).trim();if(!probe)return node;if(window.ThingsRadar){const hit=window.ThingsRadar.reanchor(mark,nodes.map(n=>n.textContent));if(hit){if(hit.paragraph!==mark.paragraph||hit.start!==mark.start||hit.end!==mark.end){mark.paragraph=hit.paragraph;mark.start=hit.start;mark.end=hit.end;mark.reanchored=hit.method;scheduleSave();}mark.unplaced=false;return nodes[hit.paragraph];}if(!mark.unplaced){mark.unplaced=true;scheduleSave();}return node;}if(node?.textContent.includes(probe))return node;return nodes.find(n=>n.textContent.includes(probe))||node;}
  function markPassage(node,mark){if(!node)return;const text=node.textContent;
    if(Number.isInteger(mark.start)&&Number.isInteger(mark.end)&&mark.start>=0&&mark.end>mark.start&&mark.end<=text.length&&(text.slice(mark.start,mark.end)===String(mark.text)||mark.reanchored)){wrapSpan(node,mark.start,mark.end,mark.id);return;}
    {const wanted=String(mark.text||'').trim();if(wanted&&wanted.length<text.trim().length){const at=text.indexOf(wanted);if(at>=0){wrapSpan(node,at,at+wanted.length,mark.id);return;}}}
    node.classList.add('saved-highlight');}
  function wrapSpan(node,start,end,id){const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);const pieces=[];let offset=0;
    for(let t=walker.nextNode();t;t=walker.nextNode()){const from=Math.max(start,offset),to=Math.min(end,offset+t.data.length);if(from<to)pieces.push([t,from-offset,to-offset]);offset+=t.data.length;if(offset>=end)break;}
    for(const [t,a,b] of pieces){const middle=t.splitText(a);middle.splitText(b-a);const mark=document.createElement('mark');mark.className='saved-highlight-range';mark.dataset.highlight=id;middle.replaceWith(mark);mark.append(middle);}}
  function unmarkPassage(node){node.classList.remove('saved-highlight');for(const mark of node.querySelectorAll('mark.saved-highlight-range'))mark.replaceWith(...mark.childNodes);node.normalize();}
  async function loadPdf(data,{signal,prompt=true,source=null}={}){
    await pdfEngine();
    const pdfjs=ThingsReaderLib.pdfjs;pdfjs.GlobalWorkerOptions.workerSrc='pdf.worker.mjs';
    let rangeFailure=null,failLoad=()=>{};
    const ranged=()=>{const transport=new pdfjs.PDFDataRangeTransport(source.size,null);transport.requestDataRange=(begin,end)=>{source.read(begin,end).then(bytes=>transport.onDataRange(begin,bytes),error=>{rangeFailure=error;failLoad();});};return {range:transport,length:source.size,disableAutoFetch:true,disableStream:true,rangeChunkSize:256*1024};};
    const options=()=>({...(source?ranged():{data:new Uint8Array(data).slice()}),cMapUrl:'cmaps/',cMapPacked:true,standardFontDataUrl:'standard_fonts/',wasmUrl:'wasm/',isEvalSupported:false,enableXfa:false});
    if(window.ThingsBookAndroid||window.ThingsBookDesktop)await localPdfEngine();
    const cancelled=()=>Object.assign(new Error('PDF inspection cancelled'),{name:'AbortError'});
    if(signal?.aborted)throw cancelled();
    let password,compatible=!!(window.ThingsBookAndroid||window.ThingsBookDesktop);
    for(;;){if(signal?.aborted)throw cancelled();const task=pdfjs.getDocument({...options(),password,...(!prompt?{disableAutoFetch:true}:{})});let rejectLoad;const failed=new Promise((resolve,reject)=>{rejectLoad=reject;});failed.catch(()=>{});failLoad=()=>{rejectLoad(rangeFailure);Promise.resolve(task.destroy()).catch(()=>{});};const abort=()=>{Promise.resolve(task.destroy()).catch(()=>{});};signal?.addEventListener('abort',abort,{once:true});try{const document=await (source?Promise.race([task.promise,failed]):task.promise);if(signal?.aborted){await document.destroy();throw cancelled();}return document;}catch(error){
      await task.destroy();if(signal?.aborted)throw cancelled();if(rangeFailure)throw rangeFailure;
      if(error.name==='PasswordException'){if(!prompt)throw error;password=await askPdfPassword(error.code===2);continue;}
      if(error.name==='InvalidPDFException'||compatible)throw error;
      await localPdfEngine();compatible=true;
    }finally{signal?.removeEventListener('abort',abort);}}
  }
  // The book's saved voice is held as the pending choice from the start, so a
  // save while the reader opens (showLocation, layout) cannot overwrite it
  // with whatever the voice list still shows from the last book.
  async function open(book,blob,save){await close();bookmarkJump=null;const rb=q('reader-return');if(rb)rb.hidden=true;const current={id:book.id,title:book.title,author:book.author,location:book.progress?.location||0,paragraph:book.progress?.paragraph||0,progress:{...book.progress},highlights:book.highlights||[],bookmarks:book.bookmarks||[],tags:book.tags||[],urls:[],save,saveQueue:Promise.resolve(),count:1,loading:true};session=current;if(current.progress.voice&&current.progress.voice!=='unavailable')pendingVoiceChoice={owner:current,voice:current.progress.voice};q('reader-dialog').dataset.focus='false';q('reader-focus').textContent='Focus';q('reader-focus').setAttribute('aria-pressed','false');q('reader-search').value='';const vs=q('narrator-voice-search');if(vs)vs.value='';q('reader-content').replaceChildren();q('reader-title').textContent=book.title;{const eyebrow=q('reader-dialog').querySelector('.dialog-heading .eyebrow');if(eyebrow)eyebrow.textContent=[book.author&&book.author!=='Unknown author'?book.author:'',book.format==='PDF'?'PDF':''].filter(Boolean).join(' · ')||'ONE MORE CHAPTER';}q('reader-location').replaceChildren();q('reader-theme').value=book.progress?.theme||window.ThingsDefaultReadingTheme||'paper';q('reader-size').value=book.progress?.fontSize||20;q('narrator-speed').value=book.progress?.speed||1;if(q('narrator-volume'))q('narrator-volume').value=book.progress?.volume??1;if(q('narrator-fade'))q('narrator-fade').checked=book.progress?.sleepFade!==false;q('narrator-sleep').value=book.progress?.sleep||0;if(q('narrator-pitch'))q('narrator-pitch').value=String(window.ListeningCore?.pitch(book.progress?.pitch)||1);current.chapterQueue=book.progress?.chapterQueue||[];window.ThingsListening?.stateChanged();q('reader-layout').value=book.progress?.layout||(book.format==='PDF'?'fitpage':window.innerWidth>=1280?'spread':'scroll');q('reader-typeface').value=book.progress?.typeface||'serif';q('reader-spacing').value=String(Math.max(1.2,Math.min(2.2,Math.round((book.progress?.lineHeight||1.8)*10)/10)));q('reader-tracking').value=book.progress?.tracking||0;q('reader-measure').value=book.progress?.measure||68;q('reader-alignment').value=book.progress?.alignment||'left';q('narrator-follow').checked=book.progress?.follow!==false;q('narrator-scope').value=book.progress?.scope||'book';q('narrator-ocr').checked=book.progress?.ocr===true;for(const option of q('reader-layout').options)option.disabled=book.format==='PDF'?['paged','spread'].includes(option.value):['fitpage','fitwidth','concurrent'].includes(option.value);if(q('reader-layout').selectedOptions[0]?.disabled)q('reader-layout').value=book.format==='PDF'?'fitpage':'scroll';applyTheme();say('Opening your book…');try{const ranged=book.format==='PDF'&&typeof blob.read==='function';if(ranged)current.source=blob;const data=ranged?null:await blob.arrayBuffer();if(book.format==='PDF'){current.pdf=await loadPdf(data,{source:ranged?blob:null});current.count=current.pdf.numPages;}else if(book.format==='EPUB'){if(typeof ThingsArchiveLib==='undefined')throw new Error('The EPUB engine did not load. Install the latest AnF Books update.');current.epub=ReaderCore.epub(data);current.count=current.epub.chapters.length;}else{const decoded=ReaderCore.decodeText(data);
      // A plain-text import is cleaned before it is stored, so page numbers,
      // running headers, web addresses and citations are never read aloud —
      // and the import says what it skipped, once, on first open. A file
      // that cleans to nothing keeps its original text instead of becoming
      // an empty book.
      let text=decoded,smartSummary='';
      if(typeof ThingsReadAloudSmartImport!=='undefined'&&typeof ThingsReadAloudCleaner!=='undefined'){try{const smart=ThingsReadAloudSmartImport.smartImport(decoded,ThingsReadAloudCleaner);if(smart.text.trim()){text=smart.text;smartSummary=smart.summary;}}catch{}}
      const parts=ReaderCore.textParts(text);current.textChapters=parts.map(p=>p.paras);current.textTitles=parts.map(p=>p.title);current.count=current.textChapters.length;if(smartSummary)current.progress.smartImport=smartSummary;}for(let i=0;i<current.count;i++){const option=document.createElement('option');option.value=i;option.textContent=current.epub?current.epub.chapters[i].title:current.pdf?`Page ${i+1}`:current.textTitles?.[i]||`Part ${i+1}`;q('reader-location').append(option);}current.reentry=current.epub&&book.lastRead>0&&Date.now()-book.lastRead>=14*86400000;await showLocation(current.location,true);
    if(!book.progress?.updated&&current.progress.smartImport)say(current.progress.smartImport);if(current.epub?.skipped)say(`${current.epub.skipped} chapter${current.epub.skipped===1?' was':'s were'} skipped: unsupported XML declarations.`);
    // Restore the per-book narration state: the download status from the last
    // run, and the pronunciation dictionary into its editor. The download
    // row only exists on desktop, where the free voice lives.
    q('narrator-download-row').hidden=!window.ThingsBookDesktop;
    q('narrator-characters-row').hidden=!window.ThingsBookDesktop;
    missingCharacterVoices=new Set();announcedMissingCharacterVoices=new Set();
    renderCharacterVoices();
    const downloadState=current.progress.narrationDownload;
    q('narrator-download-status').textContent=downloadState?(downloadState.state==='complete'?`Offline narration ready: ${downloadState.ready} of ${downloadState.total} passages cached${downloadState.failed?`, ${downloadState.failed} could not be read`:''}.${downloadScanNote(downloadState)}`:downloadState.state==='partial'?`Download stopped: ${downloadState.ready} of ${downloadState.total} passages cached.${downloadScanNote(downloadState)}`:'Downloading narration…'):'';
    q('narrator-download').textContent='Download narration for offline use';
    q('narrator-export-status').textContent='';
    loadPronunciationEntries().then(entries=>{if(session!==current)return;q('narrator-pronunciation').value=entries.map(e=>`${e.word} = ${e.say}`).join('\n');if(entries.length)q('narrator-pronunciation-status').textContent=`${entries.length} pronunciation${entries.length===1?'':'s'} saved. They apply the next time a passage is read.`;}).catch(()=>{});
    window.ThingsSanctuary?.opened(current,book);refreshVoices().catch(()=>{});
    if(current.reentry){
      const markEpoch=epoch;
      await import('./vendor/reader-reentry.mjs').then(m=>{
        if(session===current&&!current.disposing&&epoch===markEpoch)m.mount(book,current,q('reader-dialog'),passages,paragraphize,pageSpan);
      }).catch(()=>{});
      current.reentry=false;
    }
}catch(e){current.failed=true;clearTimeout(current.saveTimer);say(e.message||'This book could not be opened.');q('reader-save-status').textContent='Book could not be opened';throw e;}}


  // Ask about this book: local extractive by default (spoiler-safe, cited);
  // cloud only on explicit opt-in + confirm, Tier A / loopback, key unstored.
  function askChaptersRead() {
    if (!session || session.pdf) return [{ title: 'This page', paras: passages().slice(0, (session?.paragraph || 0) + 1).map(n => n.textContent || '') }];
    const chapters = [];
    for (let ch = 0; ch <= session.location; ch++) {
      let paras = [];
      if (ch === session.location) paras = passages().slice(0, (session.paragraph || 0) + 1).map(n => n.textContent || '');
      else if (session.textChapters?.[ch]) paras = session.textChapters[ch];
      else if (session.epub?.chapters?.[ch]) {
        const urls = [];
        try { paras = [...ReaderCore.safeChapter(session.epub.chapters[ch], session.epub.files, urls).querySelectorAll('p,h1,h2,h3,h4,li,blockquote,pre')].filter(n => n.textContent.trim() && !n.querySelector('p,li,blockquote,pre')).map(n => n.textContent || ''); }
        catch { paras = []; } finally { for (const u of urls) URL.revokeObjectURL(u); }
      }
      chapters.push({ title: session.epub?.chapters?.[ch]?.title || `Chapter ${ch + 1}`, paras });
    }
    return chapters;
  }
  let lastAsk = null;
  function askLocal() {
    const question = q('ask-question').value.trim();
    if (!question) { say('Type a question about this book first.'); return null; }
    lastAsk = { question, ...window.ThingsAskBook.extractive(askChaptersRead(), question) };
    q('ask-answer').textContent = lastAsk.answer;
    return lastAsk;
  }
  function wireAsk() {
    const ai = window.ThingsRadar?.aiControls(localStorage);
    if (ai) { const b=q('reader-ask'); if (b) b.hidden = !ai.askLocal && !ai.askCloud; const l=q('ask-local'); if (l) l.hidden = !ai.askLocal; const d=q('ask-panel')?.querySelector('details'); if (d) d.hidden = !ai.askCloud; if (!ai.askLocal && !ai.askCloud) { const p=q('ask-panel'); if (p) p.hidden=true; return; } }
    const panel = q('ask-panel'); if (!panel || panel.dataset.wired) return; panel.dataset.wired = '1';
    q('reader-ask').onclick = () => { panel.hidden = !panel.hidden; q('reader-ask').setAttribute('aria-expanded', String(!panel.hidden)); if (!panel.hidden) q('ask-question').focus(); };
    q('ask-local').onclick = askLocal;
    q('ask-question').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); askLocal(); } };
    q('ask-cloud').onclick = async () => {
      const clearCloud = () => { q('ask-key').value = ''; q('ask-cloud-optin').checked = false; };
      if (!q('ask-cloud-optin').checked) { clearCloud(); say('Tick the opt-in first — cloud is never the default.'); return; }
      const local = askLocal(); if (!local) { clearCloud(); return; }
      if (!local.citations.length) { clearCloud(); say('No cited passages to send — cloud ask needs a local match first.'); return; }
      let host = 'the endpoint you entered'; try { host = new URL(q('ask-endpoint').value).hostname; } catch {}
      if (!confirm(`Send the cited passages and your question to ${host}, using your own key? Nothing else from the book is sent.`)) { clearCloud(); return; }
      try {
        const answer = await window.ThingsAskBook.askCloud({ endpoint: q('ask-endpoint').value, key: q('ask-key').value, model: q('ask-model').value, question: local.question, citations: local.citations });
        q('ask-answer').textContent = `${answer}\n\nLocal citations: ${local.citations.map(c => c.title).join(', ') || 'none'}`;
      } catch (e) { say(e.message || 'Cloud ask failed. Your local answer still stands.'); }
      finally { clearCloud(); }
    };
  }
  function findEarlierMentions(name, loc = session?.location) {
    if (!session || !name) return [];
    const target = String(name).toLowerCase();
    const results = [];
    const maxLoc = typeof loc === "number" ? loc : (session.location || 0);
    const getParas = (ch) => {
      if (session.textChapters && session.textChapters[ch]) return session.textChapters[ch];
      if (session.epub && session.epub.chapters && session.epub.chapters[ch]) {
        try {
          const urls = [];
          const host = ReaderCore.safeChapter(session.epub.chapters[ch], session.epub.files, urls);
          const paras = [...host.querySelectorAll('p,h1,h2,h3,h4,li,blockquote,pre')].filter(n => n.textContent.trim() && !n.querySelector('p,li,blockquote,pre')).map(n => n.textContent || '');
          for (const u of urls) URL.revokeObjectURL(u);
          return paras;
        } catch { return []; }
      }
      return [];
    };
    for (let ch = 0; ch <= maxLoc && results.length < 3; ch++) {
      const paras = ch === maxLoc ? passages().map(n => n.textContent || '') : getParas(ch);
      const limit = ch === maxLoc ? (session.paragraph || 0) : paras.length;
      for (let p = 0; p < limit && results.length < 3; p++) {
        const text = paras[p] || '';
        if (text.toLowerCase().includes(target)) {
          results.push({ chapter: ch, passage: p, text: text.slice(0, 200) });
        }
      }
    }
    return results;
  }

  function makeQuoteCard(highlight) {
    if (!highlight || !session) return null;
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0a2f1e'; // deep green
    ctx.fillRect(0, 0, 800, 400);
    ctx.fillStyle = '#d4af37'; // gold accent
    ctx.fillRect(0, 0, 800, 8);
    ctx.fillStyle = '#ffffff';
    ctx.font = '24px serif';
    const quote = (highlight.text || '').slice(0, 180);
    const lines = []; let line = '';
    for (const word of quote.split(/\s+/)) { if ((line + ' ' + word).trim().length > 40 && line) { lines.push(line); line = word; } else line = (line + ' ' + word).trim(); }
    if (line) lines.push(line);
    lines.slice(0, 7).forEach((l, i) => ctx.fillText(l, 40, 80 + i * 32));
    ctx.font = '18px sans-serif';
    ctx.fillStyle = '#d4af37';
    const title = session.title || 'Untitled';
    const author = session.author || 'Unknown author';
    let credit = title + ' — ' + author; while (credit.length > 4 && ctx.measureText && ctx.measureText(credit).width > 720) credit = credit.slice(0, -2); if (credit !== title + ' — ' + author) credit += '…'; ctx.fillText(credit, 40, 340);
    return new Promise(resolve => {
      canvas.toBlob(blob => resolve(blob), 'image/png');
    });
  }

  function renderPassageNoteControls(nodes) {
    q('reader-content')?.querySelectorAll('.passage-note-wrap').forEach(n => n.remove());
    if (!session || !nodes) return;
    nodes.forEach((node, idx) => {
      const notes = (session.highlights || []).filter(h => h.location === session.location && h.paragraph === idx && (h.note || window.ThingsRadar?.commentaryOf(h).length));
      if (!notes.length) return;
      const wrap = document.createElement('div'); wrap.className = 'passage-note-wrap'; wrap.style.cssText='position:relative;text-align:right;margin:-.5em 0 .6em';
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'passage-note-btn secondary';
      btn.textContent = notes.length > 1 ? `Notes (${notes.length})` : 'Note';
      btn.setAttribute('aria-label', 'Open note for this passage'); btn.setAttribute('aria-expanded', 'false');
      const panel = document.createElement('div'); panel.className = 'passage-note-panel'; panel.hidden = true; panel.style.cssText='position:absolute;right:0;z-index:6;background:var(--paper,#fff);color:var(--ink,#243b33);border:1px solid currentColor;border-radius:.5rem;padding:.5rem;max-width:min(384px,90vw);text-align:left';
      notes.forEach((n, i) => { if (n.note) { const line = document.createElement('p'); line.textContent = notes.length > 1 ? `${i+1}. ${n.note}` : n.note; panel.append(line); } for (const c of window.ThingsRadar?.commentaryOf(n) || []) { const line = document.createElement('p'); line.className='passage-commentary-line'; line.textContent = (window.ThingsRadar.ROLES[c.role] || c.role) + ': ' + c.text; panel.append(line); } });
      const close = document.createElement('button'); close.type='button'; close.className='secondary'; close.textContent='Close note';
      close.onclick = (e) => { e.stopPropagation(); panel.hidden = true; btn.setAttribute('aria-expanded','false'); btn.focus(); };
      panel.append(close);
      btn.onclick = (e) => { e.stopPropagation(); panel.hidden = !panel.hidden; btn.setAttribute('aria-expanded', String(!panel.hidden)); };
      wrap.append(btn, panel); node.after(wrap);
    });
  }
  function seekPassageAudio({owner,location,paragraph,voice,text,offset}){
    const active=passageAudio;
    if(!active||!session||session!==owner||session.disposing||active.session!==session||active.player!==audio||active.epoch!==speechEpoch||!playing||selectionNarration||
      location!==session.location||paragraph!==session.paragraph||active.location!==location||active.paragraph!==paragraph||active.chunk!==session.narrationChunk||
      voice!==spokenVoice()||voice!==active.voice||text!==active.text||passages()[paragraph]?.textContent!==text||
      !Number.isFinite(offset)||audio.ended)return false;
    const at=window.PassageTimeline?.existingAudioTime(active,offset,audio);
    if(at==null)return false;
    audio.currentTime=at;captureListening();scheduleSave();return true;
  }
  return {init,open,close,stop,active:()=>!!session,isSpeaking:()=>playing&&!paused,context:()=>session,narrationState:()=>({playing,paused,sleepDeadline,sleepTotal}),inspectPdf:(data,signal,source)=>loadPdf(data,{signal,prompt:false,source}),pdfEngine,volumeChanged,seekSeconds,seekPassageAudio,togglePlayback:playPause,narrationPlace:()=>session&&playing?{...bookmarkNarrationPlace(),location:session.location,paragraph:session.paragraph}:null,resumeAt:async(item)=>{await jumpToSavedPlace(item);await playPause();},canSeek:()=>!!audio&&Number.isFinite(audio.duration),seekFraction:fraction=>{if(!audio)return false;const at=window.ListeningCore?.seekTime(fraction,audio.duration);if(at==null)return false;audio.currentTime=at;captureListening();scheduleSave();return true;},audioState:()=>audio?{src:audio.currentSrc||audio.src||'',duration:audio.duration,currentTime:audio.currentTime,blob:audioBlob}:null,queueChapter:()=>{if(!session)return[];session.chapterQueue=window.ListeningCore?.queueAdd(session.chapterQueue,session.location,session.count)||[];scheduleSave();return session.chapterQueue;},chapterQueue:()=>session?[...(session.chapterQueue||[])]:[],clearQueue:()=>{if(session){session.chapterQueue=[];scheduleSave();}},offerIntent,remember:scheduleSave,flush:async()=>{if(session){progress();await persist(session);}},relayout:applyLayout,annotationsChanged:()=>{renderNotes();renderPassageNoteControls(passages());scheduleSave();},seek:async(index)=>{const resume=playing&&!paused;stop();setPassage(Number(index));if(resume)await playPause();},jump:async(location,paragraph=0)=>{markReturnPoint();stop();await showLocation(location);setPassage(paragraph);revealPassage(passages()[session.paragraph]);showReturnButton();},speakSelection:async(text)=>{if(!session||!text)return;stop();selectionNarration=String(text).slice(0,20000);playing=true;paused=false;q('narrator-play').textContent='Ⅱ Pause';await refreshVoices();setSleep();await speakCurrent();}};
})();
