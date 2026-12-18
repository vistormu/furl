import {StorageClient, bindWorkspaces} from '../../src/storage';
import {storageFixture} from './storage-fixture';
import {test,expect} from 'bun:test';
import {agentDeviceId,BrowserObserver,registerAgentView, type LiveView} from '../../src/agent/bridge.ts';
import {decodeReply,reservedWriteOps} from '../../src/agent/wire.ts';
import * as D from '../../src/domain/index.ts';
import type {LocalState,Workspace} from '../../src/storage/index.ts';
const puzzle=D.getPuzzle('3x3x3')!;
const w=(id:string):Workspace=>({id,puzzleId:puzzle.id,name:id,background:puzzle.defaultBackground,defaultView:puzzle.defaultView,primitives:[...puzzle.defaultPrimitives]});
const local:LocalState={version:1,deviceId:crypto.randomUUID(),revision:0,records:[],outbox:[],draft:null,activeId:null};
const entry={version:1 as const,id:crypto.randomUUID(),puzzle:'3x3x3:a',notation:1 as const,name:null,expression:'(',bindings:[]};
function fixture(){
 const workspaces=[w('a'),w('b'),w('closed')];
 const live:LiveView={workspace:workspaces[0]!,local,entry,expression:'(',camera:[0,0,6,0,1,0,1],position:puzzle.solvedState(),selected:'CORNERS:0/U',labels:new Map(),displayedRevision:crypto.randomUUID(),valid:false,diagnostics:[{code:'missing-close',category:'syntax',message:'bad input',owner:entry.id,start:0,end:1,incomplete:true} as D.SequenceError],playback:{step:0,length:2,direction:1,playing:true,pending_turn:{index:0,move:{family:0,amount:1,reversed:false}}},editor:{inverse:false,simplify:null,mirror:null,analytics:false,speed:1}};
 const open=new Map([['a',()=>live],['b',()=>({...live,workspace:workspaces[1]!,expression:'R'})]]);
 const observer=new BrowserObserver({read:async()=>structuredClone(local)},'tab-a',open,()=>workspaces,()=>true);
 const call=async(op:string,args={})=>{const r=await observer.handle({type:'command',id:'r',request_id:'x',grant_id:'g',access:'observe',op,...args});expect(decodeReply(r).ok).toBe(true);return r as any;};
 return {live,workspaces,observer,call};
}
test('discovery includes open views, unopened workspaces and later additions',async()=>{const f=fixture();let r=await f.call('list_targets');expect(r.result.workspaces).toHaveLength(3);expect(r.result.views.map((v:any)=>v.workspace_id)).toEqual(['a','b']);f.workspaces.push(w('later'));expect((await f.call('list_targets')).result.workspaces).toHaveLength(4);});
test('disposing a replaced registration keeps the newer view', () => {
 const f=fixture(); const observer=new BrowserObserver({read:async()=>structuredClone(local)},'tab');
 const old=()=>f.live, current=()=>({...f.live,expression:'R'});
 const disposeOld=registerAgentView('registration-test',old), disposeCurrent=registerAgentView('registration-test',current);
 try { disposeOld(); expect(observer.open.get('registration-test')).toBe(current); }
 finally { disposeCurrent(); }
 expect(observer.open.has('registration-test')).toBe(false);
});
test('live snapshot preserves invalid draft, selected sticker and in-flight turn',async()=>{const f=fixture();const r=await f.call('inspect_cube',{workspace_id:'a'});expect(r.result.editor.expression).toBe('(');expect(r.result.editor.valid).toBe(false);expect(r.result.editor.diagnostics[0]).toMatchObject({owner:'a',start:0,end:1});expect(r.result.selection.sticker).toBe('CORNERS:0/U');expect(r.result.playback.step).toBe(0);expect(r.result.playback.pending_turn.index).toBe(0);expect(r.result.tab_id).toBe('tab-a');expect((await f.call('inspect_cube',{workspace_id:'b'})).result.editor.expression).toBe('R');});
test('storage snapshot has no view and explicit view requests fail',async()=>{const f=fixture();const r=await f.call('inspect_cube',{workspace_id:'closed'});expect(r.result.tab_id).toBeNull();expect(r.result.position.solved).toBe(true);expect(r.result.unavailable_sections).toEqual(['selection','view','playback']);expect((await f.call('inspect_cube',{workspace_id:'closed',sections:['selection']})).error.reason).toBe('no_open_view');});
test('sticker inspection reports workspace overrides and tracks palette changes in the revision', async () => {
 const f = fixture();
 const inspect = async () => (await f.call('inspect_cube', {workspace_id: 'a', sections: ['stickers']})).result;
 const original = await inspect();
 f.workspaces[0]!.stickerColors = {U: '#123456'};
 const custom = await inspect();
 expect(custom.revision).not.toBe(original.revision);
 expect(custom.stickers).toEqual(original.stickers.map((sticker: {location: {face: string}}) =>
  sticker.location.face === 'U' ? {...sticker, color: '#123456'} : sticker));
});
test('each reserved write is denied before schema validation',async()=>{const f=fixture();for(const op of reservedWriteOps){expect((await f.call(op)).error).toMatchObject({code:'access_denied',reason:'observe_grant'});expect((await f.call(op,{access:'edit'})).error.reason).toBe('bad_frame');}});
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
 bridge.createConnection('observe','codex');expect(sent.at(-1)).toMatchObject({type:'connection_create',access:'observe',label:'codex'});
 const created={type:'connection_created' as const,id:'r',token:'furl_abcdefgh.'+'x'.repeat(43),connection_id:'abcdefgh',access:'observe' as const,label:'codex',created_at:0,last_used_at:null};
 socket.onmessage({data:encodeFrame(created)});expect(bridge.state.created).toEqual(created);
 const {type,id,token,...info}=created;
 socket.onmessage({data:encodeFrame({type:'connections',connections:[info]})});
 expect(bridge.state.created).toEqual(created);expect(bridge.state.connections).toEqual([info]);
 bridge.dismissCreated();expect(bridge.state.created).toBeUndefined();
 bridge.revokeConnection('abcdefgh');expect(bridge.state.connections).toHaveLength(1);expect(sent.at(-1)).toMatchObject({type:'connection_revoke',connection_id:'abcdefgh'});
 socket.onmessage({data:encodeFrame({type:'ack',id:'r'})});
 socket.onmessage({data:encodeFrame({type:'connections',connections:[]})});expect(bridge.state.connections).toEqual([]);
 socket.onmessage({data:encodeFrame({type:'error',id:'r',error:{code:'invalid_input',message:'test error'}})});expect(bridge.state.error).toBe('test error');
 socket.onmessage({data:encodeFrame(created)});expect(bridge.state.error).toBeUndefined();
 socket.onclose();expect(bridge.state.created).toBeUndefined();
 socket.onmessage({data:encodeFrame(created)});
 bridge.dispose();expect(bridge.state.created).toBeUndefined();
});

