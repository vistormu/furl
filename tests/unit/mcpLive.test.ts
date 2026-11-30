import {createRelay} from '../../server/relay';
import {liveInputs} from '../../src/mcp/contract';
import {test,expect} from 'bun:test';
import {LiveClient,ToolRouter,liveOutputs} from '../../src/mcp/live';
import * as w from '../../src/agent/wire';
test('live reads stay fresh, preserve invalid drafts, selections and pending turns, and hide credentials',async()=>{
 let count=0;const received:any[]=[];let malformed=false;
 const server=Bun.serve({port:0,hostname:'127.0.0.1',fetch(r,s){if(s.upgrade(r))return;return new Response('no');},websocket:{message(s,raw){const parsed=w.decodeAgentFrame(String(raw));expect(parsed.ok).toBe(true);if(!parsed.ok)return;const f=parsed.frame as any;received.push(f);
 if(f.type==='hello'){s.send(JSON.stringify({v:1,type:'welcome',grant_id:'g',secret:'a'.repeat(43),access:'observe',device_id:'d',device:'online'}));return;}
 let result:any;if(f.op==='list_targets'){count++;result={workspaces:Array.from({length:count},(_,i)=>({workspace_id:'w'+i,name:'workspace '+i,puzzle_id:'3x3',active_entry_id:null})),views:[{tab_id:'tab2',workspace_id:'w1',focused:true}],next_cursor:null};}
 else result={workspace_id:f.workspace_id,puzzle_id:'3x3',revision:'opaque',active_entry_id:null,tab_id:'tab2',selection:{piece:'edge',sticker:'edge/U'},playback:{step:2,length:5,direction:1,playing:true,pending_turn:{index:2,move:{family:0,amount:1,reversed:false}}},editor:{expression:'?',bindings:[],diagnostics:[{code:'bad-character',category:'syntax',message:'unexpected character',owner:f.workspace_id,start:0,end:1,incomplete:false}],valid:false,displayed_revision:'previous'}};
 if(malformed)result={invalid:true};s.send(JSON.stringify({type:'reply',id:f.id,op:f.op,ok:true,result}));
 }}});
 const live=new LiveClient(`ws://127.0.0.1:${server.port}/agent/link`,'ABCDEFGH'),router=new ToolRouter(undefined,live);
 try{
 const first=await router.call('list_targets',{kind:'live'}),second=await router.call('list_targets',{kind:'live'});expect(first.result.targets).toHaveLength(1);expect(second.result.targets).toHaveLength(2);expect(second.result.views[0].workspace_id).toBe('w1');expect(liveOutputs.list_targets!.safeParse(second).success).toBe(true);
 const read=await router.call('inspect_cube',{target:'w1'});expect(read.result.selection.sticker).toBe('edge/U');expect(read.result.playback.pending_turn.index).toBe(2);expect(read.result.editor.valid).toBe(false);expect(read.result.editor.displayed_revision).toBe('previous');expect(liveOutputs.inspect_cube!.safeParse(read).success).toBe(true);expect(JSON.stringify([first,second,read])).not.toContain('a'.repeat(43));
 malformed=true;expect((await router.call('inspect_cube',{target:'w1'})).error.code).toBe('invalid_input');
 }finally{live.close();server.stop(true);}
});
test('unpaired private sessions work offline and tls is required remotely',async()=>{const router=new ToolRouter();const puzzles=await router.call('describe_puzzle',{});const id=puzzles.result.puzzles[0].id;const created=await router.call('create_session',{request_id:'new',source:{puzzle_id:id}});expect(created.error).toBeUndefined();expect((await router.call('inspect_cube',{target:created.result.target})).result.position.solved).toBe(true);expect(()=>new LiveClient('ws://example.com/agent/link','ABCDEFGH')).toThrow();});
test('sequence tools and workspace puzzle description route explicit live targets',async()=>{
 const calls:w.Command[]=[];
 const base={workspace_id:'workspace',puzzle_id:'3x3',revision:'r'};
 const router=new ToolRouter();const puzzle=(router.store.call('describe_puzzle',{}) as any).result.puzzles[0].id;
 const session=(router.store.call('create_session',{request_id:'create',source:{puzzle_id:puzzle}}) as any).result;
 const settings=(router.store.call('inspect_cube',{target:session.target,sections:['settings']}) as any).result.settings;
 const live={access:'observe',connection:'connected',async call(c:w.Command){calls.push(c);const result=c.op==='list_sequences'?{...base,active:{entry_id:null,is_draft:true},entries:[],next_cursor:null}:c.op==='read_sequence'?{...base,entry_id:null,is_draft:true,name:null,expression:'R',bindings:[],diagnostics:[],notation_version:1,sync:null}:{...base,puzzle_id:puzzle,notation_version:1,settings};return {ok:true,result};}} as unknown as LiveClient;
 const paired=new ToolRouter(router.store,live);
 for(const [name,args] of [['list_sequences',{target:'workspace',limit:10}],['read_sequence',{target:'workspace',entry:{kind:'draft'}}],['describe_puzzle',{target:'workspace'}]] as const){const r=await paired.call(name,args);expect(r.error).toBeUndefined();expect(r.result.target).toBe('workspace');expect(liveOutputs[name]!.safeParse(r).success).toBe(true);}
 expect(calls.map(c=>c.op)).toEqual(['list_sequences','read_sequence','describe_puzzle']);expect((calls[0] as any).limit).toBe(10);
});
test('unsupported live description fields are rejected locally and all live inputs fit wire commands',async()=>{
 const commands:w.Command[]=[];const live={async call(c:w.Command){commands.push(c);return {ok:false,error:{code:'unknown_id',message:'fixture'}};}} as unknown as LiveClient;
 const router=new ToolRouter(undefined,live);
 expect((await router.call('describe_puzzle',{target:'w',puzzle_id:'p'})).error.code).toBe('invalid_input');expect(commands).toHaveLength(0);
 for(const [name,args] of [['describe_puzzle',{target:'w'}],['inspect_cube',{target:'w',sections:['editor'],slot:0}],['list_sequences',{target:'w',cursor:'c',limit:10}],['read_sequence',{target:'w',entry:{kind:'draft'}}],['list_targets',{kind:'live'}]] as const)await router.call(name,args);
 expect(commands).toHaveLength(5);for(const command of commands)expect(w.command.safeParse(command).success).toBe(true);
});
test('connection failures are target unavailable',async()=>{
 const server=Bun.serve({port:0,hostname:'127.0.0.1',fetch(){return new Response('unavailable',{status:503});}});
 const live=new LiveClient(`ws://127.0.0.1:${server.port}/agent/link`,'ABCDEFGH');try{expect((await live.call({op:'list_targets'})).error.code).toBe('target_unavailable');}finally{live.close();server.stop(true);}
});
test('all live write tools preserve request ids, receipts, save status and typed errors',async()=>{
 const received:any[]=[];const counts=new Map<string,number>();let replyError:any;
 const fixture=new ToolRouter();const puzzle=(await fixture.call('describe_puzzle',{})).result.puzzles[0].id;
 const session=(await fixture.call('create_session',{request_id:'fixture',source:{puzzle_id:puzzle}})).result;
 const settings=(await fixture.call('inspect_cube',{target:session.target,sections:['settings']})).result.settings;
 const playback={step:0,length:1,direction:1,playing:false,pending_turn:null};
 const server=Bun.serve({port:0,hostname:'127.0.0.1',fetch(r,s){if(s.upgrade(r))return;return new Response('no');},websocket:{message(s,raw){
  const decoded=w.decodeAgentFrame(String(raw));expect(decoded.ok).toBe(true);if(!decoded.ok)return;const f=decoded.frame as any;
  if(f.type==='hello'){s.send(JSON.stringify({v:1,type:'welcome',grant_id:'g',secret:'a'.repeat(43),access:'edit',device_id:'d',device:'online'}));return;}
  received.push(f);const replayed=counts.has(f.id);counts.set(f.id,(counts.get(f.id)??0)+1);
  const base={workspace_id:'w',puzzle_id:puzzle,revision:'next',receipt:{request_id:f.id,replayed}};
  const save={local:'saved',sync:'pending'};
  const results:any={write_sequence:{...base,entry_id:'entry',is_draft:false,name:'name',valid:true,diagnostics:[],notation_version:1,cursor:null,save},open_sequence:{...base,entry_id:'entry',name:'name',playback},delete_sequence:{...base,entry_id:'entry',save},playback:{...base,playback},update_settings:{...base,settings,applied:[{field:'editor.speed',scope:'device'}],save:null}};
  s.send(JSON.stringify(replyError?{type:'reply',id:f.id,ok:false,error:replyError}:{type:'reply',id:f.id,op:f.op,ok:true,result:results[f.op]}));
 }}});
 const live=new LiveClient(`ws://127.0.0.1:${server.port}/agent/link`,'ABCDEFGH'),router=new ToolRouter(fixture.store,live);
 try{
 const cases:any={write_sequence:{destination:{kind:'new'},expression:'R',bindings:[{kind:'library',alias:'a',entry_id:'entry'}]},open_sequence:{entry_id:'entry'},delete_sequence:{entry_id:'entry'},playback:{action:{kind:'seek',step:0}},update_settings:{patch:{editor:{speed:2,inverse:true}}}};
 for(const [op,args] of Object.entries(cases)){
  const input={target:'w',expected_revision:'old',request_id:op,...args as object};
  const first=await router.call(op,input),retry=await router.call(op,input);
  expect(first.error).toBeUndefined();expect(first.result.receipt).toEqual({request_id:op,replayed:false});expect(retry.result.receipt.replayed).toBe(true);
  expect(liveOutputs[op]!.safeParse(first).success).toBe(true);expect(received.at(-1)).toMatchObject({id:op,workspace_id:'w',expected_revision:'old'});expect(received.at(-1).target).toBeUndefined();expect(received.at(-1).request_id).toBeUndefined();
  if(first.result.save)expect(first.result.save).toEqual({local:'saved',sync:'pending'});
 }
 for(const error of [{code:'revision_conflict',revision:'latest',message:'changed'},{code:'outcome_unknown',reason:'timeout',workspace_id:'w',message:'unknown'},{code:'access_denied',reason:'revoked',message:'revoked'}]){
  replyError=error;expect((await router.call('playback',{target:'w',expected_revision:'old',request_id:'error',action:{kind:'pause'}})).error).toEqual(error);
 }
 // New tools cannot mutate private targets; existing private tools still work when paired.
 expect((await router.call('playback',{target:session.target,expected_revision:session.revision,request_id:'private',action:{kind:'play'}})).error.code).toBe('unknown_id');
 expect((await router.call('inspect_cube',{target:session.target})).result.position.solved).toBe(true);
 expect(JSON.stringify(await router.call('playback',{target:'w',expected_revision:'old',request_id:'error',action:{kind:'pause'}}))).not.toContain('a'.repeat(43));
 }finally{live.close();server.stop(true);}
});

