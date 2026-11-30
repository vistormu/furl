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
  const request=async(op:'inspect_cube'|'list_targets',args:Record<string,unknown>={})=>{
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
  await page.getByRole('link',{name:'settings',exact:true}).click();await ready(page);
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
