import {createHash} from 'node:crypto';
import {readFile, readdir} from 'node:fs/promises';
import {join, relative, resolve, sep} from 'node:path';
import {build, defineConfig, type Plugin} from 'vite';
import {version} from './package.json' with {type: 'json'};

async function filePaths(dir: string, base: string) {
  const entries = await readdir(dir, {recursive: true, withFileTypes: true});
  return entries.filter(file => file.isFile()).map(file =>
    relative(base, join(file.parentPath, file.name)).split(sep).join('/'));
}

// Emit a root-scoped worker after Vite writes the HTML, public files and hashed assets.
function serviceWorker(): Plugin {
  let worker: string;
  let publicDir: string;
  return {
    name: 'furl-service-worker',
    apply: 'build',
    configResolved(config) {
      worker = resolve(config.root, 'src/sw.ts');
      publicDir = config.build.copyPublicDir ? config.publicDir : '';
    },
    async writeBundle({dir = 'dist'}) {
      const dist = resolve(dir);
      const [publicFiles, assets] = await Promise.all([
        publicDir ? filePaths(publicDir, publicDir) : [],
        filePaths(join(dist, 'assets'), dist),
      ]);
      const files = [...new Set([...publicFiles, ...assets])].filter(file => !file.endsWith('.woff')).sort();
      const precache = ['/', ...files.map(file => '/' + file.split('/').map(encodeURIComponent).join('/'))];
      const hash = createHash('sha256').update(await readFile(worker));
      for (const file of ['index.html', ...files]) {
        const contents = await readFile(join(dist, file));
        hash.update(file).update('\0').update(createHash('sha256').update(contents).digest());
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
        res.end(`
          // skipWaiting is dev-only so a stale production worker releases cached builds promptly.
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
