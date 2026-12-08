import {decodeEntry, decodeOperation, decodeReceipt, decodeSnapshot, canonical, uuid, puzzleKey, type Entry, type Operation, type Receipt, type Draft, type RecordValue} from './codec';
import {decide, validate, incomingDraft} from './domain';
import {asSyncOp, decodeSyncOp, decodeSyncResponse} from './sync-codec';
import {decodeWorkspaceSnapshot, type SyncedWorkspace, type WorkspaceRecord} from './workspace-codec';
import {legacyWorkspaceEnvelope, mergeRows, readLegacyWorkspaces, removeLegacyWorkspaceEnvelope, workspaceDelete, workspaceProjection, workspacePut, workspaceSeeds, type WorkspaceOutgoing} from './workspace-state';
import {publishWorkspaces} from './workspaces';

export type Outgoing = {table?:'records'; operation:Operation; status:'pending'|'acknowledged'|'rejected'; receipt?:Receipt; error?:string};
export type LocalState = {version:1; deviceId:string; revision:number; records:RecordValue[]; outbox:Outgoing[]; draft:Draft|null; activeId:string|null; resetEpoch?:number; serverEpoch?:string};
type StoredState = Omit<LocalState,'outbox'> & {
  outbox:(Outgoing | WorkspaceOutgoing)[];
  workspaces:WorkspaceRecord[];
  workspaceOrder:string[];
  legacyWorkspaces:SyncedWorkspace[];
  legacyWorkspaceMigrated?:true;
  seedLegacy?:boolean;
  migratedPuzzleKeys?:string[];
  needsBaseline?:true;
};

const sequenceOps = (outbox: StoredState['outbox']) => outbox.filter(row => row.table !== 'workspaces');
const workspaceOps = (outbox: StoredState['outbox']) => outbox.filter(row => row.table === 'workspaces');

export function projection(state: LocalState) {
  let library = state.records.filter(r => !r.deleted).map(r => r.entry!);
  const blocked: {operationId:string;reason:string}[] = [];
  for (const row of state.outbox) {
    if (row.status === 'rejected') continue;
    const decision = decide(library, row.operation);
    if (decision.accepted) library = decision.entries;
    else blocked.push({operationId:row.operation.id, reason:decision.reason});
  }
  return {library, blocked};
}

const sequenceView = (state: StoredState): LocalState => {
  const {version, deviceId, revision, records, outbox, draft, activeId, resetEpoch, serverEpoch} = state;
  return {version, deviceId, revision, records, outbox:sequenceOps(outbox), draft, activeId, resetEpoch, serverEpoch};
};

function validateState(state: StoredState) {
  if (state.version !== 1) throw new Error('unsupported local version');
  uuid(state.deviceId);
  decodeSnapshot({version:1, revision:state.revision, records:state.records}, false);
  if (state.workspaces !== undefined)
    decodeWorkspaceSnapshot({version:1, revision:state.revision, records:state.workspaces});
  for (const row of state.outbox) {
    if (row.table === 'workspaces') decodeSyncOp(row.operation, false);
    else decodeOperation(row.operation, false);
    if (!['pending','acknowledged','rejected'].includes(row.status)) throw new Error('invalid outbox state');
    if (row.receipt) decodeReceipt(row.receipt, row.operation.id);
  }
  if (state.draft) {
    if (state.draft.version !== 1) throw new Error('unsupported draft version');
    decodeEntry(state.draft.entry, true, false);
  }
  return state;
}