test('first invalid observation identifies the earlier displayed cube, not the invalid draft',async()=>{
 const f=fixture();
 const first=(await f.call('inspect_cube',{workspace_id:'a'})).result;
 expect(first.editor.displayed_revision).not.toBe(first.revision);
 expect(first.editor.displayed_revision).toBe(f.live.displayedRevision);
 f.live.expression='((';const next=(await f.call('inspect_cube',{workspace_id:'a'})).result;
 expect(next.editor.displayed_revision).toBe(first.editor.displayed_revision);
});

test('unrelated workspace edits and saves preserve revisions and open page cursors',async()=>{
 const f=fixture();f.live.local=structuredClone(local);
 const entries=['first','second'].map(name=>({...entry,id:crypto.randomUUID(),name,expression:'R'}));
 f.live.local.records=entries.map(e=>({id:e.id,puzzle:e.puzzle,revision:1,operationId:crypto.randomUUID(),deviceId:local.deviceId,deleted:false,entry:e}));
 const first=(await f.call('list_sequences',{workspace_id:'a',limit:1})).result;
 f.live.local.revision++;
 f.live.local.draft={version:1,entry:{...entry,puzzle:'3x3x3:b'}};
 f.live.local.activeId=f.live.local.draft.entry.id;
 f.live.local.outbox.push({status:'pending',operation:{version:1,id:crypto.randomUUID(),deviceId:local.deviceId,kind:'put',entry:{...entry,puzzle:'3x3x3:b'}}});
 const next=await f.call('list_sequences',{workspace_id:'a',cursor:first.next_cursor});
 expect(next.ok).toBe(true);expect(next.result.revision).toBe(first.revision);expect(next.result.entries[0].name).toBe('second');
});

