import type {StorageClient} from './client.ts';
import {decodeGuide, type GuideDraft, type GuideRecord} from './guide-codec.ts';
import type {GuideAsset} from './guide-asset-codec.ts';

let storage: StorageClient | undefined;
const listeners = new Set<() => void>();

export function bindGuides(client: StorageClient) {
  storage = client;
}

export function publishGuides(client: StorageClient) {
  if (storage === client) listeners.forEach(fn => fn());
}

/** Subscribes to guide changes from reconciliation, other tabs and local writes. */
export function onGuidesChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const open = () => {
  if (!storage) throw new Error('guide storage is not open');
  return storage;
};

/** Visible guides (confirmed plus pending), optionally of one workspace. */
export function loadGuides(workspaceId?: string): GuideRecord[] {
  return (storage?.guideSnapshot ?? []).filter(g => workspaceId === undefined || g.workspaceId === workspaceId).map(g => ({...g}));
}

export const getGuide = (id: string): GuideRecord | undefined => loadGuides().find(g => g.id === id);

export const loadGuideDrafts = (): GuideDraft[] => (storage?.guideDraftSnapshot ?? []).map(d => ({...d}));

/** Creates a guide with a fresh id in a workspace; resolves once the local transaction commits. */
export function createGuide(workspaceId: string, body: string, now = Date.now()): Promise<GuideRecord> {
  const guide = decodeGuide({id:crypto.randomUUID(), workspaceId, body, updatedAt:now});
  return open().saveGuide(guide).then(() => guide);
}

/** Puts a guide; `restoreAssets` (the undo of `deleteGuide`) come back with it in the same local transaction. */
export function putGuide(guide: GuideRecord, restoreAssets: readonly GuideAsset[] = []) {
  return open().saveGuide(guide, restoreAssets);
}

/** Deletes a guide and its assets; `deletedAssets` receives the assets (with their data) for an undo. */
export function deleteGuide(id: string, deletedAssets?: GuideAsset[]) {
  return open().deleteGuide(id, deletedAssets);
}

/** A visible (confirmed or pending) asset, with its data; with `guideId`, only when it belongs to that guide. */
export const getGuideAsset = (id: string, guideId?: string): GuideAsset | undefined =>
  storage?.guideAssetSnapshot.find(a => a.id === id && (guideId === undefined || a.guideId === guideId));

/** Changes whenever the visible asset's content may have: its confirmed revision or its pending put. */
export const guideAssetVersion = (id: string): string | undefined => storage?.guideAssetVersions.get(id);

export const loadGuideAssets = (guideId: string): GuideAsset[] => (storage?.guideAssetSnapshot ?? []).filter(a => a.guideId === guideId);

/** Queues an uploaded asset of a visible guide; resolves once the local transaction commits. */
export function putGuideAsset(asset: GuideAsset) {
  return open().saveGuideAsset(asset);
}

/** Queues uploaded assets together with the guide draft whose markdown references them, in one local transaction. */
export function putGuideAssets(assets: readonly GuideAsset[], draft?: Omit<GuideDraft, 'version'>) {
  return open().saveGuideAssets(assets, draft);
}

export function saveGuideDraft(draft: Omit<GuideDraft, 'version'>) {
  return open().saveGuideDraft(draft);
}

export function clearGuideDraft(id: string) {
  return open().clearGuideDraft(id);
}
