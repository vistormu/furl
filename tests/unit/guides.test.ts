import {strict as assert} from 'node:assert';
import {test} from 'bun:test';
import {Database} from 'bun:sqlite';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from '../../server/index';
import {runOp} from '../../server/op';
import {Store} from '../../server/store';
import {StorageClient} from '../../src/storage/client';
import {bindWorkspaces, createWorkspace, decodeGuide, deleteWorkspace, getGuide, guideTitleFromBody, loadGuides, restoreWorkspace, createGuide, loadWorkspaces} from '../../src/storage/index';
import type {SyncOp, SyncResponse} from '../../src/storage/sync-codec';
import {storageFixture} from './storage-fixture';

const uid = () => crypto.randomUUID();
const workspace = (id = uid()) => ({
  id, puzzleId:'3x3x2', name:'w', background:'#f4efe2', defaultView:'iso-ufr', primitives:[{symbol:'U', move:'U'}], libraryKey:`3x3x2:${id}`,
});
const guide = (workspaceId: string, body = '# Title\ntext', id = uid()) => ({id, workspaceId, body, updatedAt:1});
const pull = async (origin: string) => (await (await fetch(new URL('/api/sync', origin), {
  method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({since:0, ops:[]}),
})).json()) as SyncResponse;
const live = (response: SyncResponse, table: string) => response.changes.filter(c => c.table === table && !c.deleted);

test('guide titles come from the leading heading', () => {
  assert.equal(guideTitleFromBody('# Hello world\nbody'), 'Hello world');
  assert.equal(guideTitleFromBody('\n  # Spaced ##\n'), 'Spaced');
  assert.equal(guideTitleFromBody('no heading\n# later'), null);
  assert.equal(guideTitleFromBody('#nospace'), null);
  assert.throws(() => decodeGuide({id:uid(), workspaceId:uid(), body:1, updatedAt:0}));
  assert.throws(() => decodeGuide({...guide(uid()), extra:1}));
});

test('a database created before guides gains the table and keeps its rows', () => {
  const path = join(tmpdirSync(), 'old.db');
  const old = new Database(path, {create:true});
  old.exec(`
    CREATE TABLE meta(id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL, revision INTEGER NOT NULL, epoch TEXT);
    INSERT INTO meta VALUES(1,2,7,'epoch-1');
    CREATE TABLE records(id TEXT PRIMARY KEY,puzzle TEXT NOT NULL,revision INTEGER NOT NULL,operation_id TEXT NOT NULL,device_id TEXT NOT NULL,deleted INTEGER NOT NULL,entry TEXT);
    CREATE TABLE operations(id TEXT PRIMARY KEY,request TEXT NOT NULL,receipt TEXT NOT NULL);
    INSERT INTO operations VALUES('op','{}','{}');
    CREATE TABLE visitors(id INTEGER PRIMARY KEY CHECK(id=1), count INTEGER NOT NULL);
    INSERT INTO visitors VALUES(1,41);
    CREATE TABLE workspaces(id TEXT PRIMARY KEY,revision INTEGER NOT NULL,deleted INTEGER NOT NULL,data TEXT);
    INSERT INTO workspaces VALUES('w',7,1,NULL);
  `);
  old.close();
  const store = new Store(path);
  try {
    assert.equal(store.sync({since:0, ops:[]}).rev, 7);
    assert.equal(store.epoch, 'epoch-1');
    assert.equal(store.getVisitors(), 41);
    assert.equal((store.db.query('SELECT COUNT(*) AS n FROM operations').get() as {n:number}).n, 1);
    assert.equal(store.sync({since:0, ops:[]}).changes.length, 1, 'the workspace tombstone survived');
    assert.equal((store.db.query('SELECT COUNT(*) AS n FROM guides').get() as {n:number}).n, 0);
  } finally { store.close(); }
});
function tmpdirSync() { return require('node:fs').mkdtempSync(join(tmpdir(), 'furl-guides-')); }