test('notation frame belongs to the mounted view even when saved settings change',async()=>{
 const f=fixture();const frame=f.live.workspace.defaultView;
 f.workspaces[0]={...f.workspaces[0]!,defaultView:'front'};
 const r=(await f.call('inspect_cube',{workspace_id:'a'})).result;
 expect(r.view.notation_frame).toBe(frame);
 f.live.workspace={...f.live.workspace,defaultView:'other-frame'};
 const next=(await f.call('inspect_cube',{workspace_id:'a'})).result;
 expect(next.revision).not.toBe(r.revision);
});

test('failed connections back off, cap at a minute and reset after a valid relay frame',async()=>{
 const {AgentBridge}=await import('../../src/agent/bridge.ts');
 const f=fixture();const delays:number[]=[];let retry:(()=>void)|undefined;
 const socket={readyState:1,onopen:null as any,onerror:null as any,onmessage:null as any,onclose:null as any,send(){},close(){}};
 const schedule=(function(this:unknown,fn:()=>void,delay:number){expect(this).toBeUndefined();delays.push(delay);retry=fn;return undefined;}) as unknown as typeof setTimeout;
 const bridge=new AgentBridge(f.observer,'device',()=>socket as any,'https://furl.example',schedule);
 try{
  for(let i=0;i<7;i++){socket.onclose();expect(retry).toBeDefined();retry!();}
  expect(delays).toEqual([2000,4000,8000,16000,32000,60000,60000]);
  socket.onmessage({data:JSON.stringify({type:'connections',connections:[]})});
  socket.onclose();expect(delays.at(-1)).toBe(2000);
 }finally{bridge.dispose();}
});

test('an unobserved valid turn followed by an invalid edit keeps the new displayed cube identity',async()=>{
 const f=fixture();f.live.valid=true;
 const old=(await f.call('inspect_cube',{workspace_id:'a'})).result;
 f.live.position=puzzle.applyMoves(puzzle.solvedState(),[{family:0,amount:1,reversed:false}]);
 f.live.displayedRevision=crypto.randomUUID();f.live.valid=false;
 const next=(await f.call('inspect_cube',{workspace_id:'a'})).result;
 expect(next.editor.displayed_revision).toBe(f.live.displayedRevision);
 expect(next.editor.displayed_revision).not.toBe(old.revision);
 expect(next.editor.displayed_revision).not.toBe(next.revision);
});

test('write revision admission, receipts and whole patch validation precede effects',async()=>{
 const f=fixture();let effects=0;
 f.live.actions={execute(a){effects++;if(a.op==='playback')f.live.playback.playing=false;}};
 const revision=async()=>(await f.call('inspect_cube',{workspace_id:'a'})).result.revision;
 const send=async(op:string,args:Record<string,unknown>,request_id=crypto.randomUUID())=>{
  const reply=await f.observer.handle({type:'command',id:'relay',grant_id:'g',request_id,access:'edit',workspace_id:'a',op,...args});expect(decodeReply(reply).ok).toBe(true);return reply as any;
 };
 const expected_revision=await revision();f.live.expression='user edit';
 const conflict=await send('playback',{expected_revision,action:{kind:'seek',step:0}});
 expect(conflict.error).toMatchObject({code:'revision_conflict',revision:await revision()});expect(effects).toBe(0);
 const token=crypto.randomUUID();const body={expected_revision,action:{kind:'pause'}};
 const success=await send('playback',body,token);expect(success.ok).toBe(true);expect(effects).toBe(1);
 f.live.expression='another user edit';
 const replay=await send('playback',body,token);expect(replay.result.receipt.replayed).toBe(true);expect(replay.result.revision).toBe(success.result.revision);expect(effects).toBe(1);
 expect((await send('playback',{...body,action:{kind:'play'}},token)).error.code).toBe('request_id_reused');
 const invalid=await send('update_settings',{expected_revision:await revision(),patch:{workspace:{name:'valid name'},editor:{speed:123}}});
 expect(invalid.error.field).toBe('editor.speed');expect(effects).toBe(1);
});

