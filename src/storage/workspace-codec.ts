import {getPuzzle} from '../domain/builtin.ts';
import {isStickerFace, normalizeStickerColors, type StickerColors} from '../domain/cuboid.ts';
import type {Primitive} from '../domain/puzzles.ts';
import {puzzleKey, uuid} from './codec.ts';

export type SyncedWorkspace = {
  id: string;
  puzzleId: string;
  name: string;
  background: string;
  stickerColors?: StickerColors;
  /** sticker id to label; omitted when the workspace has none */
  stickerLabels?: Record<string, string>;
  category?: string;
  defaultView: string;
  primitives: Primitive[];
  libraryKey: string;
};

export type WorkspaceOperation =
  | {version: 1; kind: 'put'; workspace: SyncedWorkspace}
  | {version: 1; kind: 'delete'; id: string};

export type WorkspaceRecord = {
  id: string;
  revision: number;
  deleted: boolean;
  workspace: SyncedWorkspace | null;
};

export type WorkspaceSnapshot = {
  version: 1;
  revision: number;
  records: WorkspaceRecord[];
};

const HEX = /^#[0-9a-f]{6}$/i;
export const MAX_STICKER_LABELS = 512;
export const MAX_STICKER_LABEL_LENGTH = 256;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
/** `<piece id>/<face>`: no whitespace, one slash */
const STICKER_ID = /^[^\s/]{1,60}\/[^\s/]{1,3}$/;

/** Sticker labels in a stable key order with empty labels dropped; undefined when none remain. Reads own data properties only. */
export function normalizeStickerLabels(raw: unknown): Record<string, string> | undefined {
  const source = object(raw);
  const ids = Object.keys(source);
  if (ids.length > MAX_STICKER_LABELS) throw new Error('too many sticker labels');
  const labels: Record<string, string> = {};
  for (const id of ids.sort()) {
    const property = Object.getOwnPropertyDescriptor(source, id);
    const label: unknown = property && 'value' in property ? property.value : undefined;
    if (FORBIDDEN_KEYS.has(id) || !STICKER_ID.test(id) || typeof label !== 'string' || label.length > MAX_STICKER_LABEL_LENGTH)
      throw new Error('invalid sticker label');
    if (label) labels[id] = label;
  }
  return Object.keys(labels).length ? labels : undefined;
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype)
    throw new Error('invalid object');
  return value as Record<string, unknown>;
}

function fields(value: Record<string, unknown>, names: string[]) {
  if (Object.keys(value).sort().join(',') !== names.sort().join(',')) throw new Error('invalid fields');
}

function revision(value: unknown): asserts value is number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error('invalid revision');
}

