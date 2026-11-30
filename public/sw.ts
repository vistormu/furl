// Worker types are kept local because the app uses DOM rather than WebWorker libs.
// Pages and the manifest are network-first so an installed app picks up each release; the cache is only the offline fallback.
// Hashed `/assets/` files never change, so they are cache-first. Bump CACHE to drop every older cache on activation.
declare const self: any;
const CACHE='furl-shell-v2';
self.addEventListener('install',(event:any)=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(['/','/manifest.webmanifest']);
  const html=await (await cache.match('/'))!.text();
  const assets=[...html.matchAll(/(?:src|href)="(\/assets\/[^\"]+)"/g)].map(m=>m[1]!);
  await cache.addAll(assets);await self.skipWaiting();
})()));
self.addEventListener('activate',(event:any)=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key!==CACHE)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',(event:any)=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/sync/')||url.pathname.startsWith('/api/'))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    if(url.pathname.startsWith('/assets/')){
      const hit=await cache.match(request);if(hit)return hit;
      const response=await fetch(request);if(response.ok)await cache.put(request,response.clone());return response;
    }
    // client-side routes are one shell, cached as `/`
    const key=request.mode==='navigate'?'/':request;
    try{const response=await fetch(request);if(response.ok)await cache.put(key,response.clone());return response;}
    catch(error){const hit=await cache.match(key);if(hit)return hit;throw error;}
  })());
});
