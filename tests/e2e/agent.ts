import {chooseDropdown} from './dropdown.mts';
import {strict as assert} from 'node:assert';
import type {Page} from 'playwright';
import type {ServerWebSocket} from 'bun';
import {decodeBrowserFrame,decodeReply,encodeFrame, type RelayToBrowser} from '../../src/agent/wire.ts';
import {NAV,furlOp,ready,until,type Server} from './kit.mts';

/** The app's IndexedDB envelope, read without importing app modules (the built app does not serve them). */
const localState=(page:Page)=>page.evaluate(()=>new Promise<any>((resolve,reject)=>{
  const open=indexedDB.open('furl-v1',1);
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{const db=open.result,read=db.transaction('local').objectStore('local').get('state');read.onsuccess=()=>{db.close();resolve(read.result);};read.onerror=()=>{db.close();reject(read.error);};};
}));
/** The workspace as this device sees it: a pending put wins over the confirmed row. */
const localWorkspace=async(page:Page,id:string)=>{
  const state=await localState(page);
  const pending=[...state.outbox].reverse().find((r:any)=>r.table==='workspaces'&&r.operation.rowId===id&&r.status==='pending');
  return pending?pending.operation.fields:state.workspaces.find((w:any)=>w.id===id)?.workspace;
};

export default async function agent(page:Page,url:string,errors:string[],server:Server) {
  const hellos:any[]=[];
  const syncRequests:{url:string;body:string}[]=[];
  page.context().on('request',request=>{if(new URL(request.url()).pathname==='/api/sync')syncRequests.push({url:request.url(),body:request.postData()??''});});
  const replies=new Map<string,any>();
  const sockets:ServerWebSocket<undefined>[]=[];
  const presence:any[]=[];
  let revoked=false;
  const testToken='furl_abcdefgh.'+'x'.repeat(43);
  let connections:any[]=[];
  const send=(socket:ServerWebSocket<undefined>,frame:RelayToBrowser)=>socket.send(encodeFrame(frame));
  const relay=Bun.serve<undefined>({hostname:'127.0.0.1',port:0,
    fetch(request,server){if(new URL(request.url).pathname==='/agent/browser'&&server.upgrade(request,{data:undefined}))return;return new Response('not found',{status:404});},
    websocket:{open(socket){sockets.push(socket);},message(socket,data){
      const decoded=decodeBrowserFrame(String(data));assert(decoded.ok);
      const f=decoded.frame;
      if(f.type==='hello'){hellos.push(f);send(socket,{type:'connections',connections});}
      if(f.type==='presence')presence.push(f);
      if(f.type==='reply'){assert(decodeReply(f).ok);replies.set(f.id,f);}
      if(f.type==='connection_create'){
        connections=[{connection_id:'abcdefgh',access:f.access,label:f.label??null,created_at:Date.now(),last_used_at:null}];
        send(socket,{type:'connection_created',id:f.id,token:testToken,...connections[0]});
        send(socket,{type:'connections',connections});
      }
      if(f.type==='connection_revoke'){revoked=true;connections=[];send(socket,{type:'ack',id:f.id});send(socket,{type:'connections',connections});}
    },close(){}}
  });
  await page.context().addInitScript(relayUrl=>{
    const NativeWebSocket=window.WebSocket;
    window.WebSocket=class extends NativeWebSocket {
      constructor(url:string|URL,protocols?:string|string[]){super(new URL(String(url),location.href).pathname==='/agent/browser'?relayUrl:String(url),protocols);}
    };
  },'ws://127.0.0.1:'+relay.port+'/agent/browser');
  try {
  await page.goto(new URL('puzzles/3x3x3/setup',url).href,NAV);await ready(page);
  await page.getByRole('button',{name:'create workspace »'}).click();await ready(page);
  const workspace_id=new URL(page.url()).pathname.split('/')[2]!;
  await until('open presence',async()=>presence.some(p=>p.open_workspaces.includes(workspace_id)));
  const agentId=hellos[0].device_id;
  const syncId=(await localState(page)).deviceId;
  assert.notEqual(agentId,syncId,'agent identity must differ from public sync identity');
  const request=async(op:string,args:Record<string,unknown>={})=>{
    const id=crypto.randomUUID();send(sockets.at(-1)!,{type:'command',id,request_id:id,grant_id:'g',access:'observe',op,...args} as RelayToBrowser);
    return until('bridge reply',async()=>replies.get(id));
  };
  const discovery=await request('list_targets');assert(discovery.result.workspaces.some((w:any)=>w.workspace_id===workspace_id));
  const initial=await request('inspect_cube',{workspace_id});assert.equal(initial.result.tab_id!=null,true);
  const canvas=page.getByTestId('cube-well').locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box=await canvas.boundingBox();assert(box);
  await page.mouse.click(box.x+box.width*.5,box.y+box.height*.5);
  const selected=await request('inspect_cube',{workspace_id});
  assert(selected.result.selection.sticker);
  assert.equal(selected.result.selection.sticker,await page.getByTestId('piece-swatches').getAttribute('data-sticker-id'));
  await page.mouse.move(box.x+box.width*.5,box.y+box.height*.5);
  await page.mouse.down();await page.mouse.move(box.x+box.width*.5+45,box.y+box.height*.5+15,{steps:5});await page.mouse.up();
  const moved=await request('inspect_cube',{workspace_id});
  assert.notDeepEqual(moved.result.view.camera_pose,initial.result.view.camera_pose);
  await page.getByRole('button',{name:'new sequence',exact:true}).click();
  await page.getByRole('textbox',{name:'Sequence notation'}).fill('(');
  const invalid=await request('inspect_cube',{workspace_id});assert.equal(invalid.result.editor.expression,'(');assert.equal(invalid.result.editor.valid,false);assert(invalid.result.editor.diagnostics.length);
  await page.getByRole('textbox',{name:'Sequence notation'}).fill('R U');
  await page.getByRole('button',{name:'Play',exact:true}).click();
  const mid=await request('inspect_cube',{workspace_id});
  assert.equal(mid.result.playback.playing,true);
  assert(mid.result.playback.pending_turn);
  assert.equal(mid.result.playback.pending_turn.index,mid.result.playback.step);
  await page.getByRole('button',{name:'Go to end',exact:true}).click();
  await page.getByRole('button',{name:'Previous turn',exact:true}).click();
  const backwards=await request('inspect_cube',{workspace_id});
  assert.equal(backwards.result.playback.direction,-1);
  await page.getByRole('textbox',{name:'Sequence notation'}).fill('(');
  // Writes read the current revision first. Playback and sync completions also advance it, so under load (WebKit) the
  // revision can move between the read and the write: like any client, re-read and retry with a fresh request id.
  // Writes that pin their own expected_revision or request_id are sent once, so conflict and replay checks stay exact.
  const write=async(op:string,args:Record<string,unknown>,request_id?:string)=>{
    for(let attempt=0;;attempt++){
      const revision=(await request('inspect_cube',{workspace_id})).result.revision;
      const reply=await request(op,{workspace_id,expected_revision:revision,access:'edit',request_id:request_id??crypto.randomUUID(),...args});
      if(reply.error?.code!=='revision_conflict'||'expected_revision' in args||request_id||attempt===4)return reply;
    }
  };
  const stale=(await request('inspect_cube',{workspace_id})).result.revision;
  await page.getByRole('textbox',{name:'Sequence notation'}).fill('R');
  const conflict=await write('write_sequence',{expected_revision:stale,destination:{kind:'draft'},expression:'U'});
  assert.equal(conflict.error.code,'revision_conflict');assert(conflict.error.revision);
  const denied=await write('write_sequence',{access:'observe',destination:{kind:'draft'},expression:'U'});
  assert.equal(denied.error.reason,'observe_grant');
  const invalidWrite=await write('write_sequence',{destination:{kind:'draft'},expression:'('});
  assert.equal(invalidWrite.result.valid,false);assert(invalidWrite.result.diagnostics.length);
  assert.deepEqual(invalidWrite.result.save,{local:'draft',sync:null});
  assert.equal(await page.getByRole('textbox',{name:'Sequence notation'}).inputValue(),'(');
  const rev=(await request('inspect_cube',{workspace_id})).result.revision;
  const args={destination:{kind:'new'},name:'agent first',expression:'R U',expected_revision:rev};
  const token=crypto.randomUUID();const created=await write('write_sequence',args,token);
  assert.equal(created.result.save.local,'saved');assert.equal(created.result.save.sync,'pending');
  const firstId=created.result.entry_id;
  assert.equal(await page.getByRole('textbox',{name:'Sequence name'}).inputValue(),'agent first');
  const replay=await write('write_sequence',args,token);assert.equal(replay.result.receipt.replayed,true);assert.equal(replay.result.entry_id,firstId);
  const dependency=await write('write_sequence',{destination:{kind:'new'},name:'agent dependent',expression:'$first',bindings:[{kind:'library',alias:'first',entry_id:firstId}]});
  const protectedDelete=await write('delete_sequence',{entry_id:firstId});assert.equal(protectedDelete.error.code,'dependency_conflict');assert.deepEqual(protectedDelete.error.dependent_ids,[dependency.result.entry_id]);
  await write('open_sequence',{entry_id:firstId});
  assert.equal(await page.getByRole('textbox',{name:'Sequence name'}).inputValue(),'agent first');
  const seek=await write('playback',{action:{kind:'seek',step:1}});assert.equal(seek.result.playback.step,1);
  assert.equal((await request('inspect_cube',{workspace_id})).result.playback.step,1);
  await write('playback',{action:{kind:'play'}});await write('playback',{action:{kind:'pause'}});
  const badPatch=await write('update_settings',{patch:{workspace:{name:'must not apply'},editor:{speed:99}}});
  assert.equal(badPatch.error?.field,'editor.speed',JSON.stringify(badPatch));
  assert.notEqual((await request('inspect_cube',{workspace_id})).result.settings.workspace.name,'must not apply');
  const badMirror=await write('update_settings',{patch:{editor:{mirror:'nonexistent'}}});
  assert.equal(badMirror.error?.field,'editor.mirror',JSON.stringify(badMirror));
  const patched=await write('update_settings',{patch:{workspace:{name:'agent workspace'},editor:{analytics:true,speed:2,mirror:'lr'}}});
  assert.equal(patched.result.settings.workspace.name,'agent workspace');assert.equal(patched.result.settings.editor.speed,2);assert.equal(patched.result.settings.editor.mirror,'lr');
  assert.equal(await page.locator('[data-action="mirror"]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('[data-action="mirror"] .dropdown-value').textContent(),'mirror: left–right');
  const clearedMirror=await write('update_settings',{patch:{editor:{mirror:null}}});
  assert.equal(clearedMirror.result.settings.editor.mirror,null);
  assert.equal(await page.locator('[data-action="mirror"]').getAttribute('aria-pressed'),'false');
  assert.equal(await page.locator('[data-action="mirror"] .dropdown-value').textContent(),'mirror');
  assert.equal(clearedMirror.result.settings.editor.simplify, null);
  const keep = await write('update_settings',{patch:{editor:{simplify:true}}});
  assert.equal(keep.result.settings.editor.simplify,'keep-rotations');
  assert.equal(await page.locator('[data-action="simplify"] .dropdown-value').textContent(),'simplify: keep rotations');
  const drop = await write('update_settings',{patch:{editor:{simplify:'drop-rotations'}}});
  assert.equal(drop.result.settings.editor.simplify,'drop-rotations');
  assert.equal(await page.locator('[data-action="simplify"] .dropdown-value').textContent(),'simplify: drop rotations');
  const off = await write('update_settings',{patch:{editor:{simplify:false}}});
  assert.equal(off.result.settings.editor.simplify,null);
  assert.equal(await page.locator('[data-action="simplify"] .dropdown-value').textContent(),'simplify');
  // regression: selection writes agree with the visible sticker control; rejected piece-only patches preserve it.
  const selection=selected.result.selection;
  const selectedWrite=await write('update_settings',{patch:{view:{selection}}});assert(selectedWrite.ok);
  assert.equal(await page.getByTestId('piece-swatches').getAttribute('data-sticker-id'),selection.sticker);
  const pieceOnly=await write('update_settings',{patch:{view:{selection:{piece:selection.piece,sticker:null}}}});
  assert.equal(pieceOnly.error.code,'invalid_input');assert.equal(pieceOnly.error.field,'view.selection');
  assert.deepEqual((await request('inspect_cube',{workspace_id})).result.selection,selection);
  assert.equal(await page.getByTestId('piece-swatches').getAttribute('data-sticker-id'),selection.sticker);
  // regression: deleting an unrelated entry preserves the active editor and cursor.
  await write('playback',{action:{kind:'seek',step:1}});
  const activeBeforeDelete=(await request('inspect_cube',{workspace_id})).result;
  await write('delete_sequence',{entry_id:dependency.result.entry_id});
  const activeAfterDelete=(await request('inspect_cube',{workspace_id})).result;
  assert.equal(activeAfterDelete.active_entry_id,firstId,'unrelated delete preserves active entry');
  assert.equal(activeAfterDelete.editor.expression,activeBeforeDelete.editor.expression,'unrelated delete preserves editor');
  assert.equal(activeAfterDelete.playback.step,1,'unrelated delete preserves cursor');
  // regression: ui auto-save keeps a recoverable draft when saveEntry throws.
  await write('open_sequence',{entry_id:firstId});
  // saveEntry fails inside its IndexedDB transaction when it queues the `U R` save; draft writes still commit.
  await page.evaluate(()=>{
    const proto=IDBObjectStore.prototype;const original=proto.put;
    (window as any).restoreAgentSave=()=>{proto.put=original;};
    proto.put=function(this:IDBObjectStore,value:any,key?:IDBValidKey){
      if(value?.outbox?.some((r:any)=>r.status==='pending'&&r.operation?.entry?.expression==='U R')){(window as any).failedAgentSave=true;throw new Error('injected saveEntry failure');}
      return original.call(this,value,key);
    };
  });
  await page.getByRole('textbox',{name:'Sequence notation'}).fill('U R');
  await until('saveEntry failed',async()=>page.evaluate(()=>(window as any).failedAgentSave===true));
  await until('ui retains draft after failing saveEntry',async()=>(await localState(page)).draft?.entry?.expression==='U R');
  assert.equal(await page.getByRole('textbox',{name:'Sequence notation'}).inputValue(),'U R');
  await page.evaluate(()=>{(window as any).restoreAgentSave();});
  // regression: mounted settings map wire names without leaking them into storage.
  const defaultView=(await request('inspect_cube',{workspace_id})).result.settings.workspace.default_view;
  await page.evaluate(()=>{
    const proto=IDBObjectStore.prototype;const original=proto.put;
    (window as any).agentWorkspaceWrites=[];
    (window as any).restoreAgentStorage=()=>{proto.put=original;};
    proto.put=function(this:IDBObjectStore,value:any,key?:IDBValidKey){
      if(value?.workspaces)(window as any).agentWorkspaceWrites.push(JSON.parse(JSON.stringify([
        ...value.workspaces.map((r:any)=>r.workspace).filter(Boolean),
        ...value.outbox.filter((r:any)=>r.table==='workspaces'&&r.operation.fields).map((r:any)=>r.operation.fields),
      ])));
      return original.call(this,value,key);
    };
  });
  await write('update_settings',{patch:{workspace:{default_view:defaultView}}});
  const checkWorkspace=async()=>{
    const stored=await localWorkspace(page,workspace_id);
    assert.equal(stored.defaultView,defaultView);assert.equal(Object.hasOwn(stored,'default_view'),false,'wire default_view must not be stored');
    const writes=await page.evaluate(()=>(window as any).agentWorkspaceWrites);
    assert(writes.length);for(const records of writes)for(const record of records)assert.equal(Object.hasOwn(record,'default_view'),false,'wire default_view must never enter a storage write');
    // the synced copy on the server carries the same mapped field
    const remote=await until('workspace synced',async()=>(await furlOp(server,['get','workspaces',workspace_id]).catch(()=>null))?.workspace,w=>w?.defaultView===defaultView,15000);
    assert.equal(Object.hasOwn(remote,'default_view'),false,'wire default_view must not reach the server');
    await page.evaluate(()=>{(window as any).agentWorkspaceWrites=[];});
  };
  await checkWorkspace();
  assert.equal((await write('open_sequence',{entry_id:dependency.result.entry_id})).error.code,'unknown_id');
  const guideSequence=await write('write_sequence',{destination:{kind:'new'},name:'Guide Example',expression:'R U'});
  assert.equal(guideSequence.result.valid,true);
  assert((await write('open_sequence',{entry_id:firstId})).ok);
  await page.getByRole('textbox',{name:'Sequence notation'}).fill('(');
  await page.locator('.breadcrumb').getByRole('link',{name:'settings',exact:true}).click();await ready(page);
  // regression: the unopened-workspace settings path uses the same explicit mapping.
  await write('update_settings',{patch:{workspace:{default_view:defaultView}}});
  await checkWorkspace();
  await page.evaluate(()=>{(window as any).restoreAgentStorage();});
  const guideBody=['# agent guide','','```player','F','---','$guide-example','```','',
    '```result','$guide-example','```','','```result','$missing','```'].join('\n');
  const guideArgs={access:'edit',workspace_id,body:guideBody,request_id:crypto.randomUUID()};
  assert.equal((await request('write_guide',{...guideArgs,access:'observe'})).error.code,'access_denied');
  for(const body of ['no heading','#   ','text\n# late heading']){
    const invalid=await request('write_guide',{...guideArgs,body});
    assert.equal(invalid.error.code,'invalid_input');
    assert.equal(invalid.error.field,'body');
  }
  assert.equal((await request('write_guide',{...guideArgs,workspace_id:'missing'})).error.code,'unknown_id');
  const {result:guide}=await request('write_guide',guideArgs);
  assert(guide, 'guide was saved locally');
  assert.equal(guide.title,'agent guide');
  assert.deepEqual(guide.embeds.map(({index,kind,ok}:any)=>({index,kind,ok})),[
    {index:0,kind:'player',ok:true},{index:1,kind:'result',ok:true},{index:2,kind:'result',ok:false},
  ],JSON.stringify(guide.embeds));
  assert.equal(guide.embeds[2].diagnostics[0].start,0);
  assert.equal(guide.embeds[2].diagnostics[0].end,'$missing'.length);
  const {guide_id}=guide;
  const listed=await request('list_guides',{workspace_id});
  const read=await request('read_guide',{guide_id});
  assert.deepEqual(listed.result.guides,[{guide_id,workspace_id,title:guide.title,revision:guide.revision,updated_at:read.result.updated_at}]);
  assert.equal(read.result.body,guideBody);
  assert.deepEqual(read.result.embeds,guide.embeds);
  assert.equal((await request('write_guide',guideArgs)).result.guide_id,guide_id);
  assert.equal((await request('write_guide',{...guideArgs,body:'# different'})).error.code,'request_id_reused');
  const update={access:'edit',guide_id,body:'# untitled\n\n',request_id:crypto.randomUUID(),expected_revision:guide.revision};
  assert.equal((await request('write_guide',{...update,workspace_id:'other'})).error.code,'invalid_input');
  const {result:updated}=await request('write_guide',update);
  assert.notEqual(updated.revision,guide.revision);
  assert.deepEqual((await request('write_guide',update)).result,{...updated,receipt:{...updated.receipt,replayed:true}});
  const conflictGuide=await request('write_guide',{...update,request_id:crypto.randomUUID()});
  assert.equal(conflictGuide.error.code,'revision_conflict');
  assert.equal(conflictGuide.error.revision,updated.revision);
  assert.equal((await request('open_guide',{guide_id})).error.code,'access_denied');
  for(const mode of ['edit','read']){
    const opened=await request('open_guide',{guide_id,access:'edit',...(mode==='edit'?{mode}:{})});
    assert.deepEqual(opened.result,{guide_id,mode,opened:true});
    await page.waitForURL(new URL('guides/'+guide_id+(mode==='edit'?'?edit=1':''),url).href);
    await page.getByRole('tab',{name:mode,selected:true}).waitFor();
  }
  const deletion={guide_id,access:'edit',expected_revision:updated.revision,request_id:crypto.randomUUID()};
  assert.equal((await request('delete_guide',{...deletion,access:'observe'})).error.code,'access_denied');
  const staleDelete=await request('delete_guide',{...deletion,expected_revision:guide.revision});
  assert.equal(staleDelete.error.code,'revision_conflict');
  assert.equal(staleDelete.error.revision,updated.revision);
  assert.equal((await request('delete_guide',deletion)).result.deleted,true);
  await page.waitForURL(new URL('guides',url).href);
  assert.equal((await request('delete_guide',deletion)).result.receipt.replayed,true);
  assert.equal((await request('read_guide',{guide_id})).error.code,'unknown_id');
  assert.equal(await page.getByRole('region',{name:'agent connections',includeHidden:true}).count(),0,'settings must not mount agent connections');
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'settings',exact:true}).click();await ready(page);assert.equal(new URL(page.url()).pathname,'/settings');
  const panel=page.getByRole('region',{name:'agent connections'});
  assert.equal(await panel.getByRole('heading',{name:'agents',exact:true}).count(),1,'agents window inside settings');
  await page.goto(new URL('agents',url).href);await ready(page);
  assert.equal(new URL(page.url()).pathname,'/settings','/agents redirects to /settings');
  assert.equal(await panel.getByRole('heading',{name:'agents',exact:true}).count(),1);
  assert.equal(await page.title(),'furl: settings');
  await page.getByRole('link',{name:'puzzles',exact:true}).click();await ready(page);
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'settings',exact:true}).click();await ready(page);
  const entries=await page.evaluate(()=>history.length);
  await page.evaluate(()=>{const a=document.createElement('a');a.href='/agents';a.setAttribute('data-link','');a.id='legacy-agents';a.textContent='legacy';document.querySelector('.shell')!.append(a);});
  await page.locator('#legacy-agents').click();await ready(page);
  assert.equal(new URL(page.url()).pathname,'/settings');
  assert.equal(await page.evaluate(()=>history.length),entries,'/agents from /settings adds no history entry');
  assert.equal(await page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'settings',exact:true}).getAttribute('aria-current'),'page');
  await page.goBack();await ready(page);
  assert.equal(new URL(page.url()).pathname,'/puzzles','Back leaves settings');
  await page.goForward();await ready(page);
  assert.equal(new URL(page.url()).pathname,'/settings');
  const dir=process.env.FURL_AGENT_SHOTS;
  const shot=async(state:string)=>{if(dir)await page.screenshot({path:dir+'/'+(page.viewportSize()!.width<600?'mobile':'desktop')+'-'+state+'.png',fullPage:true});};
  await until('empty panel',()=>panel.innerText(),s=>s.includes('no connections yet.'));
  assert.equal(await panel.getByRole('textbox').count(),0,'no free-text inputs');
  const accessMenuId = await panel.getByLabel('access',{exact:true}).getAttribute('aria-controls');
  assert.deepEqual(await page.locator(`#${accessMenuId} [role=option]`).allTextContents(),['read','read and edit']);
  assert.equal((await panel.innerText()).includes('let an agent client'),false);
  await shot("empty");
  await chooseDropdown(panel.getByLabel('agent',{exact:true}), 'claude');
  await panel.getByRole('button',{name:'create',exact:true}).click();
  await panel.locator('pre').waitFor();
  assert.equal(connections[0].label,'claude');assert.equal(connections[0].access,'observe');
  assert.equal(await panel.getByRole('textbox').count(),0);assert.equal((await panel.innerText()).includes('shown once'),false);
  assert.equal(await panel.locator('pre').textContent(),'claude mcp add --transport http furl "'+new URL(url).origin+'/mcp" --header "Authorization: Bearer '+testToken+'"');
  assert((await panel.innerText()).includes('not used yet'));
  await shot('created');
  await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw new Error('injected clipboard failure');}}});});
  await panel.getByRole('button',{name:'copy',exact:true}).click();
  await panel.getByText('copy failed. select the text and copy it.',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>getSelection()?.toString()),await panel.locator('pre').textContent());
  await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{}}});});
  await panel.getByRole('button',{name:'copy',exact:true}).click();
  await panel.getByRole('button',{name:'copied',exact:true}).waitFor();
  await panel.getByRole('button',{name:'copy',exact:true}).waitFor();
  await panel.getByRole('button',{name:'done',exact:true}).click();
  assert.equal(await panel.locator('pre').count(),0);
  assert((await panel.innerText()).includes('Claude · read · created'));assert.equal(await panel.locator('.agent-icon svg').count(),1);assert.equal((await panel.innerText()).includes('connection abcdefgh'),false);
  await shot('listed');
  await page.reload(NAV);await ready(page);
  assert.equal(await panel.locator('pre').count(),0);
  assert.equal(await page.evaluate(async token=>{
    if(JSON.stringify({...localStorage,...sessionStorage}).includes(token))return true;
    for(const {name} of await indexedDB.databases()){
      if(!name)continue;
      const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open(name);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
      try{for(const store of db.objectStoreNames){const values=await new Promise<unknown[]>((resolve,reject)=>{const r=db.transaction(store).objectStore(store).getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});if(JSON.stringify(values).includes(token))return true;}}finally{db.close();}
    }
    return false;
  },testToken),false,'token must not persist');
  connections[0].last_used_at=Date.now()-120000;send(sockets.at(-1)!,{type:'connections',connections});
  await until('last used',()=>panel.innerText(),s=>s.includes('last used 2 minutes ago'));
  await panel.getByRole('button',{name:'revoke',exact:true}).click();assert.equal(revoked,false);
  await panel.getByRole('button',{name:'confirm revoke',exact:true}).click();
  await until('revoke sent',async()=>revoked);
  await until('empty after revoke',()=>panel.innerText(),s=>s.includes('no connections yet.'));await shot('revoked');
  assert.equal(await page.evaluate(token=>JSON.stringify({...localStorage,...sessionStorage}).includes(token),testToken),false);
  const panelSocket=sockets.at(-1)!;
  const second=await page.context().newPage();
  await second.goto(new URL('workspace/'+workspace_id,url).href,NAV);await ready(second);
  const secondView=await request('inspect_cube',{workspace_id});
  assert.notEqual(secondView.result.tab_id,initial.result.tab_id);
  assert.equal(secondView.result.editor.expression,'(');
  await second.close();
  send(panelSocket,{type:'error',id:'limit',error:{code:'invalid_input',reason:'connection_limit',message:'this device already has 10 connections. revoke one first.'}});
  await panel.getByText('this device already has 10 connections. revoke one first.',{exact:true}).waitFor();
  await chooseDropdown(panel.getByLabel('agent',{exact:true}), 'codex');await chooseDropdown(panel.getByLabel('access',{exact:true}), 'edit');
  await panel.getByRole('button',{name:'create',exact:true}).click();
  await until('edit connection',()=>panel.innerText(),s=>s.includes('Codex · read and edit · created'));
  assert((await panel.locator('pre').textContent())!.startsWith('[mcp_servers.furl]'));
  const origin=new URL(url).origin+'/mcp';
  for(const [vendor,name,check] of [
    ['gemini','Gemini',(t:string)=>assert.equal(JSON.parse(t).mcpServers.furl.httpUrl,origin)],
    ['cursor','Cursor',(t:string)=>assert.equal(JSON.parse(t).mcpServers.furl.url,origin)],
    ['other','Other',(t:string)=>assert.equal(JSON.parse(t).mcpServers.furl.headers.Authorization,'Bearer '+testToken)],
    ['claude','Claude',(t:string)=>assert(t.startsWith('claude mcp add --transport http furl "'+origin+'"'))],
  ] as const){
    await chooseDropdown(panel.getByLabel('agent',{exact:true}), vendor);await chooseDropdown(panel.getByLabel('access',{exact:true}), 'observe');
    await panel.getByRole('button',{name:'create',exact:true}).click();
    await until(vendor+' row',()=>panel.innerText(),s=>s.includes(name+' · read · created'));
    check((await panel.locator('pre').textContent())!);
    assert.equal(await panel.locator('.agent-icon svg').count(),1);
    const extra=await panel.getByRole('button',{name:/^copy (url|token)$/}).count();assert.equal(extra,vendor==='other'?2:0);
    if(vendor==='other'){
      const copied=async(button:string)=>{await page.evaluate(()=>{(window as any).clip='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async(v:string)=>{(window as any).clip=v;}}});});await panel.getByRole('button',{name:button,exact:true}).click();return page.evaluate(()=>(window as any).clip);};
      assert.equal(await copied('copy url'),origin);assert.equal(await copied('copy token'),testToken);
    }
  }
  const legacy='<b>my laptop</b>';
  connections=[{connection_id:'zyxwvuts',access:'observe',label:legacy,created_at:Date.now(),last_used_at:null}];
  send(panelSocket,{type:'connections',connections});
  await until('legacy row',()=>panel.innerText(),s=>s.includes(legacy+' · read · created'));
  assert.equal(await panel.locator('.agent-connections b').count(),0,'legacy label is literal text');
  assert.equal(await panel.locator('.agent-icon svg').count(),1);
  await page.getByRole('link',{name:'puzzles',exact:true}).click();await ready(page);
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'settings',exact:true}).click();await ready(page);
  assert.equal(await panel.locator('pre').count(),0,'unmount clears the token');
  panelSocket.close();
  await panel.getByText('not connected to furl. trying again.',{exact:true}).waitFor();
  assert(await panel.getByRole('button',{name:'create',exact:true}).isDisabled());
  assert(await panel.getByRole('button',{name:'revoke',exact:true}).isDisabled());
  await until('reconnected',async()=>!(await panel.getByRole('button',{name:'create',exact:true}).isDisabled()));
  assert.equal(await panel.locator('pre').count(),0);
  assert(hellos.length>=3,'reloads and a second tab must send hello');
  assert(hellos.every(hello=>hello.device_id===agentId),'agent identity must survive reload and be shared across tabs');
  assert(syncRequests.length>0,'must observe sync traffic');
  assert(syncRequests.every(request=>!request.url.includes(agentId)&&!request.body.includes(agentId)),'agent identity must never enter sync requests');
  assert.deepEqual(errors,[]);
  } finally {await relay.stop(true);}
}
