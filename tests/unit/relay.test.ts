import {test,expect} from 'bun:test';
import {createRelay} from '../../server/relay';
import * as w from '../../src/agent/wire';
function client(url:string,origin?:string){
 const socket=new WebSocket(url,(origin?{headers:{Origin:origin}}:{}) as any);const queue:any[]=[];const waiters:((f:any)=>void)[]=[];
 const opened=new Promise<void>(r=>socket.onopen=()=>r());const closed=new Promise<number>(r=>socket.onclose=e=>r(e.code));
 socket.onmessage=e=>{const f=JSON.parse(String(e.data));const decoded=url.endsWith('browser')?w.decodeRelayToBrowser(String(e.data)):w.decodeRelayToAgent(String(e.data));expect(decoded.ok).toBe(true);const waiter=waiters.shift();if(waiter)waiter(f);else queue.push(f);};
 return {socket,opened,closed,send:(f:any)=>socket.send(JSON.stringify(f)),async next(type:string):Promise<any>{for(;;){const f=queue.length?queue.shift():await new Promise(r=>waiters.push(r));if(f.type===type)return f;}}};
}
async function setup(){let clock=0;const relay=createRelay({now:()=>clock,timeoutMs:40});const server=Bun.serve({port:0,hostname:'127.0.0.1',fetch(r,s){return relay.upgrade(r,s)??new Response('no');},websocket:relay.websocket});const origin=`http://127.0.0.1:${server.port}`,base=origin.replace('http','ws');const clients:ReturnType<typeof client>[]=[];
 const browser=async(tab:string)=>{const c=client(base+w.browserPath,origin);clients.push(c);await c.opened;c.send({v:1,type:'hello',device_id:'device',tab_id:tab});await c.next('grants');return c;};
 const agent=async(code:string)=>{const c=client(base+w.agentPath);clients.push(c);await c.opened;c.send({v:1,type:'hello',auth:{kind:'code',code}});return c;};
 const pair=async(b:Awaited<ReturnType<typeof browser>>,access:w.Access='observe')=>{b.send({type:'pair_open',id:'p',access});return (await b.next('pair_code')).code;};
 return {browser,agent,pair,base,advance:(n:number)=>clock+=n,stop:()=>{for(const c of clients)c.socket.close();server.stop(true);}};
}
test('single use, expiry, grants reconnect, revocation and offline recovery',async()=>{const x=await setup();try{
 const b=await x.browser('one'),b2=await x.browser('two');const code=await x.pair(b);const a=await x.agent(code),welcome=await a.next('welcome');expect(welcome.secret).toHaveLength(43);
 const used=await x.agent(code);expect((await used.next('error')).error.reason).toBe('used_code');expect(await used.closed).toBe(4002);
 const expired=await x.pair(b);x.advance(w.codeTtlMs);expect((await (await x.agent(expired)).next('error')).error.reason).toBe('expired_code');
 b.socket.close();b2.socket.close();expect((await a.next('device')).state).toBe('offline');a.send({type:'command',id:'off',op:'list_targets'});expect((await a.next('reply')).error.reason).toBe('device_offline');
 const reopened=await x.browser('three');expect((await a.next('device')).state).toBe('online');
 reopened.send({type:'revoke',id:'r',grant_id:welcome.grant_id});await reopened.next('ack');expect((await a.next('revoked')).grant_id).toBe(welcome.grant_id);expect(await a.closed).toBe(4001);
 }finally{x.stop();}});
test('origin validation closes both endpoints',async()=>{const x=await setup();try{for(const path of [w.browserPath,w.agentPath]){const c=client(x.base+path,'https://evil.example');await c.opened;expect(await c.closed).toBe(4003);}}finally{x.stop();}});
test('presence routes, results pass unchanged, merge priority, timeout and tab close',async()=>{const x=await setup();try{
 const b=await x.browser('one'),c=await x.browser('two');b.send({type:'presence',focused:true,open_workspaces:['a'],active_workspace_id:'a'});c.send({type:'presence',focused:false,open_workspaces:['b'],active_workspace_id:'b'});
 const a=await x.agent(await x.pair(b));await a.next('welcome');
 a.send({type:'command',id:'read',op:'inspect_cube',workspace_id:'b'});const forwarded=await c.next('command');expect(forwarded.request_id).toBe('read');expect(forwarded.access).toBe('observe');expect(forwarded.secret).toBeUndefined();
 const result={anything:['opaque',1]};c.send({type:'reply',id:forwarded.id,op:'inspect_cube',ok:true,result});expect((await a.next('reply')).result).toEqual(result);
 a.send({type:'command',id:'merge',op:'list_targets'});const f1=await b.next('command'),f2=await c.next('command');
 const ws=(name:string)=>({workspace_id:'same',name,puzzle_id:'p',active_entry_id:null});
 c.send({type:'reply',id:f2.id,op:'list_targets',ok:true,result:{workspaces:[ws('second'),{...ws('new'),workspace_id:'new'}],views:[],next_cursor:null}});
 b.send({type:'reply',id:f1.id,op:'list_targets',ok:true,result:{workspaces:[ws('first')],views:[],next_cursor:null}});
 expect((await a.next('reply')).result.workspaces.map((v:any)=>v.name)).toEqual(['first','new']);
 a.send({type:'command',id:'timeout',op:'describe_puzzle',workspace_id:'a'});await b.next('command');expect((await a.next('reply')).error.reason).toBe('timeout');
 a.send({type:'command',id:'closed',op:'describe_puzzle',workspace_id:'a'});await b.next('command');b.socket.close();expect((await a.next('reply')).error.reason).toBe('tab_closed');
 }finally{x.stop();}});
