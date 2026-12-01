import {createMcpHttp} from './mcpHttp';
import {createRelay} from './relay';
import {mkdirSync} from 'node:fs';
import {dirname, resolve, sep} from 'node:path';
import {backupDatabase} from './backup';
// Keep Store static: require() defers shared zod initialization past the SDK's schemas in Bun bundles.
import {Store} from './store';

export function createServer(distDir:string, options:{dbPath?:string;port?:number;hostname?:string}={}) {
  if(options.dbPath&&options.dbPath!==':memory:')mkdirSync(dirname(resolve(options.dbPath)),{recursive:true});
  const store=new Store(options.dbPath??':memory:');
  const root=resolve(distDir);
  const relay=createRelay({connections:store,onRevoke:id=>mcpHttp.revoke(id)});
  const mcpHttp=createMcpHttp({connections:store,relay});
  const server=Bun.serve({websocket:relay.websocket,hostname:options.hostname??'127.0.0.1',port:options.port??0,async fetch(request, server){
    const upgraded=relay.upgrade(request,server);
    if(upgraded!==null)return upgraded;
    const url=new URL(request.url),path=url.pathname;
    if(path==='/mcp')return mcpHttp.handle(request,server.requestIP(request)?.address);
    if(path==='/agent/link')return new Response('not found',{status:404});
    if(path==='/healthz'&&(request.method==='GET'||request.method==='HEAD')){
      return new Response(request.method==='HEAD'?null:'ok\n',{status:200,headers:{'cache-control':'no-store','content-type':'text/plain'}});
    }
    const sameOrigin=()=>{
      const proto=request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
      const host=request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()??url.host;
      return !request.headers.has('origin')||request.headers.get('origin')===(proto?`${proto}://${host}`:url.origin);
    };
    if(path==='/api'||path.startsWith('/api/')){
      const headers={'cache-control':'no-store'};
      if(path==='/api/visitors'){
        if(request.method==='GET')return Response.json({count:store.getVisitors()},{headers});
        if(request.method==='POST'){
          if(!sameOrigin())return new Response('origin rejected',{status:403,headers});
          return Response.json({count:store.recordVisit()},{headers});
        }
        return new Response(null,{status:405,headers});
      }
      return new Response('not found',{status:404,headers});
    }
    if(path.startsWith('/sync/')) {
      const headers={'cache-control':'no-store'};
      try {
        if(path==='/sync/snapshot'&&request.method==='GET')return Response.json(store.snapshot(),{headers});
        if(path==='/sync/mutations'&&request.method==='POST'){
          if(!sameOrigin())return new Response('origin rejected',{status:403,headers});
          if(request.headers.get('content-type')?.split(';')[0]?.trim()!=='application/json')return new Response('expected JSON',{status:415,headers});
          return Response.json(store.mutate(await request.json()),{headers});
        }
        if(path==='/sync/workspaces'&&request.method==='GET')return Response.json(store.workspaceSnapshot(),{headers});
        if(path==='/sync/workspaces'&&request.method==='POST'){
          if(!sameOrigin())return new Response('origin rejected',{status:403,headers});
          if(request.headers.get('content-type')?.split(';')[0]?.trim()!=='application/json')return new Response('expected JSON',{status:415,headers});
          return Response.json(store.mutateWorkspace(await request.json()),{headers});
        }
        return new Response('not found',{status:404,headers});
      }catch(error){return Response.json({error:String(error)},{status:400,headers});}
    }
    if(request.method!=='GET'&&request.method!=='HEAD')return new Response(null,{status:405});
    // client-side routes (no file extension, not an asset path) get the app shell; missing assets stay 404
    const isRoute=path==='/'||(!path.startsWith('/assets/')&&!/\.[^/]+$/.test(path));
    const target=resolve(root,`.${isRoute?'/index.html':decodeURIComponent(path)}`);
    if(!target.startsWith(root+sep))return new Response(null,{status:403});
    const file=Bun.file(target);if(!await file.exists())return new Response('not found',{status:404});
    const headers:Record<string,string>={};
    if(path==='/sw.js'){headers['cache-control']='no-cache';headers['content-type']='text/javascript';}
    if(path==='/manifest.webmanifest')headers['content-type']='application/manifest+json';
    return new Response(file,{headers});
  }});
  const scratchSweep=setInterval(mcpHttp.sweep,60000).unref();
  const stop=server.stop.bind(server);let closed=false;
  server.stop=(force?:boolean)=>{const result=stop(force);if(!closed){clearInterval(scratchSweep);store.close();closed=true;}return result;};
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
    if(!['127.0.0.1','localhost','::1'].includes(process.env.HOST??'127.0.0.1')&&process.env.FURL_MCP_HTTPS!=='1')console.warn('furl: /mcp bearer tokens must travel over https. terminate tls in front of furl and set FURL_MCP_HTTPS=1 to silence this. behind a trusted proxy, set FURL_TRUST_PROXY=1 to rate limit by the last X-Forwarded-For address; otherwise the socket address is used.');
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
