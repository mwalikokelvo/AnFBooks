'use strict';
/* An explicitly selected local, plain-text WebVTT transcript. Timing is
 * supplied by its author, not inferred or verified against the recording. */
const ThingsAudiobookFindLine = (() => {
  const MAX_BYTES = 2 * 1024 * 1024, MAX_CUES = 10000, MAX_RESULTS = 50;
  const stamp = /^((?:\d{2,4}:)?[0-5]\d:[0-5]\d\.\d{3})$/;
  function seconds(value) {
    if (!stamp.test(value)) return NaN;
    return value.split(':').reduce((total, part) => total * 60 + Number(part), 0);
  }
  function parse(source, duration) {
    if (typeof source !== 'string' || source.length > MAX_BYTES || !Number.isFinite(duration) || duration <= 0)
      throw new Error('Choose a local transcript up to 2 MB for an audiobook with a known duration.');
    const blocks = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trimEnd().split(/\n[ \t]*\n+/);
    const header = blocks.shift() || '';
    if (!/^WEBVTT(?:[ \t][^\n]*)?(?:\n|$)/.test(header) || header.includes('-->') || source.includes('\0'))
      throw new Error('This is not a supported WebVTT transcript.');
    const cues = [];
    for (const block of blocks) {
      const lines = block.trim().split('\n');
      if (!lines[0] || /^(?:NOTE(?:[ \t]|$)|STYLE$|REGION$)/.test(lines[0])) continue;
      const first = lines.shift();
      const timing = first.includes('-->') ? first : lines.shift();
      const pair = /^(\S+)[ \t]+-->[ \t]+(\S+)(?:[ \t]+[^>\n]+)?$/.exec(timing || '');
      const start = seconds(pair?.[1] || ''), end = seconds(pair?.[2] || ''), text = lines.join('\n').trim();
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || end > duration ||
          (cues.length && start < cues[cues.length - 1].start) || !text || text.length > 4000 || cues.length >= MAX_CUES)
        throw new Error('Transcript timing or cue text is invalid, too large, or outside this audiobook.');
      cues.push({start, end, text});
    }
    if (!cues.length) throw new Error('No timed text cues were found in this transcript.');
    return cues;
  }
  const fold = value => value.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  function find(cues, query) {
    const needle = fold(String(query || '').slice(0, 200)), matches = [];
    let count = 0;
    if (needle) for (const cue of cues) if (fold(cue.text).includes(needle)) {
      count++;
      if (matches.length < MAX_RESULTS) matches.push(cue);
    }
    return {count, matches};
  }
  function timestamp(at) {
    const ms = Math.round(at * 1000), h = Math.floor(ms / 3600000),
      m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60;
    return (h ? h + ':' : '') + String(m).padStart(2, '0') + ':' +
      String(s).padStart(2, '0') + '.' + String(ms % 1000).padStart(3, '0');
  }
  function open({host, audio, active}) {
    const el = (tag, content, cls) => {
      const node = document.createElement(tag);
      if (content) node.textContent = content;
      if (cls) node.className = cls;
      return node;
    };
    const section = el('section'); section.id = 'audiobook-find-line';
    section.setAttribute('aria-label', 'Find a line');
    const heading = el('h4', 'Find a line');
    const intro = el('p', 'Choose your own matching plain-text WebVTT transcript (cue styling is not applied). Cue times are supplied by the transcript, not checked against the spoken words. Text and searches stay here until you close this player.', 'fine');
    const file = el('input'); file.type = 'file'; file.accept = '.vtt,text/vtt'; file.id = 'audiobook-find-transcript';
    const fileLabel = el('label', 'Local timed transcript'); fileLabel.htmlFor = file.id;
    const query = el('input'); query.type = 'search'; query.maxLength = 200; query.autocomplete = 'off'; query.id = 'audiobook-find-query';
    const queryLabel = el('label', 'Words to find'); queryLabel.htmlFor = query.id;
    const search = el('button', 'Find', 'secondary'), reset = el('button', 'Clear transcript', 'secondary');
    search.type = reset.type = 'button';
    const status = el('p', '', 'fine'); status.setAttribute('role', 'status');
    const results = el('div'); results.id = 'audiobook-find-results';
    section.append(heading, intro, fileLabel, file, queryLabel, query, search, reset, status, results);
    let cues = [], revision = 0, resultsRevision = 0;
    const clearResults = () => { resultsRevision++; results.replaceChildren(); };
    const say = msg => { if (active()) status.textContent = msg; };
    const clear = () => {
      revision++; cues = []; file.value = query.value = ''; query.disabled = search.disabled = true;
      clearResults(); status.textContent = '';
    };
    clear();
    reset.onclick = () => { if (active()) { clear(); say('Transcript cleared.'); } };
    file.onchange = async () => {
      if (!active()) return;
      const chosen = file.files?.[0]; clear();
      const mine = revision;
      if (!chosen) return;
      if (!Number.isSafeInteger(chosen.size) || chosen.size <= 0 || chosen.size > MAX_BYTES) {
        say('Choose a WebVTT transcript up to 2 MB.'); return;
      }
      say('Reading your transcript on this device…');
      try {
        const source = await chosen.text();
        if (revision !== mine || !active()) return;
        cues = parse(source, audio.duration);
        query.disabled = search.disabled = false;
        say(cues.length + ' timed cues. Type a phrase to find.');
      } catch (error) {
        if (revision === mine && active()) say('Transcript could not be used. Check its WebVTT format, size and times against this audiobook.');
      }
    };
    query.oninput = () => { clearResults(); say('Tap Find to search.'); };
    function searchNow() {
      if (!active() || !cues.length) return;
      clearResults();
      const mine = resultsRevision, {matches, count} = find(cues, query.value);
      if (!query.value.trim()) { say('Type a word or phrase to find.'); return; }
      say(count ? count + ' matching cue' + (count === 1 ? '' : 's') + (count > matches.length ? ' (first ' + matches.length + ' shown).' : '.') : 'No matching cues.');
      for (const cue of matches) {
        const row = el('div'), jump = el('button', 'Go to ' + timestamp(cue.start), 'secondary');
        jump.type = 'button';
        jump.onclick = () => {
          if (!active() || mine !== resultsRevision || !Number.isFinite(audio.duration) || cue.end > audio.duration) return;
          // Seek only. A paused player stays paused.
          try { audio.currentTime = cue.start; }
          catch { say('This player could not seek to that transcript time.'); return; }
          say('Seek requested at ' + timestamp(cue.start) + ' from your transcript.');
        };
        row.append(jump, el('p', cue.text, 'fine')); results.append(row);
      }
    }
    search.onclick = searchNow;
    query.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); searchNow(); } };
    host.append(section);
    return {clear() { clear(); section.remove(); }};
  }
  return Object.freeze({parse, find, timestamp, open});
})();
if (typeof module !== 'undefined') module.exports = ThingsAudiobookFindLine;
if (typeof window !== 'undefined') window.ThingsAudiobookFindLine = ThingsAudiobookFindLine;
