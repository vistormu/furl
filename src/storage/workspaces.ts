// Saved named workspaces, kept in localStorage and synced across devices via /sync/workspaces.
// Local tabState stays device-only; workspace metadata and primitives sync with last-received-save semantics.
import {getPuzzle} from '../domain/builtin.ts';
import type {Primitive} from '../domain/puzzles.ts';
import {canonical} from './codec.ts';
import {
  decodeWorkspaceReceipt,
  decodeWorkspaceSnapshot,
  type SyncedWorkspace,
  type WorkspaceOperation,
  type WorkspaceSnapshot,
} from './workspace-codec.ts';

export const WORKSPACES_KEY = 'furl.workspaces.v1';

export type Workspace = {
  readonly id: string;
  readonly puzzleId: string;
  name: string;
  background: string;
  defaultView: string;
  primitives: Primitive[];
  /** the `puzzle` key of this workspace's sequence library; absent means `<puzzleId>:<id>`. Only a migrated v0.1.0 workspace uses the bare puzzle id. */
  libraryKey?: string;
  /** the workspace's own open sequence tabs (opaque to this module, device-local only) */
  tabState?: unknown;
};

type SyncState = {revision: number; outbox: WorkspaceOperation[]};
type Envelope = {version: 1; workspaces: Workspace[]; sync?: SyncState};

const HEX = /^#[0-9a-f]{6}$/i;
const valid = (w: unknown): w is Workspace => {
  const x = w as Workspace;
  return !!x && typeof x.id === 'string' && typeof x.puzzleId === 'string' && !!getPuzzle(x.puzzleId) && typeof x.name === 'string'
    && typeof x.background === 'string' && HEX.test(x.background) && typeof x.defaultView === 'string'
    && Array.isArray(x.primitives) && x.primitives.every(p => typeof p?.symbol === 'string' && typeof p?.move === 'string');
};

/** Holds the envelope for this page when localStorage is unavailable or full, so the session keeps working in memory. */
let memory: Envelope | null = null;
let autoSyncBase: string | null = null;
let flight: Promise<{synced: boolean; error?: string}> | null = null;
let syncAgain = false;
const listeners = new Set<() => void>();

/** Test hook: forgets the in-memory fallback and sync state. */
export const resetWorkspaceMemory = () => {
  memory = null;
  autoSyncBase = null;
  flight = null;
  syncAgain = false;
  listeners.clear();
};

export const workspaceLibraryKey = (w: Pick<Workspace, 'id' | 'puzzleId' | 'libraryKey'>) => w.libraryKey ?? `${w.puzzleId}:${w.id}`;

function toSynced(w: Workspace): SyncedWorkspace {
  return {
    id: w.id,
    puzzleId: w.puzzleId,
    name: w.name,
    background: w.background,
    defaultView: w.defaultView,
    primitives: w.primitives.map(p => ({symbol: p.symbol, move: p.move})),
    libraryKey: workspaceLibraryKey(w),
  };
}

function opId(op: WorkspaceOperation): string {
  return op.kind === 'put' ? op.workspace.id : op.id;
}

function loadEnvelope(): Envelope {
  if (memory) return structuredClone(memory);
  let raw: string | null;
  try {
    raw = localStorage.getItem(WORKSPACES_KEY);
  } catch {
    return {version: 1, workspaces: []};
  }
  if (raw === null) return {version: 1, workspaces: []};
  let parsed: any;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {version: 1, workspaces: []}; // unreadable text is not a version we could be protecting
  }
  if (parsed && typeof parsed === 'object' && parsed.version !== 1) throw new Error('unsupported workspace version');
  const workspaces = Array.isArray(parsed?.workspaces) ? parsed.workspaces.filter(valid) : [];
  const sync: SyncState | undefined = parsed?.sync && typeof parsed.sync === 'object'
    && typeof parsed.sync.revision === 'number' && Array.isArray(parsed.sync.outbox)
    ? {revision: parsed.sync.revision, outbox: parsed.sync.outbox}
    : undefined;
  return sync ? {version: 1, workspaces, sync} : {version: 1, workspaces};
}

function saveEnvelope(env: Envelope) {
  const payload: Envelope = env.sync
    ? {version: 1, workspaces: env.workspaces, sync: env.sync}
    : {version: 1, workspaces: env.workspaces};
  try {
    localStorage.setItem(WORKSPACES_KEY, JSON.stringify(payload));
    memory = null;
  } catch {
    memory = structuredClone(payload);
  }
}