test('delete dependency protection reports dependent identities without invoking ui',async()=>{
 const f=fixture();const saved=structuredClone(local);let effects=0;f.live.actions={execute(){effects++;}};
 const first={...entry,name:'first',expression:'R'};
 const dependent={...entry,id:crypto.randomUUID(),name:'dependent',expression:'$first',bindings:[{kind:'saved' as const,name:'first',targetId:first.id}]};
 saved.records=[first,dependent].map(e=>({id:e.id,puzzle:e.puzzle,revision:1,operationId:crypto.randomUUID(),deviceId:saved.deviceId,deleted:false,entry:e}));f.live.local=saved;
 const expected_revision=(await f.call('inspect_cube',{workspace_id:'a'})).result.revision;
 const reply=await f.observer.handle({id:'r',grant_id:'g',request_id:'delete',access:'edit',op:'delete_sequence',workspace_id:'a',expected_revision,entry_id:first.id}) as any;
 expect(decodeReply(reply).ok).toBe(true);expect(reply.error).toMatchObject({code:'dependency_conflict',dependent_ids:[dependent.id]});expect(effects).toBe(0);
});

test('local save failure records no receipt and a retry is evaluated again',async()=>{
 const f=fixture();let calls=0;
 f.live.actions={execute(){calls++;throw new Error('transaction aborted');}};
 const expected_revision=(await f.call('inspect_cube',{workspace_id:'a'})).result.revision;
 const command={id:'relay',grant_id:'g',request_id:'retry',access:'edit',op:'playback',workspace_id:'a',expected_revision,action:{kind:'pause'}};
 const first=await f.observer.handle(command) as any;
 expect(first.error).toMatchObject({code:'target_unavailable',reason:'storage_failed'});
 expect(decodeReply(first).ok).toBe(true);
 f.live.actions={execute(){calls++;f.live.playback.playing=false;}};
 const second=await f.observer.handle(command) as any;
 expect(second.result.receipt.replayed).toBe(false);expect(calls).toBe(2);
});

