'use strict';
// The Kevo voice pack: the 18 voices in the pack (13 English, 5 Español) (vendor/voice-pack/, see SOURCES.txt). The recordings
// are samples, not a speech engine. When a local voice model is installed — on Android the
// downloadable Chatterbox Nano model (MIT, about 496 MB once, checksum-pinned, cloned from the
// sample on the phone) or the private voice pack, on desktop the VoicePack folder — a pack voice
// reads in its real voice through the personal-voice engine ("custom:pack-<id>"). Without a model,
// a pack voice falls back — clearly labelled in the reader before narration — to the installed
// device voice (Windows, Android or browser) that best matches its accent and gender; that fallback
// is never presented as the pack voice. "Hear this voice" plays the recording. A pack choice is
// stored as "pack:<id>" and resolved each time narration starts. The pack engine is selectable:
// Auto (Pocket first when installed, else Chatterbox, else the warned device fallback), Pocket, or
// Chatterbox. Choosing an engine that is not installed never silently substitutes the other engine;
// it warns and uses the labelled device fallback, and the picker label names what will speak.
(function () {
  const PROFILES = [
    {id:'owner', pitch:0.85, rate:0.95, name:'Kevo (Young & Deep)', file:'Kevo - Young & deep.mp3', accent:'en', gender:'male'},
    {id:'nath-british-calm', pitch:0.95, rate:0.92, name:'Nath (British & Calm)', file:'Nath - engaging, british and calm.mp3', accent:'en-GB', gender:'male'},
    {id:'burt-deep-smooth', pitch:0.72, rate:0.9, name:'Burt (Deep, Smooth & Clear)', file:'Burt - deep, smooth and clear.mp3', accent:'en-US', gender:'male'},
    {id:'dav-movie-trailer', pitch:0.65, rate:0.85, name:'Dav (Movie Trailer Narrator)', file:'Dav - movie trailer narrator.mp3', accent:'en-US', gender:'male'},
    {id:'cart-rugged', pitch:0.8, rate:0.94, name:'Cart (Rich, Smooth & Rugged)', file:'Cart - rich, smooth and rugged.mp3', accent:'en-US', gender:'male'},
    {id:'bria-resonant', pitch:0.88, rate:0.94, name:'Bria (Deep, Resonant & Comforting)', file:'Bria - deep, resonant and comforting.mp3', accent:'en-US', gender:'female'},
    {id:'jean-audiobook', pitch:1.0, rate:0.96, name:'Jean (Audiobook Narrator)', file:'Jean - audiobook narrator.mp3', accent:'en-US', gender:'female'},
    {id:'aust-raspy', pitch:0.78, rate:0.92, name:'Aust (Deep, Raspy & Authentic)', file:'Aust - deep, raspy and authentic.wav', accent:'en-US', gender:'male'},
    {id:'bra-gentle', pitch:1.05, rate:0.9, name:'Bra (Gentle & Romantic)', file:'Bra - romantic & gentle.mp3', accent:'en-US', gender:'female'},
    {id:'lil-velvety', pitch:1.12, rate:0.95, name:'Lil (Velvety Actress)', file:'Lil - velvety actress.mp3', accent:'en-US', gender:'female'},
    {id:'seraf-sensual', pitch:1.08, rate:0.88, name:'Seraf (Melodic & Warm)', file:'Seraf - sensual temptress.mp3', accent:'en-US', gender:'female'},
    {id:'husky-bold', pitch:0.82, rate:1.0, name:'Husky (Engaging & Bold)', file:'Husky, engaging and bold.mp3', accent:'en-US', gender:'male'},
    {id:'grandpa', pitch:0.75, rate:0.82, name:'Grandpa (Wise & Gentle)', file:'grandpa.mp3', accent:'en-US', gender:'male'},
    // Español references (user-supplied Dec 17, 2026; manifest.json pins hashes/seconds).
    // The clone reference language is Spanish: best for Spanish books, and reading
    // another language through one may keep Spanish pronunciation. Flo's sample is
    // only 3.84 s, labelled short. Gender is not stated by the files, so not guessed.
    {id:'thili-espanol', pitch:0.96, rate:0.91, name:'Thili (Español · Cinematic Storyteller)', file:'Thili - Español cinematic storyteller.mp3', accent:'es', gender:'unknown'},
    {id:'llive-espanol', pitch:1.0, rate:0.98, name:'Llive (Español · Friendly Southern Narrator)', file:'Llive - Español friendly southern narrator.mp3', accent:'es', gender:'unknown'},
    {id:'rosa-espanol', pitch:1.03, rate:0.89, name:'Rosa (Español · Cozy, Soft & Intimate)', file:'Rosa - Español cozy, soft and intimate.mp3', accent:'es', gender:'unknown'},
    {id:'yil-espanol', pitch:0.99, rate:0.94, name:'Yil (Español · Storyteller)', file:'Yil - Español storyteller.mp3', accent:'es', gender:'unknown'},
    {id:'flo-espanol', pitch:1.06, rate:1.0, name:'Flo (Español · Polished & Confident · short sample)', file:'Flo - Español polished and confident.mp3', accent:'es', gender:'unknown'},
  ];
  // Same name lists AnF uses to tell female and male system voices apart.
  const FEMALE = /\b(female|woman|aria|jenny|michelle|sonia|libby|maisie|natasha|clara|emma|ava|ana|zira|hazel|susan|samantha|karen|moira|tessa|serena|victoria|fiona|kate|heera|neerja|zuri|imani)\b/i;
  const MALE = /\b(male|man|guy|ryan|christopher|eric|roger|steffan|thomas|brian|andrew|william|liam|david|mark|george|daniel|james|alex|fred|oliver|arthur|elimu|abeo)\b/i;
  const SYSTEM = /^(windows|android|device):/;
  const language = option => String(option.language || option.voice?.lang || (/United Kingdom|Great Britain|\bUK\b/i.test(option.label) ? 'en-GB' : /United States|\bUS\b/i.test(option.label) ? 'en-US' : /English/i.test(option.label) ? 'en' : '')).replace('_', '-').toLowerCase();
  const profile = id => PROFILES.find(p => 'pack:' + p.id === id) || null;
  // The neural id a pack voice reads through when the voice model is installed: the engine
  // derives its state from the shipped sample on first use. Distinct per profile, so switching
  // pack voices switches the actual voice, not a pitch/rate tweak of one device voice.
  const neuralId = id => { const p = profile(id); return p ? 'custom:pack-' + p.id : null; };
  const neuralAvailable = (id, options) => { const neural = neuralId(id); return !!neural && (options || []).some(o => o.id === neural); };
  const engineChoice = value => ['pocket', 'chatterbox'].includes(value) ? value : 'auto';
  const engineInstalled = (status, name) => { const value = status?.[name]; return value === true || value?.installed === true; };
  // The engine that will actually speak a pack voice: 'pocket', 'chatterbox', or 'device'
  // (the labelled fallback). An explicit choice that is not installed resolves to 'device',
  // never to the other engine behind the user's back.
  function resolveEngine(choice, status) {
    const chosen = engineChoice(choice);
    if (chosen !== 'auto') return engineInstalled(status, chosen) ? chosen : 'device';
    if (engineInstalled(status, 'pocket')) return 'pocket';
    if (engineInstalled(status, 'chatterbox')) return 'chatterbox';
    return 'device';
  }
  const engineLabel = (choice, status) => { const engine = resolveEngine(choice, status); return engine === 'pocket' ? 'Pocket' : engine === 'chatterbox' ? 'Chatterbox' : 'device fallback'; };
  // Honest warning when the chosen engine cannot speak; null when it can (or Auto can).
  function engineWarning(choice, status) {
    const chosen = engineChoice(choice);
    if (chosen === 'auto' || engineInstalled(status, chosen)) return null;
    return (chosen === 'pocket' ? 'Pocket' : 'Chatterbox') + ' is not installed on this device, so it cannot read this pack voice.';
  }

  // Picks the device voice for a pack voice: the profile's own language only (an Español
  // pack voice never falls back to an English device voice, or the reverse), natural/neural
  // first, then accent, then gender where known.
  // Profiles sharing accent+gender used to all resolve to the single best device voice, so switching
  // pack voices changed nothing audible (user ears, Dec 14). Now equally-scored top candidates are
  // dealt out by profile position, so different pack voices use different device voices where the
  // device offers them; delivery() pitch/rate separates them where it offers only one.
  function resolve(id, options) {
    const wanted = profile(id); if (!wanted) return id;
    const scored = [];
    for (const option of options || []) {
      if (!SYSTEM.test(option.id)) continue;
      const lang = language(option); if (lang && !lang.startsWith(wanted.accent.slice(0, 2))) continue;
      let score = 0;
      if (/natural|neural|online/i.test(option.label)) score += 6; else if (/google/i.test(option.label)) score += 3;
      if (lang === wanted.accent.toLowerCase()) score += 3; else if (lang.startsWith(wanted.accent.slice(0, 2))) score += 1;
      if (wanted.gender === 'female') score += FEMALE.test(option.label) ? 4 : MALE.test(option.label) ? -4 : 0;
      if (wanted.gender === 'male') score += MALE.test(option.label) ? 4 : FEMALE.test(option.label) ? -4 : 0;
      scored.push({option, score});
    }
    if (!scored.length) return 'unavailable';
    const top = Math.max(...scored.map(x => x.score));
    const best = scored.filter(x => x.score === top).map(x => x.option).sort((a,b)=>a.id.localeCompare(b.id));
    const peers = PROFILES.filter(p => p.accent === wanted.accent && p.gender === wanted.gender);
    return best[peers.indexOf(wanted) % best.length].id;
  }
  // Per-profile delivery: pitch/rate multipliers applied to the device voice, so every
  // pack voice sounds distinct even on a device with a single English voice.
  function delivery(id) { const p = profile(id); return p ? {pitch:p.pitch, rate:p.rate, name:p.name} : {pitch:1, rate:1, name:null}; }
  // Pack entries for the Voice list, offered when a device voice can read them as a fallback
  // or the voice model can read them for real (custom:pack-<id> entries from the engine).
  const options = (list, choice, status) => (list || []).some(o => SYSTEM.test(o.id) || o.id.startsWith('custom:pack-')) ? PROFILES.map(p => ({id:'pack:' + p.id, label:'Kevo pack: ' + p.name + ' · ' + engineLabel(choice, status)})) : [];
  const sampleUrl = id => { const p = profile(id); return p ? 'vendor/voice-pack/' + encodeURIComponent(p.file) : null; };
  // Voice-list order for the picker: Kevo pack first, then personal/offline
  // voices, then device voices in the book's language, then the rest sorted
  // by name — never a raw system list with the pack buried at the bottom.
  function order(list, bookLanguage, choice, status) {
    const lang = String(bookLanguage || 'en').slice(0, 2).toLowerCase();
    const all = [...(list || [])];
    const pack = options(all, choice, status).map(v => ({...v, group:'Kevo voice pack'}));
    // custom:pack-<id> entries are the pack voices' neural route, already listed as pack:<id>
    // above; never show them twice.
    const mine = all.filter(v => /^(custom|piper):/.test(v.id) && !v.id.startsWith('custom:pack-')).map(v => ({...v, group:'Your offline voices'}));
    const system = all.filter(v => SYSTEM.test(v.id));
    const matching = system.filter(v => language(v).startsWith(lang)).map(v => ({...v, group:'Book language voices'}));
    const other = system.filter(v => !language(v).startsWith(lang)).sort((a,b)=>a.label.localeCompare(b.label)).map(v => ({...v, group:'Other device voices'}));
    const rest = all.filter(v => !SYSTEM.test(v.id) && !/^(custom|piper):/.test(v.id)).map(v => ({...v, group:'Other device voices'}));
    return [...pack, ...mine, ...matching, ...other, ...rest];
  }
  // Sensible default when nothing is saved: Kevo pack, else a personal or
  // offline voice, else a book-language device voice, else the first voice.
  function defaultVoice(list, bookLanguage) {
    const ordered = order(list, bookLanguage);
    return ((neuralAvailable('pack:owner', list) || resolve('pack:owner', list) !== 'unavailable') ? ordered.find(v => v.id === 'pack:owner')?.id : null)
      || ordered.find(v => v.id === 'custom:always-forever')?.id
      || ordered.find(v => !v.id.startsWith('pack:'))?.id || ordered[0]?.id || '';
  }
  window.ThingsVoicePack = Object.freeze({profiles:PROFILES, profile, neuralId, neuralAvailable, options, resolve, delivery, sampleUrl, order, defaultVoice, languageOf:language, engineChoice, engineInstalled, resolveEngine, engineLabel, engineWarning});
})();
