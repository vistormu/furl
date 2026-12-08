import {test,expect,beforeAll,afterAll} from 'bun:test';
import {createServer} from '../../server/index';
import {backupDatabase,restoreDatabase} from '../../server/backup';
import {Store} from '../../server/store';
import {Database} from 'bun:sqlite';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import pkg from '../../package.json';

const tmp=mkdtempSync(join(tmpdir(),'furl-server-'));
const dist=join(tmp,'dist');
let server:ReturnType<typeof createServer>;
let origin='';
const get=(path:string,init?:RequestInit)=>fetch(origin+path,init);
const json=(body:unknown,headers:Record<string,string>={})=>({method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)});

beforeAll(()=>{
  mkdirSync(join(dist,'assets'),{recursive:true});
  writeFileSync(join(dist,'index.html'),'<html>shell</html>');
  writeFileSync(join(dist,'sw.js'),'self.skip=1');
  writeFileSync(join(dist,'manifest.webmanifest'),'{}');
  writeFileSync(join(dist,'assets','a.js'),'1');
  writeFileSync(join(tmp,'secret.txt'),'secret');
  server=createServer(dist,{dbPath:join(tmp,'data','furl.db')});
  origin=`http://127.0.0.1:${server.port}`;
});
afterAll(()=>{server.stop(true);rmSync(tmp,{recursive:true,force:true});});

test('healthz answers GET and HEAD',async()=>{
  const r=await get('/healthz');expect(r.status).toBe(200);expect(await r.text()).toBe('ok\n');expect(r.headers.get('cache-control')).toBe('no-store');
  const h=await get('/healthz',{method:'HEAD'});expect(h.status).toBe(200);expect(await h.text()).toBe('');
});

test('visitors: read, same-origin increment, csrf, unknown api',async()=>{
  const before=(await (await get('/api/visitors')).json()).count as number;
  const r=await get('/api/visitors',{method:'POST'});expect(r.status).toBe(200);expect(r.headers.get('cache-control')).toBe('no-store');expect((await r.json()).count).toBe(before+1);
  expect((await get('/api/visitors',{method:'POST',headers:{origin}})).status).toBe(200);
  expect((await get('/api/visitors',{method:'POST',headers:{origin:'http://evil.example'}})).status).toBe(403);
  expect((await get('/api/visitors',{method:'DELETE'})).status).toBe(405);
  const u=await get('/api/unknown');expect(u.status).toBe(404);expect(u.headers.get('cache-control')).toBe('no-store');
  expect((await get('/api')).status).toBe(404);
});

test('sync is post-only, no-store and same-origin', async () => {
  const path = '/api/sync';
  const snap = await get(path, json({since:0, ops:[]}));
  expect(snap.status).toBe(200);
  expect(snap.headers.get('cache-control')).toBe('no-store');
  expect(await snap.json()).toMatchObject({rev:expect.any(Number), changes:expect.any(Array), rejected:[]});
  expect((await get(path)).status).toBe(405);
  const bad = await get(path, json({}, {origin:'http://evil.example'}));
  expect(bad.status).toBe(403);
  expect(bad.headers.get('cache-control')).toBe('no-store');
  const text = await get(path, {method:'POST', headers:{'content-type':'text/plain'}, body:'{}'});
  expect(text.status).toBe(415);
  expect(text.headers.get('cache-control')).toBe('no-store');
  expect((await get(path, json({nonsense:true}))).status).toBe(400);
  expect((await get(path, {method:'POST', headers:{'content-type':'application/json'}, body:'{'})).status).toBe(400);
  for (const old of ['/sync/unknown','/sync/snapshot','/sync/mutations','/sync/workspaces']) {
    expect((await get(old)).status).toBe(404);
    expect((await get(old, json({}))).status).toBe(404);
  }
});

test('agent link, methods, static files and spa fallback',async()=>{
  expect((await get('/agent/link')).status).toBe(404);
  expect((await get('/mcp')).status).toBe(405);
  expect((await get('/other',{method:'POST'})).status).toBe(405);
  expect((await get('/',{method:'PUT'})).status).toBe(405);
  expect(await (await get('/')).text()).toBe('<html>shell</html>');
  expect(await (await get('/some/client/route')).text()).toBe('<html>shell</html>');
  expect((await get('/sync')).status).toBe(404);
  expect(await (await get('/assets/a.js')).text()).toBe('1');
  expect((await get('/assets/missing')).status).toBe(404);
  expect((await get('/missing.png')).status).toBe(404);
  const sw=await get('/sw.js');expect(sw.headers.get('cache-control')).toBe('no-cache');expect(sw.headers.get('content-type')).toContain('text/javascript');
  expect((await get('/manifest.webmanifest')).headers.get('content-type')).toContain('application/manifest+json');
});

const rawRequest=(path:string)=>new Promise<string>((resolve,reject)=>{
  let got='',settled=false,socket:{end():void}|undefined;
  const finish=(error?:unknown)=>{if(settled)return;settled=true;clearTimeout(timer);try{socket?.end();}catch{}error?reject(error):resolve(got);};
  const timer=setTimeout(()=>finish(new Error('raw request timed out')),5000);
  Bun.connect({hostname:'127.0.0.1',port:server.port!,socket:{
    open(s){socket=s;s.write(`GET ${path} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`);},
    data(_s,d){got+=d.toString();},
    close(){finish();},
    error(_s,e){finish(e);},
  }}).catch(finish);
});

test('path traversal is forbidden',async()=>{
  const res=await rawRequest('/..%2Fsecret.txt');
  const status=/^HTTP\/1\.1 (\d{3})/.exec(res);
  expect(Number(status?.[1])).toBe(403);
  expect(res).not.toContain('secret');
});

