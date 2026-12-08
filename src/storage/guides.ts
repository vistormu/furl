import type {StorageClient} from './client.ts';
import {decodeGuide, type GuideDraft, type GuideRecord} from './guide-codec.ts';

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

export function putGuide(guide: GuideRecord) {
  return open().saveGuide(guide);
}

export function deleteGuide(id: string) {
  return open().deleteGuide(id);
}

export function saveGuideDraft(draft: Omit<GuideDraft, 'version'>) {
  return open().saveGuideDraft(draft);
}

export function clearGuideDraft(id: string) {
  return open().clearGuideDraft(id);
}
