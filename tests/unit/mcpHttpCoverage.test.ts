import {test,expect} from 'bun:test';
import {Store} from '../../server/store';
import {createRelay} from '../../server/relay';
import {createMcpHttp} from '../../server/mcpHttp';
import {createServer} from '../../server/index';
import {ToolRouter} from '../../src/mcp/live';
import * as w from '../../src/agent/wire';
import {createHash} from 'node:crypto';
import {PrivateStore} from '../../src/mcp/store';
function fixture(options:Pick<Parameters<typeof createMcpHttp>[0],'now'|'createScratch'>={}){
 const store=new Store(':memory:'),relay=createRelay({connections:store,timeoutMs:25}),http=createMcpHttp({connections:store,relay,...options});
 const {row,token}=store.createConnection('device','edit',null,0);
 const peers:any[]=[];
 const browser=(tab:string)=>{const frames:any[]=[];let handler=(f:any)=>{};const peer:any={data:{kind:'browser'},close(){},send(raw:string){expect(w.decodeRelayToBrowser(raw).ok).toBe(true);const f=JSON.parse(raw);frames.push(f);if(f.type==='command')handler(f);}};const send=(f:any)=>relay.websocket.message(peer,JSON.stringify(f));send({v:1,type:'hello',device_id:'device',tab_id:tab});peers.push(peer);return {peer,frames,send,handle(fn:(f:any)=>void){handler=fn;}};};
 const rpc=async(method:string,params:any={},id=1)=>{const response=await http.handle(new Request('http://localhost/mcp',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id,method,params})}),'test');expect(response.status).toBe(200);return await response.json() as any;};
 const call=async(name:string,args:any)=>(await rpc('tools/call',{name,arguments:args})).result;
 return {store,row,http,relay,browser,rpc,call,close(){for(const peer of peers)relay.websocket.close(peer);store.close();}};
}
test('hosted writes preserve all five outcomes, receipts, save status and typed conflicts',async()=>{
 const f=fixture(),b=f.browser('tab'),seen:any[]=[],receipts=new Set<string>();let error:any;
 const privateRouter=new ToolRouter(),puzzle=(await privateRouter.call('describe_puzzle',{})).result.puzzles[0].id;
 const session=(await privateRouter.call('create_session',{request_id:'fixture',source:{puzzle_id:puzzle}})).result;
 const settings=(await privateRouter.call('inspect_cube',{target:session.target,sections:['settings']})).result.settings;
 const playback={step:0,length:1,direction:1,playing:false,pending_turn:null},save={local:'saved',sync:'pending'};
 b.handle(c=>{seen.push(c);const replayed=receipts.has(c.request_id);receipts.add(c.request_id);const base={workspace_id:'w',puzzle_id:puzzle,revision:'next',receipt:{request_id:c.request_id,replayed}};const results:any={write_sequence:{...base,entry_id:'entry',is_draft:false,name:'name',valid:true,diagnostics:[],notation_version:1,cursor:null,save},open_sequence:{...base,entry_id:'entry',name:'name',playback},delete_sequence:{...base,entry_id:'entry',save},playback:{...base,playback},update_settings:{...base,settings,applied:[{field:'editor.speed',scope:'device'}],save:null}};queueMicrotask(()=>b.send(error?{type:'reply',id:c.id,op:c.op,ok:false,error}:{type:'reply',id:c.id,op:c.op,ok:true,result:results[c.op]}));});
 const cases:any={write_sequence:{destination:{kind:'new'},expression:'R',bindings:[{kind:'library',alias:'a',entry_id:'entry'}]},open_sequence:{entry_id:'entry'},delete_sequence:{entry_id:'entry'},playback:{action:{kind:'seek',step:0}},update_settings:{patch:{editor:{speed:2,inverse:true}}}};
 try{for(const [name,args] of Object.entries(cases)){const input={target:'w',expected_revision:'old',request_id:name,...args as object};const first=await f.call(name,input),retry=await f.call(name,input);expect(first.structuredContent.error).toBeUndefined();expect(first.structuredContent.result.receipt).toEqual({request_id:name,replayed:false});expect(retry.structuredContent.result.receipt).toEqual({request_id:name,replayed:true});expect(seen.at(-1)).toMatchObject({op:name,request_id:name,workspace_id:'w',expected_revision:'old',access:'edit'});if(['write_sequence','delete_sequence'].includes(name))expect(first.structuredContent.result.save).toEqual(save);}
 for(const [name,e] of [['playback',{code:'revision_conflict',revision:'latest',message:'changed'}],['write_sequence',{code:'request_id_reused',message:'different payload'}],['delete_sequence',{code:'dependency_conflict',dependent_ids:['dependent'],entry_id:'entry',message:'in use'}]] as const){error=e;const r=await f.call(name,{target:'w',expected_revision:'old',request_id:'error',...cases[name]});expect(r.isError).toBe(true);expect(r.structuredContent.error).toEqual(e);}
 const before=seen.length;expect((await f.call('update_settings',{target:'w',expected_revision:'old',request_id:'camera',patch:{view:{camera_pose:[0,0,1]}}})).structuredContent.error.code).toBe('invalid_input');expect(seen).toHaveLength(before);
 }finally{f.close();}
});
test('hosted discovery reads stay fresh; malformed discovery and mismatched reply ops are dropped',async()=>{const f=fixture(),b=f.browser('tab');let count=0,mode='good';b.handle(c=>{if(mode==='bad'){queueMicrotask(()=>{b.send({type:'reply',id:c.id,op:'inspect_cube',ok:false,error:{code:'unknown_id',message:'wrong op'}});b.send({type:'reply',id:c.id,op:c.op,ok:true,result:{workspaces:'invalid',views:[],next_cursor:null}});});return;}count++;queueMicrotask(()=>b.send({type:'reply',id:c.id,op:c.op,ok:true,result:{workspaces:Array.from({length:count},(_,i)=>({workspace_id:'w'+i,name:'workspace '+i,puzzle_id:'3x3',active_entry_id:null})),views:[],next_cursor:null}}));});try{expect((await f.call('list_targets',{kind:'live'})).structuredContent.result.targets).toHaveLength(1);expect((await f.call('list_targets',{kind:'live'})).structuredContent.result.targets).toHaveLength(2);mode='bad';expect((await f.call('list_targets',{kind:'live'})).structuredContent.error).toMatchObject({code:'target_unavailable',reason:'timeout'});}finally{f.close();}});
test('hosted tools list schema fingerprint',async()=>{const f=fixture();try{const tools=(await f.rpc('tools/list')).result.tools;const fingerprint=createHash('sha256').update(JSON.stringify(tools.map((t:any)=>[t.name,t.inputSchema,t.outputSchema]))).digest('hex');expect(fingerprint).toBe('bbaee57b5867e58cd58581d834e241655cf74e40190d58ba69d6a335a9b7bac1');}finally{f.close();}});
test('http retry after dropped response reaches receipt-owning tab despite new focus',async()=>{const f=fixture(),a=f.browser('receipt'),b=f.browser('other');let mutations=0;const receipts=new Map<string,any>();a.send({type:'presence',focused:true,open_workspaces:['w'],active_workspace_id:'w'});a.handle(c=>{const key=c.grant_id+':'+c.request_id;const saved=receipts.get(key);if(!saved){mutations++;receipts.set(key,{workspace_id:'w',puzzle_id:'3x3',revision:'new',entry_id:'entry',save:{local:'saved',sync:'pending'}});return;}queueMicrotask(()=>a.send({type:'reply',id:c.id,op:c.op,ok:true,result:{...saved,receipt:{request_id:c.request_id,replayed:true}}}));});b.handle(()=>{throw new Error('retry reached wrong tab');});const input={target:'w',expected_revision:'old',request_id:'retry',entry_id:'entry'};try{expect((await f.call('delete_sequence',input)).structuredContent.error.code).toBe('outcome_unknown');a.send({type:'presence',focused:false,open_workspaces:[],active_workspace_id:null});b.send({type:'presence',focused:true,open_workspaces:['w'],active_workspace_id:'w'});const r=await f.call('delete_sequence',input);expect(r.structuredContent.result.receipt).toEqual({request_id:'retry',replayed:true});expect(r.structuredContent.result.revision).toBe('new');expect(mutations).toBe(1);}finally{f.close();}});
test('browser websocket rejects bad origin; browser revoke invalidates next http request',async()=>{const server=createServer('/tmp',{dbPath:':memory:'});const origin=`http://127.0.0.1:${server.port}`;const sockets:WebSocket[]=[];try{const bad=new WebSocket(origin.replace('http','ws')+'/agent/browser',{headers:{Origin:'https://wrong.invalid'}} as any);sockets.push(bad);expect(await new Promise<number>(resolve=>bad.onclose=e=>resolve(e.code))).toBe(w.closeCodes.badOrigin);const socket=new WebSocket(origin.replace('http','ws')+'/agent/browser',{headers:{Origin:origin}} as any);sockets.push(socket);const queue:any[]=[],waiters:((f:any)=>void)[]=[];socket.onmessage=e=>{const f=JSON.parse(String(e.data));const waiter=waiters.shift();if(waiter)waiter(f);else queue.push(f);};const next=async(type:string):Promise<any>=>{for(;;){const f=queue.length?queue.shift():await new Promise(r=>waiters.push(r));if(f.type===type)return f;}};await new Promise<void>(r=>socket.onopen=()=>r());socket.send(JSON.stringify({v:1,type:'hello',device_id:'device',tab_id:'tab'}));await next('connections');socket.send(JSON.stringify({type:'connection_create',id:'create',access:'edit'}));const created=await next('connection_created');const request=()=>fetch(origin+'/mcp',{method:'POST',headers:{Authorization:'Bearer '+created.token,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'})});expect((await request()).status).toBe(200);socket.send(JSON.stringify({type:'connection_revoke',id:'revoke',connection_id:created.connection_id}));await next('ack');expect((await request()).status).toBe(401);}finally{for(const s of sockets)s.close();server.stop(true);}});
test('hosted inspection reads preserve changing invalid drafts, selection and pending turns',async()=>{const f=fixture(),b=f.browser('tab');let revision=0;b.handle(c=>{revision++;queueMicrotask(()=>b.send({type:'reply',id:c.id,op:c.op,ok:true,result:{workspace_id:c.workspace_id,puzzle_id:'3x3',revision:String(revision),active_entry_id:null,tab_id:'tab',selection:{piece:'edge',sticker:'edge/U'},playback:{step:2,length:5,direction:1,playing:true,pending_turn:{index:2,move:{family:0,amount:1,reversed:false}}},editor:{expression:'?'.repeat(revision),bindings:[],diagnostics:[{code:'bad-character',category:'syntax',message:'unexpected character',owner:c.workspace_id,start:0,end:1,incomplete:false}],valid:false,displayed_revision:'previous'}}}));});try{const first=(await f.call('inspect_cube',{target:'w'})).structuredContent.result,second=(await f.call('inspect_cube',{target:'w'})).structuredContent.result;expect(first.revision).toBe('1');expect(second.revision).toBe('2');expect(second.editor.expression).toBe('??');expect(second.editor.valid).toBe(false);expect(second.editor.displayed_revision).toBe('previous');expect(second.selection.sticker).toBe('edge/U');expect(second.playback.pending_turn.index).toBe(2);}finally{f.close();}});
test('dropped http link retries on receipt-owning tab with one mutation',async()=>{const store=new Store(':memory:'),relay=createRelay({connections:store}),http=createMcpHttp({connections:store,relay});const token=store.createConnection('device','edit',null,0).token,controller=new AbortController();let mutations=0;const receipts=new Map<string,any>(),seen:string[]=[];function browser(tab:string){const peer:any={data:{kind:'browser'},close(){},send(raw:string){const c=JSON.parse(raw);if(c.type!=='command')return;seen.push(tab);const key=c.grant_id+':'+c.request_id;let result=receipts.get(key);const replayed=!!result;if(!result){mutations++;result={workspace_id:'w',puzzle_id:'3x3',revision:'new',entry_id:'entry',save:{local:'saved',sync:'pending'}};receipts.set(key,result);controller.abort();}relay.websocket.message(peer,JSON.stringify({type:'reply',id:c.id,op:c.op,ok:true,result:{...result,receipt:{request_id:c.request_id,replayed}}}));}};relay.websocket.message(peer,JSON.stringify({v:1,type:'hello',device_id:'device',tab_id:tab}));return peer;}
 const a=browser('receipt'),b=browser('other');const presence=(peer:any,focused:boolean)=>relay.websocket.message(peer,JSON.stringify({type:'presence',focused,open_workspaces:['w'],active_workspace_id:'w'}));presence(a,true);
 const server=Bun.serve({port:0,hostname:'127.0.0.1',fetch(request){return http.handle(request,'test');}});
 const request=(signal?:AbortSignal)=>fetch(`http://127.0.0.1:${server.port}/mcp`,{method:'POST',signal,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'delete_sequence',arguments:{target:'w',expected_revision:'old',request_id:'retry',entry_id:'entry'}}})});
 try{await expect(request(controller.signal)).rejects.toThrow();presence(a,false);presence(b,true);const r=await (await request()).json() as any;expect(r.result.structuredContent.result.receipt).toEqual({request_id:'retry',replayed:true});expect(r.result.structuredContent.result.revision).toBe('new');expect(seen).toEqual(['receipt','receipt']);expect(mutations).toBe(1);}finally{relay.websocket.close(a);relay.websocket.close(b);server.stop(true);store.close();}});

test('relay revocation discards scratch sessions and create receipts for only that connection',async()=>{
 const connections=new Store(':memory:');
 const relay=createRelay({connections,onRevoke:id=>http.revoke(id)});
 const http=createMcpHttp({connections,relay});
 async function call(token:string,name:string,args:object){
  const response=await http.handle(new Request('http://localhost/mcp',{
   method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},
   body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}}),
  }));
  return (await response.json() as any).result.structuredContent;
 }
 try{
  const a=connections.createConnection('device','observe',null,0);
  const b=connections.createConnection('device','edit',null,0);
  const args={request_id:'create',source:{puzzle_id:'3x3x3'}};
  const first=(await call(a.token,'create_session',args)).result;
  const second=(await call(b.token,'create_session',args)).result;
  expect((await call(a.token,'inspect_cube',{target:second.target})).error.code).toBe('unknown_id');
  const foreign={target:second.target,expected_revision:second.revision,request_id:'foreign'};
  expect((await call(a.token,'apply_sequence',{...foreign,expression:'R'})).error.code).toBe('unknown_id');
  expect((await call(a.token,'close_session',foreign)).error.code).toBe('unknown_id');
  expect((await call(b.token,'inspect_cube',{target:second.target})).result.revision).toBe(second.revision);
  // Keep the auth row so the test can distinguish scratch cleanup from a 401.
  relay.revokeConnection(a.row.id);
  expect((await call(a.token,'list_targets',{kind:'private'})).result.targets).toEqual([]);
  expect((await call(a.token,'create_session',args)).result.target).not.toBe(first.target);
  expect((await call(b.token,'create_session',args)).result).toEqual(second);
  expect((await call(b.token,'list_targets',{kind:'all'})).result.targets.map((s:any)=>s.target)).toEqual([second.target]);
  expect((await call(b.token,'checkpoint',{})).error).toMatchObject({code:'invalid_input',message:'unknown tool'});
 }finally{connections.close();}
});