export function decodeSyncedWorkspace(raw: unknown, known = true): SyncedWorkspace {
  const w = object(raw);
  const keys = ['id', 'puzzleId', 'name', 'background', 'defaultView', 'primitives', 'libraryKey'];
  if (Object.hasOwn(w, 'stickerColors')) keys.push('stickerColors');
  if (Object.hasOwn(w, 'category')) keys.push('category');
  if (Object.hasOwn(w, 'stickerLabels')) keys.push('stickerLabels');
  fields(w, keys);
  uuid(w.id);
  if (typeof w.puzzleId !== 'string') throw new Error('unsupported puzzle');
  const puzzle = getPuzzle(w.puzzleId);
  if (known && !puzzle) throw new Error('unsupported puzzle');
  if (typeof w.name !== 'string' || !w.name.length || w.name.length > 512) throw new Error('invalid workspace name');
  if (typeof w.background !== 'string' || !HEX.test(w.background)) throw new Error('invalid workspace background');
  const colors: StickerColors = {};
  if (Object.hasOwn(w, 'stickerColors')) {
    for (const [face, color] of Object.entries(object(w.stickerColors))) {
      if (!isStickerFace(face) || typeof color !== 'string' || color.length !== 7 || !HEX.test(color))
        throw new Error('invalid sticker color');
      colors[face] = color;
    }
  }
  const stickerColors = normalizeStickerColors(colors, puzzle?.defaultStickerColors);
  if (Object.hasOwn(w, 'category') && (typeof w.category !== 'string' || w.category !== w.category.trim() || !w.category.length || w.category.length > 60))
    throw new Error('invalid workspace category');
  const category = Object.hasOwn(w, 'category') ? (w.category as string) : undefined;
  const stickerLabels = Object.hasOwn(w, 'stickerLabels') ? normalizeStickerLabels(w.stickerLabels) : undefined;
  if (typeof w.defaultView !== 'string' || !w.defaultView.length || w.defaultView.length > 64) throw new Error('invalid workspace view');
  if (!Array.isArray(w.primitives) || w.primitives.length > 100) throw new Error('invalid workspace primitives');
  const primitives: Primitive[] = [];
  for (const rawPrim of w.primitives) {
    const p = object(rawPrim);
    fields(p, ['symbol', 'move']);
    if (typeof p.symbol !== 'string' || !p.symbol.length || p.symbol.length > 64) throw new Error('invalid primitive symbol');
    if (typeof p.move !== 'string' || !p.move.length || p.move.length > 64) throw new Error('invalid primitive move');
    primitives.push({symbol: p.symbol, move: p.move});
  }
  puzzleKey(w.libraryKey, known);
  if (w.libraryKey.split(':')[0] !== w.puzzleId || (known && w.libraryKey !== w.puzzleId && w.libraryKey !== `${w.puzzleId}:${w.id}`))
    throw new Error('mismatched workspace library key');
  return {
    id: w.id,
    puzzleId: w.puzzleId,
    name: w.name,
    background: w.background,
    ...(stickerColors && {stickerColors}),
    ...(stickerLabels && {stickerLabels}),
    ...(category !== undefined && {category}),
    defaultView: w.defaultView,
    primitives,
    libraryKey: w.libraryKey,
  };
}

export function decodeWorkspaceOperation(raw: unknown, known = true): WorkspaceOperation {
  const o = object(raw);
  if (o.version !== 1) throw new Error('unsupported workspace sync version');
  if (o.kind === 'put') {
    fields(o, ['version', 'kind', 'workspace']);
    return {version: 1, kind: 'put', workspace: decodeSyncedWorkspace(o.workspace, known)};
  }
  if (o.kind === 'delete') {
    fields(o, ['version', 'kind', 'id']);
    uuid(o.id);
    return {version: 1, kind: 'delete', id: o.id};
  }
  throw new Error('invalid workspace operation');
}

export function decodeWorkspaceSnapshot(raw: unknown): WorkspaceSnapshot {
  const s = object(raw);
  fields(s, ['version', 'revision', 'records']);
  if (s.version !== 1) throw new Error('unsupported workspace sync version');
  revision(s.revision);
  if (!Array.isArray(s.records) || s.records.length > 1000) throw new Error('workspace snapshot envelope');
  const ids = new Set<string>();
  const records: WorkspaceRecord[] = [];
  for (const rawRecord of s.records) {
    const r = object(rawRecord);
    fields(r, ['id', 'revision', 'deleted', 'workspace']);
    uuid(r.id);
    revision(r.revision);
    if (r.revision > s.revision || typeof r.deleted !== 'boolean' || ids.has(r.id)) throw new Error('invalid workspace record');
    ids.add(r.id);
    if (r.deleted) {
      if (r.workspace !== null) throw new Error('invalid workspace tombstone');
      records.push({id: r.id, revision: r.revision, deleted: true, workspace: null});
    } else {
      const ws = decodeSyncedWorkspace(r.workspace, false);
      if (ws.id !== r.id) throw new Error('mismatched workspace id');
      records.push({id: r.id, revision: r.revision, deleted: false, workspace: ws});
    }
  }
  return {version: 1, revision: s.revision, records};
}
