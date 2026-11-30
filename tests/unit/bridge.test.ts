import {test,expect} from 'bun:test';
import {BrowserObserver, type LiveView} from '../../src/agent/bridge.ts';
import {decodeReply,reservedWriteOps} from '../../src/agent/wire.ts';
import * as D from '../../src/domain/index.ts';
import type {LocalState,Workspace} from '../../src/storage/index.ts';
const puzzle=D.getPuzzle('3x3x3')!;
const w=(id:string):Workspace=>({id,puzzleId:puzzle.id,name:id,background:puzzle.defaultBackground,defaultView:puzzle.defaultView,primitives:[...puzzle.defaultPrimitives]});
const local:LocalState={version:1,deviceId:crypto.randomUUID(),revision:0,records:[],outbox:[],draft:null,activeId:null};
const entry={version:1 as const,id:crypto.randomUUID(),puzzle:'3x3x3:a',notation:1 as const,name:null,expression:'(',bindings:[]};
function fixture(){
 const workspaces=[w('a'),w('b'),w('closed')];
 const live:LiveView={workspace:workspaces[0]!,local,entry,expression:'(',camera:[0,0,6,0,1,0,1],position:puzzle.solvedState(),selected:'CORNERS:0/U',labels:new Map(),valid:false,diagnostics:[{code:'missing-close',category:'syntax',message:'bad input',owner:entry.id,start:0,end:1,incomplete:true} as D.SequenceError],playback:{step:0,length:2,direction:1,playing:true,pending_turn:{index:0,move:{family:0,amount:1,reversed:false}}},editor:{inverse:false,simplify:false,analytics:false,speed:1}};
 const open=new Map([['a',()=>live],['b',()=>({...live,workspace:workspaces[1]!,expression:'R'})]]);
 const observer=new BrowserObserver({read:async()=>structuredClone(local)},'tab-a',open,()=>workspaces,()=>true);
 const call=async(op:string,args={})=>{const r=await observer.handle({type:'command',id:'r',request_id:'x',grant_id:'g',access:'observe',op,...args});expect(decodeReply(r).ok).toBe(true);return r as any;};
 return {live,workspaces,observer,call};
}
test('discovery includes open views, unopened workspaces and later additions',async()=>{const f=fixture();let r=await f.call('list_targets');expect(r.result.workspaces).toHaveLength(3);expect(r.result.views.map((v:any)=>v.workspace_id)).toEqual(['a','b']);f.workspaces.push(w('later'));expect((await f.call('list_targets')).result.workspaces).toHaveLength(4);});
test('live snapshot preserves invalid draft, selected sticker and in-flight turn',async()=>{const f=fixture();const r=await f.call('inspect_cube',{workspace_id:'a'});expect(r.result.editor.expression).toBe('(');expect(r.result.editor.valid).toBe(false);expect(r.result.editor.diagnostics[0]).toMatchObject({owner:'a',start:0,end:1});expect(r.result.selection.sticker).toBe('CORNERS:0/U');expect(r.result.playback.step).toBe(0);expect(r.result.playback.pending_turn.index).toBe(0);expect(r.result.tab_id).toBe('tab-a');expect((await f.call('inspect_cube',{workspace_id:'b'})).result.editor.expression).toBe('R');});
test('storage snapshot has no view and explicit view requests fail',async()=>{const f=fixture();const r=await f.call('inspect_cube',{workspace_id:'closed'});expect(r.result.tab_id).toBeNull();expect(r.result.position.solved).toBe(true);expect(r.result.unavailable_sections).toEqual(['selection','view','playback']);expect((await f.call('inspect_cube',{workspace_id:'closed',sections:['selection']})).error.reason).toBe('no_open_view');});
test('each reserved write is denied before schema validation',async()=>{const f=fixture();for(const op of reservedWriteOps){expect((await f.call(op)).error).toMatchObject({code:'access_denied',reason:'observe_grant'});expect((await f.call(op,{access:'edit'})).error.reason).toBe('unsupported_in_v1');}});
test('revisions change for visible state and stay equal across pending animation progress',async()=>{const f=fixture();const rev=async()=>(await f.call('inspect_cube',{workspace_id:'a'})).result.revision;let old=await rev();expect(await rev()).toBe(old);f.live.playback.pending_turn=null;expect(await rev()).toBe(old);for(const mutate of [()=>f.live.expression='?',()=>f.live.selected=null,()=>f.live.editor.speed=2,()=>f.live.playback.playing=false,()=>f.live.playback.step=1,()=>f.live.labels=new Map([['CORNERS:0/U','x']])]){mutate();const next=await rev();expect(next).not.toBe(old);old=next;}});

