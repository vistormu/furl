import {strict as assert} from 'node:assert';
import {Database} from 'bun:sqlite';
import {mkdtemp} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Store} from '../../server/store';
import {backupDatabase} from '../../server/backup';
import {test} from 'bun:test';
import {canonical,decodeEntry,decodeOperation,decodeSnapshot,type Entry,type Operation} from '../../src/storage/codec';
export const entry=(expression='R',id=crypto.randomUUID()):Entry=>({version:1,id,puzzle:'3x3x3',notation:1,name:null,expression,bindings:[]});
export const put=(value:Entry,deviceId=crypto.randomUUID()):Operation=>({version:1,id:crypto.randomUUID(),deviceId,kind:'put',entry:value});
export async function runUnit(){
 const dir=await mkdtemp(join(tmpdir(),'furl-storage-unit-')),path=join(dir,'library.sqlite');let store=new Store(path);const device=crypto.randomUUID(),a=entry('R'),b=entry('$a');b.bindings=[{kind:'saved',name:'a',targetId:a.id}];
 assert.equal(store.mutate(put(a,device)).status,'accepted');assert.equal(store.mutate(put(b,device)).status,'accepted');const before=canonical(store.snapshot());
 const deleted:Operation={version:1,id:crypto.randomUUID(),deviceId:device,kind:'delete',entryId:a.id,puzzle:'3x3x3'};const blocked=store.mutate(deleted);assert.equal(blocked.status,'rejected');if(blocked.status==='rejected')assert.deepEqual(blocked.dependents,[b.id]);assert.equal(canonical(store.snapshot()),before);assert.deepEqual(store.mutate(deleted),blocked);
 const cycle={...a,expression:'$b',bindings:[{kind:'saved' as const,name:'b',targetId:b.id}]};assert.equal(store.mutate(put(cycle,device)).status,'accepted');
 assert.equal(store.mutate(put({...a,expression:'(R'},device)).status,'accepted');assert.equal(store.mutate(put({...a,expression:'$x',bindings:[{kind:'saved',name:'x',targetId:crypto.randomUUID()}]},device)).status,'rejected');
 assert.equal(store.mutate(put({...a,name:'renamed'},device)).status,'accepted');assert.equal(store.snapshot().records.find(r=>r.id===b.id)!.entry!.bindings[0]!.kind,'saved');
 const old=put({...a,expression:'U'},device);const receipt=store.mutate(old);assert.equal(receipt.status,'accepted');store.mutate(put({...a,expression:'F'}));const newer=canonical(store.snapshot());assert.deepEqual(store.mutate(old),receipt);assert.equal(canonical(store.snapshot()),newer,'replay overwrote a newer save');assert.throws(()=>store.mutate({...old,entry:{...a,expression:'B'}}));assert.equal(canonical(store.snapshot()),newer);
 const failing=put({...a,expression:'D'},device);store.failAfterWrite=true;assert.throws(()=>store.mutate(failing),/injected/);assert.equal(canonical(store.snapshot()),newer);assert.equal(store.mutate(failing).status,'accepted');
 const backup=join(dir,'backup.sqlite');backupDatabase(path,backup);const backed=canonical(store.snapshot());store.mutate(put({...a,expression:'L'},device));const latest=canonical(store.snapshot());store.close();store=new Store(path);assert.equal(canonical(store.snapshot()),latest,'server restart lost commit');const restored=new Store(backup);assert.equal(canonical(restored.snapshot()),backed,'backup did not restore exact snapshot');assert.deepEqual(restored.mutate(old),receipt);assert.equal(canonical(restored.snapshot()),backed,'restored receipt did not deduplicate');restored.close();
 assert.equal(store.mutate({version:1,id:crypto.randomUUID(),deviceId:device,kind:'delete',entryId:b.id,puzzle:'3x3x3'}).status,'accepted');assert.equal(store.mutate({...deleted,id:crypto.randomUUID()}).status,'accepted');assert.equal(store.snapshot().records.find(r=>r.id===a.id)!.deleted,true);assert.equal(store.mutate(put(a,device)).status,'accepted','later received put should follow receipt-order policy');assert.equal(store.snapshot().records.find(r=>r.id===a.id)!.deleted,false);
 const safe=canonical(store.snapshot());assert.throws(()=>store.mutate({...put(a),version:2}));assert.throws(()=>store.mutate({...put(a),valid:true}));assert.equal(canonical(store.snapshot()),safe);
 store.db.query('UPDATE meta SET version=99').run();store.close();assert.throws(()=>new Store(path),/unsupported database version/);const raw=new Database(path);assert.equal((raw.query('SELECT version FROM meta').get() as {version:number}).version,99);raw.close();
 assert.equal(canonical(decodeEntry(JSON.parse(canonical(a)))),canonical(a));assert.throws(()=>decodeOperation({...put(a),version:2}));assert.throws(()=>decodeSnapshot({version:2,revision:0,records:[]}));
 return {directory:dir,serverTransactions:true,replay:true,receiptOrder:true,protectedDeletion:true,cyclesAccepted:true,rollback:true,restart:true,backupRestore:true,unknownVersionPreserved:true};
}

test("storage transactions, receipts, restore and error-bearing saves",runUnit);

test('schema and target checks accept undefined names and self cycles',()=>{
 const store=new Store(':memory:');
 try {
  const a=entry('$missing');a.name='incomplete';assert.equal(store.mutate(put(a)).status,'accepted');
  a.bindings=[{kind:'saved',name:'self',targetId:a.id}];a.expression='$self';assert.equal(store.mutate(put(a)).status,'accepted');
  assert.equal(store.mutate({version:1,id:crypto.randomUUID(),deviceId:crypto.randomUUID(),kind:'delete',entryId:a.id,puzzle:'3x3x3'}).status,'accepted');
  assert.throws(()=>decodeEntry({...a,notation:2}));
 }finally{store.close();}
});

