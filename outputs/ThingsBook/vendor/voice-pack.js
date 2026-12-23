'use strict';
// The Kevo voice pack: the 18 voices in the pack (13 English, 5 Español) (vendor/voice-pack/, see SOURCES.txt).
// The recordings are the original curated samples, byte-identical to what the user selected.
// Truth gate (user's ears, Dec 23, 2026: live pack voices were "nothing close to the originals"):
// a pack voice NEVER narrates live on this device — not through Pocket, not through a pitch/rate
// device voice under the pack name. "Hear this voice" plays the original recording. The only pack
// narration is pre-rendered audio (VoxCPM2 on the user's computer, Narrate with…) imported with a
// verified receipt; see vendor/prerendered.js. Device voices stay in the picker under their own
// names, separate from the pack. A pack choice is stored as "pack:<id>" for preview only.
(function () {
  const PROFILES = [
    {id:'owner', name:'Kevo (Young & Deep)', file:'Kevo - Young & deep.mp3', accent:'en', gender:'male'},
    {id:'nath-british-calm', name:'Nath (British & Calm)', file:'Nath - engaging, british and calm.mp3', accent:'en-GB', gender:'male'},
    {id:'burt-deep-smooth', name:'Burt (Deep, Smooth & Clear)', file:'Burt - deep, smooth and clear.mp3', accent:'en-US', gender:'male'},
    {id:'dav-movie-trailer', name:'Dav (Movie Trailer Narrator)', file:'Dav - movie trailer narrator.mp3', accent:'en-US', gender:'male'},
    {id:'cart-rugged', name:'Cart (Rich, Smooth & Rugged)', file:'Cart - rich, smooth and rugged.mp3', accent:'en-US', gender:'male'},
    {id:'bria-resonant', name:'Bria (Deep, Resonant & Comforting)', file:'Bria - deep, resonant and comforting.mp3', accent:'en-US', gender:'female'},
    {id:'jean-audiobook', name:'Jean (Audiobook Narrator)', file:'Jean - audiobook narrator.mp3', accent:'en-US', gender:'female'},
    {id:'aust-raspy', name:'Aust (Deep, Raspy & Authentic)', file:'Aust - deep, raspy and authentic.wav', accent:'en-US', gender:'male'},
    {id:'bra-gentle', name:'Bra (Gentle & Romantic)', file:'Bra - romantic & gentle.mp3', accent:'en-US', gender:'female'},
    {id:'lil-velvety', name:'Lil (Velvety Actress)', file:'Lil - velvety actress.mp3', accent:'en-US', gender:'female'},
    {id:'seraf-sensual', name:'Seraf (Melodic & Warm)', file:'Seraf - sensual temptress.mp3', accent:'en-US', gender:'female'},
    {id:'husky-bold', name:'Husky (Engaging & Bold)', file:'Husky, engaging and bold.mp3', accent:'en-US', gender:'male'},
    {id:'grandpa', name:'Grandpa (Wise & Gentle)', file:'grandpa.mp3', accent:'en-US', gender:'male'},
    // Español references (user-supplied Dec 17, 2026; manifest.json pins hashes/seconds).
    // The clone reference language is Spanish: best for Spanish books, and reading
    // another language through one may keep Spanish pronunciation. Flo's sample is
    // only 3.84 s, labelled short. Gender is not stated by the files, so not guessed.
    {id:'thili-espanol', name:'Thili (Español · Cinematic Storyteller)', file:'Thili - Español cinematic storyteller.mp3', accent:'es', gender:'unknown'},
    {id:'llive-espanol', name:'Llive (Español · Friendly Southern Narrator)', file:'Llive - Español friendly southern narrator.mp3', accent:'es', gender:'unknown'},
    {id:'rosa-espanol', name:'Rosa (Español · Cozy, Soft & Intimate)', file:'Rosa - Español cozy, soft and intimate.mp3', accent:'es', gender:'unknown'},
    {id:'yil-espanol', name:'Yil (Español · Storyteller)', file:'Yil - Español storyteller.mp3', accent:'es', gender:'unknown'},
    {id:'flo-espanol', name:'Flo (Español · Polished & Confident · short sample)', file:'Flo - Español polished and confident.mp3', accent:'es', gender:'unknown'},
  ];
  const SYSTEM = /^(windows|android|device):/;
  const language = option => String(option.language || option.voice?.lang || (/United Kingdom|Great Britain|\bUK\b/i.test(option.label) ? 'en-GB' : /United States|\bUS\b/i.test(option.label) ? 'en-US' : /English/i.test(option.label) ? 'en' : '')).replace('_', '-').toLowerCase();
  const profile = id => PROFILES.find(p => 'pack:' + p.id === id) || null;
  // Why Read aloud refuses under a pack name, and the one honest next step.
  const narrationRefusal = id => { const p = profile(id); return p
    ? p.name + ' cannot read live on this device — no substitute will speak under that name. Hear this voice plays the original recording. For narration in ' + p.name.split(' (')[0] + ', queue a chapter with Narrate with… (pre-rendered on your computer), or choose a device voice below under its own name.'
    : null; };
  // Pack entries for the Voice list: sample previews only, always offered so the
  // original recording can be heard even with no device voice installed.
  const options = () => PROFILES.map(p => ({id:'pack:' + p.id, label:'Kevo pack sample: ' + p.name + ' · preview only — pre-render to narrate'}));
  const sampleUrl = id => { const p = profile(id); return p ? 'vendor/voice-pack/' + encodeURIComponent(p.file) : null; };
  // Voice-list order for the picker: pack sample previews first, then personal/offline
  // voices, then device voices in the book's language, then the rest sorted
  // by name — never a raw system list with the pack buried at the bottom.
  function order(list, bookLanguage) {
    const lang = String(bookLanguage || 'en').slice(0, 2).toLowerCase();
    const all = [...(list || [])];
    const pack = options().map(v => ({...v, group:'Kevo voice pack — sample previews (pre-render to narrate)'}));
    // custom:pack-<id> entries are the retired live-clone route; never list them as voices.
    const mine = all.filter(v => /^(custom|piper):/.test(v.id) && !v.id.startsWith('custom:pack-')).map(v => ({...v, group:'Your offline voices'}));
    const system = all.filter(v => SYSTEM.test(v.id));
    const matching = system.filter(v => language(v).startsWith(lang)).map(v => ({...v, group:'Book language voices'}));
    const other = system.filter(v => !language(v).startsWith(lang)).sort((a,b)=>a.label.localeCompare(b.label)).map(v => ({...v, group:'Other device voices'}));
    const rest = all.filter(v => !SYSTEM.test(v.id) && !/^(custom|piper):/.test(v.id)).map(v => ({...v, group:'Other device voices'}));
    return [...pack, ...mine, ...matching, ...other, ...rest];
  }
  // Sensible default when nothing is saved: a personal/offline voice, else a
  // book-language device voice, else the first speaking voice. Never a pack
  // sample — it cannot narrate, so defaulting to it would refuse on first Read.
  function defaultVoice(list, bookLanguage) {
    const ordered = order(list, bookLanguage).filter(v => !v.id.startsWith('pack:'));
    return ordered.find(v => v.id === 'custom:always-forever')?.id || ordered[0]?.id || '';
  }
  window.ThingsVoicePack = Object.freeze({profiles:PROFILES, profile, options, sampleUrl, order, defaultVoice, languageOf:language, narrationRefusal});
})();
