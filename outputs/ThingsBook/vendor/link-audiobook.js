'use strict';
/* Add by link — the re-voice shelf.
 *
 * Studied Dec 27, 2026 from a short video pitching a free Audible clone:
 * paste a YouTube link of a book, transcribe it, re-read it with a local
 * AI voice, keep it forever in a library with Read & Listen, speed, car
 * mode, timer and clips. The pattern is adopted; the rip is not. The
 * books shown in that video are in copyright, and this app never rips,
 * transcribes or re-voices a book the user does not own or may not
 * legally keep. What ships here is the honest front door for the same
 * journey:
 *
 *   paste a link -> plain verdict on what this app can do with it ->
 *   a sealed job on the re-voice shelf (Fetching / Downloading / Ready
 *   states, voice choice recorded with its truth label, clip notes,
 *   car-size controls) -> for public-domain catalog links the book
 *   itself downloads through the existing narrow /catalog proxy into
 *   the normal encrypted import, where the reader's narrator is the
 *   Read & Listen player (speed, sleep timer, follow-text already
 *   there). For everything else the job exports a package for the
 *   user's own computer pipeline (transcribe a recording they own,
 *   render with a labelled clone or pack voice), and the finished
 *   chapter audio comes back through the pre-rendered panel with its
 *   receipt. No speech engine, model or book content ships in here.
 *
 * Jobs (title, link, rights, voice, status, clip notes) are sealed
 * with the library key through the app's vault bridge — never plain
 * storage, never readable while locked. The panel blanks on lock.
 */
