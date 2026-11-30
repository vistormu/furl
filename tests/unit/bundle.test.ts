import {test, expect} from 'bun:test';
import {mkdtemp} from 'node:fs/promises';
import {join, resolve} from 'node:path';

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
  const dir = await mkdtemp('/tmp/furl-0019/bundle-');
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
    const cleanup=Bun.spawnSync(['tin','trash','-y',dir]);
    if(cleanup.exitCode!==0) throw new Error(`could not trash ${dir}`);
  }
}, 30000);
