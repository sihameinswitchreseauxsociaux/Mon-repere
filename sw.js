const V='mon-repere-v110';
const LIB_V='mon-repere-libs-v1';
const APP_FILES=['./','index.html','privacy.html','style.css','app.js','fb-sync.js','manifest.json'];
const LIB_FILES=['pdf.min.js','pdf.worker.min.js','jsQR.js','jspdf.umd.min.js','ico192.png','ico512.png','ico180.png','icomask.png'];
const LIB_SET=new Set(LIB_FILES.map(f=>'/'+f));
self.addEventListener('install',e=>{
  e.waitUntil(Promise.all([
    caches.open(V).then(c=>Promise.all(APP_FILES.map(f=>c.add(new Request(f,{cache:'reload'}))))),
    caches.open(LIB_V).then(c=>Promise.all(LIB_FILES.map(f=>c.match(f).then(hit=>hit||c.add(f)))))
  ]).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(
    ks.filter(k=>k.startsWith('mon-repere-')&&k!==V&&k!==LIB_V).map(k=>caches.delete(k))
  )).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  let u;try{u=new URL(e.request.url);}catch(_){return;}
  if(u.origin!==location.origin||u.pathname.startsWith('/api/'))return;
  if(LIB_SET.has(u.pathname)){
    e.respondWith(caches.open(LIB_V).then(c=>c.match(e.request,{ignoreSearch:true}).then(hit=>{
      if(hit)return hit;
      return fetch(e.request).then(r=>{if(r&&r.ok)c.put(e.request,r.clone()).catch(()=>{});return r;});
    })));
    return;
  }
  const isDocOrVer=e.request.mode==='navigate'||u.pathname.endsWith('.html')||u.search.includes('v=');
  if(isDocOrVer){
    e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{
      if(r&&r.ok){const cl=r.clone();caches.open(V).then(c=>c.put(e.request,cl)).catch(()=>{});}
      return r;
    }).catch(()=>caches.match(e.request,{ignoreSearch:true})));
    return;
  }
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(cached=>{
    const net=fetch(e.request,{cache:'no-cache'}).then(r=>{
      if(r&&r.ok){const cl=r.clone();caches.open(V).then(c=>c.put(e.request,cl)).catch(()=>{});}
      return r;
    }).catch(()=>cached);
    return cached||net;
  }));
});
