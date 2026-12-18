// workspace session memory: transient view state per workspace, kept while the page lives and gone on reload
import {PLAYBACK_SPEEDS} from '../domain/playback.ts';

export type TabPosition = {cursor: number; inverse: boolean; mirror: string | null; simplify: string | null};
export type WorkspaceSession = {
  /** per open sequence tab (the active one included, saved when the workspace unmounts) */
  positions: Map<string, TabPosition>;
  analytics: boolean;
  speedIndex: number;
  selected: string | null;
  /** camera pose with the default view it was taken under; a changed default view drops it */
  camera: {snapshot: number[]; view: string} | null;
};

const sessions = new Map<string, WorkspaceSession>();

export const recallSession = (id: string): WorkspaceSession | undefined => sessions.get(id);
export const rememberSession = (id: string, session: WorkspaceSession) => { sessions.set(id, session); };
export const forgetSession = (id: string) => { sessions.delete(id); };

export const clampCursor = (cursor: number, length: number) =>
  Number.isFinite(cursor) ? Math.max(0, Math.min(Math.floor(cursor), Math.max(0, length))) : 0;

export const validSpeedIndex = (index: number) =>
  Number.isInteger(index) && index >= 0 && index < PLAYBACK_SPEEDS.length ? index : null;

/** a pose is usable when it holds finite position and up vectors and the default view has not changed */
export const usableCamera = (camera: WorkspaceSession['camera'], view: string): number[] | null =>
  camera && camera.view === view && camera.snapshot.length >= 6 && camera.snapshot.slice(0, 6).every(Number.isFinite)
    && Math.hypot(...camera.snapshot.slice(0, 3)) > 0 && Math.hypot(...camera.snapshot.slice(3, 6)) > 0
    ? camera.snapshot : null;

/** positions of sequence tabs that are still open; positions of deleted tabs are dropped */
export const prunePositions = (positions: ReadonlyMap<string, TabPosition>, openIds: Iterable<string>) => {
  const open = new Set(openIds);
  return new Map([...positions].filter(([id]) => open.has(id)));
};
