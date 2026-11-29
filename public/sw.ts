// Worker types are kept local because the app uses DOM rather than WebWorker libs.
declare const self: any;
const CACHE='furl-shell-v1';
self.addEventListener('install',(event:any)=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(['/','/manifest.webmanifest']);
  const html=await (await cache.match('/'))!.text();
  const assets=[...html.matchAll(/(?:src|href)="(\/assets\/[^\"]+)"/g)].map(m=>m[1]!);
  await cache.addAll(assets);await self.skipWaiting();
})()));
self.addEventListener('activate',(event:any)=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',(event:any)=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/sync/')||url.pathname.startsWith('/api/'))return;
  event.respondWith((async()=>{const cache=await caches.open(CACHE),hit=await cache.match(request);if(hit)return hit;
    // client-side routes are one shell: serve the cached `/` when a navigation is offline
    try{const response=await fetch(request);if(response.ok&&request.mode!=='navigate')await cache.put(request,response.clone());return response;}
    catch(error){if(request.mode==='navigate'){const shell=await cache.match('/');if(shell)return shell;}throw error;}
  })());
});
