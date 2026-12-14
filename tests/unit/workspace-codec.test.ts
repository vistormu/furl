import {expect, test} from 'bun:test';
import {BOX_2X3X4, CUBE_3X3X3, hexColor, STICKER_FACES} from '../../src/domain/index.ts';
import {decodeSyncOp} from '../../src/storage/sync-codec.ts';
import {decodeSyncedWorkspace} from '../../src/storage/workspace-codec.ts';
import {toSynced} from '../../src/storage/workspaces.ts';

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
