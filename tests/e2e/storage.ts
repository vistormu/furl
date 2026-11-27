import {strict as assert} from 'node:assert';
import type {Page} from 'playwright';
import { NAV } from './kit.mts';
export default async function(page:Page,url:string,errors:string[]){
  const bundle=await Bun.build({entrypoints:['src/storage/index.ts'],target:'browser',minify:false});
  const code=await bundle.outputs[0]!.text();
  // Run the production adapter in the actual browser without adding a test API to the app.
  const script=code.replace(/export\s*\{[^}]*\};?\s*$/,'')+'\nwindow.StorageClient=StorageClient;';
  await page.goto(url, NAV);await page.addScriptTag({content:script});
  const name=`storage-${crypto.randomUUID()}`,id=crypto.randomUUID();
  await page.evaluate(async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;});
  await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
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
    window.fetch=Object.assign(async(input:RequestInfo|URL,init?:RequestInit)=>{const response=await original(input,init);if(String(input).endsWith('/sync/mutations'))throw new Error('receipt lost after commit');return response;},original);
    try{return await (window as any).client.sync();}finally{window.fetch=original;}
  });assert.equal(lost.synced,false);
  const before=await page.evaluate(async()=>await (await fetch('/sync/snapshot')).json());
  await page.evaluate(async()=>{const result=await (window as any).client.sync();if(!result.synced)throw Error(result.error);});
  const after=await page.evaluate(async()=>await (await fetch('/sync/snapshot')).json());assert.equal(after.revision,before.revision);
  const own=await page.evaluate(async()=>await (window as any).client.read());assert.equal(own.draft.entry.expression,'unfinished');
  const protectedState=await page.evaluate(async()=>{
    const c=(window as any).client,before=JSON.stringify(await c.read());
    c.abortNext=true;let aborted=false;try{await c.clearDraft();}catch{aborted=true;}
    await c.apply({version:1,revision:0,records:[]});
    return aborted&&JSON.stringify(await c.read())===before;
  });assert.equal(protectedState,true);
  const final=await page.evaluate(async(id)=>{
    const c=(window as any).client,state=await c.read();
    const entry=state.records.find((r:any)=>r.id===id).entry;
    await fetch('/sync/mutations',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({version:1,id:crypto.randomUUID(),deviceId:crypto.randomUUID(),kind:'put',entry:{...entry,expression:'U'}})});
    await c.pull();return c.read();
  },id);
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

    const c=(window as any).client;
    const make=(expression='R')=>({version:1,id:crypto.randomUUID(),puzzle:'3x3x3',notation:1,name:'recovery',expression,bindings:[] as any[]});
    const send=async(operation:any)=>{const response=await fetch('/sync/mutations',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({version:1,id:crypto.randomUUID(),deviceId:crypto.randomUUID(),...operation})});if(!response.ok)throw Error('transport');return response.json();};
    const target=make();await c.saveEntry(target);await c.sync();
    const dependent=make('$target');dependent.bindings=[{kind:'saved',name:'target',targetId:target.id}];
    const missing={...dependent,id:crypto.randomUUID(),bindings:[{kind:'saved',name:'missing',targetId:crypto.randomUUID()}]};
    let rejected=false;const before=JSON.stringify(await c.read());try{await c.saveEntry(missing);}catch{rejected=true;}
    check(rejected&&JSON.stringify(await c.read())===before,'missing target was queued');
    const intent=await c.saveEntry(dependent);
    check((await send({kind:'delete',entryId:target.id,puzzle:'3x3x3'})).status==='accepted','remote delete failed');
    await c.pull();check((await c.view()).blocked.some((b:any)=>b.operationId===intent),'invalid pending entry not blocked');
    check(!(await c.view()).library.some((e:any)=>e.id===dependent.id),'blocked entry leaked into projection');
    await c.sync();const recovery=(await c.read()).outbox.find((r:any)=>r.operation.id===intent);
    check(recovery?.status==='rejected'&&recovery.receipt.reason&&recovery.operation.entry.id===dependent.id,'rejection payload lost');
    check((await send({kind:'put',entry:target})).status==='accepted','restore target failed');await c.pull();
    const retry=await c.retryRejected(intent);check(retry!==intent,'retry reused rejected identity');await c.sync();
    check((await c.view()).library.some((e:any)=>e.id===dependent.id),'retry failed to recover');
    rejected=false;try{await c.deleteEntry(target.id);}catch{rejected=true;}check(rejected,'protected deletion queued');
    // Queue an allowed delete, then let another device protect it before delivery.
    const other=make();await c.saveEntry(other);await c.sync();const deletion=await c.deleteEntry(other.id);
    const user=make('$other');user.bindings=[{kind:'saved',name:'other',targetId:other.id}];await send({kind:'put',entry:user});
    await c.pull();check((await c.view()).blocked.some((b:any)=>b.operationId===deletion),'pending delete not blocked');await c.sync();
    const row=(await c.read()).outbox.find((r:any)=>r.operation.id===deletion);
    check(row?.status==='rejected'&&row.receipt.dependents.includes(user.id),'protected rejection not recoverable');
    for(const name of await caches.keys())for(const request of await (await caches.open(name)).keys())check(!new URL(request.url).pathname.startsWith('/sync/'),'sync response cached');
  });

  const second=await page.context().newPage();
  try{
    await second.goto(url, NAV);await second.addScriptTag({content:script});
    await second.evaluate(async()=>{(window as any).client=await new (window as any).StorageClient(`second-${crypto.randomUUID()}`,'',false).open();await (window as any).client.pull();});
    const firstDevice=await page.evaluate(async()=> (await (window as any).client.read()).deviceId);
    const secondDevice=await second.evaluate(async()=> (await (window as any).client.read()).deviceId);assert.notEqual(firstDevice,secondDevice);
    await page.context().setOffline(true);
    for(const [device,expression] of [[page,'F'],[second,'B']] as const)await device.evaluate(async({id,expression})=>{const c=(window as any).client,e=(await c.view()).library.find((e:any)=>e.id===id);await c.saveEntry({...e,expression});const result=await c.sync();if(result.synced)throw Error('offline delivery succeeded');},{id,expression});
    await page.context().setOffline(false);
    for(const device of [second,page])await device.evaluate(async()=>{if(!(await (window as any).client.sync()).synced)throw Error('reconnect failed');});
    await second.evaluate(async()=>await (window as any).client.pull());
    for(const device of [page,second])assert.equal(await device.evaluate(async(id)=>(await (window as any).client.view()).library.find((e:any)=>e.id===id).expression,id),'F');
  }finally{await second.close();}
  assert.deepEqual(errors,[]);
}
