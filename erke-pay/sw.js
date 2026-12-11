/* ERKE PAY service worker: қосымшаны орнатуға мүмкіндік береді және интернет үзілсе де интерфейсті ашады.
   Желі бірінші: интернет болса әрқашан жаңа нұсқа жүктеледі, кэш тек интернет жоқта қолданылады.
   Supabase сұраулары (деректер) кэштелмейді. */
const CACHE='erkepay-v1';
const SHELL=['./','./index.html','./config.js','./crm.js','./pos.js','./reports.js','./pwa.js','./logo.png','./manifest.webmanifest','./icons/icon-192.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).catch(()=>{}));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('erkepay-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
  const own=u.origin===self.location.origin,lib=/cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com/.test(u.hostname);
  if(!own&&!lib)return; // Supabase және басқа API — тікелей желіден
  e.respondWith(fetch(r).then(res=>{if(res.ok&&(own||res.type==='cors'||res.type==='opaque')){const cp=res.clone();caches.open(CACHE).then(c=>c.put(r,cp))}return res})
    .catch(()=>caches.match(r).then(m=>m||(r.mode==='navigate'?caches.match('./index.html'):Response.error()))))});