function enqueue(env: Envelope, op: WorkspaceOperation) {
  const sync: SyncState = env.sync ?? {revision: 0, outbox: []};
  const id = opId(op);
  sync.outbox = [...sync.outbox.filter(o => opId(o) !== id), op];
  env.sync = sync;
}

function triggerAutoSync() {
  if (autoSyncBase !== null) void syncWorkspaces(autoSyncBase);
}

/** Reads the saved workspaces. A stored envelope from another version is refused (never overwritten): this throws. */
export function loadWorkspaces(): Workspace[] {
  return loadEnvelope().workspaces;
}

export const getWorkspace = (id: string): Workspace | undefined => loadWorkspaces().find(w => w.id === id);

export function createWorkspace(input: Omit<Workspace, 'id' | 'tabState'>): Workspace {
  const env = loadEnvelope();
  const id = crypto.randomUUID();
  const workspace: Workspace = {...structuredClone(input), id};
  workspace.libraryKey ??= `${workspace.puzzleId}:${id}`;
  env.workspaces.push(workspace);
  enqueue(env, {version: 1, kind: 'put', workspace: toSynced(workspace)});
  saveEnvelope(env);
  triggerAutoSync();
  return workspace;
}

/** Replaces a stored workspace (or restores a deleted one at `index`). */
export function putWorkspace(workspace: Workspace, index?: number) {
  const env = loadEnvelope();
  const copy = structuredClone(workspace);
  copy.libraryKey ??= `${copy.puzzleId}:${copy.id}`;
  const at = env.workspaces.findIndex(w => w.id === copy.id);
  if (at >= 0) env.workspaces[at] = copy;
  else env.workspaces.splice(index ?? env.workspaces.length, 0, copy);
  enqueue(env, {version: 1, kind: 'put', workspace: toSynced(copy)});
  saveEnvelope(env);
  triggerAutoSync();
}

export function deleteWorkspace(id: string): {workspace: Workspace; index: number} | undefined {
  const env = loadEnvelope();
  const index = env.workspaces.findIndex(w => w.id === id);
  if (index < 0) return undefined;
  const [workspace] = env.workspaces.splice(index, 1);
  enqueue(env, {version: 1, kind: 'delete', id});
  saveEnvelope(env);
  triggerAutoSync();
  return {workspace: workspace!, index};
}

export function setTabState(id: string, tabState: unknown) {
  const env = loadEnvelope();
  const w = env.workspaces.find(x => x.id === id);
  if (!w) return;
  w.tabState = tabState;
  saveEnvelope(env);
}

/** Subscribes to remote workspace changes applied by `syncWorkspaces`. Returns an unsubscribe function. */
export function onWorkspacesChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

async function fetchSnapshot(base: string): Promise<WorkspaceSnapshot> {
  const response = await fetch(`${base}/sync/workspaces`, {cache: 'no-store'});
  if (!response.ok) throw new Error(`workspace snapshot transport ${response.status}`);
  return decodeWorkspaceSnapshot(await response.json());
}

