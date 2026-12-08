import {StorageClient, bindWorkspaces} from '../../src/storage';
import {storageFixture} from './storage-fixture';
import {BrowserObserver} from "../../src/agent/bridge";
import {test,expect} from 'bun:test';
import {Store,ConnectionLimitError} from '../../server/store';
import {createRelay} from '../../server/relay';
import {createMcpHttp} from '../../server/mcpHttp';
import {createServer} from '../../server/index';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import * as w from '../../src/agent/wire';
test('store hashes secrets, throttles usage, scopes revoke and enforces limits',()=>{const s=new Store(':memory:');try{const {token,row}=s.createConnection('a','edit',null,0);expect(s.authenticate(token,1)?.last_used_at).toBe(1);expect(s.authenticate(token,2)?.last_used_at).toBe(1);expect(s.authenticate(token,60001)?.last_used_at).toBe(60001);expect(s.authenticate(token.slice(0,-1)+(token.endsWith('a')?'b':'a'),3)).toBeNull();expect(JSON.stringify(s.db.query('SELECT * FROM agent_connections').all())).not.toContain(token.split('.')[1]!);expect(s.revokeConnection('b',row.id)).toBe(false);for(let i=1;i<10;i++)s.createConnection('a','observe',null,i);expect(()=>s.createConnection('a','observe',null,10)).toThrow(ConnectionLimitError);}finally{s.close();}});
test('http admission ordering, size limits and sliding failed-token limiter',async()=>{const s=new Store(':memory:');let time=0;const relay=createRelay({connections:s}),http=createMcpHttp({connections:s,relay,now:()=>time});const token=s.createConnection('a','observe',null,0).token;
const call=(header?:string,method='POST',body='{}',origin=false)=>http.handle(new Request('http://localhost/mcp',{method,headers:{...(header?{authorization:header}:{}),...(origin?{origin:'http://localhost'}:{})},...(method==='POST'?{body}:{})}),'ip');try{expect((await call(undefined,'GET')).status).toBe(405);expect((await call(undefined,'POST','{}',true)).status).toBe(403);for(let i=0;i<12;i++)expect((await call()).status).toBe(401);expect((await call('Bearer '+token,'POST','x'.repeat(1048577))).status).toBe(413);expect((await call('Bearer '+token,'POST','!')).status).toBe(400);for(let i=0;i<60;i++){const r=await call('broken');expect(r.status).toBe(401);expect(await r.text()).not.toContain(token);}expect((await call('broken')).status).toBe(429);expect((await call('Bearer '+token,'POST','!')).status).toBe(400);time=60000;expect((await call()).status).toBe(401);}finally{s.close();}});
test('sdk client reaches fake browser; tokens persist across server restart and revoke immediately',async()=>{const dir=mkdtempSync(join(tmpdir(),'furl-mcp-')),db=join(dir,'db.sqlite');let server=createServer(dir,{dbPath:db});let browser:WebSocket|undefined;let client:Client|undefined;try{
 const origin=`http://127.0.0.1:${server.port}`;
 browser=new WebSocket(origin.replace('http','ws')+'/agent/browser',{headers:{Origin:origin}} as any);
 const messages:any[]=[];let createdResolve:(f:any)=>void=()=>{};const created=new Promise<any>(r=>createdResolve=r);
 browser.onmessage=e=>{const f=JSON.parse(String(e.data));expect(w.decodeRelayToBrowser(String(e.data)).ok).toBe(true);messages.push(f);if(f.type==='connection_created')createdResolve(f);if(f.type==='command')browser!.send(JSON.stringify({type:'reply',id:f.id,op:f.op,ok:true,result:{workspaces:[{workspace_id:'w',name:'test',puzzle_id:'3x3',active_entry_id:null}],views:[],next_cursor:null}}));};
 await new Promise<void>(r=>browser!.onopen=()=>r());browser.send(JSON.stringify({v:1,type:'hello',device_id:'device',tab_id:'tab'}));browser.send(JSON.stringify({type:'connection_create',id:'create',access:'observe'}));const frame=await created;
 client=new Client({name:'test',version:'1'});await client.connect(new StreamableHTTPClientTransport(new URL(origin+'/mcp'),{requestInit:{headers:{Authorization:'Bearer '+frame.token}}}));expect((await client.listTools()).tools).toHaveLength(16);
 const result=await client.callTool({name:'list_targets',arguments:{kind:'live'}});expect((result.structuredContent as any).result.targets[0].target).toBe('w');expect(JSON.stringify(result)).not.toContain(frame.token);
 for(const name of w.writeOps){const result=await client.callTool({name,arguments:{}});expect((result.structuredContent as any).error.reason).toBe('observe_grant');}
 const create={name:'create_session',arguments:{request_id:'new',source:{puzzle_id:'3x3x3'}}};
 const session=async()=>((await client!.callTool(create)).structuredContent as any).result.target;
 const before=await session();
 const store=new Store(db);
 try{
  store.db.exec('CREATE TEMP TABLE saved AS SELECT * FROM agent_connections');
  const ack=new Promise<void>(resolve=>browser!.addEventListener('message',e=>{
   if(JSON.parse(String(e.data)).type==='ack')resolve();
  }));
  browser.send(JSON.stringify({type:'connection_revoke',id:'drop',connection_id:frame.connection_id}));
  await ack;
  expect(store.authenticate(frame.token,Date.now())).toBeNull();
  // Restore authentication alone to inspect what the websocket revoke evicted.
  store.db.exec('INSERT INTO agent_connections SELECT * FROM saved');
  const listed=await client.callTool({name:'list_targets',arguments:{kind:'private'}});
  expect((listed.structuredContent as any).result.targets).toEqual([]);
  const after=await session();
  expect(after).toMatch(/^private:/);
  expect(after).not.toBe(before);
  browser.close();await client.close();await server.stop(true);
  server=createServer(dir,{dbPath:db});
  client=new Client({name:'restart',version:'1'});
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${server.port}/mcp`),{requestInit:{headers:{Authorization:'Bearer '+frame.token}}}));
  const missing=await client.callTool({name:'inspect_cube',arguments:{target:after}});
  expect((missing.structuredContent as any).error.code).toBe('unknown_id');
 }finally{store.close();}
 }finally{browser?.close();await client?.close();server.stop(true);rmSync(dir,{recursive:true,force:true});}});
test('edit endpoint forwards writes with receipt identity across http retries',async()=>{
 const store=new Store(':memory:'),relay=createRelay({connections:store,timeoutMs:20});const http=createMcpHttp({connections:store,relay});const seen:any[]=[];const counts=new Map<string,number>();
 const peer:any={data:{kind:'browser'},close(){},send(raw:string){const f=JSON.parse(raw);if(f.type!=='command')return;expect(w.decodeRelayToBrowser(raw).ok).toBe(true);seen.push(f);const replayed=counts.has(f.request_id);counts.set(f.request_id,1);queueMicrotask(()=>relay.websocket.message(peer,JSON.stringify({type:'reply',id:f.id,op:f.op,ok:true,result:{workspace_id:'w',puzzle_id:'3x3',revision:'next',receipt:{request_id:f.request_id,replayed},playback:{step:0,length:0,direction:1,playing:false,pending_turn:null}}})));}};
 relay.websocket.message(peer,JSON.stringify({v:1,type:'hello',device_id:'device',tab_id:'tab'}));const token=store.createConnection('device','edit',null,0).token;
 const request=async()=>http.handle(new Request('http://localhost/mcp',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'playback',arguments:{target:'w',expected_revision:'old',request_id:'retry',action:{kind:'pause'}}}})}),'test');
 try{const first=await (await request()).json() as any;expect(first.result.structuredContent.result.receipt.replayed).toBe(false);const second=await (await request()).json() as any;expect(second.result.structuredContent.result.receipt.replayed).toBe(true);expect(seen.map(f=>f.request_id)).toEqual(['retry','retry']);expect(seen[0].grant_id).toBe(seen[1].grant_id);expect(JSON.stringify([first,second])).not.toContain(token);}finally{store.close();}
});
test('wrong and unknown tokens consume failures, missing headers do not; responses and logs hide tokens',async()=>{const store=new Store(':memory:'),relay=createRelay({connections:store}),http=createMcpHttp({connections:store,relay});const {token}=store.createConnection('device','observe',null,0);const unknown='furl_abcdefgh.'+'a'.repeat(43),wrong=token.slice(0,-1)+(token.endsWith('a')?'b':'a');const logs:string[]=[];const originals=[console.log,console.warn,console.error];console.log=console.warn=console.error=(...args:unknown[])=>{logs.push(JSON.stringify(args));};try{for(let i=0;i<60;i++){const response=await http.handle(new Request('http://localhost/mcp',{method:'POST',headers:{Authorization:'Bearer '+(i%2?wrong:unknown)},body:'{}'}),'wrong');expect(response.status).toBe(401);expect(await response.text()).not.toContain(token);}const response=await http.handle(new Request('http://localhost/mcp',{method:'POST',headers:{Authorization:'Bearer '+wrong},body:'{}'}),'wrong');expect(response.status).toBe(429);expect(logs.join('')).not.toContain(token);expect(logs.join('')).not.toContain(wrong);}finally{[console.log,console.warn,console.error]=originals as [typeof console.log,typeof console.warn,typeof console.error];store.close();}});
test('proxy limiter uses last forwarded address only when trusted and never locks out valid tokens',async()=>{const store=new Store(':memory:'),relay=createRelay({connections:store});let time=0;const http=createMcpHttp({connections:store,relay,trustProxy:true,now:()=>time}),untrusted=createMcpHttp({connections:store,relay,trustProxy:false,now:()=>time});const {token,row}=store.createConnection('device','observe',null,0);const request=(endpoint:typeof http,auth:string,forwarded:string)=>endpoint.handle(new Request('http://localhost/mcp',{method:'POST',headers:{Authorization:'Bearer '+auth,'X-Forwarded-For':forwarded,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'})}),'proxy');try{for(let i=0;i<60;i++)expect((await request(http,'wrong','spoof, owner')).status).toBe(401);expect((await request(http,'wrong','different-spoof, owner')).status).toBe(429);expect((await request(http,token,'spoof, owner')).status).toBe(200);expect((await request(http,'wrong','spoof, other')).status).toBe(401);for(let i=0;i<60;i++)expect((await request(untrusted,'wrong',String(i))).status).toBe(401);expect((await request(untrusted,'wrong','new-address')).status).toBe(429);time=60000;expect((await request(http,'wrong','spoof, owner')).status).toBe(401);store.revokeConnection('device',row.id);for(let i=0;i<60;i++)expect((await request(http,token,'revoked')).status).toBe(401);expect((await request(http,token,'revoked')).status).toBe(429);}finally{store.close();}});

test('hosted workspace tools enforce grants and replay create and delete across requests', async () => {
  const store = new Store(':memory:'), relay = createRelay({connections:store});
  const http = createMcpHttp({connections:store,relay});
  const fixture = storageFixture();
  const client = await new StorageClient('hosted-workspaces', '', false).open();
  bindWorkspaces(client);
  const observer = new BrowserObserver(client, 'tab');
  const seen:string[] = [];
  const peer:any = {data:{kind:'browser'},close(){},send(raw:string){
    const frame = JSON.parse(raw);
    if (frame.type!=='command') return;
    seen.push(frame.request_id);
    void observer.handle(frame).then(reply => relay.websocket.message(peer,JSON.stringify(reply)));
  }};
  relay.websocket.message(peer,JSON.stringify({type:'hello',v:1,device_id:'device',tab_id:'tab'}));
  const call = async (token:string,name:string,args:Record<string,unknown>) => {
    const response = await http.handle(new Request('http://localhost/mcp',{method:'POST',
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}}),
    }),'test');
    expect(response.status).toBe(200);
    return (await response.json() as any).result.structuredContent;
  };
  try {
    const observe = store.createConnection('device','observe',null,0).token;
    const edit = store.createConnection('device','edit',null,0).token;
    const create = {puzzle_id:'3x3x3',request_id:'create'};
    const denied = {code:'access_denied',reason:'observe_grant'};
    expect((await call(observe,'create_workspace',create)).error).toMatchObject(denied);
    expect((await call(observe,'delete_workspace',{target:'w'})).error).toMatchObject(denied);
    expect(seen).toEqual([]);
    const {result} = await call(edit,'create_workspace',create);
    expect(result.target).toBe(result.workspace_id);
    expect((await call(edit,'create_workspace',create)).result).toEqual(result);
    const remove = {target:result.target,request_id:'delete'};
    const deleted = {workspace_id:result.workspace_id,target:result.target,deleted:true};
    expect((await call(edit,'delete_workspace',remove)).result).toEqual(deleted);
    expect((await call(edit,'delete_workspace',remove)).result).toEqual(deleted);
    expect(seen).toEqual(['create','create','delete','delete']);
  } finally {client.close(); fixture.restore(); store.close();}
});
