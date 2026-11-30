import {strict as assert} from 'node:assert';
import type {Page, WebSocketRoute} from 'playwright';
import {decodeBrowserFrame,decodeReply,encodeFrame, type RelayToBrowser} from '../../src/agent/wire.ts';
import {NAV,ready,until} from './kit.mts';

export default async function agent(page:Page,url:string,errors:string[]) {
  const replies=new Map<string,any>();
  const sockets:WebSocketRoute[]=[];
  const presence:any[]=[];
  let revoked=false;
  const send=(socket:WebSocketRoute,frame:RelayToBrowser)=>socket.send(encodeFrame(frame));
  await page.context().routeWebSocket('**/agent/browser',socket=>{
    sockets.push(socket);
    socket.onMessage(data=>{
      const decoded=decodeBrowserFrame(String(data));assert(decoded.ok);
      const f=decoded.frame;
      if(f.type==='hello')send(socket,{type:'grants',grants:[],pairings:[]});
      if(f.type==='presence')presence.push(f);
      if(f.type==='reply'){assert(decodeReply(f).ok);replies.set(f.id,f);}
      if(f.type==='pair_open'){
        send(socket,{type:'pair_code',id:f.id,code:'ABCDEFGH',pairing_id:'pair',access:f.access,expires_at:Date.now()+300000});
        send(socket,{type:'grants',grants:[],pairings:[{pairing_id:'pair',access:f.access,expires_at:Date.now()+300000}]});
      }
      if(f.type==='revoke'){revoked=true;send(socket,{type:'grants',grants:[],pairings:[]});}
    });
  });
  await page.goto(new URL('puzzles/3x3x3/setup',url).href,NAV);await ready(page);
  await page.getByRole('button',{name:'create workspace »'}).click();await ready(page);
  const workspace_id=new URL(page.url()).pathname.split('/')[2]!;
  await until('open presence',async()=>presence.some(p=>p.open_workspaces.includes(workspace_id)));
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
  const write=async(op:string,args:Record<string,unknown>,request_id=crypto.randomUUID())=>{
    const revision=(await request('inspect_cube',{workspace_id})).result.revision;
    return request(op,{workspace_id,expected_revision:revision,access:'edit',request_id,...args});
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
  assert.equal(badPatch.error.field,'editor.speed');
  assert.notEqual((await request('inspect_cube',{workspace_id})).result.settings.workspace.name,'must not apply');
  const patched=await write('update_settings',{patch:{workspace:{name:'agent workspace'},editor:{analytics:true,speed:2}}});
  assert.equal(patched.result.settings.workspace.name,'agent workspace');assert.equal(patched.result.settings.editor.speed,2);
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
  await page.evaluate(async()=>{
    const path='/src/storage/index.ts';const {StorageClient}=await import(path);
    const proto=StorageClient.prototype;const original=proto.saveEntry;
    (window as any).restoreAgentSave=()=>{proto.saveEntry=original;};
    proto.saveEntry=async function(){(window as any).failedAgentDraft=(await this.read()).draft;throw new Error('injected saveEntry failure');};
  });
  await page.getByRole('textbox',{name:'Sequence notation'}).fill('U R');
  await until('ui retains draft after failing saveEntry',async()=>page.evaluate(()=>(window as any).failedAgentDraft?.entry?.expression==='U R'));
  assert.equal(await page.getByRole('textbox',{name:'Sequence notation'}).inputValue(),'U R');
  await page.evaluate(()=>{(window as any).restoreAgentSave();});
  // regression: mounted settings map wire names without leaking them into storage.
  const defaultView=(await request('inspect_cube',{workspace_id})).result.settings.workspace.default_view;
  await page.evaluate(()=>{
    const original=Storage.prototype.setItem;
    (window as any).agentWorkspaceWrites=[];
    (window as any).restoreAgentStorage=()=>{Storage.prototype.setItem=original;};
    Storage.prototype.setItem=function(key,value){if(key==='furl.workspaces.v1')(window as any).agentWorkspaceWrites.push(JSON.parse(value));return original.call(this,key,value);};
  });
  await write('update_settings',{patch:{workspace:{default_view:defaultView}}});
  const checkWorkspace=async()=>{
    const stored=await page.evaluate(id=>JSON.parse(localStorage.getItem('furl.workspaces.v1')!).workspaces.find((w:any)=>w.id===id),workspace_id);
    assert.equal(stored.defaultView,defaultView);assert.equal(Object.hasOwn(stored,'default_view'),false,'wire default_view must not be stored');
    const writes=await page.evaluate(()=>(window as any).agentWorkspaceWrites);
    assert(writes.length);for(const envelope of writes)for(const record of envelope.workspaces)assert.equal(Object.hasOwn(record,'default_view'),false,'wire default_view must never enter a storage write');
    await page.evaluate(()=>{(window as any).agentWorkspaceWrites=[];});
  };
  await checkWorkspace();
  assert.equal((await write('open_sequence',{entry_id:dependency.result.entry_id})).error.code,'unknown_id');
  await page.getByRole('textbox',{name:'Sequence notation'}).fill('(');
  await page.getByRole('link',{name:'settings',exact:true}).click();await ready(page);
  // regression: the unopened-workspace settings path uses the same explicit mapping.
  await write('update_settings',{patch:{workspace:{default_view:defaultView}}});
  await checkWorkspace();
  await page.evaluate(()=>{(window as any).restoreAgentStorage();});
  const panel=page.getByRole('region',{name:'agent access',includeHidden:true});
  await panel.getByRole('button',{name:'pair agent',exact:true}).click();
  await until('pairing code',()=>panel.innerText(),s=>s.includes('ABCDEFGH'));
  assert((await panel.innerText()).includes('observe'));
  send(sockets.at(-1)!,{type:'grants',grants:[{grant_id:'g',access:'observe',state:'connected',client_name:'test agent',created_at:Date.now()}],pairings:[{pairing_id:'pair',access:'observe',expires_at:Date.now()+300000}]});
  await panel.getByRole('button',{name:'revoke',exact:true}).waitFor();
  const dir=process.env.FURL_AGENT_SHOTS;
  if(dir){await page.screenshot({path:`${dir}/${page.viewportSize()!.width<600?'mobile':'desktop'}-panel.png`,fullPage:true});
    await panel.evaluate(e=>{(e as HTMLElement).hidden=true;});
    await page.screenshot({path:`${dir}/${page.viewportSize()!.width<600?'mobile':'desktop'}-settings.png`,fullPage:true});}
  await panel.evaluate(e=>{(e as HTMLElement).hidden=false;});
  await panel.getByRole('button',{name:'revoke',exact:true}).click();
  await until('revoke sent',async()=>revoked);
  assert.equal(await panel.getByRole('button',{name:'revoke',exact:true}).count(),0);
  const second=await page.context().newPage();
  await second.goto(new URL('workspace/'+workspace_id,url).href,NAV);await ready(second);
  const secondView=await request('inspect_cube',{workspace_id});
  assert.notEqual(secondView.result.tab_id,initial.result.tab_id);
  assert.equal(secondView.result.editor.expression,'(');
  await second.close();
  assert.deepEqual(errors,[]);
}
