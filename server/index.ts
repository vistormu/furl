import {mkdirSync} from 'node:fs';
import {dirname, resolve, sep} from 'node:path';
import {backupDatabase} from './backup';

export function createServer(distDir:string, options:{dbPath?:string;port?:number;hostname?:string}={}) {
  const {Store}=require('./store') as typeof import('./store');
  if(options.dbPath&&options.dbPath!==':memory:')mkdirSync(dirname(resolve(options.dbPath)),{recursive:true});
  const store=new Store(options.dbPath??':memory:');
  const root=resolve(distDir);
  const server=Bun.serve({hostname:options.hostname??'127.0.0.1',port:options.port??0,async fetch(request){
    const url=new URL(request.url),path=url.pathname;
    if(path==='/healthz'&&(request.method==='GET'||request.method==='HEAD')){
      return new Response(request.method==='HEAD'?null:'ok\n',{status:200,headers:{'cache-control':'no-store','content-type':'text/plain'}});
    }
    if(path.startsWith('/sync/')) {
      const headers={'cache-control':'no-store'};
      try {
        if(path==='/sync/snapshot'&&request.method==='GET')return Response.json(store.snapshot(),{headers});
        if(path==='/sync/mutations'&&request.method==='POST'){
          const proto=request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
          const host=request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()??url.host;
          const expectedOrigin=proto?`${proto}://${host}`:url.origin;
          if(request.headers.has('origin')&&request.headers.get('origin')!==expectedOrigin)return new Response('origin rejected',{status:403,headers});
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

if(import.meta.main){
  const [cmd,...args]=process.argv.slice(2);
  if(cmd==='health'){
    const port=Number(process.env.PORT??3000);
    fetch(`http://127.0.0.1:${port}/healthz`)
      .then(r=>{process.exit(r.ok?0:1);})
      .catch(()=>{process.exit(1);});
  }else if(cmd==='backup'){
    const source=args.length===1?process.env.FURL_DB:args[0];
    const dest=args.length===1?args[0]:args[1];
    try{
      if(!source||!dest||args.length<1||args.length>2)throw new Error('usage: furl backup [source] <dest>');
      mkdirSync(dirname(resolve(dest)),{recursive:true});
      backupDatabase(source,dest);
    }catch(error){
      console.error(error instanceof Error?error.message:String(error));
      process.exit(1);
    }
  }else{
    const server=createServer(process.env.FURL_DIST??'dist',{
      dbPath:process.env.FURL_DB,
      hostname:process.env.HOST??'127.0.0.1',
      port:Number(process.env.PORT??3000),
    });
    const shutdown=()=>{server.stop();process.exit(0);};
    process.on('SIGTERM',shutdown);
    process.on('SIGINT',shutdown);
  }
}
