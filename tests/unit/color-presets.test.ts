import {expect, test} from 'bun:test';
import * as D from '../../src/domain/index.ts';
import {stickerColorPresets} from '../../src/ui/settings.ts';
import {chromium} from 'playwright';
import {PRESET_BACKGROUNDS} from '../../src/ui/colors.ts';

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

test('palette changes preserve background presets and close sticker pickers without stealing focus', async () => {
  const build = await Bun.build({
    entrypoints: ['picker-test'], target: 'browser',
    plugins: [{name: 'picker-test', setup(builder) {
      builder.onResolve({filter: /^picker-test$/}, () => ({path: 'picker-test', namespace: 'test'}));
      builder.onLoad({filter: /.*/, namespace: 'test'}, () => ({loader: 'ts', resolveDir: process.cwd(), contents: `
        import {mountSettings} from './src/ui/settings.ts';
        import * as D from './src/domain/index.ts';
        const renderer = {setCameraView() {}, setStickerColors() {}, setState() {}, dispose() {}};
        window.disposePicker = mountSettings({root: document.querySelector('#root')}, {
          mode: 'setup', puzzle: {...D.CUBE_3X3X3, createRenderer: () => renderer}
        });
        window.changePalette = D.setActivePalette;
      `}));
    }}],
  });
  expect(build.success).toBe(true);
  const browser = await chromium.launch({headless: true});
  try {
    const page = await browser.newPage();
    await page.setContent('<div id="root"></div>');
    await page.addScriptTag({type: 'module', content: await build.outputs[0]!.text()});
    const background = page.locator('.color-trigger');
    const sticker = page.locator('[data-face="U"]');
    const picker = page.locator('#workspace-picker');
    const changePalette = (id: D.PaletteId) => page.evaluate(id => (window as any).changePalette(id), id);
    await background.click();
    for (const id of D.PALETTE_IDS) {
      await changePalette(id);
      expect(await picker.isHidden()).toBe(false);
      expect(await background.getAttribute('aria-expanded')).toBe('true');
      expect(await picker.locator('.preset').evaluateAll(els => els.map(e => (e as HTMLElement).dataset.color))).toEqual([...PRESET_BACKGROUNDS]);
    }
    await sticker.click();
    expect(await picker.isHidden()).toBe(false);
    expect(await sticker.getAttribute('aria-expanded')).toBe('true');
    // Programmatic focus leaves the picker open, as when sync arrives during keyboard use.
    await page.locator('#ws-name').focus();
    await changePalette('pastel');
    expect(await picker.isHidden()).toBe(true);
    expect(await sticker.getAttribute('aria-expanded')).toBe('false');
    expect(await page.locator('#ws-name').evaluate(e => document.activeElement === e)).toBe(true);
    await page.evaluate(() => (window as any).disposePicker());
  } finally { await browser.close(); }
});
