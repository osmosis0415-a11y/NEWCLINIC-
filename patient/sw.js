// Offline cache for the patient logbook. Only deletes its own caches (other apps share this website).
const C='plog-v1';
const FILES=['./','./index.html','./app.js','./config.js','./manifest.webmanifest','./privacy.html','../vendor/qrcode.min.js','../icon-192.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES.map(u=>new Request(u,{cache:'reload'})))));self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&/^plog-/.test(x)).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin||!new URL(r.url).pathname.includes('/patient/')&&!/qrcode|icon-192/.test(r.url))return;
  e.respondWith(caches.open(C).then(async c=>{const hit=await c.match(r,{ignoreSearch:true});const net=fetch(r).then(res=>{if(res&&res.ok)c.put(r,res.clone());return res}).catch(()=>null);if(hit){e.waitUntil(net);return hit}return(await net)||new Response('Offline',{status:503})}))});
