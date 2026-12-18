import {expect, test} from 'bun:test';
import * as D from '../../src/domain/index.ts';
import {stickerColorPresets} from '../../src/ui/settings.ts';

for (const puzzle of [D.CUBE_3X3X3, D.BOX_2X3X4.definition, D.BOX_3X4X5.definition]) {
  for (const id of D.PALETTE_IDS) {
    test(`${puzzle.id} sticker presets follow ${id} with two extra colors`, () => {
      const defaults = D.STICKER_FACES.map(face => D.hexColor(puzzle.defaultStickerColors[face]!));
      const expected = id === 'classic' ? defaults : D.STICKER_FACES.map(face => D.PALETTES[id].faces[face]);
      expect(stickerColorPresets(puzzle, D.PALETTES[id])).toEqual([...expected, '#9b55d3', '#e5489b']);
    });
  }
}

test('classic box presets retain their different face assignment', () => {
  expect(stickerColorPresets(D.BOX_2X3X4.definition, D.PALETTES.classic)).not.toEqual(stickerColorPresets(D.CUBE_3X3X3, D.PALETTES.classic));
});
