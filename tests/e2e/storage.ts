import {strict as assert} from 'node:assert';
import type {Page} from 'playwright';
import {controlWithServiceWorker, deleteEntry, furlOp, NAV, putEntry, type Server} from './kit.mts';
// Server state is seeded and read through `furl op` against this spec's own database.
export default async function(page:Page,url:string,errors:string[],server:Server){
  const rev=async(id:string)=>(await furlOp(server,['get','records',id])).rev as number;
  // The server checkpoint: an empty pull from the start returns the global revision without writing.
  const serverRevision=async()=>(await (await fetch(new URL('api/sync',url),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({since:0,ops:[]})})).json()).rev as number;
  const bundle=await Bun.build({entrypoints:['src/storage/index.ts'],target:'browser',minify:false});
  const code=await bundle.outputs[0]!.text();
  // Run the production adapter in the actual browser without adding a test API to the app.
  const script=code.replace(/export\s*\{[^}]*\};?\s*$/,'')+'\nwindow.StorageClient=StorageClient;'
    // Holds the client's next /api/sync request until `during` has run, so local operations queued meanwhile stay
    // pending and unsent while the client reconciles the server's changes into its projection.
    +'\nwindow.duringPull=async(client,during)=>{const original=window.fetch;let release,entered;const gate=new Promise(r=>release=r),started=new Promise(r=>entered=r);'
    +'window.fetch=async(input,init)=>{if(String(input).endsWith("/api/sync")){entered();await gate;}return original(input,init);};'
    +'const flight=client.sync();await started;let value;try{value=await during();}finally{window.fetch=original;release();}return {value,status:await flight};};';
  await page.goto(url, NAV);
  await controlWithServiceWorker(page);
  await page.addScriptTag({content:script});
  const name=`storage-${crypto.randomUUID()}`,id=crypto.randomUUID();
  await page.context().setOffline(true);
  await page.evaluate(async({name,id})=>{
    const C=(window as any).StorageClient,c=await new C(name,'',false).open();(window as any).client=c;
    const e={version:1,id,puzzle:'3x3x3',notation:1,name:'test',expression:'(R',bindings:[]};
    await c.saveDraft(e);await c.saveEntry(e);await c.saveDraft({...e,expression:'unfinished'});
  },{name,id});
  await page.context().setOffline(true);
  await page.reload(NAV);await page.addScriptTag({content:script});
  const recovered=await page.evaluate(async(name)=>{const c=await new (window as any).StorageClient(name,'',false).open();(window as any).client=c;return c.read();},name);
  assert.equal(recovered.draft.entry.expression,'unfinished');assert.equal(recovered.outbox.length,1);
  await page.context().setOffline(false);
  const lost=await page.evaluate(async()=>{
    const original=window.fetch;
    window.fetch=Object.assign(async(input:RequestInfo|URL,init?:RequestInit)=>{const response=await original(input,init);if(String(input).endsWith('/api/sync')){(window as any).lostResponse=await response.clone().json();throw new Error('receipt lost after commit');}return response;},original);
    try{return await (window as any).client.sync();}finally{window.fetch=original;}
  });assert.equal(lost.synced,false);
  // The lost response still committed on the server; redelivery reuses the operation id and does not write again.
  const before=await rev(id),checkpoint=await serverRevision();
  await page.evaluate(async()=>{const result=await (window as any).client.sync();if(!result.synced)throw Error(result.error);});
  assert.equal(await rev(id),before);assert.equal((await furlOp(server,['list','records'])).length,1);
  assert.equal(await serverRevision(),checkpoint,'redelivery advanced the server');
  assert.equal((await page.evaluate(async()=>(await (window as any).client.read()).revision)),checkpoint,'client checkpoint differs from the server revision');
  const own=await page.evaluate(async()=>await (window as any).client.read());assert.equal(own.draft.entry.expression,'unfinished');
  const protectedState=await page.evaluate(async()=>{
    const c=(window as any).client,before=JSON.stringify(await c.read());
    c.abortNext=true;let aborted=false;try{await c.clearDraft();}catch{aborted=true;}
    return aborted&&JSON.stringify(await c.read())===before;
  });assert.equal(protectedState,true);
  // Another device advances the server; the lost (now superseded) response replayed later must change nothing.
  const filler={version:1,id:crypto.randomUUID(),puzzle:'3x3x3',notation:1,name:'filler',expression:'D',bindings:[]};
  await putEntry(server,filler);
  await page.evaluate(async()=>{if(!(await (window as any).client.sync()).synced)throw Error('sync failed');});
  const ahead=await serverRevision();
  const stale=await page.evaluate(async()=>{
    const c=(window as any).client,old=(window as any).lostResponse,original=window.fetch,before=await c.read();
    window.fetch=Object.assign(async(input:RequestInfo|URL,init?:RequestInit)=>String(input).endsWith('/api/sync')
      ?new Response(JSON.stringify(old),{headers:{'content-type':'application/json'}}):original(input,init),original);
    let result;try{result=await c.sync();}finally{window.fetch=original;}
    return {result,old:old.rev,before,after:await c.read()};
  });
  assert.ok(stale.old<ahead,'the replayed response is not superseded');
  assert.equal(stale.result.synced,false,'a superseded sync response was accepted');
  assert.equal(stale.after.revision,ahead,'superseded response moved the checkpoint');
  assert.deepEqual(stale.after.records,stale.before.records,'superseded response changed confirmed rows');
  assert.deepEqual(stale.after.draft,stale.before.draft,'superseded response changed the draft');
  assert.equal(stale.after.draft?.entry.expression,'unfinished');
  assert.deepEqual(stale.after.outbox,stale.before.outbox);
  const remote=(await furlOp(server,['get','records',id])).entry;
  await putEntry(server,{...remote,expression:'U'});
  const final=await page.evaluate(async()=>{const c=(window as any).client;if(!(await c.sync()).synced)throw Error('sync failed');return c.read();});
  assert.equal(final.outbox.length,0);assert.equal(final.draft,null);assert.equal(final.records.find((r:any)=>r.id===id).entry.expression,'U');
  await page.evaluate(async()=>{
    const check=(ok:boolean,message:string)=>{if(!ok)throw Error(message);};
    const C=(window as any).StorageClient;
    const name=`future-${crypto.randomUUID()}`,old=await new C(name,'',false).open();
    const read=(db:IDBDatabase)=>new Promise<any>((resolve,reject)=>{const r=db.transaction('local').objectStore('local').get('state');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    const original={...await read(old.db),version:99};
    await new Promise<void>((resolve,reject)=>{const tx=old.db.transaction('local','readwrite');tx.objectStore('local').put(original,'state');tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);});old.close();
    const future=new C(name,'',false);let refused=false;
    try{await future.open();}catch{refused=true;}check(refused,'unknown local version accepted');
    let closed=false;try{future.db.transaction('local');}catch{closed=true;}check(closed,'failed open leaked a database handle');
    const raw=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open(name,1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    check(JSON.stringify(await read(raw))===JSON.stringify(original),'unknown version overwritten');raw.close();
  });

  // Recovery: another device (the terminal) changes the library between this device's saves and deliveries.
  const make=(expression='R')=>({version:1,id:crypto.randomUUID(),puzzle:'3x3x3',notation:1,name:'recovery',expression,bindings:[] as any[]});
  const target=make(),dependent={...make('$target'),bindings:[{kind:'saved',name:'target',targetId:target.id}]};
  const missing={...dependent,id:crypto.randomUUID(),bindings:[{kind:'saved',name:'missing',targetId:crypto.randomUUID()}]};
  await page.evaluate(async({target,dependent,missing})=>{
    const check=(ok:boolean,message:string)=>{if(!ok)throw Error(message);};
    const c=(window as any).client;await c.saveEntry(target);check((await c.sync()).synced,'target sync failed');
    let rejected=false;const before=JSON.stringify(await c.read());try{await c.saveEntry(missing);}catch{rejected=true;}
    check(rejected&&JSON.stringify(await c.read())===before,'missing target was queued');
  },{target,dependent,missing});
  await deleteEntry(server,target.id);
  // The dependent save is queued while the target is still local; the pull then brings the remote delete in.
  const intent=await page.evaluate(async({dependent})=>{
    const check=(ok:boolean,message:string)=>{if(!ok)throw Error(message);};
    const c=(window as any).client,{value:intent,status}=await (window as any).duringPull(c,()=>c.saveEntry(dependent));
    check(status.synced,'pull failed');
    const row=(await c.read()).outbox.find((r:any)=>r.operation.id===intent);
    check(row?.status==='pending','dependent save was delivered before the check');
    const view=await c.view();
    check(view.blocked.some((b:any)=>b.operationId===intent&&b.reason==='MissingReference'),'invalid pending entry not blocked: '+JSON.stringify(view.blocked));
    check(!view.library.some((e:any)=>e.id===dependent.id),'blocked entry leaked into projection');
    return intent;
  },{dependent});
  await page.evaluate(async({intent,dependent})=>{
    const check=(ok:boolean,message:string)=>{if(!ok)throw Error(message);};
    const c=(window as any).client;await c.sync();
    const recovery=(await c.read()).outbox.find((r:any)=>r.operation.id===intent);
    check(recovery?.status==='rejected'&&recovery.receipt.reason==='MissingReference'&&recovery.operation.entry.id===dependent.id,'rejection payload lost');
    check(!(await c.view()).library.some((e:any)=>e.id===dependent.id),'rejected entry leaked into projection');
  },{intent,dependent});
  assert.ok(!(await furlOp(server,['list','records'])).some((r:any)=>r.id===dependent.id),'server stored an entry with a missing target');
  await putEntry(server,target);
  await page.evaluate(async({intent,dependent,target})=>{
    const check=(ok:boolean,message:string)=>{if(!ok)throw Error(message);};
    const c=(window as any).client;await c.sync();
    const retry=await c.retryRejected(intent);check(retry!==intent,'retry reused rejected identity');await c.sync();
    check((await c.view()).library.some((e:any)=>e.id===dependent.id),'retry failed to recover');
    let rejected=false;try{await c.deleteEntry(target.id);}catch{rejected=true;}check(rejected,'protected deletion queued');
  },{intent,dependent,target});
  assert.equal((await furlOp(server,['get','records',dependent.id])).entry.bindings[0].targetId,target.id);
  // Queue an allowed delete, then let another device protect it before delivery.
  const other=make();
  await page.evaluate(async(other)=>{const c=(window as any).client;await c.saveEntry(other);if(!(await c.sync()).synced)throw Error('sync failed');},other);
  const user={...make('$other'),bindings:[{kind:'saved',name:'other',targetId:other.id}]};await putEntry(server,user);
  // The delete is queued while nothing local uses the entry; the pull then brings the remote dependent in.
  const deletion=await page.evaluate(async({other,user})=>{
    const check=(ok:boolean,message:string)=>{if(!ok)throw Error(message);};
    const c=(window as any).client,{value:deletion,status}=await (window as any).duringPull(c,()=>c.deleteEntry(other.id));
    check(status.synced,'pull failed');
    check((await c.read()).outbox.find((r:any)=>r.operation.id===deletion)?.status==='pending','delete was delivered before the check');
    const view=await c.view();
    check(view.blocked.some((b:any)=>b.operationId===deletion&&b.reason==='InUse'),'pending delete not blocked: '+JSON.stringify(view.blocked));
    check(view.library.some((e:any)=>e.id===user.id)&&view.library.some((e:any)=>e.id===other.id),'blocked delete changed the projection');
    return deletion;
  },{other,user});
  await page.evaluate(async({deletion,user})=>{
    const check=(ok:boolean,message:string)=>{if(!ok)throw Error(message);};
    const c=(window as any).client;await c.sync();
    const row=(await c.read()).outbox.find((r:any)=>r.operation.id===deletion);
    check(row?.status==='rejected'&&row.receipt.reason==='InUse'&&row.receipt.dependents.includes(user.id),'protected rejection not recoverable');
    for(const name of await caches.keys())for(const request of await (await caches.open(name)).keys())check(!new URL(request.url).pathname.startsWith('/api/'),'sync response cached');
  },{deletion,user});
  assert.equal((await furlOp(server,['get','records',other.id])).entry.id,other.id,'protected entry was deleted on the server');

  const second=await page.context().newPage();
  try{
    await second.goto(url, NAV);await second.addScriptTag({content:script});
    await second.evaluate(async()=>{(window as any).client=await new (window as any).StorageClient(`second-${crypto.randomUUID()}`,'',false).open();await (window as any).client.sync();});
    const firstDevice=await page.evaluate(async()=> (await (window as any).client.read()).deviceId);
    const secondDevice=await second.evaluate(async()=> (await (window as any).client.read()).deviceId);assert.notEqual(firstDevice,secondDevice);
    await page.context().setOffline(true);
    for(const [device,expression] of [[page,'F'],[second,'B']] as const)await device.evaluate(async({id,expression})=>{const c=(window as any).client,e=(await c.view()).library.find((e:any)=>e.id===id);await c.saveEntry({...e,expression});const result=await c.sync();if(result.synced)throw Error('offline delivery succeeded');},{id,expression});
    await page.context().setOffline(false);
    for(const device of [second,page])await device.evaluate(async()=>{if(!(await (window as any).client.sync()).synced)throw Error('reconnect failed');});
    await second.evaluate(async()=>await (window as any).client.sync());
    for(const device of [page,second])assert.equal(await device.evaluate(async(id)=>(await (window as any).client.view()).library.find((e:any)=>e.id===id).expression,id),'F');
  }finally{await second.close();}
  assert.equal((await furlOp(server,['get','records',id])).entry.expression,'F');

  // Guides: browser writes reach the server, a workspace delete cascades, and the terminal's guide reaches the browser.
  const wid=crypto.randomUUID(),gid=crypto.randomUUID(),tid=crypto.randomUUID();
  const workspace={id:wid,puzzleId:'3x3x2',name:'guides',background:'#f4efe2',defaultView:'iso-ufr',primitives:[{symbol:'U',move:'U'}],libraryKey:`3x3x2:${wid}`};
  await page.evaluate(async({workspace,gid})=>{
    const c=(window as any).client;await c.writeWorkspace(workspace.id,workspace);
    await c.saveGuide({id:gid,workspaceId:workspace.id,body:'# Browser guide\nR U',updatedAt:1});
    if(!(await c.sync()).synced)throw Error('guide sync failed');
  },{workspace,gid});
  assert.equal((await furlOp(server,['get','guides',gid])).guide.body,'# Browser guide\nR U');
  await furlOp(server,['put','guides',tid,JSON.stringify({id:tid,workspaceId:wid,body:'# Terminal guide',updatedAt:2})]);
  const seen=await page.evaluate(async()=>{const c=(window as any).client;await c.sync();return (await c.readGuides()).guides.map((g:any)=>g.id);});
  assert.deepEqual([...seen].sort(),[gid,tid].sort());
  await page.evaluate(async(id)=>{const c=(window as any).client;await c.writeWorkspace(id);if(!(await c.sync()).synced)throw Error('cascade sync failed');},wid);
  assert.deepEqual(await furlOp(server,['list','guides']),[],'workspace delete left guides on the server');
  assert.equal(await page.evaluate(async()=>(await (window as any).client.readGuides()).guides.length),0);
  assert.deepEqual(errors,[]);
}