test('camera snapshots copy camera state in both renderers without changing it',async()=>{
 const {Vector3}=await import('three');
 const {CubeRenderer}=await import('../../src/renderer/renderer.ts');
 const {PuzzleSceneRenderer}=await import('../../src/renderer/scene.ts');
 for(const klass of [CubeRenderer,PuzzleSceneRenderer]){
  const camera={position:new Vector3(1,2,3),up:new Vector3(0,1,0),zoom:2};
  const snapshot=klass.prototype.getCameraSnapshot.call({camera} as any);
  expect(snapshot).toEqual([1,2,3,0,1,0,2]);snapshot[0]=99;
  expect(camera.position.x).toBe(1);
 }
});

test('invalid edits preserve the displayed revision; separate tabs have distinct revisions',async()=>{
 const f=fixture();f.live.valid=true;f.live.expression='R';f.live.diagnostics=[];
 const good=(await f.call('inspect_cube',{workspace_id:'a'})).result;
 f.live.valid=false;f.live.expression='(';
 const bad=(await f.call('inspect_cube',{workspace_id:'a'})).result;
 expect(bad.revision).not.toBe(good.revision);
 expect(bad.editor.displayed_revision).toBe(good.editor.displayed_revision);
 const other=new BrowserObserver({read:async()=>structuredClone(local)},'tab-b',new Map([['a',()=>f.live]]),()=>f.workspaces,()=>false);
 const r=await other.handle({id:'r',op:'inspect_cube',access:'observe',workspace_id:'a'}) as any;
 expect(r.result.tab_id).toBe('tab-b');expect(r.result.revision).not.toBe(bad.revision);
});

test('sequence reads preserve bindings, sync state and stale page protection',async()=>{
 const f=fixture();
 const a={...entry,id:crypto.randomUUID(),name:'first',expression:'R',bindings:[{kind:'local' as const,name:'turn',expression:'U'}]};
 const b={...a,id:crypto.randomUUID(),name:'second',expression:'('};
 const saved=structuredClone(local);
 saved.records=[a,b].map(e=>({id:e.id,puzzle:e.puzzle,revision:1,operationId:crypto.randomUUID(),deviceId:saved.deviceId,deleted:false,entry:e}));
 f.live.local=saved;
 const list=await f.call('list_sequences',{workspace_id:'a',limit:1});
 expect(list.result.entries[0]).toMatchObject({name:'first',status:'valid',sync:'saved'});
 const second=await f.call('list_sequences',{workspace_id:'a',cursor:list.result.next_cursor});
 expect(second.result.entries[0]).toMatchObject({name:'second',status:'invalid'});
 const read=await f.call('read_sequence',{workspace_id:'a',entry:{kind:'entry',id:a.id}});
 expect(read.result.bindings).toEqual(a.bindings);
 f.live.expression='changed';
 expect((await f.call('list_sequences',{workspace_id:'a',cursor:list.result.next_cursor})).error.reason).toBe('stale_cursor');
});

test('socket sends strict hello and presence and uses relay grants as authority',async()=>{
 const {AgentBridge}=await import('../../src/agent/bridge.ts');
 const {decodeBrowserFrame,encodeFrame}=await import('../../src/agent/wire.ts');
 const f=fixture();
 const sent:any[]=[];
 const socket={readyState:1,onopen:null as any,onmessage:null as any,onclose:null as any,send(text:string){const d=decodeBrowserFrame(text);expect(d.ok).toBe(true);if(d.ok)sent.push(d.frame);},close(){}};
 const bridge=new AgentBridge(f.observer,'device',url=>{expect(url).toBe('wss://furl.example/agent/browser');return socket as any;},'https://furl.example/workspace/a');
 socket.onopen();expect(sent[0]).toMatchObject({type:'hello',v:1,device_id:'device',tab_id:'tab-a'});
 expect(sent[1]).toMatchObject({type:'presence',open_workspaces:['a','b'],focused:true});
 bridge.pair('observe');expect(sent.at(-1)).toMatchObject({type:'pair_open',access:'observe'});
 socket.onmessage({data:encodeFrame({type:'pair_code',id:'r',code:'ABCDEFGH',access:'observe',pairing_id:'pair',expires_at:Date.now()+1000})});
 expect(bridge.state.code?.code).toBe('ABCDEFGH');
 socket.onmessage({data:encodeFrame({type:'grants',grants:[{grant_id:'g',access:'observe',state:'connected',client_name:null,created_at:0}],pairings:[]})});
 expect(bridge.state.code).toBeUndefined();expect(bridge.state.grants).toHaveLength(1);
 bridge.revoke('g');expect(bridge.state.grants).toHaveLength(1);expect(sent.at(-1)).toMatchObject({type:'revoke',grant_id:'g'});
 socket.onmessage({data:encodeFrame({type:'grants',grants:[],pairings:[]})});expect(bridge.state.grants).toEqual([]);
 bridge.dispose();
});
