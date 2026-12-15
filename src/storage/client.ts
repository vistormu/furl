import {decodeEntry, decodeOperation, decodeReceipt, decodeSnapshot, canonical, uuid, puzzleKey, type Entry, type Operation, type Receipt, type Draft, type RecordValue} from './codec';
import {decide, validate, incomingDraft} from './domain';
import {asSyncOp, decodeSyncOp, decodeSyncResponse} from './sync-codec';
import {decodeSyncedWorkspace, decodeWorkspaceSnapshot, type SyncedWorkspace, type WorkspaceRecord} from './workspace-codec';
import {legacyWorkspaceEnvelope, mergeRows, readLegacyWorkspaces, removeLegacyWorkspaceEnvelope, workspaceDelete, workspaceProjection, workspacePut, workspaceSeeds, type WorkspaceOutgoing} from './workspace-state';
import {publishWorkspaces} from './workspaces';
import {decodeGuide, decodeGuideDraft, decodeGuideRows, type GuideDraft, type GuideRecord, type GuideRow} from './guide-codec';
import {guideAssetDelete, guideAssetProjection, guideAssetPut, guideAssetVersions, guideDelete, guideProjection, guidePut, type GuideAssetOutgoing, type GuideOutgoing} from './guide-state';
import {decodeGuideAsset, decodeGuideAssetRows, type GuideAsset, type GuideAssetRow} from './guide-asset-codec';
import {publishGuides} from './guides';
import {decodeAppSettings, decodeSettingsRows, settingsProjection, settingsPut, type AppSettings, type SettingsOutgoing, type SettingsRow} from './settings-codec';

export type Outgoing = {table?:'records'; operation:Operation; status:'pending'|'acknowledged'|'rejected'; receipt?:Receipt; error?:string};
export type LocalState = {version:1; deviceId:string; revision:number; records:RecordValue[]; outbox:Outgoing[]; draft:Draft|null; activeId:string|null; resetEpoch?:number; serverEpoch?:string};
type StoredState = Omit<LocalState,'outbox'> & {
  outbox:(Outgoing | WorkspaceOutgoing | GuideOutgoing | GuideAssetOutgoing | SettingsOutgoing)[];
  settings:SettingsRow[];
  workspaces:WorkspaceRecord[];
  guides:GuideRow[];
  guideAssets:GuideAssetRow[];
  guideDrafts:GuideDraft[];
  workspaceOrder:string[];
  legacyWorkspaces:SyncedWorkspace[];
  legacyWorkspaceMigrated?:true;
  seedLegacy?:boolean;
  migratedPuzzleKeys?:string[];
  needsBaseline?:true;
};

const sequenceOps = (outbox: StoredState['outbox']) => outbox.filter((row): row is Outgoing => row.table === undefined || row.table === 'records');
const workspaceOps = (outbox: StoredState['outbox']) => outbox.filter((row): row is WorkspaceOutgoing => row.table === 'workspaces');
const guideOps = (outbox: StoredState['outbox']) => outbox.filter((row): row is GuideOutgoing => row.table === 'guides');
const assetOps = (outbox: StoredState['outbox']) => outbox.filter((row): row is GuideAssetOutgoing => row.table === 'guide_assets');
const settingsOps = (outbox: StoredState['outbox']) => outbox.filter((row): row is SettingsOutgoing => row.table === 'settings');
const visibleAssets = (state: StoredState) => guideAssetProjection(state.guideAssets, assetOps(state.outbox));
/** Queues deletes of a guide's visible assets and returns them (data included) for an undo. */
function deleteAssetsOf(state: StoredState, guideIds: ReadonlySet<string>): GuideAsset[] {
  const doomed = visibleAssets(state).filter(a => guideIds.has(a.guideId));
  for (const asset of doomed) state.outbox.push(guideAssetDelete(asset.id));
  return doomed;
}
const versionKey = (versions: ReadonlyMap<string, string>) => [...versions].map(([id, v]) => `${id}:${v}`).join('|');

/**
 * How a workspace put treats sticker labels, resolved inside the local transaction against the latest visible row:
 * `keepLabels` writes every other field and keeps the stored labels, `onlyLabels` writes the labels onto the stored row,
 * `fillLabels` does the same only while the stored row has no labels.
 */
export type WorkspaceMerge = 'keepLabels' | 'onlyLabels' | 'fillLabels';