test('encoded paths are not decoded for routing',async()=>{
  const shell='<html>shell</html>';
  for(const path of ['/health%7A','/%6Dcp','/agent/lin%6B']){const r=await get(path);expect(r.status).toBe(200);expect(await r.text()).toBe(shell);}
  expect((await get('/api/%76isitors')).status).toBe(404);
  expect((await get('/%73ync/snapshot')).status).toBe(200);
  expect(await (await get('/%73ync/snapshot')).text()).toBe(shell);
});

test('HEAD keeps representation headers and has no body',async()=>{
  for(const path of ['/sw.js','/','/assets/a.js']){
    const g=await get(path);const body=await g.text();
    const h=await get(path,{method:'HEAD'});
    expect(h.status).toBe(200);expect(await h.text()).toBe('');
    expect(h.headers.get('content-length')).toBe(String(body.length));
    expect(h.headers.get('cache-control')).toBe(g.headers.get('cache-control'));
    expect(h.headers.get('content-type')).toBe(g.headers.get('content-type'));
  }
  expect((await get('/mcp',{method:'HEAD'})).status).toBe(405);
  expect((await get('/api/visitors',{method:'HEAD'})).status).toBe(405);
  expect((await get('/api/sync',{method:'HEAD'})).status).toBe(405);
});

test('forwarded origin: first proto and host values are used, mismatches are rejected without mutation',async()=>{
  const count=async()=>(await (await get('/api/visitors')).json()).count as number;
  const before=await count();
  const fwd={'x-forwarded-proto':'https, http','x-forwarded-host':'furl.example, internal'};
  expect((await get('/api/visitors',{method:'POST',headers:{...fwd,origin:'https://furl.example'}})).status).toBe(200);
  expect(await count()).toBe(before+1);
  for(const bad of [origin,'http://furl.example','https://internal','https://evil.example']){
    const r=await get('/api/visitors',{method:'POST',headers:{...fwd,origin:bad}});expect(r.status).toBe(403);
  }
  expect(await count()).toBe(before+1);
  const revision = async () => (await (await get('/api/sync', json({since:0,ops:[]}))).json()).rev;
  const revisionBefore = await revision();
  const ok = await get('/api/sync', json({since:0,ops:[]}, {...fwd,origin:'https://furl.example'}));
  expect(ok.status).toBe(200);
  const bad = await get('/api/sync', json({since:0,ops:[]}, {...fwd,origin:'https://evil.example'}));
  expect(bad.status).toBe(403);
  expect(await revision()).toBe(revisionBefore);
});

const run=(args:string[],env:Record<string,string>={})=>{
  const p=Bun.spawnSync(['bun',...args],{env:{...process.env,...env},cwd:join(import.meta.dir,'../..')});
  return {code:p.exitCode,out:p.stdout.toString().trim(),err:p.stderr.toString().trim()};
};

test('--version prints package version from source and bundle',async()=>{
  for(const flag of ['--version','-v']){const r=run(['server/index.ts',flag]);expect(r.code).toBe(0);expect(r.out).toBe(`furl ${pkg.version}`);}
  const out=join(tmp,'bundle');
  const built=Bun.spawnSync(['bun','build','server/index.ts','--target=bun','--outdir',out],{cwd:join(import.meta.dir,'../..')});
  expect(built.exitCode).toBe(0);
  const r=run([join(out,'index.js'),'--version']);expect(r.code).toBe(0);expect(r.out).toBe(`furl ${pkg.version}`);
},60000);

test('backup uses VACUUM INTO, verifies, and refuses to overwrite',()=>{
  const src=join(tmp,'src.db'),dest=join(tmp,'bk','copy.db');
  const s=new Store(src);s.recordVisit();s.recordVisit();s.close();
  const r=run(['server/index.ts','backup',src,dest]);expect(r.code).toBe(0);expect(existsSync(dest)).toBe(true);
  const db=new Database(dest,{readonly:true});
  try{expect((db.query('PRAGMA integrity_check').get() as any).integrity_check).toBe('ok');expect((db.query('SELECT count FROM visitors WHERE id=1').get() as any).count).toBe(2);}finally{db.close();}
  const again=run(['server/index.ts','backup',src,dest]);expect(again.code).toBe(1);expect(again.err).toContain('already exists');
  expect(()=>backupDatabase(src,dest)).toThrow('already exists');
  const viaEnv=run(['server/index.ts','backup',join(tmp,'env.db')],{FURL_DB:src});expect(viaEnv.code).toBe(0);expect(existsSync(join(tmp,'env.db'))).toBe(true);
  expect(run(['server/index.ts','backup']).code).toBe(1);
});

test('restore installs a backup under a new epoch and refuses an existing destination',()=>{
  const src=join(tmp,'rsrc.db'),backup=join(tmp,'rbk.db'),dest=join(tmp,'rdest','live.db');
  const s=new Store(src);s.recordVisit();const epoch=s.epoch;s.close();backupDatabase(src,backup);
  const r=run(['server/index.ts','restore',backup,dest]);expect(r.code).toBe(0);
  const d=new Store(dest);try{expect(d.getVisitors()).toBe(1);expect(d.epoch).not.toBe(epoch);}finally{d.close();}
  const again=run(['server/index.ts','restore',backup,dest]);expect(again.code).toBe(1);expect(again.err).toContain('already exists');
  expect(()=>restoreDatabase(backup,dest)).toThrow('already exists');
  expect(run(['server/index.ts','restore',backup]).code).toBe(1);
});