test('guides validate on the server and delete with their workspace', () => {
  const store = new Store(':memory:');
  try {
    const w = workspace(), g = guide(w.id), op = (o: Partial<SyncOp> & Pick<SyncOp, 'table' | 'kind' | 'rowId'>) => ({id:uid(), ...o}) as SyncOp;
    const ok = (ops: SyncOp[]) => store.sync({since:0, ops});
    assert.equal(ok([op({table:'guides', kind:'put', rowId:g.id, fields:g} as never)]).rejected[0]!.reason, 'missing workspace');
    assert.equal(ok([op({table:'workspaces', kind:'put', rowId:w.id, fields:w} as never)]).rejected.length, 0);
    assert.equal(ok([op({table:'guides', kind:'put', rowId:g.id, fields:{...g, body:3}} as never)]).rejected[0]!.reason, 'invalid guide body');
    assert.equal(ok([op({table:'guides', kind:'put', rowId:uid(), fields:g} as never)]).rejected[0]!.reason, 'mismatched guide id');
    assert.deepEqual(ok([op({table:'guides', kind:'put', rowId:g.id, fields:g} as never)]).rejected, []);
    const w2 = workspace();
    ok([op({table:'workspaces', kind:'put', rowId:w2.id, fields:w2} as never)]);
    assert.equal(ok([op({table:'guides', kind:'put', rowId:g.id, fields:{...g, workspaceId:w2.id}} as never)]).rejected[0]!.reason, 'guide workspace is immutable');
    const edited = {...g, body:'# Edited', updatedAt:2};
    assert.deepEqual(ok([op({table:'guides', kind:'put', rowId:g.id, fields:edited} as never)]).rejected, []);
    assert.equal((store.list('guides', g.id)[0] as {guide:{body:string}}).guide.body, '# Edited');
    // deleting the workspace deletes the guide with a tombstone; a later put into the dead workspace is refused
    const before = store.sync({since:0, ops:[]}).rev;
    const deleted = ok([op({table:'workspaces', kind:'del', rowId:w.id} as never)]);
    assert.equal(deleted.rev, before + 2);
    assert.deepEqual(store.list('guides'), []);
    assert.ok(deleted.changes.some(c => c.table === 'guides' && c.id === g.id && c.deleted));
    assert.equal(ok([op({table:'guides', kind:'put', rowId:g.id, fields:g} as never)]).rejected[0]!.reason, 'missing workspace');
    // a guide delete of a live row writes one tombstone, of an absent row nothing
    const h = guide(w2.id);
    ok([op({table:'guides', kind:'put', rowId:h.id, fields:h} as never)]);
    const rev = store.sync({since:0, ops:[]}).rev;
    assert.equal(ok([op({table:'guides', kind:'del', rowId:h.id} as never)]).rev, rev + 1);
    assert.equal(ok([op({table:'guides', kind:'del', rowId:h.id} as never)]).rev, rev + 1);
  } finally { store.close(); }
});

