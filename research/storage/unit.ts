import {strict as assert} from 'node:assert';
import {Database} from 'bun:sqlite';
import {mkdtemp} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Store} from './server';
import {canonical,decodeEntry,decodeOperation,decodeSnapshot,type Entry,type Operation} from './codec';
export const entry=(expression='R',id=crypto.randomUUID()):Entry=>({version:1,id,puzzle:'3x3x3',notation:1,name:null,expression,bindings:[]});
export const put=(value:Entry,deviceId=crypto.randomUUID()):Operation=>({version:1,id:crypto.randomUUID(),deviceId,kind:'put',entry:value});
export async function runUnit(){
 const dir=await mkdtemp(join(tmpdir(),'furl-storage-unit-')),path=join(dir,'library.sqlite');let store=new Store(path);const device=crypto.randomUUID(),a=entry('R'),b=entry('$a');b.bindings=[{kind:'saved',name:'a',targetId:a.id}];
 assert.equal(store.mutate(put(a,device)).status,'accepted');assert.equal(store.mutate(put(b,device)).status,'accepted');const before=canonical(store.snapshot());
 const deleted:Operation={version:1,id:crypto.randomUUID(),deviceId:device,kind:'delete',entryId:a.id,puzzle:'3x3x3'};const blocked=store.mutate(deleted);assert.equal(blocked.status,'rejected');if(blocked.status==='rejected')assert.deepEqual(blocked.dependents,[b.id]);assert.equal(canonical(store.snapshot()),before);assert.deepEqual(store.mutate(deleted),blocked);
 const cycle={...a,expression:'$b',bindings:[{kind:'saved' as const,name:'b',targetId:b.id}]};assert.equal(store.mutate(put(cycle,device)).status,'rejected');assert.equal(canonical(store.snapshot()),before);
 assert.equal(store.mutate(put({...a,expression:'(R'},device)).status,'rejected');assert.equal(store.mutate(put({...a,expression:'$x',bindings:[{kind:'saved',name:'x',targetId:crypto.randomUUID()}]},device)).status,'rejected');assert.equal(canonical(store.snapshot()),before);
 assert.equal(store.mutate(put({...a,name:'renamed'},device)).status,'accepted');assert.equal(store.snapshot().records.find(r=>r.id===b.id)!.entry!.bindings[0]!.kind,'saved');
 const old=put({...a,expression:'U'},device);const receipt=store.mutate(old);assert.equal(receipt.status,'accepted');store.mutate(put({...a,expression:'F'}));const newer=canonical(store.snapshot());assert.deepEqual(store.mutate(old),receipt);assert.equal(canonical(store.snapshot()),newer,'replay overwrote a newer save');assert.throws(()=>store.mutate({...old,entry:{...a,expression:'B'}}));assert.equal(canonical(store.snapshot()),newer);
 const failing=put({...a,expression:'D'},device);store.failAfterWrite=true;assert.throws(()=>store.mutate(failing),/injected/);assert.equal(canonical(store.snapshot()),newer);assert.equal(store.mutate(failing).status,'accepted');
 const backup=join(dir,'backup.sqlite');store.backup(backup);const backed=canonical(store.snapshot());store.mutate(put({...a,expression:'L'},device));const latest=canonical(store.snapshot());store.close();store=new Store(path);assert.equal(canonical(store.snapshot()),latest,'server restart lost commit');const restored=new Store(backup);assert.equal(canonical(restored.snapshot()),backed,'backup did not restore exact snapshot');assert.deepEqual(restored.mutate(old),receipt);assert.equal(canonical(restored.snapshot()),backed,'restored receipt did not deduplicate');restored.close();
 assert.equal(store.mutate({version:1,id:crypto.randomUUID(),deviceId:device,kind:'delete',entryId:b.id,puzzle:'3x3x3'}).status,'accepted');assert.equal(store.mutate({...deleted,id:crypto.randomUUID()}).status,'accepted');assert.equal(store.snapshot().records.find(r=>r.id===a.id)!.deleted,true);assert.equal(store.mutate(put(a,device)).status,'accepted','later received put should follow receipt-order policy');assert.equal(store.snapshot().records.find(r=>r.id===a.id)!.deleted,false);
 const safe=canonical(store.snapshot());assert.throws(()=>store.mutate({...put(a),version:2}));assert.throws(()=>store.mutate({...put(a),valid:true}));assert.equal(canonical(store.snapshot()),safe);
 store.db.query('UPDATE meta SET version=99').run();store.close();assert.throws(()=>new Store(path),/unsupported database version/);const raw=new Database(path);assert.equal((raw.query('SELECT version FROM meta').get() as {version:number}).version,99);raw.close();
 assert.equal(canonical(decodeEntry(JSON.parse(canonical(a)))),canonical(a));assert.throws(()=>decodeOperation({...put(a),version:2}));assert.throws(()=>decodeSnapshot({version:2,revision:0,records:[]}));
 return {directory:dir,serverTransactions:true,replay:true,receiptOrder:true,protectedDeletion:true,cyclesRejected:true,rollback:true,restart:true,backupRestore:true,unknownVersionPreserved:true};
}
