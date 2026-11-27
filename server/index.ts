import {mkdirSync} from 'node:fs';
import {dirname, resolve, sep} from 'node:path';

export function createServer(distDir:string, options:{dbPath?:string;port?:number;hostname?:string}={}) {
  const {Store}=require('./store') as typeof import('./store');
  if(options.dbPath&&options.dbPath!==':memory:')mkdirSync(dirname(resolve(options.dbPath)),{recursive:true});
  const store=new Store(options.dbPath??':memory:');
  const root=resolve(distDir);
  const server=Bun.serve({hostname:options.hostname??'127.0.0.1',port:options.port??0,async fetch(request){
    const url=new URL(request.url),path=url.pathname;
    if(path.startsWith('/sync/')) {
      const headers={'cache-control':'no-store'};
      try {
        if(path==='/sync/snapshot'&&request.method==='GET')return Response.json(store.snapshot(),{headers});
        if(path==='/sync/mutations'&&request.method==='POST'){
          if(request.headers.has('origin')&&request.headers.get('origin')!==url.origin)return new Response('origin rejected',{status:403,headers});
          if(request.headers.get('content-type')?.split(';')[0]?.trim()!=='application/json')return new Response('expected JSON',{status:415,headers});
          return Response.json(store.mutate(await request.json()),{headers});
        }
        return new Response('not found',{status:404,headers});
      }catch(error){return Response.json({error:String(error)},{status:400,headers});}
    }
    if(request.method!=='GET'&&request.method!=='HEAD')return new Response(null,{status:405});
    const target=resolve(root,`.${decodeURIComponent(path==='/'?'/index.html':path)}`);
    if(!target.startsWith(root+sep))return new Response(null,{status:403});
    const file=Bun.file(target);if(!await file.exists())return new Response('not found',{status:404});
    const headers:Record<string,string>={};
    if(path==='/sw.js'){headers['cache-control']='no-cache';headers['content-type']='text/javascript';}
    if(path==='/manifest.webmanifest')headers['content-type']='application/manifest+json';
    return new Response(file,{headers});
  }});
  const stop=server.stop.bind(server);let closed=false;
  server.stop=(force?:boolean)=>{const result=stop(force);if(!closed){store.close();closed=true;}return result;};
  return server;
}
if(import.meta.main)createServer(process.env.FURL_DIST??'dist',{dbPath:process.env.FURL_DB,port:Number(process.env.PORT??3000)});
