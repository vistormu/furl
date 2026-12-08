import {asSyncOp, type SyncResponse, type WorkspaceSyncOp} from '../../src/storage/sync-codec';
import {StorageClient} from '../../src/storage/client';
import {storageFixture} from './storage-fixture';
import {createServer} from '../../server/index';
import {strict as assert} from 'node:assert';
import {Database} from 'bun:sqlite';
import {mkdtemp, readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Store} from '../../server/store';
import {backupDatabase, restoreDatabase} from '../../server/backup';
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

const workspacePut = (rowId: string = crypto.randomUUID(), name = 'domino'): Extract<WorkspaceSyncOp,{kind:'put'}> => ({
  id:crypto.randomUUID(), rowId, table:'workspaces', kind:'put',
  fields:{id:rowId, puzzleId:'3x3x2', name, background:'#f4efe2', defaultView:'iso-ufr',
    primitives:[{symbol:'U', move:'U'}], libraryKey:`3x3x2:${rowId}`},
});
const remove = (value: Entry): Operation => ({
  version:1, id:crypto.randomUUID(), deviceId:crypto.randomUUID(), kind:'delete', entryId:value.id, puzzle:value.puzzle,
});

// Like a client, remember each server's epoch from its last response and present it with later checkpoints.
const epochs = new Map<string, string>();
async function post(base: string, since: number, ops: unknown[] = [], epoch = epochs.get(base)): Promise<SyncResponse> {
  const response = await fetch(new URL('/api/sync', base), {
    method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({since, ops, ...(epoch === undefined ? {} : {epoch})}),
  });
  assert.equal(response.status, 200);
  const result = await response.json() as SyncResponse;
  assert.equal(typeof result.epoch, 'string');
  epochs.set(base, result.epoch);
  return result;
}

test('sync batches both tables, rejects individual ops and retains tombstones and receipts', async () => {
  const server = createServer('dist');
  try {
    const base = server.url.origin;
    const target = entry(), dependent = entry('$a');
    dependent.bindings = [{kind:'saved',name:'a',targetId:target.id}];
    const ws = workspacePut(), blocked = asSyncOp(remove(target)), bad = workspacePut();
    const writes = [
      asSyncOp(put(target)), ws, asSyncOp(put(dependent)), blocked,
      {...bad, fields:{...bad.fields, background:'red'}},
      asSyncOp(remove(dependent)), asSyncOp(remove(target)),
    ];
    const result = await post(base, 0, writes);
    assert.equal(result.rev, 5);
    assert.deepEqual(result.rejected, [
      {id:blocked.id, reason:'InUse', dependents:[dependent.id]},
      {id:bad.id, reason:'invalid workspace background'},
    ]);
    assert.deepEqual(result.changes.find(row => row.table === 'workspaces'), {
      id:ws.rowId, table:'workspaces', rev:2, deleted:false, workspace:ws.fields,
    });
    const tombstones = result.changes.filter(row => row.table === 'records');
    assert.equal(tombstones.length, 2);
    assert(tombstones.every(row => row.deleted));
    assert.deepEqual(await post(base, 5, writes), {rev:5, epoch:result.epoch, changes:[], rejected:result.rejected});
    const del: WorkspaceSyncOp = {id:crypto.randomUUID(), rowId:ws.rowId, kind:'del', table:'workspaces'};
    assert.deepEqual(await post(base, 5, [del, {...del, id:crypto.randomUUID()}, {...del, id:crypto.randomUUID(), rowId:crypto.randomUUID()}]), {
      rev:6, epoch:result.epoch, changes:[{id:ws.rowId, table:'workspaces', rev:6, deleted:true, workspace:null}], rejected:[],
    });
    const replacement = workspacePut();
    // The operation raises the resulting revision to the requested checkpoint.
    const reset = await post(base, 7, [replacement]);
    assert.deepEqual(reset, {rev:7, epoch:result.epoch, reset:true, changes:[
      {id:replacement.rowId, table:'workspaces', rev:7, deleted:false, workspace:replacement.fields},
    ], rejected:[]});
  } finally { await server.stop(true); }
});