function reconcile(state: StoredState, response: ReturnType<typeof decodeSyncResponse>, sent: ReadonlySet<string>) {
  const replace = response.reset || state.needsBaseline;
  const records = replace ? response.records : mergeRows(state.records, response.records);
  if (!validate(records.filter(r => !r.deleted).map(r => r.entry!)).valid) throw new Error('invalid remote library');

  const old = new Map(state.records.map(r => [r.id, r]));
  for (const row of response.records) {
    if (old.get(row.id)?.operationId === row.operationId) continue;
    state.draft = incomingDraft(state.draft, row.id, row.deviceId === state.deviceId);
    if (row.deleted && state.activeId === row.id) state.activeId = null;
  }
  if (replace) {
    state.resetEpoch = (state.resetEpoch ?? 0) + 1;
    const present = new Set(records.map(r => r.id));
    if (state.activeId && old.has(state.activeId) && !present.has(state.activeId) && state.draft?.entry.id !== state.activeId)
      state.activeId = null;
  }
  state.records = records;
  state.workspaces = replace ? response.workspaces : mergeRows(state.workspaces, response.workspaces);
  state.revision = response.rev;
  state.serverEpoch = response.epoch;
  state.outbox = state.outbox.filter(row => {
    if (row.status === 'acknowledged') return false;
    if (row.status === 'rejected' || !sent.has(row.operation.id)) return true;
    const rejection = response.rejected.get(row.operation.id);
    if (!rejection) return false;
    row.status = 'rejected';
    row.receipt = {
      version:1, operationId:row.operation.id, status:'rejected', revision:response.rev,
      reason:rejection.reason, dependents:rejection.dependents ?? [],
    };
    delete row.error;
    return true;
  });
  const seeds = state.seedLegacy ? workspaceSeeds(state.legacyWorkspaces, state.workspaces) : [];
  state.outbox.push(...seeds);
  rememberBareKeys(state, response.workspaces.flatMap(row => row.workspace ? [row.workspace] : []));
  state.legacyWorkspaces = [];
  delete state.seedLegacy;
  delete state.needsBaseline;
  return seeds.length > 0;
}

function rememberBareKeys(state: StoredState, workspaces: readonly SyncedWorkspace[]) {
  const keys = new Set(state.migratedPuzzleKeys);
  for (const w of workspaces) if (w.libraryKey === w.puzzleId) keys.add(w.puzzleId);
  state.migratedPuzzleKeys = [...keys];
}

type SyncStatus = {synced:boolean; error?:string};

export class StorageClient {
  db!: IDBDatabase;
  abortNext = false;
  onQueued?: () => void;
  onSynced?: () => void;
  onWorkspaceWriteFailed?: (error: unknown) => void;
  workspaceSnapshot: readonly SyncedWorkspace[] = [];
  private again = false;
  private flight: Promise<SyncStatus> | null = null;
  private timer?: ReturnType<typeof setInterval>;
  private deliveryTimer?: ReturnType<typeof setTimeout>;
  private channel?: BroadcastChannel;
  private deliver = () => { void this.sync(); };
  private foreground = () => { if (document.visibilityState === 'visible') this.deliver(); };

  constructor(readonly name: string, readonly base = '', readonly automatic = true) {}

