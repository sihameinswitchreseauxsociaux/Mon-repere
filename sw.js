const V='enquetes-v59';
const FILES=['./','index.html','privacy.html','style.css','app.js','fb-sync.js','pdf.min.js','jsQR.js','pdf.worker.min.js','manifest.json','ico192.png','ico512.png','ico180.png','icomask.png','jspdf.umd.min.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>Promise.all(FILES.map(f=>c.add(new Request(f,{cache:'reload'}))))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;let u;try{u=new URL(e.request.url);}catch(_){return;}if(u.origin!==location.origin||u.pathname.startsWith('/api/'))return;e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{if(r&&r.ok){const cl=r.clone();caches.open(V).then(c=>c.put(e.request,cl)).catch(()=>{});}return r;}).catch(()=>caches.match(e.request,{ignoreSearch:true})))});