function mergeWorkspace(workspace: SyncedWorkspace, current: SyncedWorkspace | undefined, merge: WorkspaceMerge): SyncedWorkspace | null {
  const withLabels = (base: SyncedWorkspace, labels: SyncedWorkspace['stickerLabels']) => {
    const {stickerLabels: _, ...rest} = base;
    return decodeSyncedWorkspace(labels ? {...rest, stickerLabels:labels} : rest, false);
  };
  if (merge === 'keepLabels') return withLabels(workspace, current?.stickerLabels);
  if (!current || (merge === 'fillLabels' && current.stickerLabels)) return null;
  const next = withLabels(current, workspace.stickerLabels);
  return canonical(next) === canonical(current) ? null : next;
}

/** Everything one workspace's default-view change rewrites: the workspace, its sequences and guides, and their recovery drafts. */
export type WorkspaceViewBundle = {workspace: SyncedWorkspace; entries: Entry[]; guides: GuideRecord[]; draft: Draft | null; guideDrafts: GuideDraft[]};
export type ViewTransform = (before: WorkspaceViewBundle) => {ok: true; after: WorkspaceViewBundle} | {ok: false; reason: string};
class ViewChangeError extends Error {}

export const SYNC_BATCH_BYTES = 8 * 1024 * 1024;
/** The longest prefix of `ops` whose JSON fits `budget` bytes, and never less than one op. */
export function syncBatch<T>(ops: readonly T[], budget: number): T[] {
  const batch: T[] = [];
  let bytes = 0;
  for (const op of ops) {
    // json of the op dominates; multibyte text only makes this an underestimate by the utf-8 expansion
    const size = new TextEncoder().encode(JSON.stringify(op)).length + 1;
    if (batch.length && bytes + size > budget) break;
    batch.push(op);
    bytes += size;
  }
  return batch;
}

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

/** The committed (visible) data of one workspace as a view change sees it, or undefined when the workspace is gone. */
function viewBundle(state: StoredState, id: string): WorkspaceViewBundle | undefined {
  const workspace = workspaceProjection(state, workspaceOps(state.outbox)).find(w => w.id === id);
  if (!workspace) return undefined;
  const key = workspace.libraryKey;
  return structuredClone({
    workspace,
    entries: projection(sequenceView(state)).library.filter(e => e.puzzle === key),
    guides: guideProjection(state.guides, guideOps(state.outbox)).filter(g => g.workspaceId === id),
    draft: state.draft && state.draft.entry.puzzle === key ? state.draft : null,
    guideDrafts: state.guideDrafts.filter(d => d.workspaceId === id),
  });
}

/**
 * Queues `next` over what the workspace has now, inside the caller's transaction: only rows that changed are put, rows deleted
 * meanwhile stay deleted, sticker labels and the active sequence are left alone. Throws when a put is refused.
 */
function applyViewBundle(state: StoredState, next: WorkspaceViewBundle) {
  const current = viewBundle(state, next.workspace.id);
  if (!current) throw new ViewChangeError('the workspace no longer exists');
  state.outbox.push(workspacePut(mergeWorkspace(next.workspace, current.workspace, 'keepLabels')!));
  for (const entry of next.entries) {
    const now = current.entries.find(e => e.id === entry.id);
    if (!now || canonical(now) === canonical(entry)) continue;
    const operation: Operation = {version:1, id:crypto.randomUUID(), deviceId:state.deviceId, kind:'put', entry:decodeEntry(entry)};
    const decision = decide(projection(sequenceView(state)).library, operation);
    if (!decision.accepted) throw new ViewChangeError(decision.reason);
    state.outbox.push({operation, status:'pending'});
  }
  for (const guide of next.guides) {
    const now = current.guides.find(g => g.id === guide.id);
    if (now && now.body !== guide.body) state.outbox.push(guidePut(decodeGuide({...guide, updatedAt:Math.max(Date.now(), now.updatedAt + 1)})));
  }
  if (next.draft && state.draft?.entry.id === next.draft.entry.id) {
    decodeEntry(next.draft.entry, true);
    state.draft = next.draft;
  }
  for (const draft of next.guideDrafts)
    if (state.guideDrafts.some(d => d.id === draft.id)) state.guideDrafts = state.guideDrafts.map(d => d.id === draft.id ? decodeGuideDraft(draft) : d);
}

