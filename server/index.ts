export function createServer(dist: string, port = 0) {
  return Bun.serve({
    hostname: '127.0.0.1',
    port,
    async fetch(request) {
      const path = new URL(request.url).pathname;
      const file = Bun.file(`${dist}${path === '/' ? '/index.html' : path}`);
      if (!(await file.exists())) return new Response('not found', {status: 404});
      const headers: Record<string, string> = {};
      if (path === '/sw.js') headers['cache-control'] = 'no-cache';
      if (path === '/manifest.webmanifest') headers['content-type'] = 'application/manifest+json';
      return new Response(file, {headers});
    },
  });
}

if (import.meta.main) {
  const server = createServer(process.env.FURL_DIST ?? 'dist', Number(process.env.PORT ?? 0));
  console.log(`furl listening on ${server.url}`);
}
