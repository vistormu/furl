import {getPuzzle} from '../domain/builtin.ts';
import {canonical} from './codec.ts';
import type {StorageClient, WorkspaceMerge} from './client.ts';
import {bindGuides} from './guides.ts';
import type {GuideRecord} from './guide-codec.ts';
import type {GuideAsset} from './guide-asset-codec.ts';
import {decodeSyncedWorkspace, normalizeStickerLabels, type SyncedWorkspace} from './workspace-codec.ts';

export const WORKSPACES_KEY = 'furl.workspaces.v1';
export const TAB_STATE_PREFIX = 'furl.workspace-tabs.v1:';

export type Workspace = Omit<SyncedWorkspace, 'libraryKey'> & {
  readonly id: string;
  readonly puzzleId: string;
  /** only a migrated v0.1.0 workspace uses the bare puzzle id */
  libraryKey?: string;
  tabState?: unknown;
};

export const workspaceLibraryKey = (w: Pick<Workspace, 'id' | 'puzzleId' | 'libraryKey'>) => w.libraryKey ?? `${w.puzzleId}:${w.id}`;

export function toSynced({id, puzzleId, name, background, stickerColors, stickerLabels, category, defaultView, primitives, libraryKey}: Workspace, known = true) {
  return decodeSyncedWorkspace({
    id, puzzleId, name, background, defaultView, primitives, libraryKey: libraryKey ?? `${puzzleId}:${id}`,
    ...(stickerColors !== undefined && {stickerColors}),
    ...(stickerLabels !== undefined && {stickerLabels}),
    ...(category !== undefined && {category}),
  }, known);
}

const tabs = new Map<string, unknown>();
const tabKey = (id: string) => TAB_STATE_PREFIX + id;

function readTabs(key: string) {
  if (tabs.has(key)) return structuredClone(tabs.get(key));
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? undefined;
  } catch {
    return undefined;
  }
}

export function migrateTabs(w: Workspace) {
  if (w.tabState === undefined) return;
  const keys = [tabKey(w.id)];
  if (workspaceLibraryKey(w) === w.puzzleId) keys.push(tabKey(w.puzzleId));
  for (const key of keys) {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(w.tabState));
  }
}

export function setTabState(id: string, tabState: unknown) {
  const key = tabKey(id);
  try {
    localStorage.setItem(key, JSON.stringify(tabState));
    tabs.delete(key);
  } catch {
    tabs.set(key, structuredClone(tabState));
  }
}

type Edit = {id:string; workspace?:SyncedWorkspace; index?:number};
let storage: StorageClient | undefined;
const edits = new Set<Edit>();
const listeners = new Set<() => void>();

export function bindWorkspaces(client: StorageClient) {
  storage = client;
  bindGuides(client);
}

export function publishWorkspaces(client: StorageClient) {
  if (storage === client) listeners.forEach(fn => fn());
}

/** Subscribes to changes from reconciliation, other tabs and failed local writes. */
export function onWorkspacesChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function loadWorkspaces(): Workspace[] {
  const rows = [...(storage?.workspaceSnapshot ?? [])];
  for (const {id, workspace, index} of edits) {
    const at = rows.findIndex(w => w.id === id);
    if (at >= 0) rows.splice(at, 1);
    if (workspace) rows.splice(at >= 0 ? at : index ?? rows.length, 0, workspace);
  }
  return rows.filter(w => getPuzzle(w.puzzleId)).map(w => {
    const tabState = readTabs(tabKey(w.id)) ?? (w.libraryKey === w.puzzleId ? readTabs(tabKey(w.puzzleId)) : undefined);
    return {...structuredClone(w), tabState};
  });
}

export const getWorkspace = (id: string): Workspace | undefined => loadWorkspaces().find(w => w.id === id);

function editWorkspace(edit: Edit, guides: readonly GuideRecord[] = [], deleted?: GuideRecord[], assets: readonly GuideAsset[] = [], deletedAssets?: GuideAsset[], merge?: WorkspaceMerge) {
  if (!storage) throw new Error('workspace storage is not open');
  const client = storage;
  edits.add(edit);
  const committed = client.writeWorkspace(edit.id, edit.workspace, edit.index, false, guides, deleted, assets, deletedAssets, merge).then(() => {});
  // Synchronous UI callers see the edit immediately. Roll it back if IndexedDB aborts.
  void committed.then(() => edits.delete(edit), error => {
    edits.delete(edit);
    client.onWorkspaceWriteFailed?.(error);
    publishWorkspaces(client);
  });
  return committed;
}

export function createWorkspace(input: Omit<Workspace, 'id' | 'tabState'>): Workspace {
  const workspace = toSynced({...input, id:crypto.randomUUID()});
  void editWorkspace({id:workspace.id, workspace});
  return workspace;
}

/** Labels with `fields`' own replaced by `labels`. */
const relabel = (fields: SyncedWorkspace, labels: Record<string, string> | undefined): SyncedWorkspace => {
  const {stickerLabels: _, ...rest} = fields;
  return labels ? {...rest, stickerLabels: labels} : rest;
};

/**
 * Writes every workspace field except sticker labels: the stored labels are kept, so a settings page opened before a label
 * edit (here or on another device) never reverts it. Labels change only through `putStickerLabels`.
 */
