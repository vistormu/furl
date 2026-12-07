// The app's TypeScript configuration uses DOM types. Keep worker-specific types local.
type LifetimeEvent = {waitUntil(work: Promise<unknown>): void};
type RequestEvent = {request: Request; respondWith(response: Promise<Response>): void};
declare const self: {
  location: Location;
  addEventListener(type: 'install' | 'activate', handler: (event: LifetimeEvent) => void): void;
  addEventListener(type: 'fetch', handler: (event: RequestEvent) => void): void;
};
declare const __FURL_CACHE__: string;
declare const __FURL_PRECACHE__: string[];

const cacheName = __FURL_CACHE__;
const shell = new Set(__FURL_PRECACHE__);

self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(cacheName);
  const requests = [...shell].map(path => new Request(new URL(path, self.location.origin), {cache: 'reload'}));
  await cache.addAll(requests);
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
  const olderShells = (await caches.keys()).filter(key => key.startsWith('furl-shell-') && key !== cacheName);
  await Promise.all(olderShells.map(key => caches.delete(key)));
})()));

self.addEventListener('fetch', event => {
  const {request} = event;
  const {origin, pathname} = new URL(request.url);
  if (request.method !== 'GET' || origin !== self.location.origin) return;
  if (/^\/(?:sync|api|agent)(?:\/|$)|^\/mcp/.test(pathname) || pathname === '/healthz') return;

  const clientRoute = request.mode === 'navigate' && !pathname.startsWith('/assets/') && !/\.[^/]+$/.test(pathname);
  if (!shell.has(pathname) && !clientRoute) return;

  // Use this worker's shell for client routes, including while a new build is waiting.
  const key = new URL(clientRoute ? '/' : pathname, origin);
  event.respondWith((async () =>
    await caches.match(key.href, {cacheName}) ?? await fetch(request)
  )());
});

export {};
