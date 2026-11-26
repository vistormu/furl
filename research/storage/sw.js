const CACHE='furl-storage-research-v1';
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(['/','/app.js'])));self.skipWaiting();});
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(url.origin===self.location.origin&&!url.pathname.startsWith('/sync/')&&event.request.method==='GET')event.respondWith(caches.match(url.pathname).then(hit=>hit||fetch(event.request)));});
