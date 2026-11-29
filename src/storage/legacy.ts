// v0.1.0 kept one library per puzzle (entries with `puzzle: "3x3x3"`), one open-tab list (`furl.tabs.v1`) and no workspaces.
// Those sequences must stay reachable: they move into one migrated workspace that keeps the bare puzzle key.
import {PUZZLES} from '../domain/index.ts';
import type {StorageClient} from './client';
import {createWorkspace, loadWorkspaces, putWorkspace, workspaceLibraryKey} from './workspaces.ts';

const LEGACY_TABS_KEY = 'furl.tabs.v1';

/** Creates the migrated workspace of each puzzle that has bare-key sequences or a bare-key draft and no workspace owning them yet. Returns the ones created. */
export async function ensureLegacyWorkspaces(storage: StorageClient): Promise<string[]> {
  const created: string[] = [];
  let local;
  let workspaces;
  try {
    local = await storage.read();
    workspaces = loadWorkspaces();
  } catch {
    return created;
  }
  for (const puzzle of PUZZLES) {
    const bare = (key: string) => key === puzzle.id;
    const used = local.records.some(r => !r.deleted && bare(r.puzzle))
      || local.outbox.some(o => o.operation.kind === 'put' && bare(o.operation.entry.puzzle))
      || (local.draft !== null && bare(local.draft.entry.puzzle));
    if (!used || workspaces.some(w => w.puzzleId === puzzle.id && bare(workspaceLibraryKey(w)))) continue;
    let tabState: unknown;
    try {
      tabState = JSON.parse(localStorage.getItem(LEGACY_TABS_KEY) ?? 'null') ?? undefined;
    } catch { /* unreadable legacy tabs are simply not carried over */ }
    const workspace = createWorkspace({
      puzzleId: puzzle.id, name: puzzle.name, background: puzzle.defaultBackground, defaultView: puzzle.defaultView,
      primitives: structuredClone([...puzzle.defaultPrimitives]), libraryKey: puzzle.id,
    });
    if (tabState !== undefined) putWorkspace({...workspace, tabState});
    created.push(workspace.id);
    workspaces = loadWorkspaces();
  }
  return created;
}
