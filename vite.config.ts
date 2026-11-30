import {rm} from 'node:fs/promises';
import {resolve} from 'node:path';
import {build, defineConfig, type Plugin} from 'vite';

// compiles public/sw.ts to dist/sw.js (unhashed, root scope) and drops the raw copy
function serviceWorker(): Plugin {
  return {
    name: 'furl-service-worker',
    apply: 'build',
    async closeBundle() {
      const dist = resolve('dist');
      await build({
        configFile: false,
        publicDir: false,
        logLevel: 'warn',
        build: {
          outDir: dist,
          emptyOutDir: false,
          target: 'es2022',
          lib: {entry: resolve('public/sw.ts'), formats: ['es'], fileName: () => 'sw.js'},
        },
      });
      await rm(resolve(dist, 'sw.ts'), {force: true});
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
  plugins: [serviceWorker()],
});
