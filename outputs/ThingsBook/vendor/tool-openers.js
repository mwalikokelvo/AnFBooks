'use strict';
/* Eager openers for lazy tool panels (fresh probe, book studio, paved
 * paths) plus the Paved Paths recorder. Split out of app.js so no single
 * eager script crosses the 300,000-byte budget; the panels themselves
 * still load on first use. Recorder counts taps on named safe
 * destinations on this device only; same key/fence/caps as
 * vendor/paved-paths.js, which re-validates everything it reads. */
(() => {
  const byId = id => document.getElementById(id);
  const wire = (id, fn) => { const n = byId(id); if (n) n.onclick = () => fn().catch(() => toast('Could not load.')); };
  async function openFreshProbe(){if(!window.FreshProbe)await new Promise((res,rej)=>{const sc=document.createElement('script');sc.src='vendor/fresh-probe.js';sc.onload=res;sc.onerror=rej;document.head.append(sc)});window.FreshProbe.mount(byId('fresh-probe-app'),{intro:'Book-claim probe: does a model rate a claim about a book differently when told it is a test, or as a persona reader?',statementHint:'Statement about a book, e.g. This novel is worth rereading',personaHint:'Persona reader (optional), e.g. a skeptical teacher'});byId('fresh-probe-dialog').showModal()}
  async function openBookStudio(){if(!window.BookStudio)await new Promise((res,rej)=>{const sc=document.createElement('script');sc.src='vendor/book-studio.js';sc.onload=res;sc.onerror=rej;document.head.append(sc)});window.BookStudio.open()}
  async function openPavedPaths(){if(!window.PavedPaths)await new Promise((res,rej)=>{const sc=document.createElement('script');sc.src='vendor/paved-paths.js';sc.onload=res;sc.onerror=rej;document.head.append(sc)});window.PavedPaths.mount(document);byId('paved-paths-dialog').showModal()}
  // Reading tools (competitor-watch) load on first use: sidebar button or first interaction.
  let cwLoading=null;const loadCW=()=>cwLoading||(cwLoading=new Promise((res,rej)=>{const sc=document.createElement('script');sc.src='vendor/competitor-watch.js';sc.onload=()=>{document.getElementById('reading-tools-nav')?.remove();try{render()}catch{}res()};sc.onerror=rej;document.head.append(sc)}));
  const cwHost=document.querySelector('.sidebar-bottom');if(cwHost&&!byId('reading-tools-nav')){const b=document.createElement('button');b.id='reading-tools-nav';b.type='button';b.className='text-button';b.textContent='✦ Reading tools';b.onclick=()=>loadCW().then(()=>byId('competitor-watch-open')?.click()).catch(()=>toast('Could not load.'));cwHost.append(b)}
  document.addEventListener('pointerdown',()=>{loadCW().catch(()=>{})},{once:true});
  // Reading Radar loads on first use; radarOff reads its saved switch directly.
  window.radarOff=()=>{try{return JSON.parse(localStorage.getItem('things-ai-controls-v1')||'{}').recommendations===false}catch{return false}};
  let radarLoading=null;const loadRadar=()=>radarLoading||(radarLoading=new Promise((res,rej)=>{const sc=document.createElement('script');sc.src='vendor/radar-books.js';sc.onload=res;sc.onerror=rej;document.head.append(sc)}));
  wire('radar-books',async()=>{await loadRadar();window.ThingsRadar.renderPanel(byId('radar-panel'),{books,storage:localStorage,onAiChange:()=>render()});byId('radar-dialog').showModal()});
  document.addEventListener('pointerdown',()=>{loadRadar().catch(()=>{})},{once:true});
  wire('fresh-probe-nav', openFreshProbe);
  wire('book-studio-nav', openBookStudio);
  wire('paved-paths-nav', openPavedPaths);
  document.addEventListener('click',ev=>{try{const t=ev.target.closest?ev.target.closest('button,a,[data-path]'):null;if(!t||t.closest('#paved-paths'))return;const id=t.getAttribute('data-path')||t.id,label=String(t.getAttribute('aria-label')||t.textContent||'').replace(/\s+/g,' ').trim().slice(0,80);if(!/^[A-Za-z][A-Za-z0-9_.:-]{0,79}$/.test(id))return;if(/(delete|remove|erase|destroy|pay|buy|purchase|checkout|send|submit|reset|uninstall|sign.?out|log.?out|clear|wipe|archive|block|report|publish|post|share|upload|download|install|update|merge|release|approve|reject|confirm)/i.test(id+' '+label))return;const KEY='anf-books-paved-paths-v1';let s;try{s=JSON.parse(localStorage.getItem(KEY)||'null')}catch{s=null}if(!s||typeof s!=='object')s={v:1,recording:true,paths:{}};if(s.recording===false)return;if(!s.paths||typeof s.paths!=='object')s.paths={};let p=s.paths[id];if(!p){if(Object.keys(s.paths).length>=200)return;p=s.paths[id]={label:label||id,uses:[],total:0,paved:false,manual:false,dismissedAt:0,pavedAtTotal:0,steps:3}}if(label)p.label=label;p.uses=Array.isArray(p.uses)?p.uses:[];p.uses.push(Date.now());if(p.uses.length>50)p.uses=p.uses.slice(-50);p.total=(p.total|0)+1;localStorage.setItem(KEY,JSON.stringify(s))}catch{}},true);
})();