test('credentials reconnect only once, replacement closes old agent, browser frames contain no secret',async()=>{const x=await setup();try{
 const b=await x.browser('one'),other=await x.browser('two');const a=await x.agent(await x.pair(b));const welcome=await a.next('welcome');
 const reconnect=client(x.base+w.agentPath);await reconnect.opened;reconnect.send({v:1,type:'hello',auth:{kind:'grant',grant_id:welcome.grant_id,secret:welcome.secret}});const again=await reconnect.next('welcome');expect(again.secret).toBeUndefined();expect(await a.closed).toBe(4005);
 const panel=await other.next('grants');expect(JSON.stringify(panel)).not.toContain(welcome.secret);
 other.send({type:'revoke',id:'revoke',grant_id:welcome.grant_id});await other.next('ack');await reconnect.next('revoked');expect(await reconnect.closed).toBe(4001);
 const rejected=client(x.base+w.agentPath);await rejected.opened;rejected.send({v:1,type:'hello',auth:{kind:'grant',grant_id:welcome.grant_id,secret:welcome.secret}});expect((await rejected.next('error')).error.reason).toBe('revoked');expect(await rejected.closed).toBe(4002);
 }finally{x.stop();}});
test('observe grants receive typed write refusal and remain open',async()=>{const x=await setup();try{const b=await x.browser('one');for(const op of w.reservedWriteOps){const a=await x.agent(await x.pair(b));await a.next('welcome');a.send({type:'command',id:'write',op});expect((await a.next('reply')).error).toMatchObject({code:'access_denied',reason:'observe_grant'});a.send({type:'command',id:'unknown',op:'unknown'});expect((await a.next('reply')).error.reason).toBe('unknown_op');}}finally{x.stop();}});
test('in-flight duplicate id rejected; partial discovery merges before timeout',async()=>{const x=await setup();try{const b=await x.browser('one');await x.browser('two');const a=await x.agent(await x.pair(b));await a.next('welcome');a.send({type:'command',id:'same',op:'list_targets'});const f=await b.next('command');a.send({type:'command',id:'same',op:'list_targets'});expect((await a.next('reply')).error.reason).toBe('duplicate_id');b.send({type:'reply',id:f.id,op:'list_targets',ok:true,result:{workspaces:[],views:[],next_cursor:null}});expect((await a.next('reply')).result.workspaces).toEqual([]);}finally{x.stop();}});
test('malformed discovery and mismatched reply ops are dropped without consuming the request',async()=>{const x=await setup();try{
 const b=await x.browser('one'),a=await x.agent(await x.pair(b));await a.next('welcome');
 a.send({type:'command',id:'discovery',op:'list_targets'});const f=await b.next('command');
 b.send({type:'reply',id:f.id,op:'inspect_cube',ok:true,result:{}});
 b.send({type:'reply',id:f.id,op:'list_targets',ok:true,result:{workspaces:42}});
 b.send({type:'reply',id:f.id,op:'list_targets',ok:true,result:{workspaces:[],views:[],next_cursor:null}});
 expect((await a.next('reply')).result).toEqual({workspaces:[],views:[],next_cursor:null});
 a.send({type:'command',id:'inspect',op:'inspect_cube',workspace_id:'w'});const read=await b.next('command');
 b.send({type:'reply',id:read.id,op:'list_sequences',ok:false,error:{code:'unknown_id',message:'wrong op'}});
 b.send({type:'reply',id:read.id,op:'inspect_cube',ok:false,error:{code:'unknown_id',message:'right op'}});
 expect((await a.next('reply')).error.message).toBe('right op');
 }finally{x.stop();}});
