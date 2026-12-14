import {expect, test} from 'bun:test';
import {BOX_2X3X4, CUBE_3X3X3, hexColor, STICKER_FACES} from '../../src/domain/index.ts';
import {decodeSyncOp} from '../../src/storage/sync-codec.ts';
import {decodeSyncedWorkspace} from '../../src/storage/workspace-codec.ts';
import {toSynced} from '../../src/storage/workspaces.ts';
import {addCategory, CATEGORIES_KEY, loadCategoryList, mergeCategories, moveCategory, removeCategory, renameCategory, saveCategoryList} from '../../src/storage/categories.ts';

const workspace = {
  id: 'a89f7c7b-56da-4ed1-b121-3c2d2ecadb21',
  puzzleId: CUBE_3X3X3.id,
  name: CUBE_3X3X3.defaultWorkspaceName,
  background: CUBE_3X3X3.defaultBackground,
  defaultView: CUBE_3X3X3.defaultView,
  primitives: [...CUBE_3X3X3.defaultPrimitives],
};

test('workspace colors encode and decode as sparse, canonical hex overrides', () => {
  const encoded = toSynced({...workspace, stickerColors: {U: '#F2C200', F: '#E5489B'}});
  expect(encoded.stickerColors).toEqual({F: '#e5489b'});
  expect(decodeSyncedWorkspace(JSON.parse(JSON.stringify(encoded)))).toEqual(encoded);
  const op = {table: 'workspaces', kind: 'put', id: crypto.randomUUID(), rowId: encoded.id, fields: encoded} as const;
  expect(decodeSyncOp(op)).toEqual(op);
});

test('workspace colors are omitted when absent, empty, or equal to the puzzle palette', () => {
  for (const stickerColors of [undefined, {}, Object.fromEntries(STICKER_FACES.map(face => [face, hexColor(CUBE_3X3X3.defaultStickerColors[face]!)]))]) {
    const encoded = toSynced({...workspace, stickerColors});
    expect(encoded).not.toHaveProperty('stickerColors');
    expect(decodeSyncedWorkspace({...encoded, stickerColors: {F: '#2457d6'}})).toEqual(encoded);
  }
  const box = {...workspace, puzzleId: BOX_2X3X4.definition.id};
  expect(toSynced({...box, stickerColors: {F: '#d8342c'}})).not.toHaveProperty('stickerColors');
  expect(toSynced({...box, stickerColors: {F: '#2457d6'}}).stickerColors).toEqual({F: '#2457d6'});
});

test('workspace color decoding rejects invalid shapes, keys and values', () => {
  const encoded = toSynced(workspace);
  for (const stickerColors of [null, [], '#ffffff', {f: '#ffffff'}, {X: '#ffffff'}, {F: 'red'}, {F: '#fff'},
    {F: '#12345678'}, {F: '#ffffff\n'}, {F: 1}, {F: null}, {F: undefined}, JSON.parse('{"__proto__":"#ffffff"}')]) {
    expect(() => decodeSyncedWorkspace({...encoded, stickerColors})).toThrow();
  }
});

test('workspace category is optional, trimmed, non-empty and at most 60 characters', () => {
  const encoded = toSynced({...workspace, category: 'speed'});
  expect(encoded.category).toBe('speed');
  expect(decodeSyncedWorkspace(encoded)).toEqual(encoded);
  expect(toSynced(workspace)).not.toHaveProperty('category');
  expect(decodeSyncedWorkspace(toSynced(workspace))).not.toHaveProperty('category');
  expect(decodeSyncedWorkspace({...encoded, category: 'x'.repeat(60)}).category).toHaveLength(60);
  for (const category of [undefined, null, '', ' ', ' speed', 'speed ', 'x'.repeat(61), 3, []])
    expect(() => decodeSyncedWorkspace({...encoded, category})).toThrow();
  expect(() => toSynced({...workspace, category: ''})).toThrow();
});

test('category helpers create, rename, reorder, delete and merge', () => {
  expect(addCategory([], '  one ')).toEqual(['one']);
  expect(addCategory(['one'], 'ONE')).toEqual(['one']);
  expect(addCategory(['one'], '  ')).toEqual(['one']);
  expect(addCategory([], 'x'.repeat(61))).toEqual([]);
  expect(renameCategory(['a', 'b'], 'a', 'c')).toEqual(['c', 'b']);
  expect(renameCategory(['a', 'b'], 'a', 'b')).toEqual(['a', 'b']);
  expect(renameCategory(['a', 'b'], 'a', ' ')).toEqual(['a', 'b']);
  expect(moveCategory(['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b']);
  expect(moveCategory(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c']);
  expect(moveCategory(['a', 'b', 'c'], 'c', 1)).toEqual(['a', 'b', 'c']);
  expect(removeCategory(['a', 'b'], 'a')).toEqual(['b']);
  expect(mergeCategories(['b', 'a'], [{category: 'c'}, {}, {category: 'a'}, {category: 'c'}])).toEqual(['b', 'a', 'c']);
  expect(mergeCategories(['Speed'], [{category: 'speed'}, {category: 'Uncategorized'}])).toEqual(['Speed']);
  expect(addCategory([], 'UnCategorized')).toEqual([]);
  expect(renameCategory(['a'], 'a', 'uncategorized')).toEqual(['a']);
  expect(renameCategory(['Speed', 'b'], 'speed', 'Fast')).toEqual(['Fast', 'b']);
  expect(moveCategory(['a', 'Speed'], 'speed', -1)).toEqual(['Speed', 'a']);
  expect(removeCategory(['a', 'Speed'], 'speed')).toEqual(['a']);
});

test('category list persists in localStorage and falls back to memory', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  try {
  const store = new Map<string, string>();
  let fail = false;
  (globalThis as any).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { if (fail) throw new Error('quota'); store.set(k, v); },
  };
  saveCategoryList(['a', ' b ', 'a', '']);
  expect(JSON.parse(store.get(CATEGORIES_KEY)!)).toEqual(['a', 'b']);
  expect(loadCategoryList()).toEqual(['a', 'b']);
  fail = true;
  saveCategoryList(['z']);
  expect(loadCategoryList()).toEqual(['z']);
  fail = false;
  saveCategoryList(['y']);
  expect(loadCategoryList()).toEqual(['y']);
  store.set(CATEGORIES_KEY, '{bad');
  expect(loadCategoryList()).toEqual([]);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original); else delete (globalThis as any).localStorage;
  }
});

test('category list survives a throwing localStorage getter and failing writes', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  try {
    Object.defineProperty(globalThis, 'localStorage', {configurable: true, get() { throw new Error('denied'); }});
    expect(loadCategoryList()).toEqual([]);
    saveCategoryList(['a', 'b']);
    expect(loadCategoryList()).toEqual(['a', 'b']);
    saveCategoryList(removeCategory(loadCategoryList(), 'a'));
    expect(loadCategoryList()).toEqual(['b']);
    saveCategoryList([]);
    expect(loadCategoryList()).toEqual([]);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original); else delete (globalThis as any).localStorage;
  }
  try {
  const store = new Map<string, string>();
  (globalThis as any).localStorage = {getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }};
  saveCategoryList(['ok']);
  expect(loadCategoryList()).toEqual(['ok']);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original); else delete (globalThis as any).localStorage;
  }
});