const ThingsLinkAudiobookCore = (() => {
  const MAX_JOBS = 50, MAX_URL = 1600, MAX_TITLE = 200, MAX_NOTE = 280;
  const RIGHTS = ['public-domain', 'mine', 'licensed', 'not-sure'];
  const VOICES = ['device', 'pack-preview', 'clone-labelled', 'prerendered-receipt'];
  const STATUSES = ['planned', 'fetching', 'downloading', 'making', 'ready', 'blocked'];
  const NEXT = { planned: ['fetching', 'making', 'blocked'], fetching: ['downloading', 'making', 'blocked'], downloading: ['making', 'ready', 'blocked'], making: ['ready', 'blocked'], ready: [], blocked: ['planned'] };
  const clean = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
  const titleFromSlug = slug => clean(decodeURIComponent(String(slug || '')).replace(/[-_]+/g, ' ').replace(/\.[a-z0-9]+$/i, ''), MAX_TITLE)
    .replace(/\b\w/g, c => c.toUpperCase());

  // What a pasted link is, and what this app may do with it. Fetchable
  // means the exact URL shape the /catalog proxy already allowlists;
  // anything else is never fetched from here.
  function classify(raw) {
    const text = clean(raw, MAX_URL + 1);
    if (!text) return { kind: 'empty', verdict: 'Paste a link first.' };
    if (text.length > MAX_URL) return { kind: 'invalid', verdict: 'That link is too long to use here.' };
    let u; try { u = new URL(text); } catch { return { kind: 'invalid', verdict: 'That does not look like a link. Paste the full address, starting with https://' }; }
    if (u.username || u.password) return { kind: 'invalid', verdict: 'Links with a password inside them are refused. Paste the plain page link.' };
    if (u.protocol !== 'https:') return { kind: 'invalid', verdict: 'Only https links are used here, so nothing travels in the clear.' };
    const host = u.hostname.toLowerCase().replace(/^www\./, ''), path = u.pathname;
    const base = { url: u.href, host };
    if (/(^|\.)youtube\.com$/.test(host) || host === 'youtu.be' || host === 'music.youtube.com')
      return { ...base, kind: 'youtube', source: 'YouTube', fetchable: false,
        verdict: 'This app does not rip or transcribe YouTube videos. Most book videos there are in copyright, and copying one is not a free Audible — it is someone else\'s book.' };
    if (/(^|\.)(audible|amazon|kobo|apple)\.[a-z.]+$/.test(host) && /(audible|audiobook|dp\/|gp\/product)/i.test(u.href))
      return { ...base, kind: 'store', source: 'Book store', fetchable: false,
        verdict: 'Store audiobooks stay in the store app that sold them. This app does not strip their protection or copy them out.' };
    if (host === 'librivox.org')
      return { ...base, kind: 'librivox', source: 'LibriVox', fetchable: false, title: titleFromSlug(path.split('/').filter(Boolean).pop()),
        verdict: 'LibriVox is free human narration of public-domain books. Open the title page there and download its chapters yourself, or re-voice the same public-domain text here in a voice you choose.' };
    if (host === 'gutenberg.org') {
      const page = path.match(/^\/ebooks\/([1-9]\d{0,6})(?:\.(?:epub(?:\.(?:images|noimages))?|epub3\.images|txt\.utf-8))?$/);
      if (page) return { ...base, kind: 'gutenberg', source: 'Project Gutenberg', fetchable: true, id: page[1],
        downloadUrl: 'https://www.gutenberg.org/ebooks/' + page[1] + '.epub.images', format: 'EPUB', title: 'Gutenberg book #' + page[1],
        verdict: 'Public domain in the USA. This book can download straight into your encrypted library, then the reader reads it aloud in your chosen voice — Read & Listen, speed and sleep timer included.' };
      return { ...base, kind: 'gutenberg', source: 'Project Gutenberg', fetchable: false,
        verdict: 'Open the book page on Project Gutenberg and paste its ebook link (the one ending in the book number) to download it here.' };
    }
    if (host === 'standardebooks.org') {
      if (/^\/ebooks\/[a-z0-9-]+\/[a-z0-9-]+(?:\/[a-z0-9-]+)?\/downloads\/[a-z0-9_-]+\.epub$/.test(path) && u.search === '?source=download')
        return { ...base, kind: 'standard-ebooks', source: 'Standard Ebooks', fetchable: true, downloadUrl: u.href, format: 'EPUB',
          title: titleFromSlug(path.split('/')[3]),
          verdict: 'Public domain, carefully typeset. This edition can download straight into your encrypted library for Read & Listen.' };
      const page = path.match(/^\/ebooks\/([a-z0-9-]+)\/([a-z0-9-]+)/);
      return { ...base, kind: 'standard-ebooks', source: 'Standard Ebooks', fetchable: false,
        title: page ? titleFromSlug(page[2]) : '',
        verdict: 'Open this title on Standard Ebooks, copy its EPUB download link, and paste that here — or find the same book in Free book catalogs.' };
    }
    if (host === 'archive.org') {
      const item = path.match(/^\/(?:details|download)\/([A-Za-z0-9][A-Za-z0-9._-]{0,100})(?:\/|$)/);
      if (item) return { ...base, kind: 'archive', source: 'Internet Archive', fetchable: true, id: item[1],
        downloadUrl: 'https://archive.org/download/' + item[1] + '/' + item[1] + '_djvu.txt', format: 'TXT',
        title: titleFromSlug(item[1]),
        verdict: 'The Archive holds public-domain scans and in-copyright lending side by side. Only download the text here if this item is public domain or openly licensed — say so in the rights choice below.' };
      return { ...base, kind: 'archive', source: 'Internet Archive', fetchable: false,
        verdict: 'Paste the item page link (archive.org/details/…) for a public-domain scan.' };
    }
    if (/\.(mp3|m4b|m4a|ogg|opus|wav)$/i.test(path))
      return { ...base, kind: 'direct-audio', source: 'Audio file link', fetchable: false, title: titleFromSlug(path.split('/').pop()),
        verdict: 'An audio file link is not fetched from here. If the recording is yours or public domain, save the file and add it through the pre-rendered audiobook panel, or transcribe it on your own computer and re-voice the text.' };
    if (/\.(epub|txt|pdf|md)$/i.test(path))
      return { ...base, kind: 'direct-text', source: 'Book file link', fetchable: false, title: titleFromSlug(path.split('/').pop()),
        verdict: 'Book files from unknown sites are not fetched from here. If you may legally keep it, save the file yourself and use Add books — then Read & Listen works on it like any library book.' };
    return { ...base, kind: 'unknown', source: host, fetchable: false,
      verdict: 'This link is not a source this app can fetch from. The routes below still work: a public-domain edition, a copy you own, or a recording you made.' };
  }

  const VOICE_TRUTH = {
    device: 'Device voice — named as a device voice, reads in the reader today.',
    'pack-preview': 'Pack voice — original samples are preview only in this app; full narration is pre-rendered on your computer, never a substitute wearing the pack name.',
    'clone-labelled': 'Labelled clone — rendered on your own computer and always labelled a clone, never the original.',
    'prerendered-receipt': 'Pre-rendered with receipt — chapter audio made on your computer; the app names the narrator only when the receipt matches the exact bytes.'
  };

  // The honest route list for one link + rights + voice choice.
  function plan(found, rights, voice) {
    const r = RIGHTS.includes(rights) ? rights : 'not-sure';
    const v = VOICES.includes(voice) ? voice : 'device';
    const steps = [];
    if (found.fetchable && (found.kind !== 'archive' || r === 'public-domain' || r === 'licensed'))
      steps.push({ id: 'download', label: 'Download into my library', detail: 'Through the catalog connection you allow for this visit; encrypted on import like every book.' });
    if (found.kind === 'archive' && r !== 'public-domain' && r !== 'licensed')
      steps.push({ id: 'rights-first', label: 'Confirm the rights first', detail: 'Choose public domain or openly licensed above only if this Archive item really is. Lending copies are never downloaded here.' });
    if (found.kind === 'youtube' || found.kind === 'store' || found.kind === 'unknown' || r === 'not-sure') {
      steps.push({ id: 'find-pd', label: 'Find a public-domain edition', detail: 'Search Free book catalogs (Gutenberg, Standard Ebooks, LibriVox for human narration) — many classics are free and legal to re-voice.' });
      steps.push({ id: 'own-copy', label: 'Use a copy you own', detail: 'A DRM-free ebook or recording you own imports through Add books and reads aloud with Read & Listen.' });
    }
    if (r === 'mine' || found.kind === 'direct-audio')
      steps.push({ id: 'own-recording', label: 'Transcribe your own recording on your computer', detail: 'Export the job package below; transcription and re-voicing run on your machine, and finished chapters return with a receipt.' });
    steps.push({ id: 'voice', label: 'Voice: ' + v.replace(/-/g, ' '), detail: VOICE_TRUTH[v] });
    steps.push({ id: 'keep', label: 'Keep it forever, offline', detail: 'Downloaded books and pre-rendered chapters live encrypted on this device; no credits, no expiry, no account.' });
    return steps;
  }

  function normalizeUrl(raw) {
    try { const u = new URL(clean(raw, MAX_URL)); u.hash = ''; return u.href; } catch { return clean(raw, MAX_URL); }
  }
  function makeJob(input, now) {
    const found = classify(input && input.url);
    if (found.kind === 'empty' || found.kind === 'invalid') return { error: found.verdict };
    const rights = RIGHTS.includes(input.rights) ? input.rights : 'not-sure';
    const voice = VOICES.includes(input.voice) ? input.voice : 'device';
    return { job: {
      id: 'job-' + Math.abs([...normalizeUrl(found.url)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)).toString(36) + '-' + (Number(now) || 0).toString(36),
      title: clean(input.title, MAX_TITLE) || found.title || found.source + ' book',
      url: normalizeUrl(found.url), kind: found.kind, source: found.source,
      fetchable: !!found.fetchable, downloadUrl: found.downloadUrl || '', format: found.format || '',
      rights, voice, status: 'planned', created: Number(now) || 0, clips: []
    } };
  }
  function sanitizeJobs(value) {
    if (!Array.isArray(value)) return [];
    const seen = new Set(), jobs = [];
    for (const raw of value.slice(0, MAX_JOBS * 2)) {
      if (!raw || typeof raw !== 'object') continue;
      const made = makeJob({ url: raw.url, title: raw.title, rights: raw.rights, voice: raw.voice }, raw.created);
      if (made.error || seen.has(made.job.url)) continue;
      seen.add(made.job.url);
      const job = made.job;
      job.id = clean(raw.id, 80) || job.id;
      job.status = STATUSES.includes(raw.status) ? raw.status : 'planned';
      job.clips = Array.isArray(raw.clips) ? raw.clips.slice(0, 100)
        .map(c => ({ at: clean(c && c.at, 24), note: clean(c && c.note, MAX_NOTE) }))
        .filter(c => c.note) : [];
      jobs.push(job);
      if (jobs.length >= MAX_JOBS) break;
    }
    return jobs;
  }
  function addJob(jobs, job) {
    const list = sanitizeJobs(jobs);
    if (list.some(j => j.url === job.url)) return { error: 'That link is already on your re-voice shelf.' };
    if (list.length >= MAX_JOBS) return { error: 'The shelf holds ' + MAX_JOBS + ' jobs. Finish or remove one first.' };
    return { jobs: [job, ...list] };
  }
  function advance(job, to) {
    if (!job || !STATUSES.includes(to)) return { error: 'Unknown status.' };
    if (job.status === to) return { job };
    if (!(NEXT[job.status] || []).includes(to))
      return { error: 'A ' + job.status + ' job cannot jump to ' + to + '. Move it one honest step at a time.' };
    return { job: { ...job, status: to } };
  }
  function addClip(job, at, note) {
    const text = clean(note, MAX_NOTE);
    if (!text) return { error: 'Write the clip note first.' };
    if ((job.clips || []).length >= 100) return { error: 'This job already holds 100 clip notes.' };
    return { job: { ...job, clips: [...(job.clips || []), { at: clean(at, 24), note: text }] } };
  }
  // Package for the user's own computer pipeline. Carries the link and
  // choices only — never book text, audio or library data.
  function jobPackage(job) {
    return JSON.stringify({
      schema: 'anf-link-audiobook-job/1', title: job.title, source: job.source, url: job.url,
      rights: job.rights, voice: job.voice, voiceTruth: VOICE_TRUTH[job.voice] || '',
      steps: [
        'Only use a copy you own, made, or may legally keep (public domain / openly licensed).',
        'Transcribe your own recording locally if that is the route; never rip a store or video copy.',
        'Render chapters with the chosen voice; label any clone as a clone.',
        'Bring finished chapter audio back through the pre-rendered panel with its receipt.'
      ],
      clips: job.clips || []
    }, null, 2);
  }
  return Object.freeze({ classify, plan, makeJob, sanitizeJobs, addJob, advance, addClip, jobPackage, normalizeUrl, VOICE_TRUTH, RIGHTS, VOICES, STATUSES, MAX_JOBS });
})();
if (typeof module !== 'undefined') module.exports = ThingsLinkAudiobookCore;

