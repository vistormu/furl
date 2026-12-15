// Property-based checks of the unified sync protocol against an independent reference model.
import fc from 'fast-check';
import {strict as assert} from 'node:assert';
import {test} from 'bun:test';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../../server/store';
import {backupDatabase, restoreDatabase} from '../../server/backup';
import {createServer} from '../../server/index';
import {StorageClient} from '../../src/storage/client';
import {canonical, type Entry, type Operation} from '../../src/storage/codec';
import {checkpoint, decide} from '../../src/storage/domain';
import type {SyncChange, SyncOp, SyncResponse} from '../../src/storage/sync-codec';
import {SETTINGS_ID} from '../../src/storage/settings-codec';
import {storageFixture} from './storage-fixture';

const id = (prefix: string, n: number) => `${prefix}-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
const ROWS = 5, WORKSPACES = 3, GUIDES = 4, ASSETS = 3;
const rowId = (n: number) => id('00000001', n);
const wsId = (n: number) => id('00000002', n);
const guideId = (n: number) => id('00000004', n);
const assetId = (n: number) => id('00000005', n);
// the smallest payload a deep asset check accepts: the eight png signature bytes
const PNG = 'iVBORw0KGgo=';
const BODIES = ['# one', '# two', 'no title'];
const KEYS = ['3x3x3', `3x3x2:${wsId(0)}`];
const DEVICE = id('00000003', 0);
const PALETTES = ['classic', 'furl', 'pastel', 'high-contrast', 'japanese', 'retro'];

// ---- generated intents: identities are assigned when a run materializes them ----

type Intent =
  | {t:'rput'; row:number; key:number; deps:number[]; name:string|null; expression:string}
  | {t:'rdel'; row:number; key:number|null}
  | {t:'wput'; ws:number; name:string; bad:boolean}
  | {t:'wdel'; ws:number}
  | {t:'gput'; g:number; ws:number; body:number}
  | {t:'gdel'; g:number}
  | {t:'aput'; a:number; g:number}
  | {t:'adel'; a:number}
  | {t:'sput'; palette:string}
  | {t:'sdel'}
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
  {weight:3, arbitrary:fc.record({t:fc.constant('gput' as const), g:fc.nat(GUIDES - 1), ws:fc.nat(WORKSPACES - 1), body:fc.nat(BODIES.length - 1)})},
  {weight:2, arbitrary:fc.record({t:fc.constant('gdel' as const), g:fc.nat(GUIDES - 1)})},
  {weight:3, arbitrary:fc.record({t:fc.constant('aput' as const), a:fc.nat(ASSETS - 1), g:fc.nat(GUIDES - 1)})},
  {weight:1, arbitrary:fc.record({t:fc.constant('adel' as const), a:fc.nat(ASSETS - 1)})},
  {weight:2, arbitrary:fc.record({t:fc.constant('sput' as const), palette:fc.constantFrom('classic', 'furl', 'pastel', 'neon')})},
  {weight:1, arbitrary:fc.record({t:fc.constant('sdel' as const)})},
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
    else if (i.t === 'gput') op = {table:'guides', id:next(), rowId:guideId(i.g), kind:'put', fields:{id:guideId(i.g), workspaceId:wsId(i.ws), body:BODIES[i.body]!, updatedAt:i.body}};
    else if (i.t === 'gdel') op = {table:'guides', id:next(), rowId:guideId(i.g), kind:'del'};
    else if (i.t === 'aput') op = {table:'guide_assets', id:next(), rowId:assetId(i.a), kind:'put', fields:{id:assetId(i.a), guideId:guideId(i.g), name:'a.png', mime:'image/png', data:PNG, updatedAt:1}};
    else if (i.t === 'adel') op = {table:'guide_assets', id:next(), rowId:assetId(i.a), kind:'del'};
    else if (i.t === 'sput') op = {table:'settings', id:next(), rowId:SETTINGS_ID, kind:'put', fields:{id:SETTINGS_ID, palette:i.palette}};
    else if (i.t === 'sdel') op = {table:'settings', id:next(), rowId:SETTINGS_ID, kind:'del'};
    else if (history.length) {
      const old = history[history.length - 1 - (i.back % history.length)]!;
      if (i.t === 'replay') op = structuredClone(old);
      else op = old.kind === 'put'
        ? {...old, fields:{...old.fields, ...(old.table === 'guides' ? {body:'# reused'} : old.table === 'settings' ? {palette:old.fields.palette === 'retro' ? 'furl' : 'retro'} : {name:`reused ${(old.fields as {name:string}).name}`})}} as SyncOp
        : {...old, rowId:old.table === 'records' ? rowId(ROWS) : old.table === 'guides' ? guideId(GUIDES) : old.table === 'guide_assets' ? assetId(ASSETS) : wsId(WORKSPACES)};
    }
    if (op) { ops.push(op); history.push(op); }
  }
  return ops;
}

// ---- reference model of docs/storage.md, written without the bend domain ----

type Row = {table:'records'|'workspaces'|'guides'|'guide_assets'|'settings'; id:string; workspace?:string; guide?:string; rev:number; deleted:boolean; puzzle?:string; data:unknown};
type Rejection = {id:string|null; reason:string; dependents:string[]};

class Model {
  rev = 0;
  /** Identity of the database; a client checkpoint only counts against the epoch that issued it. */
  epoch = '';
  rows = new Map<string, Row>();
  receipts = new Map<string, {request:string; rejection?:Rejection}>();
  clone() {
    const m = new Model();
    m.rev = this.rev;
    m.epoch = this.epoch;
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
  /** Tombstones a live guide, then its live assets in table order. */
  private dropGuide(g: Row) {
    this.write({table:'guides', id:g.id, rev:++this.rev, deleted:true, workspace:g.workspace, data:null});
    for (const a of [...this.rows.values()].filter(r => r.table === 'guide_assets' && !r.deleted && r.guide === g.id))
      this.write({table:'guide_assets', id:a.id, rev:++this.rev, deleted:true, guide:a.guide, data:null});
  }

  private fresh(op: SyncOp): Rejection | undefined {
    const key = `${op.table}:${op.rowId}`, current = this.rows.get(key);
    if (op.table === 'workspaces') {
      if (op.kind === 'put') {
        if (op.fields.background !== '#f4efe2') return {id:op.id, reason:'invalid workspace background', dependents:[]};
        this.write({table:'workspaces', id:op.rowId, rev:++this.rev, deleted:false, data:op.fields});
      } else if (current && !current.deleted) {
        this.write({table:'workspaces', id:op.rowId, rev:++this.rev, deleted:true, data:null});
        // deleting a workspace deletes its live guides, in table order
        for (const g of [...this.rows.values()].filter(r => r.table === 'guides' && !r.deleted && r.workspace === op.rowId))
          this.dropGuide(g);
      }
      return;
    }
    if (op.table === 'guides') {
      if (op.kind === 'put') {
        const owner = this.rows.get(`workspaces:${op.fields.workspaceId}`);
        if (!owner || owner.deleted) return {id:op.id, reason:'missing workspace', dependents:[]};
        if (current && current.workspace !== op.fields.workspaceId) return {id:op.id, reason:'guide workspace is immutable', dependents:[]};
        this.write({table:'guides', id:op.rowId, rev:++this.rev, deleted:false, workspace:op.fields.workspaceId, data:op.fields});
      } else if (current && !current.deleted) this.dropGuide(current);
      return;
    }
    if (op.table === 'guide_assets') {
      if (op.kind === 'put') {
        const owner = this.rows.get(`guides:${op.fields.guideId}`);
        if (!owner || owner.deleted) return {id:op.id, reason:'missing guide', dependents:[]};
        if (current && current.guide !== op.fields.guideId) return {id:op.id, reason:'asset guide is immutable', dependents:[]};
        this.write({table:'guide_assets', id:op.rowId, rev:++this.rev, deleted:false, guide:op.fields.guideId, data:op.fields});
      } else if (current && !current.deleted) this.write({table:'guide_assets', id:op.rowId, rev:++this.rev, deleted:true, guide:current.guide, data:null});
      return;
    }
    if (op.table === 'settings') {
      if (op.kind === 'put') {
        this.write({table:'settings', id:op.rowId, rev:++this.rev, deleted:false, data:op.fields});
      } else if (current && !current.deleted) this.write({table:'settings', id:op.rowId, rev:++this.rev, deleted:true, data:null});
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
    // the server decodes before it looks up receipts, so an unknown palette is rejected whatever the op id
    if (op.table === 'settings' && op.kind === 'put' && !PALETTES.includes(op.fields.palette)) return {id:op.id, reason:'invalid palette', dependents:[]};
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

  sync(since: number, ops: SyncOp[], epoch?: string) {
    const reset = since > this.rev || (epoch === undefined ? since > 0 : epoch !== this.epoch);
    const rejected = ops.map(op => this.apply(op)).filter((r): r is Rejection => !!r);
    const changes = reset ? this.live() : [...this.rows.values()].filter(r => r.rev > since);
    return {rev:this.rev, epoch:this.epoch, reset, rejected, changes};
  }
}

const view = (rows: {table:string; id:string; rev:number; deleted:boolean; data:unknown}[]) =>
  rows.map(r => canonical({table:r.table, id:r.id, rev:r.rev, deleted:r.deleted, data:r.data})).sort();
const dataOf = (c: SyncChange) => c.table === 'records' ? c.entry : c.table === 'workspaces' ? c.workspace : c.table === 'guides' ? c.guide : c.table === 'settings' ? c.settings : c.asset;
const changeView = (changes: SyncChange[]) =>
  view(changes.map(c => ({...c, data:dataOf(c)})));
const rejectionView = (rejected: SyncResponse['rejected'] | Rejection[]) =>
  rejected.map(r => canonical({id:r.id, reason:r.reason, dependents:[...r.dependents ?? []].sort()}));

/** A device's confirmed mirror: incremental changes upsert, a reset replaces everything. */
class Mirror {
  since = 0;
  epoch: string | undefined;
  rows = new Map<string, Row>();
  apply(response: SyncResponse) {
    if (response.reset) this.rows.clear();
    for (const c of response.changes) {
      assert.ok(response.reset || c.rev > this.since, 'change at or below the checkpoint');
      assert.ok(c.rev <= response.rev, 'change above the response revision');
      if (response.reset) assert.equal(c.deleted, false, 'reset carried a tombstone');
      this.rows.set(`${c.table}:${c.id}`, {table:c.table, id:c.id, rev:c.rev, deleted:c.deleted, data:dataOf(c)});
    }
    this.since = response.rev;
    this.epoch = response.epoch;
  }
  live() { return view([...this.rows.values()].filter(r => !r.deleted)); }
}

function exchange(store: Store, model: Model, mirror: Mirror, ops: SyncOp[]) {
  const before = model.rev, {since, epoch} = mirror;
  const actual = store.sync(structuredClone({since, ops, ...(epoch === undefined ? {} : {epoch})}));
  const expected = model.sync(since, ops, epoch);
  assert.equal(actual.epoch, expected.epoch, 'epoch');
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

// ---- mandatory cases: every run delivers them, on rows and a workspace the generated intents never touch ----

const M = (n: number) => rowId(ROWS + 1 + n);
const MW = wsId(WORKSPACES + 1);
const DEVICE_B = id('00000003', 1);
const REUSED = 'operation identity reused with different payload';
const mput = (next: () => string, row: number, expression: string, deps: string[] = [], device = DEVICE): SyncOp => ({
  table:'records', id:next(), rowId:M(row), deviceId:device, kind:'put',
  fields:{version:1, id:M(row), puzzle:'3x3x3', notation:1, name:null, expression, bindings:deps.map((t, n) => ({kind:'saved' as const, name:`b${n}`, targetId:t}))},
});
const MW2 = wsId(WORKSPACES + 2), MG = guideId(GUIDES + 1), MG2 = guideId(GUIDES + 2);
const mguide = (next: () => string, row: string, workspace: string, body: string): SyncOp =>
  ({table:'guides', id:next(), rowId:row, kind:'put', fields:{id:row, workspaceId:workspace, body, updatedAt:1}});
const mdel = (next: () => string, row: number): SyncOp => ({table:'records', id:next(), rowId:M(row), deviceId:DEVICE, kind:'del', puzzle:'3x3x3'});

/**
 * Dependency protection, a missing target, an exact replay, conflicting edits of one row from two devices (the later
 * delivery wins), a live record delete, a workspace put and live delete with its guide cascaded, guide validation, and an identity reused with another payload.
 */
function scenario(next: () => string) {
  const target = mput(next, 0, 'R'), user = mput(next, 1, '$b0', [M(0)]);
  const revived = mguide(next, MG, MW2, '# revived');
  const orphan = mguide(next, MG2, wsId(WORKSPACES + 9), '# orphan'), moved = mguide(next, MG, MW2, '# moved');
  const protectedDelete = mdel(next, 0), missing = mput(next, 2, '$b0', [rowId(ROWS + 9)]);
  const reuse = {...target, fields:{...(target as {fields:Entry}).fields, expression:'D'}} as SyncOp;
  const ops: SyncOp[] = [
    target, user, protectedDelete, missing, structuredClone(target),
    mput(next, 0, 'U'), mput(next, 0, 'F', [], DEVICE_B),
    mdel(next, 1),
    {table:'workspaces', id:next(), rowId:MW, kind:'put', fields:{...workspaceFor(0, 'one', false), id:MW, libraryKey:`3x3x2:${MW}`}},
    {table:'workspaces', id:next(), rowId:MW2, kind:'put', fields:{...workspaceFor(0, 'two', false), id:MW2, libraryKey:`3x3x2:${MW2}`}},
    mguide(next, MG, MW, '# first'), moved, orphan,
    {table:'workspaces', id:next(), rowId:MW, kind:'del'},
    revived,
    reuse,
  ];
  const expected = [
    {id:protectedDelete.id, reason:'InUse', dependents:[M(1)]},
    {id:missing.id, reason:'MissingReference', dependents:[]},
    {id:moved.id, reason:'guide workspace is immutable', dependents:[]},
    {id:orphan.id, reason:'missing workspace', dependents:[]},
    {id:revived.id, reason:'guide workspace is immutable', dependents:[]},
    {id:reuse.id, reason:REUSED, dependents:[]},
  ];
  // target, user, two conflicting edits, the record delete, two workspace puts, the guide put and the workspace delete with its
  // cascaded guide; the replay and the rejected guide puts write nothing
  return {ops, expected, writes:10};
}

/** Checks the scenario's outcome explicitly, independent of the reference model. */
function checkScenario(store: Store, response: SyncResponse, sc: ReturnType<typeof scenario>) {
  const ids = new Set(sc.ops.map(op => op.id));
  assert.deepEqual(rejectionView(response.rejected.filter(r => r.id !== null && ids.has(r.id))), rejectionView(sc.expected), 'scenario rejections');
  const kept = store.list('records', M(0))[0] as {entry:Entry; deviceId:string} | undefined;
  assert.equal(kept?.entry.expression, 'F', 'the later of two conflicting edits wins');
  assert.equal(kept?.deviceId, DEVICE_B);
  assert.deepEqual([store.list('records', M(1)), store.list('records', M(2)), store.list('workspaces', MW), store.list('guides', MG), store.list('guides', MG2)], [[], [], [], [], []], 'live deletes and the missing target left rows');
  assert.equal(store.list('workspaces', MW2).length, 1, 'the unrelated workspace was deleted');
  const pulled = store.sync({since:0, ops:[]}), reset = store.sync({since:pulled.rev + 100, ops:[]});
  assert.ok(pulled.changes.some(c => c.table === 'guides' && c.id === MG && c.deleted), 'the cascaded guide left no tombstone');
  assert.equal(reset.changes.some(c => c.table === 'guides' && c.id === MG), false, 'a reset carried a guide tombstone');
}

test('server sync matches the reference model; mirrors converge on the live rows', () => {
  fc.assert(fc.property(batches, fc.nat(), fc.nat(2), (plan, at, scenarioDevice) => {
    const store = new Store(':memory:'), model = new Model(), mirrors = [new Mirror(), new Mirror(), new Mirror()];
    model.epoch = store.epoch;
    const history: SyncOp[] = [], next = counter();
    const position = at % (plan.length + 1);
    try {
      for (let i = 0; i <= plan.length; i++) {
        if (i === position) {
          const sc = scenario(next), mirror = mirrors[scenarioDevice]!, before = store.sync({since:0, ops:[]}).rev;
          const response = exchange(store, model, mirror, sc.ops);
          assert.equal(response.rev, before + sc.writes, 'scenario revision count');
          checkScenario(store, response, sc);
          mirror.apply(response);
        }
        if (i === plan.length) break;
        const {device, ops} = plan[i]!, mirror = mirrors[device]!;
        mirror.apply(exchange(store, model, mirror, materialize(ops, history, next)));
      }
      assert.deepEqual(liveStore(store), view(model.live()));
      for (const mirror of mirrors) {
        mirror.apply(exchange(store, model, mirror, []));
        assert.deepEqual(mirror.live(), liveStore(store), 'mirror diverged from server');
      }
      // The stored library is always valid: protected deletes and missing targets never commit.
      assert.ok(Model.valid(store.list('records').map(r => (r as {entry:Entry}).entry)));
      // A live guide always belongs to a live workspace.
      const owners = new Set(store.list('workspaces').map(w => w.id));
      for (const g of store.list('guides')) assert.ok(owners.has((g as {guide:{workspaceId:string}}).guide.workspaceId), 'orphaned guide');
    } finally { store.close(); }
  }), {numRuns:300});
});

test('a restored database resets every client even when new writes pass their checkpoints', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'furl-property-epoch-'));
  let run = 0;
  try {
    await fc.assert(fc.asyncProperty(batches, batches, fc.array(intent, {minLength:1, maxLength:6}), fc.boolean(), async (before, after, extra, rotate) => {
      const scope = run++, live = join(dir, `live-${scope}.db`), backup = join(dir, `backup-${scope}.db`), restored = join(dir, `restored-${scope}.db`);
      const history: SyncOp[] = [], next = counter(), mirrors = [new Mirror(), new Mirror(), new Mirror()];
      let store = new Store(live), model = new Model();
      model.epoch = store.epoch;
      try {
        for (const {device, ops} of before) mirrors[device]!.apply(exchange(store, model, mirrors[device]!, materialize(ops, history, next)));
        store.close();
        backupDatabase(live, backup);
        store = new Store(live);
        const snapshot = model.clone(), oldEpoch = store.epoch;
        for (const {device, ops} of after) mirrors[device]!.apply(exchange(store, model, mirrors[device]!, materialize(ops, history, next)));
        store.close();

        // restore the backup, then write until the revision passes every mirror's checkpoint
        restoreDatabase(backup, restored);
        store = new Store(restored);
        model = snapshot;
        model.epoch = store.epoch;
        assert.notEqual(store.epoch, oldEpoch, 'restore kept the pre-restore epoch');
        if (rotate) {
          // a second restore of the same backup is another new database too
          store.close();
          const again = join(dir, `again-${scope}.db`);
          restoreDatabase(backup, again);
          store = new Store(again);
          assert.notEqual(store.epoch, model.epoch, 'two restores of one backup shared an epoch');
          model.epoch = store.epoch;
        }
        const top = Math.max(...mirrors.map(m => m.since));
        const writer = new Mirror();
        writer.epoch = store.epoch;
        writer.since = model.rev;
        for (let n = 0; model.rev < top + 1 || n < 1; n++) {
          const ops = n === 0 ? materialize(extra, history, next) : [mput(next, 4, `P${n}`)];
          writer.apply(exchange(store, model, writer, ops));
        }
        assert.ok(model.rev >= top, 'writes did not pass the checkpoints');
        for (const mirror of mirrors) {
          const response = exchange(store, model, mirror, []);
          if (mirror.epoch !== undefined && mirror.since > 0) assert.equal(response.reset, true, 'client at an old epoch was not reset');
          mirror.apply(response);
          assert.deepEqual(mirror.live(), liveStore(store), 'mirror diverged after the restore');
        }
      } finally { store.close(); }
    }), {numRuns:40});
  } finally { await rm(dir, {recursive:true, force:true}); }
}, 60000);

test('redelivering a whole batch is idempotent and returns the original rejections', () => {
  fc.assert(fc.property(fc.array(intent, {maxLength:8}), fc.array(intent, {maxLength:8}), (first, second) => {
    const store = new Store(':memory:'), history: SyncOp[] = [], next = counter();
    try {
      store.sync({since:0, ops:materialize(first, history, next)});
      const sc = scenario(next);
      const ops = [...materialize(second, history, next), ...sc.ops];
      const delivered = store.sync({since:0, ops:structuredClone(ops)});
      checkScenario(store, delivered, sc);
      const state = canonical(store.list()), rev = delivered.rev;
      const again = store.sync({since:0, ops:structuredClone(ops)});
      assert.equal(again.rev, rev, 'retry advanced the revision');
      assert.equal(canonical(store.list()), state, 'retry changed the live rows');
      assert.deepEqual(rejectionView(again.rejected), rejectionView(delivered.rejected));
      checkScenario(store, again, sc);
    } finally { store.close(); }
  }), {numRuns:200});
});

test('tombstones: deletes of absent rows are free, live deletes advance once and survive in changes', () => {
  fc.assert(fc.property(fc.array(intent, {maxLength:10}), fc.nat(ROWS - 1), fc.nat(WORKSPACES - 1), (setup, row, ws) => {
    const store = new Store(':memory:'), next = counter();
    try {
      store.sync({since:0, ops:materialize(setup, [], next)});
      // mandatory: a protected delete is refused with its dependents, the dependent's live delete then frees the target
      const base = store.sync({since:0, ops:[mput(next, 0, 'R'), mput(next, 1, '$b0', [M(0)])]}).rev;
      const refused = store.sync({since:base, epoch:store.epoch, ops:[mdel(next, 0)]});
      assert.deepEqual([refused.rev, refused.rejected.map(r => [r.reason, r.dependents])], [base, [['InUse', [M(1)]]]], 'protected delete');
      assert.equal(store.list('records', M(0)).length, 1, 'protected row was deleted');
      const freed = store.sync({since:base, epoch:store.epoch, ops:[mdel(next, 1), mdel(next, 0)]});
      assert.deepEqual([freed.rev, freed.rejected, freed.changes.map(c => [c.id, c.deleted]).sort()], [base + 2, [], [[M(0), true], [M(1), true]]], 'live deletes');
      const absent = store.sync({since:freed.rev, epoch:store.epoch, ops:[mdel(next, 1), mdel(next, 3)]});
      assert.deepEqual([absent.rev, absent.changes, absent.rejected], [freed.rev, [], []], 'deleting a tombstone or a never-written row is free');
      for (const table of ['records', 'workspaces', 'guides'] as const) {
        const target = table === 'records' ? rowId(row) : table === 'guides' ? guideId(ws) : wsId(ws);
        const live = store.list(table, target)[0] as {entry?:Entry} | undefined;
        // a workspace delete takes its guides and their assets, a guide delete its assets
        const guides = table === 'workspaces' ? store.list('guides').filter(g => (g as {guide:{workspaceId:string}}).guide.workspaceId === target).map(g => g.id)
          : table === 'guides' ? [target] : [];
        const assets = store.list('guide_assets').filter(a => guides.includes((a as {asset:{guideId:string}}).asset.guideId)).map(a => a.id);
        const cascade = [...table === 'workspaces' ? guides : [], ...assets];
        const del = (): SyncOp => table === 'records'
          ? {table, id:next(), rowId:target, deviceId:DEVICE, kind:'del'}
          : {table, id:next(), rowId:target, kind:'del'};
        const before = store.sync({since:0, ops:[]}).rev;
        const users = table === 'records' ? store.list('records').map(r => (r as {entry:Entry}).entry)
          .filter(e => e.id !== target && e.bindings.some(b => b.kind === 'saved' && b.targetId === target)).map(e => e.id).sort() : [];
        const first = store.sync({since:before, epoch:store.epoch, ops:[del()]});
        if (!live) {
          assert.equal(first.rev, before, 'deleting an absent row advanced the revision');
          assert.deepEqual([first.changes, first.rejected], [[], []]);
          continue;
        }
        if (users.length) {
          assert.deepEqual(first.rejected.map(r => [r.reason, [...r.dependents ?? []].sort()]), [['InUse', users]], 'protected delete');
          assert.equal(first.rev, before);
          assert.ok(store.list(table, target).length === 1, 'protected row was deleted');
          continue;
        }
        assert.deepEqual(first.rejected, []);
        assert.equal(first.rev, before + 1 + cascade.length);
        assert.deepEqual(first.changes.map(c => [c.id, c.deleted]).sort(), [[target, true], ...cascade.map(c => [c, true])].sort(), 'tombstones');
        const second = store.sync({since:first.rev, epoch:store.epoch, ops:[del()]});
        assert.deepEqual([second.rev, second.changes, second.rejected], [first.rev, [], []], 'tombstone delete was not a no-op');
        assert.ok(store.sync({since:before, epoch:store.epoch, ops:[]}).changes.some(c => c.id === target && c.deleted), 'tombstone missing from changes');
      }
    } finally { store.close(); }
  }), {numRuns:200});
});

test('bend decide() protects dependencies and checks targets within one library key', () => {
  const put = (row: number, key: number, deps: number[], expression = 'R') => ({t:'rput' as const, row, key, deps, name:null, expression});
  const library = fc.array(fc.record({
    t:fc.constant('rput' as const), row:fc.nat(ROWS - 1), key:fc.nat(KEYS.length - 1),
    deps:fc.uniqueArray(fc.nat(ROWS - 1), {maxLength:2}), name:fc.constant(null), expression:fc.constant('R'),
  }), {maxLength:8});
  const mutation = fc.oneof(
    fc.record({t:fc.constant('rput' as const), row:fc.nat(ROWS), key:fc.nat(KEYS.length - 1),
      deps:fc.uniqueArray(fc.nat(ROWS), {maxLength:3}), name:fc.constant(null), expression:fc.constant('$b0')}),
    fc.record({t:fc.constant('rdel' as const), row:fc.nat(ROWS), key:fc.nat(KEYS.length - 1)}),
  );
  type Mutation = ReturnType<typeof put> | {t:'rdel'; row:number; key:number};
  // mandatory cases with their expected outcome: protected delete, live delete, missing target, cross-key target, valid put
  const mandatory: [ReturnType<typeof put>[], Mutation, boolean, string][] = [
    [[put(0, 0, []), put(1, 0, [0])], {t:'rdel', row:0, key:0}, false, 'InUse'],
    [[put(0, 0, [])], {t:'rdel', row:0, key:0}, true, ''],
    [[], put(1, 0, [0], '$b0'), false, 'MissingReference'],
    [[put(0, 1, [])], put(1, 0, [0], '$b0'), false, 'MissingReference'],
    [[put(0, 0, [])], put(1, 0, [0], '$b0'), true, ''],
  ];
  const check = (puts: ReturnType<typeof put>[], m: Mutation) => {
    // Build a valid starting library by keeping only entries whose targets already exist (cycles arise from rewrites).
    let entries: Entry[] = [];
    for (const p of puts) {
      const e = entryFor(p), candidate = [...entries.filter(x => x.id !== e.id), e];
      if (Model.valid(candidate)) entries = candidate;
    }
    const op: Operation = m.t === 'rput'
      ? {version:1, id:id('0000000e', 0), deviceId:DEVICE, kind:'put', entry:entryFor(m)}
      : {version:1, id:id('0000000e', 0), deviceId:DEVICE, kind:'delete', entryId:rowId(m.row), puzzle:KEYS[m.key]!};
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
      if (!decision.accepted) assert.equal(decision.reason, 'InUse');
      else assert.ok(Model.valid(decision.entries) && !decision.entries.some(e => e.id === op.entryId));
    }
    return decision;
  };
  for (const [puts, m, accepted, reason] of mandatory) {
    const decision = check(puts, m);
    assert.deepEqual([decision.accepted, decision.reason], [accepted, reason], `mandatory case ${JSON.stringify(m)}`);
  }
  fc.assert(fc.property(library, mutation, (puts, m) => { check(puts, m); }), {numRuns:500});
});

test('record writes never change workspaces or guides and the other tables never change records', () => {
  fc.assert(fc.property(fc.array(intent, {maxLength:10}), fc.array(intent, {maxLength:6}), (setup, writes) => {
    const store = new Store(':memory:'), history: SyncOp[] = [], next = counter();
    try {
      store.sync({since:0, ops:materialize(setup, history, next)});
      const ops = materialize(writes, history, next);
      // record ops leave workspaces and guides alone; workspace and guide ops leave records alone
      for (const table of ['records', 'workspaces', 'guides'] as const) {
        const others = table === 'records' ? ['workspaces', 'guides'] as const : ['records'] as const;
        const before = others.map(other => canonical(store.list(other)));
        store.sync({since:0, ops:ops.filter(op => op.table === table)});
        assert.deepEqual(others.map(other => canonical(store.list(other))), before);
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

const clientEntry = (row: (n: number) => string, n: number, expression: string, deps: number[] = []): Entry => ({
  version:1, id:row(n), puzzle:'3x3x3', notation:1, name:null, expression,
  bindings:deps.map((d, k) => ({kind:'saved' as const, name:`b${k}`, targetId:row(d)})),
});

/** Applies one step and checks the local decision against the reference rules instead of swallowing refusals. */
async function applyStep(client: StorageClient, step: ClientStep, row: (n: number) => string, ws: (n: number) => string) {
  const library = (await client.view()).library;
  if (step.t === 'save') {
    const entry = clientEntry(row, step.row, step.expression, step.deps);
    if (Model.valid([...library.filter(e => e.id !== entry.id), entry])) await client.saveEntry(entry);
    else await assert.rejects(client.saveEntry(entry), (e: Error) => e.message === 'MissingReference');
  } else if (step.t === 'delete') {
    const target = row(step.row);
    const users = library.filter(e => e.id !== target && e.bindings.some(b => b.kind === 'saved' && b.targetId === target)).map(e => e.id).sort();
    if (!users.length) await client.deleteEntry(target);
    else await assert.rejects(client.deleteEntry(target), (e: Error) => e.message.startsWith('InUse: ')
      && canonical(e.message.slice('InUse: '.length).split(',').sort()) === canonical(users));
  } else if (step.t === 'workspace') {
    assert.equal(await client.writeWorkspace(ws(step.ws), step.remove ? undefined : {
      ...workspaceFor(0, step.name, false), id:ws(step.ws), libraryKey:`3x3x2:${ws(step.ws)}`,
    }), true);
  } else assert.deepEqual(await client.sync(), {synced:true});
}

const pull = async (origin: string) => (await (await fetch(new URL('/api/sync', origin), {
  method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({since:0, ops:[]}),
})).json()) as SyncResponse;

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
      const [a, b] = clients as [StorageClient, StorageClient];
      const ok = async (c: StorageClient) => assert.deepEqual(await c.sync(), {synced:true});
      const serverRow = async (n: number) => (await pull(server.url.origin)).changes.find(c => c.table === 'records' && c.id === row(n)) as {entry:Entry; deleted:boolean} | undefined;
      try {
        // mandatory: conflicting offline edits of one row, the later delivery wins on the server and both devices
        await a.saveEntry(clientEntry(row, 0, 'R')); await ok(a); await ok(b);
        await a.saveEntry(clientEntry(row, 0, 'U')); await b.saveEntry(clientEntry(row, 0, 'F'));
        await ok(a); await ok(b); await ok(a);
        assert.equal((await serverRow(0))?.entry.expression, 'F');
        for (const c of clients) assert.equal((await c.view()).library.find(e => e.id === row(0))?.expression, 'F', 'conflicting edit diverged');
        // mandatory: local dependency protection
        await a.saveEntry(clientEntry(row, 1, '$b0', [0])); await ok(a); await ok(b);
        await assert.rejects(b.deleteEntry(row(0)), (e: Error) => e.message === `InUse: ${row(1)}`);
        // mandatory: a delete allowed locally is refused by the server once another device made the row a target
        const refused = await b.deleteEntry(row(1));
        await a.saveEntry(clientEntry(row, 2, '$b0', [1])); await ok(a); await ok(b);
        const receipt = (await b.read()).outbox.find(r => r.operation.id === refused);
        assert.deepEqual([receipt?.status, (receipt?.receipt as {reason?:string})?.reason, (receipt?.receipt as {dependents?:string[]})?.dependents], ['rejected', 'InUse', [row(2)]]);
        // mandatory: a live delete commits a tombstone
        await a.deleteEntry(row(2)); await ok(a);
        assert.equal((await serverRow(2))?.deleted, true);

        for (const step of steps) await applyStep(clients[step.device]!, step, row, ws);
        for (let round = 0; round < 2; round++) for (const client of clients) await ok(client);
        const changes = (await pull(server.url.origin)).changes;
        const serverRecords = changes.filter(c => c.table === 'records' && !c.deleted && c.id.startsWith(row(0).slice(0, 8)))
          .map(c => canonical((c as {entry:Entry}).entry)).sort();
        const serverWorkspaces = changes.filter(c => c.table === 'workspaces' && !c.deleted && c.id.startsWith(ws(0).slice(0, 8)))
          .map(c => canonical((c as {workspace:unknown}).workspace)).sort();
        for (const client of clients) {
          const state = await client.read();
          assert.ok(state.outbox.every(r => r.status !== 'pending'), 'pending operation left after sync');
          assert.deepEqual(state.records.filter(r => !r.deleted && r.id.startsWith(row(0).slice(0, 8))).map(r => canonical(r.entry)).sort(), serverRecords, 'confirmed records diverged');
          for (const r of state.outbox.filter(r => r.status === 'rejected'))
            assert.ok(r.receipt?.status === 'rejected' && ['InUse', 'MissingReference'].includes(r.receipt.reason!), 'rejection lost its reason');
          assert.deepEqual(client.workspaceSnapshot.filter(w => w.id.startsWith(ws(0).slice(0, 8))).map(w => canonical(w)).sort(), serverWorkspaces, 'workspaces diverged');
        }
      } finally { for (const client of clients) client.close(); }
    }), {numRuns:40});
  } finally {
    await server.stop(true);
    fixture.restore();
  }
}, 60000);

// rollback keeps the epoch (a raw file copy), restore rotates it, caught-up also writes until rev reaches the client's checkpoint
test('reset: a storage client ahead of a restored server replaces records and workspaces and keeps its local work', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'furl-property-reset-'));
  const fixture = storageFixture();
  let run = 0;
  try {
    await fc.assert(fc.asyncProperty(fc.array(clientStep, {maxLength:8}), fc.array(clientStep, {maxLength:8}), fc.constantFrom('rollback', 'restore', 'caught-up'), async (before, after, mode) => {
      const scope = run++, live = join(dir, `live-${scope}.db`), backup = join(dir, `backup-${scope}.db`);
      const name = `reset-${scope}`;
      let server = createServer('dist', {dbPath:live});
      let client = await new StorageClient(name, server.url.origin, false).open();
      const other = await new StorageClient(`${name}-other`, server.url.origin, false).open();
      const ok = async (c: StorageClient) => assert.deepEqual(await c.sync(), {synced:true});
      try {
        for (const step of before) await applyStep(client, step, rowId, wsId);
        await ok(client);
        // a rejected recovery row: another device deletes the target before this device delivers its dependent
        await client.saveEntry(clientEntry(rowId, 5, 'R')); await ok(client); await ok(other);
        const dependent = await client.saveEntry(clientEntry(rowId, 6, '$b0', [5]));
        await other.deleteEntry(rowId(5)); await ok(other); await ok(client);
        const rejected = (await client.read()).outbox.find(r => r.operation.id === dependent);
        assert.deepEqual([rejected?.status, (rejected?.receipt as {reason?:string})?.reason], ['rejected', 'MissingReference']);
        backupDatabase(live, backup);
        // writes after the backup, at least one of each table, so the client ends ahead of the restored server
        for (const step of after) await applyStep(client, step, rowId, wsId);
        await client.saveEntry(clientEntry(rowId, 9, 'R'));
        await client.writeWorkspace(wsId(9), {...workspaceFor(0, 'one', false), id:wsId(9), libraryKey:`3x3x2:${wsId(9)}`});
        await ok(client);
        // local work the restore must not touch: a draft of a never-synced entry and a pending save
        await client.saveDraft(clientEntry(rowId, 8, 'D'));
        const pending = await client.saveEntry(clientEntry(rowId, 7, 'L'));
        const local = await client.read();
        client.close();
        await server.stop(true);

        const restoredPath = join(dir, `restored-${scope}.db`);
        if (mode === 'rollback') server = createServer('dist', {dbPath:backup});
        else { restoreDatabase(backup, restoredPath); server = createServer('dist', {dbPath:restoredPath}); }
        const restored = await pull(server.url.origin);
        assert.ok(local.revision > restored.rev, 'client is not ahead of the restored server');
        if (mode !== 'rollback') assert.notEqual(restored.epoch, local.serverEpoch, 'restore kept the epoch');
        else assert.equal(restored.epoch, local.serverEpoch, 'rollback changed the epoch');
        if (mode === 'caught-up') {
          // new writes push the restored rev to or past the client's checkpoint before it syncs
          let top = restored.rev;
          for (let n = 0; top < local.revision + (n % 2); n++) {
            const put = {table:'workspaces', id:crypto.randomUUID(), rowId:wsId(20), kind:'put', fields:{...workspaceFor(0, `late${n}`, false), id:wsId(20), libraryKey:`3x3x2:${wsId(20)}`}};
            top = (await (await fetch(new URL('/api/sync', server.url.origin), {
              method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({since:0, ops:[put]}),
            })).json() as SyncResponse).rev;
          }
          assert.ok(top >= local.revision, 'restored writes did not reach the checkpoint');
        }
        client = await new StorageClient(name, server.url.origin, false).open();
        await ok(client);
        const state = await client.read(), now = await pull(server.url.origin);
        assert.equal(state.revision, now.rev);
        assert.equal(state.resetEpoch, (local.resetEpoch ?? 0) + 1, 'no reset happened');
        const serverRecords = now.changes.filter(c => c.table === 'records' && !c.deleted).map(c => canonical((c as {entry:Entry}).entry)).sort();
        assert.deepEqual(state.records.map(r => canonical(r.entry)).sort(), serverRecords, 'records not replaced by the live rows');
        assert.ok(!state.records.some(r => r.id === rowId(9)), 'record lost by the restore survived');
        assert.ok(state.records.some(r => r.id === rowId(7) && r.entry?.expression === 'L'), 'pending save lost in the reset');
        const serverWorkspaces = now.changes.filter(c => c.table === 'workspaces' && !c.deleted).map(c => canonical((c as {workspace:unknown}).workspace)).sort();
        assert.deepEqual(client.workspaceSnapshot.map(w => canonical(w)).sort(), serverWorkspaces, 'workspaces not replaced by the live rows');
        assert.ok(!client.workspaceSnapshot.some(w => w.id === wsId(9)), 'workspace lost by the restore survived');
        assert.deepEqual(state.draft, local.draft, 'reset changed an unaffected draft');
        assert.deepEqual(state.outbox, local.outbox.filter(r => r.operation.id !== pending), 'reset changed unaffected outbox rows');
      } finally {
        client.close(); other.close();
        await server.stop(true);
      }
    }), {numRuns:15});
  } finally {
    fixture.restore();
    await rm(dir, {recursive:true, force:true});
  }
}, 60000);