  async open() {
    this.db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(this.name, 1);
      request.onupgradeneeded = () => { request.result.createObjectStore('local'); };
      request.onsuccess = () => {
        request.result.onversionchange = () => this.close();
        resolve(request.result);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('database upgrade blocked'));
    });
    try {
      const source = await this.change(state => {
        if (state.workspaces === undefined) {
          state.workspaces = [];
          state.workspaceOrder = [];
          state.legacyWorkspaces = [];
          state.needsBaseline = true;
        }
        const raw = readLegacyWorkspaces();
        if (raw !== null && !state.legacyWorkspaceMigrated) {
          const legacy = legacyWorkspaceEnvelope(raw);
          state.needsBaseline = true;
          state.legacyWorkspaceMigrated = true;
          state.workspaceOrder = [...new Set([...state.workspaceOrder, ...legacy.workspaceOrder])];
          state.legacyWorkspaces = legacy.legacyWorkspaces;
          state.seedLegacy = legacy.seedLegacy;
          rememberBareKeys(state, legacy.legacyWorkspaces);
          state.outbox.push(...legacy.pending);
        }
        return raw;
      });
      if (source !== null) removeLegacyWorkspaceEnvelope(source);
    } catch (error) {
      this.db.close();
      throw error;
    }
    if (this.automatic) {
      if (typeof BroadcastChannel !== 'undefined') {
        this.channel = new BroadcastChannel(`furl-storage:${this.name}`);
        this.channel.onmessage = () => {
          void this.readState().then(state => this.hydrate(state, true)).catch(() => {});
        };
      }
      window.addEventListener('online', this.deliver);
      document.addEventListener('visibilitychange', this.foreground);
      this.timer = setInterval(this.foreground, 15000);
      this.deliver();
    }
    return this;
  }

  close() {
    clearInterval(this.timer);
    clearTimeout(this.deliveryTimer);
    this.channel?.close();
    this.channel = undefined;
    if (this.automatic) {
      window.removeEventListener('online', this.deliver);
      document.removeEventListener('visibilitychange', this.foreground);
    }
    this.db.close();
  }

  private hydrate(state: StoredState, notify: boolean) {
    const next = workspaceProjection(state, workspaceOps(state.outbox));
    const changed = canonical(this.workspaceSnapshot) !== canonical(next);
    this.workspaceSnapshot = next;
    if (changed && notify) publishWorkspaces(this);
    return changed;
  }

  private change<T>(update: (state: StoredState) => T, notify = false): Promise<T> {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction('local', 'readwrite');
      const store = tx.objectStore('local');
      const request = store.get('state');
      let state: StoredState, result: T;
      request.onsuccess = () => {
        try {
          state = request.result ? validateState(request.result) : {
            version:1, deviceId:crypto.randomUUID(), revision:0, records:[], outbox:[], draft:null, activeId:null,
            workspaces:[], workspaceOrder:[], legacyWorkspaces:[],
          };
          result = update(state);
          store.put(state, 'state');
          if (this.abortNext) {
            this.abortNext = false;
            tx.abort();
          }
        } catch (error) {
          tx.abort();
          reject(error);
        }
      };
      tx.oncomplete = () => {
        resolve(result);
        if (this.hydrate(state, notify)) this.channel?.postMessage(null);
      };
      tx.onabort = () => reject(tx.error ?? new Error('local transaction aborted'));
      tx.onerror = () => reject(tx.error ?? new Error('local transaction failed'));
    });
  }

  private async queued<T>(update: (state: StoredState) => T): Promise<T> {
    const result = await this.change(update);
    if (result === false) return result;
    this.onQueued?.();
    if (this.automatic) {
      clearTimeout(this.deliveryTimer);
      this.deliveryTimer = setTimeout(this.deliver, 150);
    }
    return result;
  }

  private readState(): Promise<StoredState> {
    return new Promise((resolve, reject) => {
      const request = this.db.transaction('local', 'readonly').objectStore('local').get('state');
      request.onsuccess = () => {
        try { resolve(validateState(request.result)); } catch (error) { reject(error); }
      };
      request.onerror = () => reject(request.error);
    });
  }

  async read() { return sequenceView(await this.readState()); }
  async view() { return projection(await this.read()); }
  async clearDraft() { await this.change(state => { state.draft = null; }); }

  async saveDraft(entry: Entry) {
    const decoded = decodeEntry(entry, true);
    await this.change(state => {
      state.draft = {version:1, entry:decoded};
      state.activeId = decoded.id;
    });
  }

  async saveEntry(entry: Entry) {
    const decoded = decodeEntry(entry);
    return this.queued(state => {
      const operation: Operation = {version:1, id:crypto.randomUUID(), deviceId:state.deviceId, kind:'put', entry:decoded};
      const decision = decide(projection(sequenceView(state)).library, operation);
      if (!decision.accepted) throw new Error(decision.reason);
      state.outbox.push({operation, status:'pending'});
      state.activeId = decoded.id;
      if (state.draft?.entry.id === entry.id && canonical(state.draft.entry) === canonical(decoded)) state.draft = null;
      return operation.id;
    });
  }

  async deleteEntry(id: string, puzzle = '3x3x3') {
    uuid(id);
    puzzleKey(puzzle);
    return this.queued(state => {
      const operation: Operation = {version:1, id:crypto.randomUUID(), deviceId:state.deviceId, kind:'delete', entryId:id, puzzle};
      const decision = decide(projection(sequenceView(state)).library, operation);
      if (!decision.accepted) throw new Error(`${decision.reason}: ${decision.dependents.join(',')}`);
      state.outbox.push({operation, status:'pending'});
      return operation.id;
    });
  }

  async retryRejected(operationId: string) {
    return this.queued(state => {
      const at = state.outbox.findIndex(row => row.operation.id === operationId);
      const old = state.outbox[at];
      if (!old || old.table === 'workspaces') throw new Error('missing recovery');
      if (old.status !== 'rejected') return old.operation.id;
      const operation = {...old.operation, id:crypto.randomUUID()};
      const decision = decide(projection(sequenceView(state)).library, operation);
      if (!decision.accepted) throw new Error(decision.reason);
      state.outbox.splice(at, 1);
      state.outbox.push({operation, status:'pending'});
      return operation.id;
    });
  }

  async writeWorkspace(id: string, workspace?: SyncedWorkspace, index?: number, migrateBareKey = false) {
    const outgoing = workspace ? workspacePut(workspace) : workspaceDelete(id);
    decodeSyncOp(outgoing.operation);
    return this.queued(state => {
      const visible = workspaceProjection(state, workspaceOps(state.outbox));
      if (migrateBareKey && workspace && (state.migratedPuzzleKeys?.includes(workspace.puzzleId)
          || visible.some(w => w.libraryKey === workspace.puzzleId))) return false;
      const order = visible.map(w => w.id);
      const at = order.indexOf(id);
      if (at >= 0) order.splice(at, 1);
      if (workspace) order.splice(at >= 0 ? at : index ?? order.length, 0, id);
      state.workspaceOrder = order;
      state.legacyWorkspaces = state.legacyWorkspaces.filter(w => w.id !== id);
      state.outbox.push(outgoing);
      if (workspace) rememberBareKeys(state, [workspace]);
      return true;
    });
  }

  sync(): Promise<SyncStatus> {
    if (this.flight) {
      this.again = true;
      return this.flight;
    }
    this.flight = (async () => {
      let result: SyncStatus;
      do {
        this.again = false;
        result = await this.deliverPending();
      } while (this.again && result.synced);
      return result;
    })().finally(() => { this.flight = null; });
    return this.flight;
  }

  private async deliverPending(): Promise<SyncStatus> {
    let ids = new Set<string>();
    try {
      const before = await this.readState();
      const since = before.needsBaseline ? 0 : before.revision;
      const ops = before.outbox.filter(row => row.status === 'pending')
        .map(row => row.table === 'workspaces' ? row.operation : asSyncOp(row.operation));
      ids = new Set(ops.map(op => op.id));
      const response = await fetch(`${this.base}/api/sync`, {
        method:'POST', headers:{'content-type':'application/json'}, cache:'no-store',
        body:JSON.stringify({since, ops, ...(before.serverEpoch && !before.needsBaseline ? {epoch:before.serverEpoch} : {})}),
      });
      if (!response.ok) throw new Error(`sync transport ${response.status}`);
      const result = decodeSyncResponse(await response.json(), since, ids);
      await this.change(state => {
        if (state.revision !== before.revision || state.resetEpoch !== before.resetEpoch) this.again = true;
        else if (reconcile(state, result, ids)) this.again = true;
      }, true);
      this.onSynced?.();
      return {synced:true};
    } catch (error) {
      if (ids.size) {
        await this.change(state => {
          for (const row of state.outbox)
            if (row.status === 'pending' && ids.has(row.operation.id)) row.error = String(error);
        }).catch(() => {});
      }
      return {synced:false, error:String(error)};
    }
  }
}