export function putWorkspace(workspace: Workspace, index?: number, guides: readonly GuideRecord[] = []) {
  const current = getWorkspace(workspace.id);
  const fields = relabel(toSynced(workspace), current?.stickerLabels);
  if (workspace.tabState !== undefined && canonical(workspace.tabState) !== canonical(current?.tabState))
    setTabState(workspace.id, workspace.tabState);
  return editWorkspace({id:fields.id, workspace:fields, index}, guides, undefined, [], undefined, 'keepLabels');
}

/** Replaces only the sticker labels of the stored workspace; `fill` writes them only while it has none. */
export function putStickerLabels(id: string, labels: Record<string, string> | undefined, fill = false) {
  const current = getWorkspace(id);
  if (!current) return Promise.resolve();
  const next = labels && normalizeStickerLabels(labels);
  if (fill && current.stickerLabels) return Promise.resolve();
  const {tabState: _, ...synced} = current;
  const fields = relabel(toSynced(synced), next);
  return editWorkspace({id, workspace:fields}, [], undefined, [], undefined, fill ? 'fillLabels' : 'onlyLabels');
}

const LABELS_PREFIX = 'furl:sticker-labels:';

/**
 * Labels that v0.7.0 and earlier kept in localStorage per workspace. `labels` keeps every string value as it was, for
 * display; `exact` is set only when they fit the synced record without any change, which is the only case that migrates.
 */
export function readLegacyStickerLabels(id: string, store?: Pick<Storage, 'getItem'>) {
  try {
    const text = (store ?? globalThis.localStorage)?.getItem(LABELS_PREFIX + id);
    if (text == null) return undefined;
    const raw: unknown = JSON.parse(text);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
    const labels: Record<string, string> = {};
    for (const key of Object.keys(raw)) {
      const value = (raw as Record<string, unknown>)[key];
      if (typeof value === 'string' && value && key !== '__proto__') labels[key] = value;
    }
    let exact = false;
    try { exact = canonical(normalizeStickerLabels(raw) ?? {}) === canonical(labels); } catch { /* does not fit: kept local */ }
    return Object.keys(labels).length ? {labels, exact} : undefined;
  } catch {
    return undefined; // unavailable or corrupt storage has nothing to migrate
  }
}

export function clearLegacyStickerLabels(id: string, store?: Pick<Storage, 'removeItem'>) {
  try { (store ?? globalThis.localStorage)?.removeItem(LABELS_PREFIX + id); } catch { /* read-only storage keeps a harmless copy */ }
}

/**
 * Runs after a successful sync. Legacy labels fill a workspace whose record has none (checked again inside the local
 * transaction, so a label that arrived meanwhile wins), and the legacy key goes once the server confirms a record with labels.
 */
export async function migrateLegacyStickerLabels(client: StorageClient, store?: Pick<Storage, 'getItem' | 'removeItem'>) {
  for (const w of loadWorkspaces()) {
    const legacy = readLegacyStickerLabels(w.id, store);
    if (!legacy?.exact) continue;
    if ((await client.confirmedWorkspace(w.id))?.stickerLabels) clearLegacyStickerLabels(w.id, store);
    else if (!w.stickerLabels) await putStickerLabels(w.id, legacy.labels, true);
  }
}

export function deleteWorkspace(id: string) {
  const workspaces = loadWorkspaces();
  const index = workspaces.findIndex(w => w.id === id);
  if (index < 0) return undefined;
  // The client queues the cascade-delete of these guides in the same local transaction as the workspace delete.
  const collected: GuideRecord[] = [], assets: GuideAsset[] = [];
  const committed = editWorkspace({id}, [], collected, [], assets);
  return {
    workspace:workspaces[index]!, index, committed,
    guides:committed.then(() => collected as readonly GuideRecord[]),
    assets:committed.then(() => assets as readonly GuideAsset[]),
  };
}

/** Undo of `deleteWorkspace`: puts the workspace, its guides and their assets back in one local transaction. */
export async function restoreWorkspace(removed: {
  workspace: Workspace; index: number;
  guides: readonly GuideRecord[] | Promise<readonly GuideRecord[]>;
  assets?: readonly GuideAsset[] | Promise<readonly GuideAsset[]>;
}) {
  const {workspace, index} = removed;
  const guides = await removed.guides;
  const assets = await removed.assets ?? [];
  const fields = toSynced(workspace);
  if (workspace.tabState !== undefined) setTabState(workspace.id, workspace.tabState);
  return editWorkspace({id:fields.id, workspace:fields, index}, guides, undefined, assets);
}

export const MAX_CATEGORY_LENGTH = 60;
export const UNCATEGORIZED = 'uncategorized';
const categoryKey = (name: string) => name.trim().toLowerCase();

/** Trimmed category, or undefined when empty or "uncategorized" (any casing). */
export function normalizeCategory(name: string | undefined): string | undefined {
  const trimmed = name?.trim().slice(0, MAX_CATEGORY_LENGTH).trim();
  return trimmed && categoryKey(trimmed) !== UNCATEGORIZED ? trimmed : undefined;
}

export const sameCategory = (a: string | undefined, b: string | undefined) => a !== undefined && b !== undefined && categoryKey(a) === categoryKey(b);

/** Distinct categories (first-seen casing) across workspaces, sorted alphabetically. */
export function existingCategories(workspaces: readonly {category?: string}[]): string[] {
  const out: string[] = [];
  for (const {category} of workspaces) if (category && !out.some(c => sameCategory(c, category))) out.push(category);
  return out.sort((a, b) => a.localeCompare(b, 'en', {numeric: true}));
}
