// Saved named workspaces, kept in localStorage beside (never inside) the synced sequence library.
import {getPuzzle, type Primitive} from '../domain/index.ts';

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
  /** the workspace's own open sequence tabs (opaque to this module) */
  tabState?: unknown;
};

const HEX = /^#[0-9a-f]{6}$/i;
const valid = (w: unknown): w is Workspace => {
  const x = w as Workspace;
  return !!x && typeof x.id === 'string' && typeof x.puzzleId === 'string' && !!getPuzzle(x.puzzleId) && typeof x.name === 'string'
    && typeof x.background === 'string' && HEX.test(x.background) && typeof x.defaultView === 'string'
    && Array.isArray(x.primitives) && x.primitives.every(p => typeof p?.symbol === 'string' && typeof p?.move === 'string');
};

/** Holds the workspaces for this page when localStorage is unavailable or full, so the session keeps working in memory. */
let memory: Workspace[] | null = null;
/** Test hook: forgets the in-memory fallback. */
export const resetWorkspaceMemory = () => { memory = null; };

/** Reads the saved workspaces. A stored envelope from another version is refused (never overwritten): this throws. */
export function loadWorkspaces(): Workspace[] {
  if (memory) return structuredClone(memory);
  let raw: string | null;
  try {
    raw = localStorage.getItem(WORKSPACES_KEY);
  } catch {
    return [];
  }
  if (raw === null) return [];
  let parsed: any;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return []; // unreadable text is not a version we could be protecting
  }
  if (parsed && typeof parsed === 'object' && parsed.version !== 1) throw new Error('unsupported workspace version');
  return Array.isArray(parsed?.workspaces) ? parsed.workspaces.filter(valid) : [];
}

function save(all: Workspace[]) {
  try {
    localStorage.setItem(WORKSPACES_KEY, JSON.stringify({version: 1, workspaces: all}));
    memory = null;
  } catch {
    memory = structuredClone(all);
  }
}

export const getWorkspace = (id: string): Workspace | undefined => loadWorkspaces().find(w => w.id === id);

export const workspaceLibraryKey = (w: Pick<Workspace, 'id' | 'puzzleId' | 'libraryKey'>) => w.libraryKey ?? `${w.puzzleId}:${w.id}`;

export function createWorkspace(input: Omit<Workspace, 'id' | 'tabState'>): Workspace {
  const id = crypto.randomUUID();
  const workspace: Workspace = {...structuredClone(input), id};
  workspace.libraryKey ??= `${workspace.puzzleId}:${id}`;
  save([...loadWorkspaces(), workspace]);
  return workspace;
}

/** Replaces a stored workspace (or restores a deleted one at `index`). */
export function putWorkspace(workspace: Workspace, index?: number) {
  const all = loadWorkspaces();
  const at = all.findIndex(w => w.id === workspace.id);
  if (at >= 0) all[at] = structuredClone(workspace);
  else all.splice(index ?? all.length, 0, structuredClone(workspace));
  save(all);
}

export function deleteWorkspace(id: string): {workspace: Workspace; index: number} | undefined {
  const all = loadWorkspaces();
  const index = all.findIndex(w => w.id === id);
  if (index < 0) return undefined;
  const [workspace] = all.splice(index, 1);
  save(all);
  return {workspace: workspace!, index};
}

export function setTabState(id: string, tabState: unknown) {
  const all = loadWorkspaces();
  const w = all.find(x => x.id === id);
  if (!w) return;
  w.tabState = tabState;
  save(all);
}