function validateState(state: StoredState) {
  if (state.version !== 1) throw new Error('unsupported local version');
  uuid(state.deviceId);
  // Envelopes written before guides existed gain the empty collections on their next write.
  state.guides ??= [];
  state.guideDrafts ??= [];
  state.guideAssets ??= [];
  state.settings ??= [];
  decodeSnapshot({version:1, revision:state.revision, records:state.records}, false);
  if (state.workspaces !== undefined)
    decodeWorkspaceSnapshot({version:1, revision:state.revision, records:state.workspaces});
  decodeGuideRows(state.guides, state.revision);
  decodeGuideAssetRows(state.guideAssets, state.revision);
  decodeSettingsRows(state.settings, state.revision);
  if (!Array.isArray(state.guideDrafts)) throw new Error('invalid guide drafts');
  state.guideDrafts.forEach(decodeGuideDraft);
  for (const row of state.outbox) {
    if (row.table === 'workspaces' || row.table === 'guides' || row.table === 'guide_assets' || row.table === 'settings') decodeSyncOp(row.operation, false, false);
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

  const sentGuides = new Set(guideOps(state.outbox).filter(row => sent.has(row.operation.id) && !response.rejected.has(row.operation.id)).map(row => row.operation.rowId));
  const oldGuides = new Map(state.guides.map(g => [g.id, g]));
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
  // A remote winning edit replaces the matching guide draft; a confirmation of this device's own save keeps it.
  for (const row of response.guides) {
    if (oldGuides.get(row.id)?.revision === row.revision || sentGuides.has(row.id)) continue;
    state.guideDrafts = state.guideDrafts.filter(d => d.id !== row.id);
  }
  state.guides = replace ? response.guides : mergeRows(state.guides, response.guides);
  state.guideAssets = replace ? response.assets : mergeRows(state.guideAssets, response.assets);
  state.settings = replace ? response.settings : mergeRows(state.settings, response.settings);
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
  /** runs when the synced app settings change: a local write, another tab or a sync */
  onSettingsChanged?: () => void;
  settingsSnapshot: AppSettings | null = null;
  workspaceSnapshot: readonly SyncedWorkspace[] = [];
  guideSnapshot: readonly GuideRecord[] = [];
  guideDraftSnapshot: readonly GuideDraft[] = [];
  guideAssetSnapshot: readonly GuideAsset[] = [];
  /** per visible asset: its confirmed revision or the id of the pending put that shows it, which changes on every replacement */
  guideAssetVersions: ReadonlyMap<string, string> = new Map();
  /** the request body budget of one sync batch; a single larger op still goes alone */
  maxBatchBytes = SYNC_BATCH_BYTES;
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
    const guides = guideProjection(state.guides, guideOps(state.outbox));
    const assets = visibleAssets(state);
    const versions = guideAssetVersions(state.guideAssets, assetOps(state.outbox));
    const guidesChanged = canonical(this.guideSnapshot) !== canonical(guides) || canonical(this.guideDraftSnapshot) !== canonical(state.guideDrafts)
      || versionKey(this.guideAssetVersions) !== versionKey(versions);
    this.guideAssetVersions = versions;
    this.guideSnapshot = guides;
    this.guideDraftSnapshot = state.guideDrafts;
    this.guideAssetSnapshot = assets;
    if (guidesChanged && notify) publishGuides(this);
    const settings = settingsProjection(state.settings, settingsOps(state.outbox));
    const settingsChanged = canonical(this.settingsSnapshot) !== canonical(settings);
    this.settingsSnapshot = settings;
    if (settingsChanged) this.onSettingsChanged?.();
    return changed || guidesChanged || settingsChanged;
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
            workspaces:[], workspaceOrder:[], legacyWorkspaces:[], guides:[], guideDrafts:[], guideAssets:[], settings:[],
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

  private async queued<T>(update: (state: StoredState) => T, notify = false): Promise<T> {
    const result = await this.change(update, notify);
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
      if (!old || (old.table !== undefined && old.table !== 'records')) throw new Error('missing recovery');
      if (old.status !== 'rejected') return old.operation.id;
      const operation = {...old.operation, id:crypto.randomUUID()};
      const decision = decide(projection(sequenceView(state)).library, operation);
      if (!decision.accepted) throw new Error(decision.reason);
      state.outbox.splice(at, 1);
      state.outbox.push({operation, status:'pending'});
      return operation.id;
    });
  }

  async writeWorkspace(id: string, workspace?: SyncedWorkspace, index?: number, migrateBareKey = false, restoreGuides: readonly GuideRecord[] = [],
      deletedGuides?: GuideRecord[], restoreAssets: readonly GuideAsset[] = [], deletedAssets?: GuideAsset[], merge?: WorkspaceMerge) {
    let outgoing = workspace ? workspacePut(workspace) : workspaceDelete(id);
    decodeSyncOp(outgoing.operation);
    const restored = restoreGuides.map(g => decodeGuide(g));
    if (restored.some(g => g.workspaceId !== id)) throw new Error('guide belongs to another workspace');
    const restoredAssets = restoreAssets.map(a => decodeGuideAsset(a, false));
    if (restoredAssets.some(a => !restored.some(g => g.id === a.guideId))) throw new Error('asset belongs to another guide');
    return this.queued(state => {
      const visible = workspaceProjection(state, workspaceOps(state.outbox));
      if (workspace && merge) {
        const merged = mergeWorkspace(workspace, visible.find(w => w.id === id), merge);
        if (!merged) return false;
        outgoing = workspacePut(merged);
      }
      if (migrateBareKey && workspace && (state.migratedPuzzleKeys?.includes(workspace.puzzleId)
          || visible.some(w => w.libraryKey === workspace.puzzleId))) return false;
      const order = visible.map(w => w.id);
      const at = order.indexOf(id);
      if (at >= 0) order.splice(at, 1);
      if (workspace) order.splice(at >= 0 ? at : index ?? order.length, 0, id);
      state.workspaceOrder = order;
      state.legacyWorkspaces = state.legacyWorkspaces.filter(w => w.id !== id);
      // Deleting a workspace deletes its guides in the same local transaction; restoring puts them back with it.
      if (!workspace) {
        // Read inside the transaction, from the envelope itself rather than a cached snapshot.
        deletedGuides?.splice(0);
        const doomed = guideProjection(state.guides, guideOps(state.outbox)).filter(g => g.workspaceId === id);
        // the cascade always runs; the undo buffer, when given, only receives a copy
        const assets = deleteAssetsOf(state, new Set(doomed.map(g => g.id)));
        deletedAssets?.splice(0, deletedAssets.length, ...assets);
        for (const guide of doomed) { state.outbox.push(guideDelete(guide.id)); deletedGuides?.push(guide); }
      }
      state.outbox.push(outgoing);
      if (workspace) {
        rememberBareKeys(state, [workspace]);
        for (const guide of restored) state.outbox.push(guidePut(guide));
        for (const asset of restoredAssets) state.outbox.push(guideAssetPut(asset));
      }
      return true;
    }, !workspace || restored.length > 0);
  }

  /**
   * Rewrites a workspace for a new default view in one local transaction: `transform` sees the committed workspace, sequences,
   * guides and recovery drafts and returns their new versions, and all of them are queued together or none are. Resolves with
   * the committed data from before (for an undo) and after, or the reason the transform refused.
   */
  async transformWorkspaceView(id: string, transform: ViewTransform): Promise<{ok: true; before: WorkspaceViewBundle; after: WorkspaceViewBundle} | {ok: false; reason: string}> {
    try {
      const outcome = await this.queued(state => {
        const before = viewBundle(state, id);
        if (!before) throw new ViewChangeError('the workspace no longer exists');
        const result = transform(structuredClone(before));
        if (!result.ok) throw new ViewChangeError(result.reason);
        applyViewBundle(state, result.after);
        return {before, after:result.after};
      }, true);
      return {ok:true, ...outcome};
    } catch (error) {
      if (error instanceof ViewChangeError) return {ok:false, reason:error.message};
      throw error;
    }
  }

  /** The undo of `transformWorkspaceView`: queues `before` back in one local transaction. */
  async restoreWorkspaceView(before: WorkspaceViewBundle) {
    await this.queued(state => { applyViewBundle(state, before); return true; }, true);
  }

  /** The server-confirmed row of a workspace, without pending local operations. */
  async confirmedWorkspace(id: string) {
    return (await this.readState()).workspaces.find(row => row.id === id)?.workspace ?? null;
  }

  /** Confirmed live guides with pending operations applied, plus device-local drafts. */
  async readGuides() {
    const state = await this.readState();
    return {guides:guideProjection(state.guides, guideOps(state.outbox)), drafts:state.guideDrafts};
  }

  /** Queues a guide put; `restoreAssets` (an undo) are put back right after it in the same transaction. */
  async saveGuide(guide: GuideRecord, restoreAssets: readonly GuideAsset[] = []) {
    const decoded = decodeGuide(guide);
    const assets = restoreAssets.map(a => decodeGuideAsset(a, false));
    if (assets.some(a => a.guideId !== decoded.id)) throw new Error('asset belongs to another guide');
    return this.queued(state => {
      const visible = workspaceProjection(state, workspaceOps(state.outbox));
      if (!visible.some(w => w.id === decoded.workspaceId)) throw new Error('missing workspace');
      // An id keeps its workspace across deletes: pending puts count even when a delete follows them.
      let owner = guideProjection(state.guides, guideOps(state.outbox)).find(g => g.id === decoded.id)?.workspaceId;
      for (const {operation, status} of guideOps(state.outbox))
        if (!owner && status !== 'rejected' && operation.kind === 'put' && operation.rowId === decoded.id) owner = operation.fields.workspaceId;
      if (owner && owner !== decoded.workspaceId) throw new Error('guide workspace is immutable');
      const outgoing = guidePut(decoded);
      state.outbox.push(outgoing);
      for (const asset of assets) state.outbox.push(guideAssetPut(asset));
      const draft = state.guideDrafts.find(d => d.id === decoded.id);
      if (draft && draft.body === decoded.body) state.guideDrafts = state.guideDrafts.filter(d => d !== draft);
      return outgoing.operation.id;
    }, true);
  }

  /** Queues a delete with its assets; resolves false when no such guide is visible. `deletedAssets` receives the assets. */
  async deleteGuide(id: string, deletedAssets?: GuideAsset[]) {
    uuid(id);
    return this.queued(state => {
      if (!guideProjection(state.guides, guideOps(state.outbox)).some(g => g.id === id)) return false;
      // the cascade always runs; the undo buffer, when given, only receives a copy
      const assets = deleteAssetsOf(state, new Set([id]));
      deletedAssets?.splice(0, deletedAssets.length, ...assets);
      state.outbox.push(guideDelete(id));
      state.guideDrafts = state.guideDrafts.filter(d => d.id !== id);
      return true;
    }, true);
  }

  /** Queues an uploaded asset; its guide must be visible and an asset id keeps its guide. */
  async saveGuideAsset(asset: GuideAsset) {
    return (await this.saveGuideAssets([asset]))[0]!;
  }

  /**
   * Queues uploaded assets and, when given, the guide draft that references them, in one local transaction, so an
   * asset never lands without the markdown that shows it (or the reverse).
   */
  async saveGuideAssets(assets: readonly GuideAsset[], draft?: Omit<GuideDraft, 'version'>) {
    const outgoing = assets.map(guideAssetPut);
    outgoing.forEach(row => decodeSyncOp(row.operation));
    const decodedDraft = draft && decodeGuideDraft({version:1, ...draft});
    return this.queued(state => {
      const guides = guideProjection(state.guides, guideOps(state.outbox));
      for (const {operation} of outgoing) {
        if (operation.kind !== 'put') continue;
        const asset = operation.fields;
        if (!guides.some(g => g.id === asset.guideId)) throw new Error('missing guide');
        let owner = state.guideAssets.find(r => r.id === asset.id)?.asset?.guideId;
        for (const {operation: op, status} of assetOps(state.outbox))
          if (!owner && status !== 'rejected' && op.kind === 'put' && op.rowId === asset.id) owner = op.fields.guideId;
        if (owner && owner !== asset.guideId) throw new Error('asset guide is immutable');
      }
      state.outbox.push(...outgoing);
      if (decodedDraft) state.guideDrafts = [...state.guideDrafts.filter(d => d.id !== decodedDraft.id), decodedDraft];
      return outgoing.map(row => row.operation.id);
    }, true);
  }

  async saveGuideDraft(draft: Omit<GuideDraft, 'version'>) {
    const decoded = decodeGuideDraft({version:1, ...draft});
    await this.change(state => {
      state.guideDrafts = [...state.guideDrafts.filter(d => d.id !== decoded.id), decoded];
    }, true);
  }

  async clearGuideDraft(id: string) {
    await this.change(state => { state.guideDrafts = state.guideDrafts.filter(d => d.id !== id); }, true);
  }

  /** Queues the synced app settings (the global palette preset). */
  async saveSettings(settings: AppSettings) {
    const decoded = decodeAppSettings(settings);
    return this.queued(state => {
      if (canonical(settingsProjection(state.settings, settingsOps(state.outbox))) === canonical(decoded)) return false;
      const outgoing = settingsPut(decoded);
      state.outbox.push(outgoing);
      return outgoing.operation.id;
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
      const pending = before.outbox.filter(row => row.status === 'pending')
        .map(row => row.table === 'workspaces' || row.table === 'guides' || row.table === 'guide_assets' || row.table === 'settings' ? row.operation : asSyncOp(row.operation));
      // ordered, byte-bounded batches: a large backlog of uploads goes over several requests, each applied on its own
      const ops = syncBatch(pending, this.maxBatchBytes);
      const more = ops.length < pending.length;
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
      if (more) this.again = true;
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
