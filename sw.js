const key='lcs-catalog-2';
self.addEventListener('install',e=>e.waitUntil(caches.open(key).then(c=>c.addAll(['./','./app.js','./style.css','./zxing.js','./180.png','./192.png','./512.png','./icon.svg','./app.webmanifest'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(Promise.all([self.clients.claim(),caches.delete('lcs-catalog-1')])));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
 e.respondWith(fetch(e.request).catch(()=>caches.open(key).then(c=>c.match(e.request.mode==='navigate'?'./':e.request)).then(r=>r||Response.error())))
});