test('HTTP sync admission and no-store snapshot',async()=>{
 const {createServer}=await import('../../server/index');const server=createServer('dist');
 try{
  const url=server.url;
  assert.equal((await fetch(new URL('/sync/mutations',url),{method:'POST',body:'{}'})).status,415);
  assert.equal((await fetch(new URL('/sync/mutations',url),{method:'POST',headers:{origin:'https://other.invalid','content-type':'application/json'},body:'{}'})).status,403);
  const response=await fetch(new URL('/sync/snapshot',url));assert.equal(response.headers.get('cache-control'),'no-store');assert.equal((await response.json()).revision,0);
 }finally{await server.stop(true);}
});

test('backup CLI preserves an existing destination and restores durable receipts',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'furl-backup-cli-')),source=join(dir,'source.sqlite'),dest=join(dir,'backup.sqlite');
 const store=new Store(source),operation=put(entry()),receipt=store.mutate(operation);store.close();
 const run=(...args:string[])=>Bun.spawnSync(['bun','run','server/backup.ts',...args]);
 assert.equal(run(source,dest).exitCode,0);
 const before=await Bun.file(dest).arrayBuffer();const refused=run(source,dest);
 assert.notEqual(refused.exitCode,0);assert.match(refused.stderr.toString(),/destination already exists/);
 assert.deepEqual(await Bun.file(dest).arrayBuffer(),before);
 assert.throws(()=>backupDatabase(source,dest),/destination already exists/);
 const restored=new Store(dest);try{assert.deepEqual(restored.mutate(operation),receipt);assert.equal(restored.snapshot().revision,1);}finally{restored.close();}
 assert.notEqual(run().exitCode,0);
});

test('server store accepts all registered puzzles including 3x3x2 without browser domain import',()=>{
 const store=new Store(':memory:');
 try{
  const wsId=crypto.randomUUID();
  const dominoEntry:Entry={version:1,id:crypto.randomUUID(),puzzle:`3x3x2:${wsId}`,notation:1,name:'domino alg',expression:"U R2 U'",bindings:[]};
  const receipt=store.mutate(put(dominoEntry));
  assert.equal(receipt.status,'accepted');
  const snap=store.snapshot();
  assert.equal(snap.records.length,1);
  assert.equal(snap.records[0]!.puzzle,`3x3x2:${wsId}`);
 }finally{store.close();}
});

test('server workspace sync persists, deletes, restores and enforces HTTP guards',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'furl-ws-sync-')),path=join(dir,'ws.sqlite');
 const {createServer}=await import('../../server/index');
 const server=createServer('dist',{dbPath:path});
 try{
  const base=`http://127.0.0.1:${server.port}`;
  const snap0=await fetch(`${base}/sync/workspaces`);
  assert.equal(snap0.headers.get('cache-control'),'no-store');
  assert.deepEqual(await snap0.json(),{version:1,revision:0,records:[]});
  assert.equal((await fetch(`${base}/sync/workspaces`,{method:'POST',body:'{}'})).status,415);
  assert.equal((await fetch(`${base}/sync/workspaces`,{method:'POST',headers:{origin:'https://other.invalid','content-type':'application/json'},body:'{}'})).status,403);
  const id=crypto.randomUUID();
  const ws={id,puzzleId:'3x3x2',name:'my 3x3x2',background:'#f4efe2',defaultView:'iso-ufr',primitives:[{symbol:'U',move:'U'},{symbol:'R',move:'R'}],libraryKey:`3x3x2:${id}`};
  const putRes=await fetch(`${base}/sync/workspaces`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({version:1,kind:'put',workspace:ws})});
  assert.equal(putRes.status,200);
  assert.deepEqual(await putRes.json(),{version:1,status:'accepted',revision:1});
  const snap1=await (await fetch(`${base}/sync/workspaces`)).json();
  assert.equal(snap1.revision,1);
  assert.equal(snap1.records.length,1);
  assert.deepEqual(snap1.records[0].workspace,ws);
  const delRes=await fetch(`${base}/sync/workspaces`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({version:1,kind:'delete',id})});
  assert.equal(delRes.status,200);
  assert.deepEqual(await delRes.json(),{version:1,status:'accepted',revision:2});
  const snap2=await (await fetch(`${base}/sync/workspaces`)).json();
  assert.equal(snap2.records[0].deleted,true);
  assert.equal(snap2.records[0].workspace,null);
  const badRes=await fetch(`${base}/sync/workspaces`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({version:1,kind:'put',workspace:{...ws,puzzleId:'nope',libraryKey:`nope:${id}`}})});
  assert.equal(badRes.status,400);
 }finally{await server.stop(true);}
});

test('stored data for a puzzle this build no longer ships is rejected for writes but kept when read', () => {
  const id = crypto.randomUUID();
  const entry = {version: 1, id, puzzle: `2x2x4:${crypto.randomUUID()}`, notation: 1, name: null, expression: 'R', bindings: []};
  const record = {id, puzzle: entry.puzzle, revision: 1, operationId: crypto.randomUUID(), deviceId: crypto.randomUUID(), deleted: false, entry};
  assert.throws(() => decodeEntry(entry), /unsupported puzzle/);
  assert.equal(decodeEntry(entry, false, false).puzzle, entry.puzzle);
  assert.throws(() => decodeSnapshot({version: 1, revision: 1, records: [record]}), /unsupported puzzle/);
  assert.equal(decodeSnapshot({version: 1, revision: 1, records: [record]}, false).records.length, 1);
  assert.throws(() => decodeEntry({...entry, puzzle: 'Bad Id'}, false, false), /unsupported puzzle/);
});
