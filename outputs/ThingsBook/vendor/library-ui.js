'use strict';
// Progressive disclosure: the library, reading and listening come first.
// Secondary tools and long explanatory panels start collapsed inside
// labelled sections. Nothing is removed: existing nodes are moved, so
// every id, handler and stored value keeps working exactly as before.
(()=>{
 const sidebar=document.querySelector('.sidebar'),reading=document.getElementById('reading-filter');
 const disclosure=document.createElement('details'),summary=document.createElement('summary'),content=document.createElement('div');
 disclosure.className='library-tools-disclosure';summary.textContent='Library tools & backups';content.className='library-tools-content';
 const views=['all-books','reading-filter','unread-filter','finished-filter'],actions=[...sidebar.querySelectorAll(':scope > button')].filter(node=>!views.includes(node.id));
 // Unread and Finished stay with All books and Currently reading; the tools added after reading go below them.
 reading.after(document.getElementById('unread-filter'),document.getElementById('finished-filter'));document.getElementById('finished-filter').after(disclosure);content.append(...actions,document.querySelector('.mobile-actions'));disclosure.append(summary,content);
 const phone=matchMedia('(max-width:720px)');const resize=()=>{disclosure.open=!phone.matches;};resize();phone.addEventListener('change',resize);

 // Declutter styles live with this module so the change stays in one
 // surface file. Summaries are full thumb targets; a collapsed section
 // whose panel is hidden (no data yet) shows no empty label either.
 const style=document.createElement('style');
 style.textContent=[
  '.declutter{border:1px solid #d9e0d1;border-radius:9px;background:#fbfaf5;margin:0 0 14px;padding:0 16px}',
  '.declutter>summary{display:flex;align-items:center;min-height:48px;cursor:pointer;font-size:13px;font-weight:600;color:#426039;list-style-position:outside}',
  '.declutter>summary:focus-visible{outline:2px solid #789582;outline-offset:2px}',
  '.declutter:has(>section[hidden]){display:none}',
  '.declutter:not([open])>*:not(summary){display:none}',
  '.declutter>section{margin:0 0 14px}',
  '.sidebar-bottom .declutter{border:0;background:none;padding:0;margin:0}',
  '.sidebar-bottom .declutter>summary{font-size:11px;padding:0}',
  '.sidebar-bottom .declutter button{display:block;min-height:48px;text-align:left}',
  '#upload-dialog .declutter{margin:10px 0}',
 ].join('\n');
 document.head.append(style);

 const collapse=(node,label)=>{
  if(!node||node.closest('.declutter'))return null;
  const box=document.createElement('details');box.className='declutter';
  const head=document.createElement('summary');head.textContent=label;
  node.before(box);box.append(head,node);return box;
 };

 // Home: continue-reading, highlight and the bookshelf stay open and
 // first. Planning, link, sharing, smart-shelf, inbox and offline
 // panels collapse to one labelled line each until asked for. The
 // panels still render into the same section ids when their modules
 // load, whether the section is open or closed.
 // One labelled line for the whole secondary shelf, not six bars:
 // each panel keeps its own heading inside, in its original order.
 const homePanels=['syllabus-planner','link-audiobook','offline-share','orbit-shelves','library-triage']
  .map(id=>document.getElementById(id)).filter(Boolean);
 const offlineCheck=document.getElementById('offline-ready-check');
 if(offlineCheck&&offlineCheck.closest('section'))homePanels.push(offlineCheck.closest('section'));
 if(homePanels.length){
  const box=document.createElement('details');box.className='declutter declutter-home';
  const head=document.createElement('summary');
  head.textContent='More for your library — planner, links, sharing, smart shelves, inbox, offline';
  homePanels[0].before(box);box.append(head,...homePanels);
 }

 // Sidebar: the privacy note stays visible; the long tool list
 // (sources, study, writing, sync, backup, restore, close) collapses
 // under one label. Buttons move as nodes, handlers untouched.
 const bottom=sidebar.querySelector('.sidebar-bottom');
 if(bottom){
  const buttons=[...bottom.querySelectorAll(':scope > button')];
  if(buttons.length){
   const box=document.createElement('details');box.className='declutter declutter-tools';
   const head=document.createElement('summary');head.textContent='More tools, backup & settings';
   box.append(head,...buttons);bottom.append(box);
  }
 }

 // Add-books dialog: the long format/import explanation collapses;
 // the file picker and confirm controls stay in front.
 const upload=document.getElementById('upload-dialog');
 if(upload){
  const note=[...upload.querySelectorAll('p.fine')].find(p=>p.textContent.includes('Files are encrypted'));
  if(note)collapse(note,'Formats & how import works');
 }
})();
