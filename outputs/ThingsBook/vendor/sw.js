'use strict';const C='voice-studio-v1',F=['.','index.html','manifest.webmanifest','icon.svg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F))));
self.addEventListener('fetch',e=>{if(new URL(e.request.url).hostname==='openrouter.ai')return;e.respondWith(caches.match(e.request).then(r=>r||caches.match('index.html')))});
