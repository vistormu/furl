import {test, expect} from 'bun:test';
import {mkdtemp, readdir, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, relative, resolve, sep} from 'node:path';
import pkg from '../../package.json';

const root = resolve(import.meta.dir, '../..');
function randomPort() {
  const server = Bun.serve({hostname:'127.0.0.1', port:0, fetch:()=>new Response()});
  const port = server.port!;
  server.stop(true);
  return port;
}
async function ready(url:string, process:Bun.Subprocess) {
  for (let i=0;i<200;i++) {
    if (process.exitCode !== null) throw new Error(`server exited: ${await new Response(process.stderr as ReadableStream).text()}`);
    try {if ((await fetch(url)).ok) return;} catch {}
    await Bun.sleep(25);
  }
  throw new Error(`server did not start: ${url}`);
}

test('docker bundle starts standalone and vite proxies live access', async()=>{
  const dir = await mkdtemp(join(tmpdir(), 'furl-0019-bundle-'));
  let server:Bun.Subprocess|undefined, vite:Bun.Subprocess|undefined;
  try {
    // Keep this command identical to the Dockerfile server build, apart from outdir.
    const build = Bun.spawnSync(['bun','build','server/index.ts','--target=bun',`--outdir=${dir}/server`],{cwd:root});
    expect(build.exitCode).toBe(0);
    await Bun.write(join(dir,'index.html'), '<!doctype html><title>bundle smoke test</title>');
    const port=randomPort(), url=`http://127.0.0.1:${port}`;
    server=Bun.spawn(['bun',join(dir,'server/index.js'),'run'],{cwd:dir,env:{...process.env,PORT:String(port),HOST:'127.0.0.1',FURL_DIST:dir,FURL_DB:join(dir,'test.db')},stdout:'ignore',stderr:'pipe'});
    await ready(`${url}/healthz`,server);
    expect((await fetch(`${url}/healthz`)).status).toBe(200);
    const refused=await fetch(`${url}/mcp`,{method:'POST'});
    expect(refused.status).toBe(401);
    expect(await refused.json()).toMatchObject({contract_version:1,error:{code:'access_denied',reason:'bad_token'}});
    const health=Bun.spawnSync(['bun',join(dir,'server/index.js'),'health'],{env:{...process.env,PORT:String(port)}});
    expect(health.exitCode).toBe(0);

    const vitePort=randomPort(), origin=`http://127.0.0.1:${vitePort}`;
    // Isolate both dependency cache and config loading from an owner's running Vite.
    const config=join(dir,'vite.config.ts');
    await Bun.write(config,`import config from ${JSON.stringify(join(root,'vite.config.ts'))};\nexport default {...config, cacheDir:${JSON.stringify(join(dir,'vite-cache'))}};\n`);
    vite=Bun.spawn(['bun','node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',String(vitePort),'--strictPort','--bypass-lock','--config',config,'--configLoader','native'],{cwd:root,env:{...process.env,FURL_API:url},stdout:'ignore',stderr:'pipe'});
    await ready(origin,vite);
    const worker = await fetch(`${origin}/sw.js`);
    expect(worker.status).toBe(200);
    expect(worker.headers.get('content-type')).toContain('text/javascript');
    expect(worker.headers.get('cache-control')).toBe('no-cache');
    const devScript = await worker.text();
    const cacheNames = new Set(['furl-shell-v2', 'furl-shell-prior-build']);
    const handlers = new Map<string, (event: {waitUntil(work: Promise<unknown>): void}) => void>();
    let skippedWaiting = false;
    let unregister = false;
    new Function('self', 'caches', devScript)({
      addEventListener: handlers.set.bind(handlers),
      skipWaiting: async () => { skippedWaiting = true; },
      registration: {unregister: () => { unregister = true; }},
    }, {keys: () => [...cacheNames], delete: (key: string) => cacheNames.delete(key)});
    for (const type of ['install', 'activate']) {
      let work: Promise<unknown> | undefined;
      handlers.get(type)!({waitUntil: promise => { work = promise; }});
      expect(work).toBeInstanceOf(Promise);
      await work;
    }
    expect(skippedWaiting).toBe(true);
    expect(cacheNames.size).toBe(0);
    expect(unregister).toBe(true);
    expect((await fetch(`${origin}/mcp`,{method:'POST'})).status).toBe(401);
    const socket=new WebSocket(`ws://127.0.0.1:${vitePort}/agent/browser`,{headers:{Origin:origin}} as any);
    try {
      const frame=await new Promise<any>((resolve,reject)=>{
        const timer=setTimeout(()=>reject(new Error('proxied websocket timed out')),3000);
        const fail=(message:string)=>{clearTimeout(timer);reject(new Error(message));};
        socket.onopen=()=>socket.send(JSON.stringify({v:1,type:'hello',device_id:'bundle-test',tab_id:'bundle-test'}));
        socket.onmessage=event=>{clearTimeout(timer);resolve(JSON.parse(String(event.data)));};
        socket.onerror=()=>fail('proxied websocket error');
        socket.onclose=event=>fail(`proxied websocket closed: ${event.code}`);
      });
      expect(frame).toMatchObject({type:'connections',connections:[]});
    } finally {socket.close();}
  } finally {
    for (const child of [vite,server]) {if(child){child.kill();await child.exited;}}
    await rm(dir, {recursive: true, force: true});
  }
}, 30000);

