const C='tbl-v3';
const FILES=['./','index.html','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','icon-maskable.png'];
const FONTS='https://fonts.googleapis.com/css2?family=Assistant:wght@400;500;700&family=Frank+Ruhl+Libre:wght@500;700&family=Noto+Sans+Symbols+2&display=swap';
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(C);await c.addAll(FILES);
 try{const r=await fetch(FONTS),css=await r.clone().text();await c.put(FONTS,r);
  await Promise.all([...css.matchAll(/url\((https:[^)]+)\)/g)].map(m=>c.add(m[1])))}catch(err){}
 self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==C).map(n=>caches.delete(n)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;
 const save=r=>{if(r.ok){const copy=r.clone();caches.open(C).then(c=>c.put(e.request,copy))}return r};
 const hit=()=>caches.match(e.request,{ignoreVary:true});
 /* own files: newest first, cache when offline. fonts: cache first */
 e.respondWith(new URL(e.request.url).origin===location.origin
  ?fetch(e.request,{cache:'no-cache'}).then(save).catch(hit)
  :hit().then(h=>h||fetch(e.request).then(save)))});
