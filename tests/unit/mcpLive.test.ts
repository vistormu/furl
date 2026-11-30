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