test('settings input rejects unsupported camera pose writes',()=>{
 const input={target:'w',expected_revision:'r',request_id:'camera',patch:{view:{camera_pose:[0,0,1]}}};
 expect(liveInputs.update_settings.safeParse(input).success).toBe(false);
 expect(liveInputs.update_settings.safeParse({...input,patch:{view:{selection:{piece:null,sticker:null}}}}).success).toBe(true);
});

test('mcp reconnect retries a dispatched write on the receipt-owning browser tab exactly once',async()=>{
 const relay=createRelay();let agentSocket:any;
 const server=Bun.serve({port:0,hostname:'127.0.0.1',fetch(r,s){return relay.upgrade(r,s)??new Response('no');},websocket:{...relay.websocket,open(s){relay.websocket.open(s);if(s.data.kind==='agent')agentSocket=s;}}});
 const origin=`http://127.0.0.1:${server.port}`,base=origin.replace('http','ws');
 const browsers:WebSocket[]=[];
 async function browser(tab:string){
  const socket=new WebSocket(base+w.browserPath,{headers:{Origin:origin}} as any);browsers.push(socket);
  const queue:any[]=[];const waiters:((f:any)=>void)[]=[];
  socket.onmessage=e=>{const f=JSON.parse(String(e.data));expect(w.decodeRelayToBrowser(String(e.data)).ok).toBe(true);const waiter=waiters.shift();if(waiter)waiter(f);else queue.push(f);};
  await new Promise<void>(resolve=>socket.onopen=()=>resolve());
  const send=(f:any)=>socket.send(JSON.stringify(f));
  const next=async(type:string):Promise<any>=>{for(;;){const f=queue.length?queue.shift():await new Promise(r=>waiters.push(r));if(f.type===type)return f;}};
  send({v:1,type:'hello',device_id:'device',tab_id:tab});await next('grants');
  return {send,next};
 }
 let live:LiveClient|undefined;
 try{
  const b=await browser('receipt-tab'),c=await browser('other-tab');
  b.send({type:'presence',focused:true,open_workspaces:['w'],active_workspace_id:'w'});
  b.send({type:'pair_open',id:'pair',access:'edit'});const code=(await b.next('pair_code')).code;
  live=new LiveClient(base+w.agentPath,code);const router=new ToolRouter(undefined,live);
  const input={target:'w',expected_revision:'old',request_id:'retry',entry_id:'entry'};
  const first=router.call('delete_sequence',input),dispatched=await b.next('command');
  // Fake browser commits once and keeps its receipt; the agent link loses the reply.
  let mutations=1;
  const receipts=new Map([[dispatched.grant_id+':'+dispatched.request_id,{workspace_id:'w',puzzle_id:'3x3',revision:'new',entry_id:'entry',save:{local:'saved',sync:'pending'},receipt:{request_id:'retry',replayed:false}}]]);
  agentSocket.close();
  expect((await first).error).toMatchObject({code:'outcome_unknown',workspace_id:'w'});
  b.send({type:'presence',focused:false,open_workspaces:[],active_workspace_id:null});
  c.send({type:'presence',focused:true,open_workspaces:['w'],active_workspace_id:'w'});
  // An ack on c establishes that the new presence was processed before retrying.
  c.send({type:'revoke',id:'barrier',grant_id:'missing'});await c.next('ack');
  const retry=router.call('delete_sequence',input),forwarded=await b.next('command');
  expect(forwarded.request_id).toBe(dispatched.request_id);expect(forwarded.grant_id).toBe(dispatched.grant_id);
  const saved=receipts.get(forwarded.grant_id+':'+forwarded.request_id);
  if(!saved)mutations++;
  expect(saved).toBeDefined();
  b.send({type:'reply',id:forwarded.id,op:'delete_sequence',ok:true,result:{...saved,receipt:{request_id:'retry',replayed:true}}});
  const result=await retry;expect(result.result.receipt).toEqual({request_id:'retry',replayed:true});expect(result.result.revision).toBe('new');expect(mutations).toBe(1);
 }finally{live?.close();for(const b of browsers)b.close();server.stop(true);}
});