async function syncOnce(base: string): Promise<{synced: boolean; error?: string}> {
  let snapshot: WorkspaceSnapshot;
  try {
    snapshot = await fetchSnapshot(base);
  } catch (error) {
    return {synced: false, error: String(error)};
  }

  // Enqueue any pre-existing local workspaces that predate workspace sync (and aren't duplicate legacy bare-key workspaces).
  let env: Envelope;
  try {
    env = loadEnvelope();
  } catch (error) {
    return {synced: false, error: String(error)};
  }
  const serverIds = new Set(snapshot.records.map(r => r.id));
  const serverBareKeys = new Set(
    snapshot.records
      .filter(r => !r.deleted && r.workspace && r.workspace.libraryKey === r.workspace.puzzleId)
      .map(r => r.workspace!.libraryKey),
  );
  const queuedIds = new Set((env.sync?.outbox ?? []).map(opId));
  let queuedLocal = false;
  for (const w of env.workspaces) {
    if (serverIds.has(w.id) || queuedIds.has(w.id)) continue;
    const key = workspaceLibraryKey(w);
    if (key === w.puzzleId && serverBareKeys.has(key)) continue; // server already has the migrated legacy workspace
    enqueue(env, {version: 1, kind: 'put', workspace: toSynced(w)});
    queuedLocal = true;
  }
  if (queuedLocal) saveEnvelope(env);

  // Deliver outbox operations in order.
  let delivered = false;
  for (const op of [...(loadEnvelope().sync?.outbox ?? [])]) {
    const encoded = canonical(op);
    try {
      const response = await fetch(`${base}/sync/workspaces`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: encoded,
      });
      if (!response.ok) throw new Error(`workspace save transport ${response.status}`);
      decodeWorkspaceReceipt(await response.json());
      const live = loadEnvelope();
      if (live.sync) {
        // Retire only if the user hasn't queued a newer edit for the same workspace while this request was in flight.
        live.sync.outbox = live.sync.outbox.filter(o => canonical(o) !== encoded);
        saveEnvelope(live);
      }
      delivered = true;
    } catch (error) {
      return {synced: false, error: String(error)};
    }
  }

  if (delivered) {
    try {
      snapshot = await fetchSnapshot(base);
    } catch (error) {
      return {synced: false, error: String(error)};
    }
  }

  // Reconcile server snapshot into local state, preserving local tabState and any in-flight outbox edits.
  const live = loadEnvelope();
  const prevRevision = live.sync?.revision ?? 0;
  if (snapshot.revision < prevRevision) return {synced: true};

  const tabsById = new Map<string, unknown>();
  const tabsByBareKey = new Map<string, unknown>();
  for (const w of live.workspaces) {
    if (w.tabState !== undefined) {
      tabsById.set(w.id, w.tabState);
      const key = workspaceLibraryKey(w);
      if (key === w.puzzleId) tabsByBareKey.set(key, w.tabState);
    }
  }

  const nextWorkspaces: Workspace[] = [];
  for (const rec of snapshot.records) {
    if (rec.deleted || !rec.workspace) continue;
    const ws: Workspace = structuredClone(rec.workspace);
    const savedTabs = tabsById.get(ws.id) ?? (ws.libraryKey === ws.puzzleId ? tabsByBareKey.get(ws.libraryKey) : undefined);
    if (savedTabs !== undefined) ws.tabState = savedTabs;
    nextWorkspaces.push(ws);
  }
  const remainingOutbox = live.sync?.outbox ?? [];
  for (const op of remainingOutbox) {
    if (op.kind === 'put') {
      const ws: Workspace = structuredClone(op.workspace);
      const savedTabs = tabsById.get(ws.id);
      if (savedTabs !== undefined) ws.tabState = savedTabs;
      const at = nextWorkspaces.findIndex(x => x.id === ws.id);
      if (at >= 0) nextWorkspaces[at] = ws;
      else nextWorkspaces.push(ws);
    } else {
      const at = nextWorkspaces.findIndex(x => x.id === op.id);
      if (at >= 0) nextWorkspaces.splice(at, 1);
    }
  }

  const changed = canonical(live.workspaces.map(toSynced)) !== canonical(nextWorkspaces.map(toSynced));
  saveEnvelope({
    version: 1,
    workspaces: nextWorkspaces,
    sync: {revision: Math.max(prevRevision, snapshot.revision), outbox: remainingOutbox},
  });
  if (changed) listeners.forEach(fn => fn());
  return {synced: true};
}

/** Synchronizes workspaces with the server, coalescing concurrent calls. */
export function syncWorkspaces(base = ''): Promise<{synced: boolean; error?: string}> {
  if (flight) {
    syncAgain = true;
    return flight;
  }
  flight = (async () => {
    let result: {synced: boolean; error?: string};
    do {
      syncAgain = false;
      result = await syncOnce(base);
    } while (syncAgain && result.synced);
    return result;
  })().finally(() => {
    flight = null;
  });
  return flight;
}

/** Enables automatic workspace sync on writes, online events, and foregrounding. Returns a disposer. */
export function startWorkspaceSync(base = ''): () => void {
  autoSyncBase = base;
  const trigger = () => { void syncWorkspaces(base); };
  const foreground = () => { if (document.visibilityState === 'visible') trigger(); };
  window.addEventListener('online', trigger);
  document.addEventListener('visibilitychange', foreground);
  const timer = setInterval(foreground, 15000);
  trigger();
  return () => {
    if (autoSyncBase === base) autoSyncBase = null;
    clearInterval(timer);
    window.removeEventListener('online', trigger);
    document.removeEventListener('visibilitychange', foreground);
  };
}