test('hosted discovery preserves the idle deadline; directed calls renew it',async()=>{
 const hour=3600000;
 let time=0;
 const stores:PrivateStore[]=[];
 const now=()=>time;
 const f=fixture({now,createScratch(){const s=new PrivateStore(now);stores.push(s);return s;}});
 const call=async(name:string,args:object)=>(await f.call(name,args)).structuredContent;
 const create=(request_id:string)=>call('create_session',{request_id,source:{puzzle_id:'3x3x3'}});
 try{
  const idle=(await create('idle')).result;
  const read=(await create('read')).result;
  const write=(await create('write')).result;
  time=hour-1;
  expect((await call('list_targets',{kind:'private'})).result.targets).toHaveLength(3);
  expect((await call('describe_puzzle',{target:idle.target})).result.puzzles[0].id).toBe('3x3x3');
  expect((await call('inspect_cube',{target:read.target})).result.revision).toBe(read.revision);
  const applied=(await call('apply_sequence',{target:write.target,expected_revision:write.revision,request_id:'apply',expression:'R'})).result;
  time=hour;f.http.sweep();
  expect(stores[0]!.sessions.size).toBe(2);
  expect((await call('describe_puzzle',{target:idle.target})).error.code).toBe('unknown_id');
  expect((await call('close_session',{target:write.target,expected_revision:applied.revision,request_id:'close'})).result.closed).toBe(true);
  expect((await call('list_targets',{kind:'private'})).result.targets.map((s:any)=>s.target)).toEqual([read.target]);
  time+=hour;f.http.sweep();
  expect(stores[0]!.sessions.size).toBe(0);
  expect((await create('idle')).result).toEqual(idle);
  expect(stores).toHaveLength(2);
  await create('orphan');
  f.store.revokeConnection(f.row.device_id,f.row.id);
  f.http.sweep();
  expect(stores[1]!.sessions.size).toBe(0);
  expect(stores[1]!.receipts.size).toBe(0);
 }finally{f.close();}
});