test('unexpected write failure rolls back the full mixed-table batch', () => {
  const store = new Store(':memory:');
  try {
    const ops = [workspacePut(), asSyncOp(put(entry()))];
    store.failAfterWrite = true;
    assert.throws(() => store.sync({since:0, ops}), /injected transaction failure/);
    assert.deepEqual(store.sync({since:0, ops:[]}), {rev:0,epoch:store.epoch,changes:[],rejected:[]});
    assert.equal(store.sync({since:0, ops}).rev, 2);
  } finally { store.close(); }
});

test('an explicitly stale epoch resets at any checkpoint; a baseline without an epoch keeps tombstones', () => {
  const store = new Store(':memory:'), a = entry();
  try {
    store.mutate(put(a));
    store.mutate(remove(a));
    const live = workspacePut();
    store.sync({since:0, ops:[live]});
    const baseline = store.sync({since:0, ops:[]});
    assert.equal(baseline.reset, undefined);
    assert.ok(baseline.changes.some(c => c.table === 'records' && c.deleted), 'baseline lost its tombstone');
    const stale = store.sync({since:0, epoch:'old', ops:[]});
    assert.equal(stale.reset, true);
    assert.deepEqual(stale.changes.map(c => c.id), [live.rowId]);
    assert.equal(store.sync({since:0, epoch:store.epoch, ops:[]}).reset, undefined);
  } finally { store.close(); }
});

test('a client requesting a baseline omits its epoch', async () => {
  const fixture = storageFixture(), server = createServer('dist');
  const realFetch = globalThis.fetch, bodies: {since:number; epoch?:string}[] = [];
  globalThis.fetch = Object.assign(async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    if (String(input).endsWith('/api/sync')) bodies.push(JSON.parse(String(init?.body)));
    return realFetch(input, init);
  }, realFetch);
  const client = await new StorageClient('baseline-epoch', server.url.origin, false).open();
  try {
    assert.deepEqual(await client.sync(), {synced:true});
    assert.deepEqual(await client.sync(), {synced:true});
    assert.equal(bodies[0]!.epoch, undefined);
    assert.equal(bodies[1]!.epoch, (await client.read()).serverEpoch);
  } finally { globalThis.fetch = realFetch; client.close(); await server.stop(true); fixture.restore(); }
});

test('restore publishes atomically: a failure leaves no staging file and an existing destination is kept', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'furl-restore-atomic-')), source = join(dir, 's.db'), backup = join(dir, 'b.db'), dest = join(dir, 'live.db');
  const s = new Store(source); s.recordVisit(); s.close();
  backupDatabase(source, backup);
  await Bun.write(dest, 'keep me');
  assert.throws(() => restoreDatabase(backup, dest), /already exists/);
  assert.equal(await Bun.file(dest).text(), 'keep me');
  const bad = join(dir, 'bad.db');
  await Bun.write(bad, 'not a database');
  assert.throws(() => restoreDatabase(bad, join(dir, 'new.db')));
  assert.deepEqual((await readdir(dir)).filter(f => f.includes('restoring') || f.startsWith('new.db')), []);
  const ok = join(dir, 'ok.db');
  restoreDatabase(backup, ok);
  assert.deepEqual((await readdir(dir)).filter(f => f.includes('restoring')), []);
  const restored = new Store(ok);
  try { assert.equal(restored.getVisitors(), 1); } finally { restored.close(); }
});

