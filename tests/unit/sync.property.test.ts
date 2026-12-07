// Property-based checks of the unified sync protocol against an independent reference model.
import fc from 'fast-check';
import {strict as assert} from 'node:assert';
import {test} from 'bun:test';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../../server/store';
import {backupDatabase} from '../../server/backup';
import {createServer} from '../../server/index';
import {StorageClient} from '../../src/storage/client';
import {canonical, type Entry, type Operation} from '../../src/storage/codec';
import {checkpoint, decide} from '../../src/storage/domain';
import type {SyncChange, SyncOp, SyncResponse} from '../../src/storage/sync-codec';
import {storageFixture} from './storage-fixture';

const id = (prefix: string, n: number) => `${prefix}-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
const ROWS = 5, WORKSPACES = 3;
const rowId = (n: number) => id('00000001', n);
const wsId = (n: number) => id('00000002', n);
const KEYS = ['3x3x3', `3x3x2:${wsId(0)}`];
const DEVICE = id('00000003', 0);

// ---- generated intents: identities are assigned when a run materializes them ----

type Intent =
  | {t:'rput'; row:number; key:number; deps:number[]; name:string|null; expression:string}
  | {t:'rdel'; row:number; key:number|null}
  | {t:'wput'; ws:number; name:string; bad:boolean}
  | {t:'wdel'; ws:number}
  | {t:'replay'; back:number}
  | {t:'reuse'; back:number};

const intent: fc.Arbitrary<Intent> = fc.oneof(
  {weight:5, arbitrary:fc.record({
    t:fc.constant('rput' as const), row:fc.nat(ROWS - 1), key:fc.nat(KEYS.length - 1),
    deps:fc.uniqueArray(fc.nat(ROWS - 1), {maxLength:2}), name:fc.constantFrom(null, 'a', 'b'), expression:fc.constantFrom('R', "U R'", '(R', '$x'),
  })},
  {weight:3, arbitrary:fc.record({t:fc.constant('rdel' as const), row:fc.nat(ROWS - 1), key:fc.option(fc.nat(KEYS.length - 1), {nil:null})})},
  {weight:2, arbitrary:fc.record({t:fc.constant('wput' as const), ws:fc.nat(WORKSPACES - 1), name:fc.constantFrom('one', 'two'), bad:fc.boolean()})},
  {weight:2, arbitrary:fc.record({t:fc.constant('wdel' as const), ws:fc.nat(WORKSPACES - 1)})},
  {weight:2, arbitrary:fc.record({t:fc.constant('replay' as const), back:fc.nat(20)})},
  {weight:1, arbitrary:fc.record({t:fc.constant('reuse' as const), back:fc.nat(20)})},
);

const entryFor = (i: Extract<Intent, {t:'rput'}>): Entry => ({
  version:1, id:rowId(i.row), puzzle:KEYS[i.key]!, notation:1, name:i.name, expression:i.expression,
  bindings:i.deps.map((d, n) => ({kind:'saved' as const, name:`b${n}`, targetId:rowId(d)})),
});
const workspaceFor = (n: number, name: string, bad: boolean) => ({
  id:wsId(n), puzzleId:'3x3x2', name, background:bad ? 'red' : '#f4efe2', defaultView:'iso-ufr',
  primitives:[{symbol:'U', move:'U'}], libraryKey:`3x3x2:${wsId(n)}`,
});

/** Turns intents into wire ops, replaying or reusing earlier identities from `history`. */
function materialize(intents: Intent[], history: SyncOp[], next: () => string): SyncOp[] {
  const ops: SyncOp[] = [];
  for (const i of intents) {
    let op: SyncOp | undefined;
    if (i.t === 'rput') op = {table:'records', id:next(), rowId:rowId(i.row), deviceId:DEVICE, kind:'put', fields:entryFor(i)};
    else if (i.t === 'rdel') op = {table:'records', id:next(), rowId:rowId(i.row), deviceId:DEVICE, kind:'del', ...(i.key === null ? {} : {puzzle:KEYS[i.key]!})};
    else if (i.t === 'wput') op = {table:'workspaces', id:next(), rowId:wsId(i.ws), kind:'put', fields:workspaceFor(i.ws, i.name, i.bad)};
    else if (i.t === 'wdel') op = {table:'workspaces', id:next(), rowId:wsId(i.ws), kind:'del'};
    else if (history.length) {
      const old = history[history.length - 1 - (i.back % history.length)]!;
      if (i.t === 'replay') op = structuredClone(old);
      else op = old.kind === 'put'
        ? {...old, fields:{...old.fields, name:`reused ${old.fields.name}`}} as SyncOp
        : {...old, rowId:old.table === 'records' ? rowId(ROWS) : wsId(WORKSPACES)};
    }
    if (op) { ops.push(op); history.push(op); }
  }
  return ops;
}

// ---- reference model of docs/storage.md, written without the bend domain ----

type Row = {table:'records'|'workspaces'; id:string; rev:number; deleted:boolean; puzzle?:string; data:unknown};
type Rejection = {id:string|null; reason:string; dependents:string[]};

class Model {
  rev = 0;
  rows = new Map<string, Row>();
  receipts = new Map<string, {request:string; rejection?:Rejection}>();
  clone() {
    const m = new Model();
    m.rev = this.rev;
    m.rows = structuredClone(this.rows);
    m.receipts = structuredClone(this.receipts);
    return m;
  }
  live(table?: Row['table']) {
    return [...this.rows.values()].filter(r => !r.deleted && (!table || r.table === table)).sort((a, b) => a.id < b.id ? -1 : 1);
  }
  /** A library is valid when every saved binding targets a live entry of the same library key. */
  static valid(library: Entry[]) {
    return library.every(e => e.bindings.every(b => b.kind !== 'saved' || library.some(t => t.id === b.targetId && t.puzzle === e.puzzle)));
  }
  private write(row: Row) { this.rows.set(`${row.table}:${row.id}`, row); }

  private fresh(op: SyncOp): Rejection | undefined {
    const key = `${op.table}:${op.rowId}`, current = this.rows.get(key);
    if (op.table === 'workspaces') {
      if (op.kind === 'put') {
        if (op.fields.background !== '#f4efe2') return {id:op.id, reason:'invalid workspace background', dependents:[]};
        this.write({table:'workspaces', id:op.rowId, rev:++this.rev, deleted:false, data:op.fields});
      } else if (current && !current.deleted) this.write({table:'workspaces', id:op.rowId, rev:++this.rev, deleted:true, data:null});
      return;
    }
    const library = this.live('records').map(r => r.data as Entry);
    if (op.kind === 'put') {
      const candidate = [...library.filter(e => e.id !== op.rowId), op.fields];
      if (!Model.valid(candidate)) return {id:op.id, reason:'MissingReference', dependents:[]};
      this.write({table:'records', id:op.rowId, rev:++this.rev, deleted:false, puzzle:op.fields.puzzle, data:op.fields});
      return;
    }
    if (!current || current.deleted) return;
    if (current.puzzle !== op.puzzle) return {id:op.id, reason:'mismatched entry puzzle', dependents:[]};
    const users = library.filter(e => e.id !== op.rowId && e.bindings.some(b => b.kind === 'saved' && b.targetId === op.rowId)).map(e => e.id);
    if (users.length) return {id:op.id, reason:'InUse', dependents:users};
    this.write({table:'records', id:op.rowId, rev:++this.rev, deleted:true, puzzle:current.puzzle, data:null});
  }

  apply(raw: SyncOp): Rejection | undefined {
    let op = raw;
    // A delete without a puzzle uses the first request's puzzle, then the stored row, then the default key.
    if (op.table === 'records' && op.kind === 'del' && op.puzzle === undefined) {
      const first = this.receipts.get(op.id);
      op = {...op, puzzle:first ? JSON.parse(first.request).puzzle : this.rows.get(`records:${op.rowId}`)?.puzzle ?? '3x3x3'};
    }
    const request = canonical(op);
    const previous = this.receipts.get(op.id);
    if (previous) {
      if (previous.request !== request) return {id:op.id, reason:'operation identity reused with different payload', dependents:[]};
      return previous.rejection;
    }
    const rejection = this.fresh(op);
    // Decoding failures leave no receipt, so they are re-evaluated on every delivery.
    if (rejection?.reason !== 'invalid workspace background') this.receipts.set(op.id, {request, rejection});
    return rejection;
  }

  sync(since: number, ops: SyncOp[]) {
    const reset = since > this.rev;
    const rejected = ops.map(op => this.apply(op)).filter((r): r is Rejection => !!r);
    const changes = reset ? this.live() : [...this.rows.values()].filter(r => r.rev > since);
    return {rev:this.rev, reset, rejected, changes};
  }
}

const view = (rows: {table:string; id:string; rev:number; deleted:boolean; data:unknown}[]) =>
  rows.map(r => canonical({table:r.table, id:r.id, rev:r.rev, deleted:r.deleted, data:r.data})).sort();
const changeView = (changes: SyncChange[]) =>
  view(changes.map(c => ({...c, data:c.table === 'records' ? c.entry : c.workspace})));
const rejectionView = (rejected: SyncResponse['rejected'] | Rejection[]) =>
  rejected.map(r => canonical({id:r.id, reason:r.reason, dependents:[...r.dependents ?? []].sort()}));

/** A device's confirmed mirror: incremental changes upsert, a reset replaces everything. */
class Mirror {
  since = 0;
  rows = new Map<string, Row>();
  apply(response: SyncResponse) {
    if (response.reset) this.rows.clear();
    for (const c of response.changes) {
      assert.ok(response.reset || c.rev > this.since, 'change at or below the checkpoint');
      assert.ok(c.rev <= response.rev, 'change above the response revision');
      if (response.reset) assert.equal(c.deleted, false, 'reset carried a tombstone');
      this.rows.set(`${c.table}:${c.id}`, {table:c.table, id:c.id, rev:c.rev, deleted:c.deleted, data:c.table === 'records' ? c.entry : c.workspace});
    }
    this.since = response.rev;
  }
  live() { return view([...this.rows.values()].filter(r => !r.deleted)); }
}

function exchange(store: Store, model: Model, since: number, ops: SyncOp[]) {
  const before = model.rev;
  const actual = store.sync(structuredClone({since, ops}));
  const expected = model.sync(since, ops);
  assert.equal(actual.rev, expected.rev, 'revision');
  assert.ok(actual.rev >= before, 'revision went backwards');
  assert.equal(!!actual.reset, expected.reset, 'reset flag');
  assert.deepEqual(rejectionView(actual.rejected), rejectionView(expected.rejected), 'rejections');
  assert.deepEqual(changeView(actual.changes), view(expected.changes), 'changes');
  return actual;
}

const liveStore = (store: Store) => changeView(store.list());
const counter = () => { let n = 0; return () => id('0000000f', n++); };
const batches = fc.array(fc.record({device:fc.nat(2), ops:fc.array(intent, {maxLength:5})}), {minLength:1, maxLength:12});

test('server sync matches the reference model; mirrors converge on the live rows', () => {
  fc.assert(fc.property(batches, plan => {
    const store = new Store(':memory:'), model = new Model(), mirrors = [new Mirror(), new Mirror(), new Mirror()];
    const history: SyncOp[] = [], next = counter();
    try {
      for (const {device, ops} of plan) {
        const mirror = mirrors[device]!;
        mirror.apply(exchange(store, model, mirror.since, materialize(ops, history, next)));
      }
      assert.deepEqual(liveStore(store), view(model.live()));
      for (const mirror of mirrors) {
        mirror.apply(exchange(store, model, mirror.since, []));
        assert.deepEqual(mirror.live(), liveStore(store), 'mirror diverged from server');
      }
      // The stored library is always valid: protected deletes and missing targets never commit.
      assert.ok(Model.valid(store.list('records').map(r => (r as {entry:Entry}).entry)));
    } finally { store.close(); }
  }), {numRuns:300});
});

test('redelivering a whole batch is idempotent and returns the original rejections', () => {
  fc.assert(fc.property(fc.array(intent, {maxLength:8}), fc.array(intent, {maxLength:8}), (first, second) => {
    const store = new Store(':memory:'), history: SyncOp[] = [], next = counter();
    try {
      store.sync({since:0, ops:materialize(first, history, next)});
      const ops = materialize(second, history, next);
      const delivered = store.sync({since:0, ops:structuredClone(ops)});
      const state = canonical(store.list()), rev = delivered.rev;
      const again = store.sync({since:0, ops:structuredClone(ops)});
      assert.equal(again.rev, rev, 'retry advanced the revision');
      assert.equal(canonical(store.list()), state, 'retry changed the live rows');
      assert.deepEqual(rejectionView(again.rejected), rejectionView(delivered.rejected));
    } finally { store.close(); }
  }), {numRuns:200});
});

test('tombstones: deletes of absent rows are free, live deletes advance once and survive in changes', () => {
  fc.assert(fc.property(fc.array(intent, {maxLength:10}), fc.nat(ROWS - 1), fc.nat(WORKSPACES - 1), (setup, row, ws) => {
    const store = new Store(':memory:'), next = counter();
    try {
      store.sync({since:0, ops:materialize(setup, [], next)});
      for (const table of ['records', 'workspaces'] as const) {
        const target = table === 'records' ? rowId(row) : wsId(ws);
        const live = store.list(table, target)[0];
        const del = (): SyncOp => table === 'records'
          ? {table, id:next(), rowId:target, deviceId:DEVICE, kind:'del'}
          : {table, id:next(), rowId:target, kind:'del'};
        const before = store.sync({since:0, ops:[]}).rev;
        const first = store.sync({since:before, ops:[del()]});
        if (!live) {
          assert.equal(first.rev, before, 'deleting an absent row advanced the revision');
          assert.deepEqual(first.changes, []);
          continue;
        }
        if (first.rejected.length) {
          assert.equal(table, 'records');
          assert.equal(first.rejected[0]!.reason, 'InUse');
          assert.ok(store.list(table, target).length === 1, 'protected row was deleted');
          continue;
        }
        assert.equal(first.rev, before + 1);
        assert.deepEqual(first.changes.map(c => [c.id, c.deleted]), [[target, true]]);
        const second = store.sync({since:first.rev, ops:[del()]});
        assert.deepEqual([second.rev, second.changes, second.rejected], [first.rev, [], []], 'tombstone delete was not a no-op');
        assert.ok(store.sync({since:before, ops:[]}).changes.some(c => c.id === target && c.deleted), 'tombstone missing from changes');
      }
    } finally { store.close(); }
  }), {numRuns:200});
});

test('reset: after a backup restore, a device ahead of the server is replaced by the live rows', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'furl-property-reset-'));
  let run = 0;
  await fc.assert(fc.asyncProperty(fc.array(intent, {maxLength:10}), fc.array(intent, {minLength:1, maxLength:10}), fc.array(intent, {maxLength:4}),
    async (before, after, pending) => {
      const path = join(dir, `live-${run}.db`), backup = join(dir, `backup-${run++}.db`);
      const history: SyncOp[] = [], next = counter(), model = new Model();
      let store = new Store(path);
      const mirrors = [new Mirror(), new Mirror()];
      try {
        mirrors[0]!.apply(exchange(store, model, 0, materialize(before, history, next)));
        backupDatabase(path, backup);
        const restoredModel = model.clone();
        mirrors[1]!.apply(exchange(store, model, mirrors[1]!.since, materialize(after, history, next)));
        mirrors[0]!.apply(exchange(store, model, mirrors[0]!.since, []));
        store.close();
        store = new Store(backup);
        // A device whose checkpoint is ahead of the restored server when it syncs is replaced by the live rows,
        // including the effect of ops it delivers in that request. A device synced after other writes raised the
        // counter past its checkpoint is not detected (see the restore runbook), so only the documented case is asserted.
        for (const [i, ops] of [[1, pending], [0, []]] as const) {
          const mirror = mirrors[i]!, ahead = mirror.since > restoredModel.rev;
          const response = exchange(store, restoredModel, mirror.since, materialize([...ops], history, next));
          mirror.apply(response);
          assert.equal(!!response.reset, ahead);
          if (ahead) assert.deepEqual(mirror.live(), liveStore(store), 'reset device kept rows lost by the restore');
        }
        mirrors[1]!.apply(exchange(store, restoredModel, mirrors[1]!.since, []));
        assert.deepEqual(mirrors[1]!.live(), liveStore(store));
      } finally { store.close(); }
    }), {numRuns:60});
});

test('bend decide() protects dependencies and checks targets within one library key', () => {
  const library = fc.array(fc.record({
    t:fc.constant('rput' as const), row:fc.nat(ROWS - 1), key:fc.nat(KEYS.length - 1),
    deps:fc.uniqueArray(fc.nat(ROWS - 1), {maxLength:2}), name:fc.constant(null), expression:fc.constant('R'),
  }), {maxLength:8});
  const mutation = fc.oneof(
    fc.record({t:fc.constant('rput' as const), row:fc.nat(ROWS), key:fc.nat(KEYS.length - 1),
      deps:fc.uniqueArray(fc.nat(ROWS), {maxLength:3}), name:fc.constant(null), expression:fc.constant('$b0')}),
    fc.record({t:fc.constant('rdel' as const), row:fc.nat(ROWS), key:fc.nat(KEYS.length - 1)}),
  );
  fc.assert(fc.property(library, mutation, (puts, m) => {
    // Build a valid starting library by keeping only entries whose targets already exist (cycles arise from rewrites).
    let entries: Entry[] = [];
    for (const p of puts) {
      const e = entryFor(p), candidate = [...entries.filter(x => x.id !== e.id), e];
      if (Model.valid(candidate)) entries = candidate;
    }
    const op: Operation = m.t === 'rput'
      ? {version:1, id:id('0000000e', 0), deviceId:DEVICE, kind:'put', entry:entryFor(m)}
      : {version:1, id:id('0000000e', 0), deviceId:DEVICE, kind:'delete', entryId:rowId(m.row), puzzle:KEYS[m.key!]!};
    const decision = decide(entries, op);
    if (op.kind === 'put') {
      const candidate = [...entries.filter(x => x.id !== op.entry.id), op.entry];
      assert.equal(decision.accepted, Model.valid(candidate));
      if (!decision.accepted) assert.equal(decision.reason, 'MissingReference');
      else assert.equal(canonical([...decision.entries].sort((a, b) => a.id < b.id ? -1 : 1)), canonical(candidate.sort((a, b) => a.id < b.id ? -1 : 1)));
    } else {
      const users = entries.filter(e => e.id !== op.entryId && e.bindings.some(b => b.kind === 'saved' && b.targetId === op.entryId)).map(e => e.id);
      assert.equal(decision.accepted, users.length === 0);
      assert.deepEqual([...decision.dependents].sort(), users.sort());
      if (decision.accepted) assert.ok(Model.valid(decision.entries) && !decision.entries.some(e => e.id === op.entryId));
    }
  }), {numRuns:500});
});

test('workspace writes never change records and record writes never change workspaces', () => {
  fc.assert(fc.property(fc.array(intent, {maxLength:10}), fc.array(intent, {maxLength:6}), (setup, writes) => {
    const store = new Store(':memory:'), history: SyncOp[] = [], next = counter();
    try {
      store.sync({since:0, ops:materialize(setup, history, next)});
      const ops = materialize(writes, history, next);
      for (const table of ['records', 'workspaces'] as const) {
        const other = table === 'records' ? 'workspaces' : 'records';
        const before = canonical(store.list(other));
        store.sync({since:0, ops:ops.filter(op => op.table === table)});
        assert.equal(canonical(store.list(other)), before);
      }
    } finally { store.close(); }
  }), {numRuns:150});
});

test('checkpoint only advances to a newer revision', () => {
  fc.assert(fc.property(fc.nat(1e6), fc.nat(1e6), (received, stored) => {
    assert.equal(checkpoint(received, stored), Math.max(received, stored));
  }), {numRuns:300});
});

type ClientStep =
  | {t:'save'; device:number; row:number; deps:number[]; expression:string}
  | {t:'delete'; device:number; row:number}
  | {t:'workspace'; device:number; ws:number; name:string; remove:boolean}
  | {t:'sync'; device:number};

const clientStep: fc.Arbitrary<ClientStep> = fc.oneof(
  {weight:4, arbitrary:fc.record({t:fc.constant('save' as const), device:fc.nat(1), row:fc.nat(ROWS - 1), deps:fc.uniqueArray(fc.nat(ROWS - 1), {maxLength:2}), expression:fc.constantFrom('R', 'U', '(')})},
  {weight:2, arbitrary:fc.record({t:fc.constant('delete' as const), device:fc.nat(1), row:fc.nat(ROWS - 1)})},
  {weight:2, arbitrary:fc.record({t:fc.constant('workspace' as const), device:fc.nat(1), ws:fc.nat(WORKSPACES - 1), name:fc.constantFrom('one', 'two'), remove:fc.boolean()})},
  {weight:3, arbitrary:fc.record({t:fc.constant('sync' as const), device:fc.nat(1)})},
);

test('two storage clients converge on the server state after interleaved offline edits', async () => {
  const fixture = storageFixture();
  const server = createServer('dist');
  let run = 0;
  try {
    await fc.assert(fc.asyncProperty(fc.array(clientStep, {maxLength:14}), async steps => {
      const clients = await Promise.all([0, 1].map(n => new StorageClient(`property-${run}-${n}`, server.url.origin, false).open()));
      // Each run uses its own rows so runs against the shared server stay independent.
      const scope = run++;
      const row = (n: number) => id(`1${scope.toString(16).padStart(7, '0')}`, n);
      const ws = (n: number) => id(`2${scope.toString(16).padStart(7, '0')}`, n);
      try {
        for (const step of steps) {
          const client = clients[step.device]!;
          // Local decisions may refuse a write (missing target, protected delete); that is not a divergence.
          if (step.t === 'save') await client.saveEntry({version:1, id:row(step.row), puzzle:'3x3x3', notation:1, name:null, expression:step.expression,
            bindings:step.deps.map((d, n) => ({kind:'saved' as const, name:`b${n}`, targetId:row(d)}))}).catch(() => {});
          else if (step.t === 'delete') await client.deleteEntry(row(step.row)).catch(() => {});
          else if (step.t === 'workspace') await client.writeWorkspace(ws(step.ws), step.remove ? undefined : {
            ...workspaceFor(0, step.name, false), id:ws(step.ws), libraryKey:`3x3x2:${ws(step.ws)}`,
          });
          else assert.deepEqual(await client.sync(), {synced:true});
        }
        for (let round = 0; round < 2; round++) for (const client of clients) assert.deepEqual(await client.sync(), {synced:true});
        const live = await fetch(new URL('/api/sync', server.url.origin), {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({since:0, ops:[]})});
        const changes = ((await live.json()) as SyncResponse).changes;
        const serverRecords = changes.filter(c => c.table === 'records' && !c.deleted && c.id.startsWith(row(0).slice(0, 8)))
          .map(c => canonical((c as {entry:Entry}).entry)).sort();
        const serverWorkspaces = changes.filter(c => c.table === 'workspaces' && !c.deleted && c.id.startsWith(ws(0).slice(0, 8)))
          .map(c => canonical((c as {workspace:unknown}).workspace)).sort();
        for (const client of clients) {
          const state = await client.read();
          assert.ok(state.outbox.every(r => r.status !== 'pending'), 'pending operation left after sync');
          assert.deepEqual(state.records.filter(r => !r.deleted && r.id.startsWith(row(0).slice(0, 8))).map(r => canonical(r.entry)).sort(), serverRecords, 'confirmed records diverged');
          const rejected = state.outbox.filter(r => r.status === 'rejected');
          for (const r of rejected) assert.ok(r.receipt?.status === 'rejected' && r.receipt.reason, 'rejection lost its reason');
          assert.deepEqual(client.workspaceSnapshot.filter(w => w.id.startsWith(ws(0).slice(0, 8))).map(w => canonical(w)).sort(), serverWorkspaces, 'workspaces diverged');
        }
      } finally { for (const client of clients) client.close(); }
    }), {numRuns:40});
  } finally {
    await server.stop(true);
    fixture.restore();
  }
});
