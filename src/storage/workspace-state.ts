import type {Receipt, RecordValue} from './codec';
import type {GuideRow} from './guide-codec';
import type {WorkspaceSyncOp} from './sync-codec';
import {decodeWorkspaceOperation, type SyncedWorkspace, type WorkspaceRecord} from './workspace-codec';
import {migrateTabs, toSynced, WORKSPACES_KEY, type Workspace} from './workspaces';

export type WorkspaceOutgoing = {
  table:'workspaces';
  operation:WorkspaceSyncOp;
  status:'pending'|'rejected';
  receipt?:Receipt;
  error?:string;
};
type WorkspaceState = {workspaces:WorkspaceRecord[]; workspaceOrder:string[]; legacyWorkspaces:SyncedWorkspace[]};

export function workspaceProjection(state: WorkspaceState, outbox: readonly WorkspaceOutgoing[]): SyncedWorkspace[] {
  const visible = new Map(state.legacyWorkspaces.map(w => [w.id, w]));
  for (const row of state.workspaces) {
    if (row.workspace) visible.set(row.id, row.workspace);
    else visible.delete(row.id);
  }
  for (const {operation, status} of outbox) {
    if (status === 'rejected') continue;
    if (operation.kind === 'put') visible.set(operation.rowId, operation.fields);
    else visible.delete(operation.rowId);
  }
  const ordered: SyncedWorkspace[] = [];
  for (const id of state.workspaceOrder) {
    const w = visible.get(id);
    if (w) ordered.push(w);
    visible.delete(id);
  }
  return [...ordered, ...visible.values()];
}

export function workspacePut(workspace: SyncedWorkspace): WorkspaceOutgoing {
  return {
    table:'workspaces', status:'pending',
    operation:{table:'workspaces', kind:'put', id:crypto.randomUUID(), rowId:workspace.id, fields:workspace},
  };
}

export function workspaceDelete(rowId: string): WorkspaceOutgoing {
  return {
    table:'workspaces', status:'pending',
    operation:{table:'workspaces', kind:'del', id:crypto.randomUUID(), rowId},
  };
}

export function readLegacyWorkspaces() {
  try {
    return localStorage.getItem(WORKSPACES_KEY);
  } catch {
    return null;
  }
}

export function legacyWorkspaceEnvelope(raw: string) {
  const envelope = JSON.parse(raw);
  if (envelope?.version !== 1) throw new Error('unsupported workspace version');
  if (!Array.isArray(envelope.workspaces)) throw new Error('invalid legacy workspaces');

  const pending: WorkspaceOutgoing[] = (envelope.sync?.outbox ?? []).map((rawOp: unknown) => {
    const op = decodeWorkspaceOperation(rawOp, false);
    return op.kind === 'put' ? workspacePut(op.workspace) : workspaceDelete(op.id);
  });
  const queued = new Set(pending.map(op => op.operation.rowId));
  const workspaceOrder: string[] = [];
  const legacyWorkspaces: SyncedWorkspace[] = [];
  for (const w of envelope.workspaces as Workspace[]) {
    const workspace = toSynced(w, false);
    migrateTabs(w);
    workspaceOrder.push(workspace.id);
    if (!queued.has(workspace.id)) legacyWorkspaces.push(workspace);
  }
  return {workspaceOrder, legacyWorkspaces, pending, seedLegacy: !(envelope.sync?.revision > 0)};
}

export function removeLegacyWorkspaceEnvelope(raw: string) {
  try {
    if (localStorage.getItem(WORKSPACES_KEY) === raw) localStorage.removeItem(WORKSPACES_KEY);
  } catch { /* IndexedDB already holds the migrated data receipt. */ }
}

export function workspaceSeeds(legacy: readonly SyncedWorkspace[], rows: readonly WorkspaceRecord[]) {
  const present = new Set(rows.map(row => row.id));
  const bare = new Set(rows.flatMap(({workspace:w}) => w && w.libraryKey === w.puzzleId ? [w.puzzleId] : []));
  return legacy.filter(w => !present.has(w.id) && !(w.libraryKey === w.puzzleId && bare.has(w.puzzleId)))
    .map(workspacePut);
}

export function mergeRows<T extends WorkspaceRecord | RecordValue | GuideRow>(confirmed: readonly T[], incoming: readonly T[]) {
  const merged = new Map(confirmed.map(row => [row.id, row]));
  for (const row of incoming) merged.set(row.id, row);
  return [...merged.values()];
}