test('opening a database without an epoch keeps its data and assigns one', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'furl-epoch-migrate-')), path = join(dir, 'old.db');
  const old = new Store(path), a = entry();
  old.mutate(put(a));
  const first = old.epoch;
  assert.ok(first);
  old.db.exec('ALTER TABLE meta DROP COLUMN epoch');
  old.close();
  const store = new Store(path);
  try {
    assert.ok(store.epoch);
    assert.equal(store.snapshot().records.length, 1);
    const kept = store.epoch;
    store.close();
    const again = new Store(path);
    assert.equal(again.epoch, kept, 'reopening rotated the epoch');
    assert.notEqual(again.rotateEpoch(), kept);
    // a checkpoint without an epoch, or with another one, resets; a matching one does not
    assert.equal(again.sync({since:1, ops:[]}).reset, true);
    assert.equal(again.sync({since:1, epoch:'other', ops:[]}).reset, true);
    assert.equal(again.sync({since:1, epoch:again.epoch, ops:[]}).reset, undefined);
    assert.equal(again.sync({since:0, ops:[]}).reset, undefined);
    assert.throws(() => again.sync({since:0, epoch:1, ops:[]}), /invalid epoch/);
    again.close();
  } finally { try { store.close(); } catch {} }
});

test('opening a v1 database unifies the counter and preserves all committed data', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'furl-migrate-')), path = join(dir, 'v1.db');
  const old = new Store(path);
  const a = entry(), saved = put(a), receipt = old.mutate(saved), deleted = old.mutate(remove(a));
  const workspace = workspacePut(), tombstone = workspacePut();
  old.sync({since:0, ops:[workspace,tombstone,{table:'workspaces',kind:'del',id:crypto.randomUUID(),rowId:tombstone.rowId}]});
  const device = crypto.randomUUID();
  const connection = old.createConnection(device, 'edit', 'migration test', 100);
  old.recordVisit();
  // v1 used the same schema with independent workspace row revisions.
  old.db.exec('UPDATE meta SET version=1, revision=2; UPDATE workspaces SET revision=revision+12');
  old.close();

  const store = new Store(path);
  try {
    assert.equal(store.snapshot().revision, 17);
    assert.equal(store.snapshot().records[0]?.deleted, true);
    assert.equal(store.snapshot().records[0]?.revision, deleted.revision);
    assert.deepEqual(store.mutate(saved), receipt);
    assert.equal(store.getVisitors(), 1);
    assert.equal(store.authenticate(connection.token, 200)?.id, connection.row.id);
    assert.deepEqual(store.list('workspaces').map(w => w.id), [workspace.rowId]);
    assert.equal(store.sync({since:0, ops:[]}).changes.find(w => w.id === tombstone.rowId)?.deleted, true);
    assert.equal(store.sync({since:17, epoch:store.epoch, ops:[workspacePut()]}).rev, 18);
    assert.deepEqual(store.db.query('SELECT version FROM meta').get(), {version:2});
  } finally { store.close(); }
  const reopened = new Store(path);
  try { assert.equal(reopened.snapshot().revision, 18); } finally { reopened.close(); }
});

test('furl op supports stdin and both tables, validates writes and publishes revisions', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'furl-op-')), path = join(dir, 'op.db');
  const server = createServer('dist', {dbPath:path});
  const run = (args: string[], stdin?: string) => {
    const p = Bun.spawnSync(['bun','server/index.ts','op',...args], {
      env:{...process.env,FURL_DB:path}, stdin:stdin === undefined ? undefined : new TextEncoder().encode(stdin),
    });
    return {code:p.exitCode, out:p.stdout.toString(), error:p.stderr.toString()};
  };
  const output = (result: ReturnType<typeof run>) => {
    assert.equal(result.code, 0, result.error);
    assert.equal(result.error, '');
    return JSON.parse(result.out);
  };
  try {
    const ws = workspacePut(), a = entry();
    assert.equal(output(run(['--db',path,'put','workspaces',ws.rowId,'-'], JSON.stringify(ws.fields))).rev, 1);
    assert.equal(output(run(['put','records',a.id,JSON.stringify(a)])).rev, 2);
    assert.equal(output(run(['get','records',a.id])).entry.id, a.id);
    assert.equal(output(run(['list'])).length, 2);
    assert.equal(output(run(['list','workspaces'])).length, 1);
    const base = server.url.origin;
    const synced = await post(base, 0);
    assert.equal(synced.rev, 2);
    assert.deepEqual(synced.changes.map(row => row.id).sort(), [a.id, ws.rowId].sort());

    const dep = {...entry('$a'), bindings:[{kind:'saved' as const,name:'a',targetId:a.id}]};
    assert.equal((await post(base, 2, [asSyncOp(put(dep))])).rev, 3);
    const blocked = run(['del','records',a.id]);
    assert.notEqual(blocked.code, 0);
    assert.equal(blocked.out, '');
    assert.match(blocked.error, /InUse/);
    assert.equal(output(run(['del','workspaces',ws.rowId])).rev, 4);
    assert.equal(output(run(['del','workspaces',ws.rowId])).rev, 4);
    assert.equal((await post(base, 3)).changes[0]?.deleted, true);
    assert.notEqual(run(['put','records',a.id,'{}']).code, 0);
    assert.notEqual(run(['get','workspaces',ws.rowId]).code, 0);
    assert.notEqual(run(['list','wat']).code, 0);
  } finally { await server.stop(true); }
});

