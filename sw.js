const C='tbl-v24';
const S=['wood1','wood2','wood3','wood4','stone1','stone2','stone3','stone4','wood-take1','wood-take2','stone-take1','stone-take2','shake1','shake2','shake3','land1','land2','land3','win','lose','check','tap'].map(n=>'audio/'+n+'.mp3');
const T=['mahogany','walnut','maple','ebony','rosso','navy','l-green','l-navy','l-wine','l-cream','l-black','m-white','m-black',...[0,1,2,3,4].flatMap(i=>['cup','half','open'].map(p=>`arm-${i}-${p}`)),...[0,1,2,3,4,5,6,7].map(i=>'sleeve-'+i)].map(n=>'tex/'+n+'.webp');
const FILES=['./','index.html','style.css','rules.js','app.js','ai.js','bgnet.js','manifest.webmanifest','icon-black-180.png','icon-black-192.png','icon-black-512.png','icon-black-maskable.png',...S,...T];
const FONTS='https://fonts.googleapis.com/css2?family=Assistant:wght@400;500;700&family=Frank+Ruhl+Libre:wght@500;700&family=Noto+Sans+Symbols+2&display=swap';
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(C);await c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})));
 try{const r=await fetch(FONTS),css=await r.clone().text();await c.put(FONTS,r);
  await Promise.all([...css.matchAll(/url\((https:[^)]+)\)/g)].map(m=>c.add(m[1])))}catch(err){}
 self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==C).map(n=>caches.delete(n)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;const u=new URL(e.request.url);if(u.pathname.endsWith('.apk'))return;
 const save=r=>{if(r.ok&&r.status===200){const copy=r.clone();caches.open(C).then(c=>c.put(e.request,copy))}return r};
 const hit=()=>caches.match(e.request,{ignoreVary:true});
 /* code: newest first, cache when offline. pictures, sounds and fonts: cache first */
 e.respondWith(u.origin===location.origin&&!/\/(audio|tex)\//.test(u.pathname)
  ?fetch(e.request,{cache:'no-cache'}).then(save).catch(hit)
  :hit().then(h=>h||fetch(e.request).then(save)))});
