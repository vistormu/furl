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

export default defineConfig({
  build: {outDir: 'dist', emptyOutDir: true, target: 'es2022'},
  plugins: [serviceWorker()],
});