test('expiry sweep purges code records and failed-address buckets',()=>{
 let clock=0;const relay=createRelay({now:()=>clock});
 const browser={data:{kind:'browser'},send(){},close(){}} as any;
 relay.websocket.message(browser,JSON.stringify({v:1,type:'hello',device_id:'d',tab_id:'t'}));
 relay.websocket.message(browser,JSON.stringify({type:'pair_open',id:'p',access:'observe'}));
 for(const remoteAddress of ['a','b'])relay.websocket.message({data:{kind:'agent'},remoteAddress,send(){},close(){}} as any,JSON.stringify({v:1,type:'hello',auth:{kind:'code',code:'ABCDEFGH'}}));
 expect((relay as any).sweep()).toEqual({codes:1,failed:2});clock=60000;
 expect((relay as any).sweep()).toEqual({codes:1,failed:0});clock=w.codeTtlMs;
 expect((relay as any).sweep()).toEqual({codes:0,failed:0});
});
test('edit writes route by workspace, pin retries, forward conflicts, and report uncertain dispatch',async()=>{const x=await setup();try{
 const b=await x.browser('one'),c=await x.browser('two');
 b.send({type:'presence',focused:false,open_workspaces:['w'],active_workspace_id:'w'});
 c.send({type:'presence',focused:true,open_workspaces:[],active_workspace_id:null});
 const a=await x.agent(await x.pair(b,'edit'));await a.next('welcome');
 const cmd={type:'command',id:'retry',op:'delete_sequence',workspace_id:'w',expected_revision:'r',entry_id:'entry'};
 a.send(cmd);const first=await b.next('command');expect(first).toMatchObject({request_id:'retry',access:'edit',workspace_id:'w'});
 expect((await a.next('reply')).error).toMatchObject({code:'outcome_unknown',reason:'timeout',workspace_id:'w'});
 // A late reply cannot complete a later request. Presence now prefers the other tab.
 b.send({type:'reply',id:first.id,ok:false,error:{code:'revision_conflict',revision:'late',message:'late'}});
 b.send({type:'presence',focused:false,open_workspaces:[],active_workspace_id:null});
 c.send({type:'presence',focused:true,open_workspaces:['w'],active_workspace_id:'w'});
 a.send(cmd);const retry=await b.next('command');expect(retry.request_id).toBe(first.request_id);expect(retry.id).not.toBe(first.id);
 b.send({type:'reply',id:retry.id,ok:false,error:{code:'revision_conflict',revision:'latest',workspace_id:'w',message:'changed'}});
 expect((await a.next('reply')).error.revision).toBe('latest');
 a.send(cmd);await b.next('command');b.socket.close();
 expect((await a.next('reply')).error).toMatchObject({code:'outcome_unknown',reason:'tab_closed',workspace_id:'w'});
 // A vanished pinned tab falls back to normal routing.
 a.send(cmd);const fallback=await c.next('command');expect(fallback.request_id).toBe('retry');
 c.send({type:'reply',id:fallback.id,ok:false,error:{code:'revision_conflict',revision:'latest',message:'changed'}});await a.next('reply');
 a.send({type:'command',id:'bad',op:'playback',workspace_id:'w'});expect((await a.next('reply')).error.reason).toBe('bad_frame');
 a.send({type:'command',id:'unknown',op:'unknown'});expect((await a.next('reply')).error.reason).toBe('unknown_op');
 }finally{x.stop();}});
test('known unsupported operations get typed errors with the link open',async()=>{const x=await setup();try{
 const b=await x.browser('one'),a=await x.agent(await x.pair(b,'edit'));await a.next('welcome');
 const schema=w.commandSchemas.playback;try{w.commandSchemas.playback=undefined;a.send({type:'command',id:'unsupported',op:'playback',workspace_id:'w'});expect((await a.next('reply')).error).toMatchObject({code:'invalid_input',reason:'unsupported_in_v1',workspace_id:'w'});}finally{w.commandSchemas.playback=schema;}
 a.send({type:'command',id:'still-open',op:'unknown'});expect((await a.next('reply')).id).toBe('still-open');
 }finally{x.stop();}});

test('revocation removes old grant routing pins and isolates its receipts from a new grant',async()=>{const x=await setup();try{
 const b=await x.browser('old-tab'),c=await x.browser('new-tab');
 b.send({type:'presence',focused:true,open_workspaces:['w'],active_workspace_id:'w'});
 const a=await x.agent(await x.pair(b,'edit')),old=await a.next('welcome');
 const command={type:'command',id:'same-request',op:'delete_sequence',workspace_id:'w',expected_revision:'old',entry_id:'entry'};
 a.send(command);const original=await b.next('command');
 const receipt={workspace_id:'w',puzzle_id:'3x3',revision:'new',entry_id:'entry',save:{local:'saved',sync:'pending'},receipt:{request_id:command.id,replayed:false}};
 const receipts=new Map([[old.grant_id+':'+command.id,receipt]]);
 b.send({type:'reply',id:original.id,op:command.op,ok:true,result:receipt});await a.next('reply');
 b.send({type:'revoke',id:'revoke',grant_id:old.grant_id});await b.next('ack');await a.next('revoked');expect(await a.closed).toBe(4001);
 b.send({type:'presence',focused:false,open_workspaces:[],active_workspace_id:null});
 c.send({type:'presence',focused:true,open_workspaces:['w'],active_workspace_id:'w'});
 const fresh=await x.agent(await x.pair(c,'edit')),grant=await fresh.next('welcome');expect(grant.grant_id).not.toBe(old.grant_id);
 fresh.send(command);const forwarded=await c.next('command');
 expect(forwarded.grant_id).toBe(grant.grant_id);expect(receipts.has(forwarded.grant_id+':'+forwarded.request_id)).toBe(false);
 c.send({type:'reply',id:forwarded.id,ok:false,error:{code:'revision_conflict',revision:'new',message:'fresh revision check'}});
 expect((await fresh.next('reply')).error).toMatchObject({code:'revision_conflict',revision:'new'});
 }finally{x.stop();}});