async function edit(f:ReturnType<typeof fixture>,op:string,args:Record<string,unknown>){
 const expected_revision=(await f.call('inspect_cube',{workspace_id:'a'})).result.revision;
 const reply=await f.observer.handle({id:'r',grant_id:'g',request_id:crypto.randomUUID(),access:'edit',workspace_id:'a',expected_revision,op,...args}) as any;
 expect(decodeReply(reply).ok).toBe(true);return reply;
}
test('selection writes reject piece-only and mismatched selections without invoking ui',async()=>{
 const f=fixture();let calls=0;f.live.actions={execute(){calls++;}};
 for(const selection of [{piece:'CORNERS:0',sticker:null},{piece:'CORNERS:1',sticker:'CORNERS:0/U'},{piece:null,sticker:'missing'}]){
  const r=await edit(f,'update_settings',{patch:{view:{selection}}});
  expect(r.error).toMatchObject({code:'invalid_input',field:'view.selection'});expect(calls).toBe(0);expect(f.live.selected).toBe('CORNERS:0/U');
 }
 for(const selection of [{piece:'CORNERS:0',sticker:'CORNERS:0/U'},{piece:null,sticker:null}])expect((await edit(f,'update_settings',{patch:{view:{selection}}})).ok).toBe(true);
 expect(calls).toBe(2);
});
test('blank names cannot unname an existing draft or entry destination',async()=>{
 const f=fixture();let calls=0;f.live.actions={execute(){calls++;}};
 const e={...entry,name:'saved',expression:'R'};f.live.entry=e;f.live.local=structuredClone(local);
 f.live.local.records=[{id:e.id,puzzle:e.puzzle,revision:1,operationId:crypto.randomUUID(),deviceId:local.deviceId,deleted:false,entry:e}];
 for(const destination of [{kind:'draft'},{kind:'entry',id:e.id}]){
  const r=await edit(f,'write_sequence',{destination,name:'  ',expression:'U'});expect(r.error).toMatchObject({code:'invalid_input',field:'name'});
 }
 expect(calls).toBe(0);expect(f.live.entry.name).toBe('saved');
});
test('write save status shares observation status, including settled and rejected saves',async()=>{
 for(const status of ['saved','pending','rejected'] as const){
  const f=fixture();const e={...entry,name:'saved',expression:'R'};f.live.entry=e;f.live.local=structuredClone(local);
  f.live.local.records=[{id:e.id,puzzle:e.puzzle,revision:1,operationId:crypto.randomUUID(),deviceId:local.deviceId,deleted:false,entry:e}];
  if(status!=='saved')f.live.local.outbox=[{status,operation:{version:1,id:crypto.randomUUID(),deviceId:local.deviceId,kind:'put',entry:e}}];
  f.live.actions={execute(){}};
  const r=await edit(f,'write_sequence',{destination:{kind:'draft'},expression:'R'});expect(r.result.save.sync).toBe(status);
 }
});
test('settings applied lists changed fields only with their persistence scopes',async()=>{
 const f=fixture();f.live.actions={execute(a){if(a.op==='update_settings'&&a.patch.editor?.speed)f.live.editor.speed=a.patch.editor.speed;}};
 const r=await edit(f,'update_settings',{patch:{editor:{speed:2,analytics:false,inverse:false},workspace:{name:'a'}}});
 expect(r.result.applied).toEqual([{field:'editor.speed',scope:'view'}]);
});
test('unopened writes validate dependencies, bindings and existence using storage read after revision',async()=>{
 for(const op of ['delete_sequence','binding','existence']){
  const e={...entry,name:'first',expression:'R'};
  const state=structuredClone(local);state.records=[{id:e.id,puzzle:e.puzzle,revision:1,operationId:crypto.randomUUID(),deviceId:local.deviceId,deleted:false,entry:e}];
  const bindingTarget={...e,id:crypto.randomUUID(),name:'binding target'};
  if(op==='binding')state.records.push({...state.records[0]!,id:bindingTarget.id,entry:bindingTarget});
  let reads=0,mutations=0,writing=false;
  const storage={read:async()=>{reads++;const next=structuredClone(state);if(writing&&reads>=3){if(op==='delete_sequence'){const dep={...e,id:crypto.randomUUID(),name:'dependent',bindings:[{kind:'saved' as const,name:'first',targetId:e.id}]};next.records.push({...next.records[0]!,id:dep.id,entry:dep});}else if(op==='binding')next.records=next.records.filter(r=>r.id!==bindingTarget.id);else next.records=[];}return next;},saveEntry:async()=>{mutations++;},deleteEntry:async()=>{mutations++;}};
  const observer=new BrowserObserver(storage,'tab',new Map(),()=>[w('a')],()=>true);
  const before=await observer.handle({id:'r',op:'inspect_cube',access:'observe',workspace_id:'a'}) as any;
  writing=true;reads=0;
  const args=op==='delete_sequence'?{op,entry_id:e.id}:{op:'write_sequence',destination:{kind:'entry',id:e.id},expression:'R',...(op==='binding'?{bindings:[{kind:'library',alias:'first',entry_id:bindingTarget.id}]}:{})};
  const r=await observer.handle({id:'r',request_id:'x',grant_id:'g',access:'edit',workspace_id:'a',expected_revision:before.result.revision,...args}) as any;
  expect(r.error?.code).toBe(op==='delete_sequence'?'dependency_conflict':'unknown_id');expect(mutations).toBe(0);
 }
});

test('agent identity is local, independent of sync and shared by reloads and tabs',()=>{
 const values=new Map<string,string>();
 const storage={getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);}};
 const id=agentDeviceId(storage);
 expect(id).toMatch(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);
 expect(id).not.toBe(local.deviceId);
 expect(agentDeviceId(storage)).toBe(id);
 expect(agentDeviceId({...storage})).toBe(id);
 expect([...values.keys()]).toEqual(['furl.agent_device_id']);
});