test('production build self-hosts fonts and precaches every shell file', async () => {
  const dist = await mkdtemp(join(tmpdir(), 'furl-shell-build-'));
  try {
    const build = Bun.spawnSync(['bun', 'run', 'build', '--outDir', dist], {cwd: root});
    if (build.exitCode !== 0) throw new Error(build.stderr.toString());
    const html = await Bun.file(join(dist, 'index.html')).text();
    expect(html).not.toMatch(/<link\b[^>]*fonts\.(?:googleapis|gstatic)\.com/i);

    const script = await Bun.file(join(dist, 'sw.js')).text();
    expect(script).not.toMatch(/skipWaiting|clients\s*\.\s*claim/);
    const origin = 'https://furl.test';
    const paths: string[] = [];
    let cacheName = '';
    let install: Promise<unknown> | undefined;
    new Function('self', 'caches', script)({
      location: {origin},
      addEventListener(type: string, handler: (event: unknown) => void) {
        if (type === 'install') handler({waitUntil: (work: Promise<unknown>) => { install = work; }});
      },
    }, {
      open(name: string) {
        cacheName = name;
        return {addAll: (requests: Request[]) => paths.push(...requests.map(request => new URL(request.url).pathname))};
      },
    });
    await install;
    expect(cacheName).toMatch(/^furl-shell-\d+\.\d+\.\d+-[a-f0-9]{16}$/);
    expect(cacheName.startsWith(`furl-shell-${pkg.version}-`)).toBe(true);
    const fileURLs = async (dir: string, base: string) =>
      (await readdir(dir, {recursive: true, withFileTypes: true})).filter(file => file.isFile()).map(file =>
        '/' + relative(base, join(file.parentPath, file.name)).split(sep).map(encodeURIComponent).join('/'));
    const publicFiles = await fileURLs(join(root, 'public'), join(root, 'public'));
    const assets = await fileURLs(join(dist, 'assets'), dist);
    const expectedFonts = [];
    for (const family of ['arimo', 'cousine', 'gelasio'])
      for (const subset of family === 'gelasio' ? ['latin', 'latin-ext'] : ['latin', 'latin-ext', 'greek'])
        for (const weight of [400, 700])
          for (const style of family === 'gelasio' ? ['normal', 'italic'] : ['normal'])
            expectedFonts.push(`/assets/${family}-${subset}-${weight}-${style}`);
    const fonts = paths.filter(path => path.endsWith('.woff2') && !path.includes('/KaTeX_'));
    // KaTeX ships woff2, woff and ttf of each face: only the woff2 is precached
    expect(paths.filter(path => path.includes('/KaTeX_')).every(path => path.endsWith('.woff2'))).toBe(true);
    expect(paths.filter(path => path.includes('/KaTeX_')).length).toBeGreaterThan(10);
    expect(fonts.map(path => path.replace(/-(normal|italic)-[^.]+\.woff2$/, '-$1')).sort()).toEqual(expectedFonts.sort());
    expect(paths.sort()).toEqual(['/', ...publicFiles, ...assets].filter(path => !path.endsWith('.woff') && !path.endsWith('.ttf')).sort());
  } finally {
    await rm(dist, {recursive: true, force: true});
  }
}, 30000);

test('client startup requests persistent storage', async () => {
  const main = await Bun.file(join(root, 'src/main.ts')).text();
  expect(main).toMatch(/navigator\.storage\?\.persist\?\.\(\)/);
});
