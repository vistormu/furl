// v0.1.0 stored bare-puzzle libraries and one device-local tab list.
import {PUZZLES} from '../domain/index.ts';
import type {StorageClient} from './client';
import {setTabState, toSynced, publishWorkspaces} from './workspaces.ts';

export async function ensureLegacyWorkspaces(storage: StorageClient): Promise<string[]> {
  const created: string[] = [];
  const local = await storage.read();
  for (const puzzle of PUZZLES) {
    const bare = (key: string) => key === puzzle.id;
    const used = local.records.some(r => !r.deleted && bare(r.puzzle))
      || local.outbox.some(o => o.status !== 'rejected' && o.operation.kind === 'put' && bare(o.operation.entry.puzzle))
      || (local.draft !== null && bare(local.draft.entry.puzzle));
    if (!used) continue;

    const workspace = toSynced({
      id:crypto.randomUUID(), puzzleId:puzzle.id, name:puzzle.name, background:puzzle.defaultBackground,
      defaultView:puzzle.defaultView, primitives:[...puzzle.defaultPrimitives], libraryKey:puzzle.id,
    });
    if (!await storage.writeWorkspace(workspace.id, workspace, undefined, true)) continue;
    try {
      const tabs = localStorage.getItem('furl.tabs.v1');
      if (tabs !== null) setTabState(workspace.id, JSON.parse(tabs));
    } catch { /* unreadable legacy tabs are left for local recovery */ }
    created.push(workspace.id);
  }
  if (created.length) publishWorkspaces(storage);
  return created;
}