test('workspace lifecycle replays the original writes and exposes the saved revision', async () => {
  const fixture = storageFixture();
  const client = await new StorageClient('observer', '', false).open();
  bindWorkspaces(client);
  const observer = new BrowserObserver(client, 'tab');
  try {
    const call = async (op:string, request_id:string, args:Record<string,unknown>) => {
      const reply = await observer.handle({op, id:crypto.randomUUID(), grant_id:'g', access:'edit', request_id, ...args});
      expect(decodeReply(reply).ok).toBe(true);
      return reply as any;
    };
    const args = {puzzle_id:puzzle.id, name:'  '};
    expect((await call('create_workspace','bad',{puzzle_id:'unknown'})).error.code).toBe('invalid_input');
    const [first, retry] = await Promise.all([call('create_workspace','new',args), call('create_workspace','new',args)]);
    expect(retry.result).toEqual(first.result);
    const {workspace_id, revision} = first.result;
    expect(first.result.name).toBe(puzzle.defaultWorkspaceName);
    expect((await call('inspect_cube','read',{workspace_id})).result.revision).toBe(revision);
    const deleted = await call('delete_workspace','delete',{workspace_id});
    expect(deleted.result).toEqual({workspace_id,deleted:true});
    expect((await call('delete_workspace','delete',{workspace_id})).result).toEqual(deleted.result);
    expect((await call('delete_workspace','again',{workspace_id})).error.code).toBe('unknown_id');
  } finally { client.close(); fixture.restore(); }
});

test('workspace navigation follows the affected workspace and happens only once per request', async () => {
  const fixture = storageFixture();
  const client = await new StorageClient('navigation', '', false).open();
  bindWorkspaces(client);
  const observer = new BrowserObserver(client, 'tab');
  const location = {pathname:'/collection'};
  const events:string[] = [];
  let rejectNavigation = false;
  const globals = {
    location,
    history:{pushState(_:unknown, _title:string, path:string){
      if (rejectNavigation) throw new Error('navigation failed');
      location.pathname = path;
    }},
    window:{dispatchEvent(event:Event){ events.push(event.type); }},
    PopStateEvent:Event,
  };
  const originals = Object.getOwnPropertyDescriptors(globalThis);
  const call = async (op:string, args:Record<string,unknown>, request_id=crypto.randomUUID()) =>
    await observer.handle({op, id:crypto.randomUUID(), grant_id:'g', access:'edit', request_id, ...args}) as any;
  try {
    for (const [key,value] of Object.entries(globals)) Object.defineProperty(globalThis,key,{configurable:true,value});
    for (const route of ['workspace','settings','other']) {
      const created = await call('create_workspace',{puzzle_id:puzzle.id,open:true});
      const {workspace_id} = created.result;
      const path = '/workspace/'+workspace_id;
      expect(location.pathname).toBe(path);
      if (route==='settings') location.pathname = path+'/settings';
      if (route==='other') location.pathname = '/workspace/another';
      events.length = 0;
      await call('delete_workspace',{workspace_id});
      expect(location.pathname).toBe(route==='other'?'/workspace/another':'/collection');
      expect(events).toEqual(route==='other'?[]:['popstate']);
    }

    const request_id = crypto.randomUUID(), args = {puzzle_id:puzzle.id,open:true};
    rejectNavigation = true;
    const before = (await call('list_targets',{})).result.workspaces.length;
    await expect(call('create_workspace',args,request_id)).rejects.toThrow('navigation failed');
    const retry = await call('create_workspace',args,request_id);
    const saved = (await call('list_targets',{})).result.workspaces;
    expect(saved).toHaveLength(before+1);
    expect(saved).toContainEqual(expect.objectContaining({workspace_id:retry.result.workspace_id}));
    await call('delete_workspace',{workspace_id:retry.result.workspace_id});
  } finally {
    client.close();
    fixture.restore();
    for (const key of Object.keys(globals)) {
      if (originals[key]) Object.defineProperty(globalThis,key,originals[key]!);
      else Reflect.deleteProperty(globalThis,key);
    }
  }
});