test('client replaces both stores after backup restore and retains late pending edits', async () => {
  const fixture = storageFixture();
  const dir = await mkdtemp(join(tmpdir(), 'furl-reset-')), path = join(dir, 'live.db'), backup = join(dir, 'backup.db');
  const keep = entry(), lost = entry(), ws = workspacePut();
  const store = new Store(path);
  store.sync({since:0, ops:[asSyncOp(put(keep)), ws]});
  backupDatabase(path, backup);
  const lostWorkspace = workspacePut();
  store.sync({since:2, ops:[asSyncOp(put(lost)), lostWorkspace, workspacePut(ws.rowId, 'after backup')]});
  store.close();

  let server = createServer('dist', {dbPath:path});
  let client = await new StorageClient('reset', server.url.origin, false).open();
  try {
    assert.deepEqual(await client.sync(), {synced:true});
    assert.equal((await client.read()).revision, 5);
    assert.equal(client.workspaceSnapshot.length, 2);
    client.close();
    await server.stop(true);

    const restoredPath = join(dir, 'restored.db');
    restoreDatabase(backup, restoredPath);
    server = createServer('dist', {dbPath:restoredPath});
    client = await new StorageClient('reset', server.url.origin, false).open();
    const pending = entry('U'), local = workspacePut();
    const rejected = {...entry('$lost'), bindings:[{kind:'saved' as const,name:'lost',targetId:lost.id}]};
    await client.saveEntry(rejected);
    await client.saveEntry(pending);
    await client.writeWorkspace(local.rowId, local.fields);
    const draft = entry('(');
    await client.saveDraft(draft);

    const realFetch = globalThis.fetch;
    const lateWorkspace = workspacePut();
    globalThis.fetch = Object.assign(async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const response = await realFetch(input, init);
      await client.writeWorkspace(lateWorkspace.rowId, lateWorkspace.fields);
      return response;
    }, realFetch);
    try { assert.deepEqual(await client.sync(), {synced:true}); }
    finally { globalThis.fetch = realFetch; }
    const restored = await client.read();
    assert.equal(restored.revision, 4);
    assert.equal(restored.draft?.entry.id, draft.id);
    assert.equal(restored.outbox[0]?.status, 'rejected');
    assert.deepEqual(restored.records.map(r => r.id).sort(), [keep.id, pending.id].sort());
    assert.deepEqual(client.workspaceSnapshot.map(w => w.id).sort(), [ws.rowId, local.rowId, lateWorkspace.rowId].sort());
    assert.equal(client.workspaceSnapshot.find(w => w.id === ws.rowId)?.name, ws.fields.name);
    assert.equal((await client.sync()).synced, true);
    assert.equal((await client.read()).revision, 5);
    assert.equal((await post(server.url.origin, 4, [], (await client.read()).serverEpoch)).changes[0]?.id, lateWorkspace.rowId);
  } finally {
    client.close();
    await server.stop(true);
    fixture.restore();
  }
});