if (typeof document !== 'undefined') window.ThingsLinkAudiobook = (() => {
  const C = ThingsLinkAudiobookCore;
  const host = document.getElementById('link-audiobook');
  if (!host) return { refresh() {} };
  let jobs = [], loaded = false, busyJob = '', carMode = false, built = false, generation = 0, formRevision = 0;
  const status = el('p', 'fine'); status.setAttribute('role', 'status');
  const say = text => { status.textContent = text; };

  async function persist(next, report = say) {
    const store = window.ThingsLinkJobsStore;
    if (!store) { report('Preview only: the sealed library store is unavailable, so nothing was saved.'); return false; }
    const gen = generation;
    try { await store.save(next); if (gen !== generation) return false; jobs = next; return true; }
    catch { report('Could not save to the sealed shelf. Unlock your library and try again.'); return false; }
  }
  async function download(job) {
    if (busyJob) { say('Finish the current download first.'); return; }
    if (!['public-domain', 'licensed', 'mine'].includes(job.rights)) { say('Confirm your rights in this book first — remove the job and add it again with a public-domain, openly-licensed, or mine choice. A link shape alone is not proof, and lending copies are never downloaded here.'); return; }
    if (!consent.checked) { say('Allow the catalog connection for this visit first. Nothing has been sent.'); consent.focus(); return; }
    if (typeof busy !== 'undefined' && busy) { say('Finish the current save first.'); return; }
    const gen = generation;
    busyJob = job.id; say('Downloading ' + job.title + '…');
    try {
      const response = await fetch('/catalog?url=' + encodeURIComponent(job.downloadUrl), { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' });
      if (!response.ok) throw new Error('unavailable');
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (gen !== generation) { say('That download was stopped when the library locked. Nothing was imported.'); return; }
      if (!bytes.length || bytes.length > 32 * 1024 * 1024) throw new Error('size');
      if (job.format === 'EPUB' && (bytes[0] !== 0x50 || bytes[1] !== 0x4b)) throw new Error('not epub');
      const file = new File([bytes], 'link-book.' + job.format.toLowerCase(),
        { type: job.format === 'EPUB' ? 'application/epub+zip' : 'text/plain' });
      openUpload([file]);
      document.getElementById('book-title').value = job.title;
      const receipt = await upload({ preventDefault() {} });
      if (gen !== generation) { say('The library locked during import, so this job was not marked ready.'); return; }
      // Authoritative receipt only: a blank error line is not proof a
      // book was saved (storage-confirmation decline and busy returns
      // save nothing). Ready requires a committed or duplicate count.
      if (!receipt || (receipt.saved < 1 && receipt.skipped < 1)) {
        const importError = document.getElementById('upload-error');
        const detail = importError && importError.textContent.trim() ? ': ' + importError.textContent.trim() : ' \u2014 the import did not confirm a saved book.';
        say('The book downloaded but was not saved to your library' + detail + ' This job was not marked ready.');
        return;
      }
      let readyJob = C.advance(job, 'ready').job;
      if (!readyJob) {
        const via = C.advance(job.status === 'planned' ? { ...job, status: 'fetching' } : job, 'downloading');
        if (via.job) readyJob = C.advance(via.job, 'ready').job;
      }
      if (!readyJob) { say(job.title + ' is in your library, but this job cannot move to ready from "' + job.status + '", so its shelf status was left unchanged.'); return; }
      if (!await persist(jobs.map(j => j.id === job.id ? readyJob : j))) {
        say(job.title + ' is in your library, but the shelf could not save the ready status. Unlock your library and mark it ready when the shelf saves again.');
        render();
        return;
      }
      say(job.title + (receipt.saved < 1 ? ' was already in your library. Open it and press Read aloud for Read & Listen.' : ' is in your library. Open it and press Read aloud for Read & Listen.'));
      render();
    } catch { say('That download did not finish. Your library was not changed; try again or open the source page.'); }
    finally { busyJob = ''; }
  }

  const linkInput = el('input'); linkInput.type = 'url'; linkInput.maxLength = 1600;
  linkInput.placeholder = 'Paste a book link — Gutenberg, Standard Ebooks, LibriVox, Archive, or a video you wish were a book…';
  linkInput.setAttribute('aria-label', 'Paste a book link');
  const titleInput = el('input'); titleInput.maxLength = 200; titleInput.placeholder = 'Title (optional)';
  titleInput.setAttribute('aria-label', 'Book title, optional');
  const rights = el('select'); rights.setAttribute('aria-label', 'Your rights in this book');
  for (const [v, label] of [['not-sure', 'Rights: not sure'], ['public-domain', 'Public domain'], ['mine', 'Mine — I made or own this copy'], ['licensed', 'Openly licensed']]) {
    const o = el('option', '', label); o.value = v; rights.append(o);
  }
  const voice = el('select'); voice.setAttribute('aria-label', 'Narration voice choice');
  for (const [v, label] of [['device', 'Device voice (reads today)'], ['pack-preview', 'Pack voice (preview here, render on computer)'], ['clone-labelled', 'Labelled clone (render on computer)'], ['prerendered-receipt', 'Pre-rendered with receipt']]) {
    const o = el('option', '', label); o.value = v; voice.append(o);
  }
  const consent = el('input'); consent.type = 'checkbox';
  const consentLabel = el('label', 'catalog-consent'); consentLabel.append(consent, document.createTextNode(' Allow catalog connections for this visit (only the link you download is contacted)'));
  const verdict = el('div', 'link-verdict');
  const checkBtn = el('button', 'secondary', 'Check this link'); checkBtn.type = 'button';
  const addBtn = el('button', 'primary', 'Add to re-voice shelf'); addBtn.type = 'button';
  const carBtn = el('button', 'secondary', 'Car mode'); carBtn.type = 'button'; carBtn.setAttribute('aria-pressed', 'false');
  carBtn.onclick = () => { carMode = !carMode; carBtn.setAttribute('aria-pressed', String(carMode)); host.classList.toggle('link-car-mode', carMode); };
  function showVerdict() {
    const found = C.classify(linkInput.value);
    verdict.replaceChildren();
    if (found.kind === 'empty') { say(found.verdict); return null; }
    verdict.append(el('h3', '', found.source ? found.source + ' link' : 'That link'), el('p', '', found.verdict));
    const list = el('ol', 'link-plan');
    for (const step of C.plan(found, rights.value, voice.value)) {
      const li = el('li'); li.append(el('strong', '', step.label), document.createTextNode(' — ' + step.detail)); list.append(li);
    }
    verdict.append(list);
    return found;
  }
  linkInput.oninput = titleInput.oninput = () => { formRevision++; };
  checkBtn.onclick = () => { formRevision++; return showVerdict(); };
  rights.onchange = voice.onchange = () => { formRevision++; if (linkInput.value.trim()) showVerdict(); };
  addBtn.onclick = async () => {
    const draft = { url: linkInput.value, title: titleInput.value, rights: rights.value, voice: voice.value };
    const gen = generation, revision = ++formRevision;
    const isCurrent = () => built && gen === generation && revision === formRevision &&
      linkInput.value === draft.url && titleInput.value === draft.title && rights.value === draft.rights && voice.value === draft.voice;
    const made = C.makeJob(draft, Date.now());
    if (made.error) { say(made.error); return; }
    const added = C.addJob(jobs, made.job);
    if (added.error) { say(added.error); return; }
    if (await persist(added.jobs, text => { if (isCurrent()) say(text); })) {
      if (isCurrent()) {
        say(made.job.title + ' is on your re-voice shelf, sealed with your library key.');
        linkInput.value = ''; titleInput.value = ''; verdict.replaceChildren();
      }
      if (built && gen === generation) render();
    }
  };

  const shelf = el('div', 'link-shelf');
  const nowMaking = el('div', 'link-now');
  function render() {
    shelf.replaceChildren(); nowMaking.replaceChildren();
    const active = jobs.find(j => ['fetching', 'downloading', 'making'].includes(j.status)) || jobs.find(j => j.status === 'planned');
    if (active) nowMaking.append(el('strong', '', 'Now making: '), document.createTextNode(active.title + ' · ' + active.status + ' · ' + active.source));
    if (!jobs.length) { shelf.append(el('p', 'fine', 'No jobs yet. Paste a link above — a public-domain classic downloads here and reads aloud in your voice; anything else gets an honest route, never a rip.')); return; }
    for (const job of jobs) {
      const row = el('article', 'link-job');
      row.append(el('h3', '', job.title), el('p', 'fine', job.source + ' · ' + job.status + ' · rights: ' + job.rights.replace(/-/g, ' ') + ' · voice: ' + job.voice.replace(/-/g, ' ')));
      const actions = el('div', 'link-job-actions');
      if (job.fetchable && job.status !== 'ready' && ['public-domain', 'licensed', 'mine'].includes(job.rights)) {
        const dl = el('button', 'primary', 'Download into my library'); dl.type = 'button'; dl.onclick = () => download(job); actions.append(dl);
      }
      const open = el('a', 'secondary', 'Open source'); open.href = job.url; open.target = '_blank'; open.rel = 'noopener noreferrer'; actions.append(open);
      for (const to of ['making', 'ready', 'blocked', 'planned']) {
        if (C.advance(job, to).job && job.status !== to) {
          const b = el('button', 'secondary', to === 'ready' ? 'Mark ready (manual status only)' : 'Mark ' + to); b.type = 'button';
          b.onclick = async () => { const moved = C.advance(job, to); if (moved.job && await persist(jobs.map(j => j.id === job.id ? moved.job : j))) render(); };
          actions.append(b);
        }
      }
      const pkg = el('button', 'secondary', 'Export job package'); pkg.type = 'button';
      pkg.onclick = () => {
        const blob = new Blob([C.jobPackage(job)], { type: 'application/json' });
        const a = el('a'); a.href = URL.createObjectURL(blob); a.download = 'link-audiobook-job.json'; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      };
      actions.append(pkg);
      const del = el('button', 'secondary', 'Remove'); del.type = 'button';
      del.onclick = async () => { if (await persist(jobs.filter(j => j.id !== job.id))) { say(job.title + ' removed from the shelf. Books in your library are untouched.'); render(); } };
      actions.append(del);
      row.append(actions);
      const clipRow = el('div', 'link-clip');
      const at = el('input'); at.placeholder = 'Time / chapter'; at.maxLength = 24; at.setAttribute('aria-label', 'Clip time or chapter');
      const note = el('input'); note.placeholder = 'Clip note — a moment to keep'; note.maxLength = 280; note.setAttribute('aria-label', 'Clip note');
      const clipBtn = el('button', 'secondary', '+ Clip'); clipBtn.type = 'button';
      clipBtn.onclick = async () => {
        const made = C.addClip(job, at.value, note.value);
        if (made.error) { say(made.error); return; }
        if (await persist(jobs.map(j => j.id === job.id ? made.job : j))) { say('Clip note kept on this job.'); render(); }
      };
      clipRow.append(at, note, clipBtn); row.append(clipRow);
      if (job.clips && job.clips.length) {
        const ul = el('ul', 'link-clips');
        for (const clip of job.clips) ul.append(el('li', '', (clip.at ? clip.at + ' — ' : '') + clip.note));
        row.append(ul);
      }
      shelf.append(row);
    }
  }

  async function refresh() {
    formRevision++;
    if (!built) { built = true;
      host.append(el('p', 'eyebrow', 'ADD BY LINK'), el('h2', '', 'Re-voice shelf'),
        el('p', 'fine', 'Paste a book link. Public-domain editions download here and read aloud in your chosen voice, yours forever offline. A video or store link gets the legal routes instead — this app never rips someone else\'s book. Jobs are sealed with your library key.'),
        linkInput, titleInput, rights, voice, consentLabel,
        (() => { const row = el('div', 'link-job-actions'); row.append(checkBtn, addBtn, carBtn); return row; })(),
        verdict, status, nowMaking, shelf);
    }
    const store = window.ThingsLinkJobsStore;
    if (!store) { render(); return; }
    const gen = generation;
    try { const next = C.sanitizeJobs(await store.load()); if (gen !== generation) return; jobs = next; loaded = true; }
    catch { jobs = []; built = false; host.replaceChildren(el('p', 'fine', 'The re-voice shelf is sealed. Unlock your library to see it.')); return; }
    render();
  }
  return { refresh, reset() { generation++; jobs = []; loaded = false; busyJob = ''; built = false; host.replaceChildren(); }, _test: () => ({ jobs, loaded }) };
})();