test('the client cascade-deletes guides with a workspace and undo restores both', async () => {
  const fixture = storageFixture(), server = createServer('dist');
  try {
    const a = await new StorageClient('guides-a', server.url.origin, false).open();
    bindWorkspaces(a);
    const w = createWorkspace({puzzleId:'3x3x2', name:'w', background:'#f4efe2', defaultView:'iso-ufr', primitives:[{symbol:'U', move:'U'}]});
    await a.sync();
    const first = await createGuide(w.id, '# One'), second = await createGuide(w.id, '# Two');
    assert.deepEqual(loadGuides(w.id).map(g => g.id).sort(), [first.id, second.id].sort());
    await assert.rejects(createGuide(uid(), '# Orphan'), /missing workspace/);
    await assert.rejects(a.saveGuide({...first, workspaceId:uid()}), /missing workspace/);
    assert.deepEqual(await a.sync(), {synced:true});
    assert.equal(live(await pull(server.url.origin), 'guides').length, 2);

    // a draft stays on the device until saved
    await a.saveGuideDraft({id:first.id, workspaceId:w.id, body:'# One\nunfinished', updatedAt:5});
    assert.equal((await a.readGuides()).drafts.length, 1);

    const removed = deleteWorkspace(w.id)!;
    assert.equal(removed.guides.length, 2);
    await removed.committed;
    assert.deepEqual(loadGuides(), [], 'the cascade hid the guides locally');
    assert.equal(getGuide(first.id), undefined);
    assert.deepEqual(await a.sync(), {synced:true});
    const after = await pull(server.url.origin);
    assert.deepEqual([live(after, 'workspaces').length, live(after, 'guides').length], [0, 0]);

    await restoreWorkspace(removed);
    assert.deepEqual(loadGuides(w.id).map(g => g.id).sort(), [first.id, second.id].sort());
    assert.equal(loadWorkspaces().some(x => x.id === w.id), true);
    assert.deepEqual(await a.sync(), {synced:true});
    const restored = await pull(server.url.origin);
    assert.deepEqual([live(restored, 'workspaces').length, live(restored, 'guides').length], [1, 2]);

    // a second device converges, including the tombstones, and drops a draft a remote edit replaces
    const b = await new StorageClient('guides-b', server.url.origin, false).open();
    assert.deepEqual(await b.sync(), {synced:true});
    assert.equal((await b.readGuides()).guides.length, 2);
    await b.saveGuideDraft({id:second.id, workspaceId:w.id, body:'local', updatedAt:9});
    await a.saveGuide({...second, body:'# Two edited', updatedAt:10});
    await a.sync();
    await b.sync();
    const view = await b.readGuides();
    assert.equal(view.guides.find(g => g.id === second.id)!.body, '# Two edited');
    assert.deepEqual(view.drafts, []);
    assert.equal(await a.deleteGuide(first.id), true);
    assert.equal(await a.deleteGuide(first.id), false);
    await a.sync();
    await b.sync();
    assert.deepEqual((await b.readGuides()).guides.map(g => g.id), [second.id]);
    a.close(); b.close();
  } finally { fixture.restore(); await server.stop(true); }
});

test('an envelope written before guides is upgraded on read', async () => {
  const fixture = storageFixture();
  try {
    const c = await new StorageClient('legacy-guides', '', false).open();
    const state = fixture.state('legacy-guides') as Record<string, unknown>;
    delete state.guides; delete state.guideDrafts;
    c.close();
    fixture.seed('legacy-guides', state);
    const again = await new StorageClient('legacy-guides', '', false).open();
    assert.deepEqual(await again.readGuides(), {guides:[], drafts:[]});
    again.close();
  } finally { fixture.restore(); }
});

test('furl op lists, reads, writes and deletes guides', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'furl-op-guides-')), db = join(dir, 'f.db');
  const w = workspace(), g = guide(w.id);
  await runOp(['--db', db, 'put', 'workspaces', w.id, JSON.stringify(w)]);
  const put = await runOp(['--db', db, 'put', 'guides', g.id, JSON.stringify(g)]) as {change:{guide:unknown}};
  assert.deepEqual(put.change.guide, g);
  assert.equal(((await runOp(['--db', db, 'list', 'guides'])) as unknown[]).length, 1);
  assert.equal(((await runOp(['--db', db, 'get', 'guides', g.id])) as {id:string}).id, g.id);
  await assert.rejects(runOp(['--db', db, 'put', 'guides', uid(), JSON.stringify(g)]), /mismatched guide id/);
  await runOp(['--db', db, 'del', 'guides', g.id]);
  assert.deepEqual(await runOp(['--db', db, 'list', 'guides']), []);
  await assert.rejects(runOp(['--db', db, 'get', 'guides', g.id]), /row not found/);
});
