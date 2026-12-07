import {createHash} from 'node:crypto';
import {readFile, readdir} from 'node:fs/promises';
import {join, relative, resolve, sep} from 'node:path';
import {build, defineConfig, type Plugin} from 'vite';
import {version} from './package.json' with {type: 'json'};

const publicShell = [
  '/', '/manifest.webmanifest', '/favicon.svg', '/apple-touch-icon.png', '/icon-192.png', '/icon-512.png',
];

// Emit a root-scoped worker after Vite writes the HTML, public files and hashed assets.
function serviceWorker(): Plugin {
  let worker: string;
  return {
    name: 'furl-service-worker',
    apply: 'build',
    configResolved(config) {
      worker = resolve(config.root, 'src/sw.ts');
    },
    async writeBundle({dir = 'dist'}) {
      const dist = resolve(dir);
      const files = await readdir(join(dist, 'assets'), {recursive: true, withFileTypes: true});
      const assets = files.filter(file => file.isFile()).map(file =>
        '/' + relative(dist, join(file.parentPath, file.name)).split(sep).join('/')).sort();
      const precache = [...publicShell, ...assets];
      const hash = createHash('sha256').update(await readFile(worker));
      for (const path of precache) {
        const contents = await readFile(join(dist, path === '/' ? 'index.html' : path));
        hash.update(path).update('\0').update(createHash('sha256').update(contents).digest());
      }
      await build({
        configFile: false,
        publicDir: false,
        logLevel: 'warn',
        define: {
          __FURL_CACHE__: JSON.stringify(`furl-shell-${version}-${hash.digest('hex').slice(0, 16)}`),
          __FURL_PRECACHE__: JSON.stringify(precache),
        },
        build: {
          outDir: dist,
          emptyOutDir: false,
          target: 'es2022',
          lib: {entry: worker, formats: ['es'], fileName: () => 'sw.js'},
        },
      });
    },
  };
}

function devServiceWorker(): Plugin {
  return {
    name: 'furl-dev-service-worker',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/sw.js', (_req, res) => {
        res.setHeader('Content-Type', 'text/javascript');
        res.setHeader('Cache-Control', 'no-cache');
        // Take over immediately in dev so a production worker cannot keep serving an old build.
        res.end(`
          self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
          self.addEventListener('activate', event => event.waitUntil((async () => {
            await Promise.all((await caches.keys()).map(key => caches.delete(key)));
            await self.registration.unregister();
          })()));
        `);
      });
    },
  };
}

const proxyToApi = () => ({
  target: process.env.FURL_API ?? 'http://127.0.0.1:3001',
  changeOrigin: true,
  configure: (proxy: any, options: any) => {
    const rewriteOrigin = (proxyReq: any) => {
      if (proxyReq.getHeader('origin')) proxyReq.setHeader('origin', String(options.target).replace(/\/$/, ''));
    };
    proxy.on('proxyReq', rewriteOrigin);
    proxy.on('proxyReqWs', rewriteOrigin);
  },
});

export default defineConfig({
  // `just dev` runs the Bun server beside Vite, including live agent access
  // the proxy rewrites Origin to the target so the sync server's same-origin CSRF check stays strict
  server: {
    proxy: {
      '/sync': proxyToApi(),
      '/api': proxyToApi(),
      '/agent/browser': {...proxyToApi(), ws: true},
      '/mcp': proxyToApi(),
    },
  },
  build: {outDir: 'dist', emptyOutDir: true, target: 'es2022'},
  plugins: [serviceWorker(), devServiceWorker()],
});