test('hosted quota rejection preserves the position, revision and retry id',async()=>{
 const f=fixture({createScratch:()=>new PrivateStore(Date.now,12000)});
 const call=async(name:string,args:object)=>(await f.call(name,args)).structuredContent;
 try{
  const {target,revision}=(await call('create_session',{request_id:'new',source:{puzzle_id:'3x3x3'}})).result;
  const args={target,expected_revision:revision,request_id:'apply'};
  const before=await call('inspect_cube',{target});
  expect((await call('apply_sequence',{...args,expression:'R'+' '.repeat(16000)})).error.code).toBe('scratch_limit');
  expect(await call('inspect_cube',{target})).toEqual(before);
  expect((await call('apply_sequence',{...args,expression:'R'})).result.turns).toBe(1);
 }finally{f.close();}
});

test('revocation while reading a tool call returns the contracted error',async()=>{
 const connections=new Store(':memory:');
 try{
  const {token,row}=connections.createConnection('device','edit',null,0);
  const relay=createRelay({connections,onRevoke:id=>http.revoke(id)});
  const http=createMcpHttp({connections,relay});
  let stream!:ReadableStreamDefaultController<Uint8Array>;
  const response=http.handle(new Request('http://localhost/mcp',{
   method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},
   body:new ReadableStream<Uint8Array>({start(controller){stream=controller;}}),
  }));
  relay.revokeConnection(row.id);
  stream.enqueue(new TextEncoder().encode(JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'describe_puzzle',arguments:{}}})));
  stream.close();
  const reply=await (await response).json() as any;
  expect(reply.result.isError).toBe(true);
  expect(reply.result.structuredContent).toEqual({contract_version:1,error:{code:'access_denied',reason:'revoked',message:'connection revoked'}});
 }finally{connections.close();}
});
test('hosted evaluate_sequences is read-only, works for observe tokens and stays per connection',async()=>{
 const f=fixture();
 try{
  const tools=(await f.rpc('tools/list')).result.tools;
  expect(tools).toHaveLength(16);
  const tool=tools.find((t:any)=>t.name==='evaluate_sequences');
  expect(tool.inputSchema.type).toBe('object');expect(tool.inputSchema.properties.sequences.maxItems).toBe(256);
  const {structuredContent:created}=await f.call('create_session',{request_id:'c',source:{puzzle_id:'3x3x3'}});
  const target=created.result.target;
  const applied=(await f.call('apply_sequence',{target,expected_revision:created.result.revision,request_id:'a',expression:'R U'})).structuredContent.result;
  const evaluated=(await f.call('evaluate_sequences',{target,sequences:["U' R'",'R','?'],filter:{}})).structuredContent.result;
  expect(evaluated).toMatchObject({total:3,matched:3});
  expect(evaluated.results.map((r:any)=>r.solved)).toEqual([true,false,undefined]);
  expect((await f.call('evaluate_sequences',{target,sequences:["U' R'",'R','?'],filter:{solvedOnly:true}})).structuredContent.result.results.map((r:any)=>r.index)).toEqual([0]);
  expect((await f.call('inspect_cube',{target,sections:['position']})).structuredContent.result.revision).toBe(applied.revision);
  const fromPuzzle=await f.call('evaluate_sequences',{puzzle:'3x3x3',setup:'R U',sequences:["U' R'"]});
  expect(fromPuzzle.isError).toBeUndefined();expect(fromPuzzle.structuredContent.result.results[0].solved).toBe(true);
  const invalid=await f.call('evaluate_sequences',{puzzle:'3x3x3',target,sequences:['R']});
  expect(invalid.isError).toBe(true);expect(invalid.structuredContent.error.code).toBe('invalid_input');
  expect((await f.call('evaluate_sequences',{puzzle:'3x3x3',sequences:Array(257).fill('R')})).structuredContent.error.code).toBe('invalid_input');
  // a session of another connection is not addressable
  const other=f.store.createConnection('device','observe',null,0).token;
  const response=await f.http.handle(new Request('http://localhost/mcp',{method:'POST',headers:{Authorization:'Bearer '+other,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'evaluate_sequences',arguments:{target,sequences:['R']}}})}),'test');
  expect(((await response.json()) as any).result.structuredContent.error.code).toBe('unknown_id');
 }finally{f.close();}
});
