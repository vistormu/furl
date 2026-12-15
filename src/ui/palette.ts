// The global cube palette: the `/settings` box that picks a preset, and the CSS tokens that carry it to banners and the sticker strip.
import * as D from '../domain/index.ts';
import {SETTINGS_ID, type StorageClient} from '../storage/index.ts';
import {faceSwatchesHtml, paintFaceSwatches} from './face-swatches.ts';
import {mountDropdown} from './dropdown.ts';

/** Writes the active preset's sticker and banner tokens onto `target` (the document root by default). */
export function applyPaletteCss(target: HTMLElement = document.documentElement) {
  for (const [name, value] of Object.entries(D.paletteCss(D.activePalette()))) target.style.setProperty(name, value);
  target.dataset.palette = D.activePalette().id;
}

/** Follows the synced settings row: the stored preset becomes active on open and whenever a sync or another tab changes it. */
export function bindPalette(storage: StorageClient) {
  const follow = () => { D.setActivePalette(storage.settingsSnapshot?.palette); };
  storage.onSettingsChanged = follow;
  follow();
  applyPaletteCss();
  return D.onPaletteChanged(() => applyPaletteCss());
}

export function mountPaletteBox(root: HTMLElement, storage: StorageClient) {
  const section = document.createElement('section');
  section.className = 'box palette-box';
  section.setAttribute('aria-label', 'cube palette');
  section.innerHTML = `<h2>cube palette</h2><div class="box-body">
    <div class="field-row palette-row">
      <label class="field-label" for="palette-select">preset</label>
      <button id="palette-select"></button>
      </div>
    <div class="field-row sticker-row">
      <span class="field-label">stickers</span>
      <span class="face-swatches" role="img" data-testid="palette-preview">${faceSwatchesHtml()}</span>
    </div></div>`;
  root.append(section);
  const preview = section.querySelector<HTMLElement>('.face-swatches')!;
  const select = mountDropdown(section.querySelector<HTMLButtonElement>('#palette-select')!,
    D.PALETTE_IDS.map(id => ({value: id, label: D.PALETTES[id].label})));
  const show = () => {
    const palette = D.activePalette();
    select.value = palette.id;
    paintFaceSwatches(preview, face => palette.faces[face]);
    preview.setAttribute('aria-label', `${palette.label} palette: ${D.STICKER_FACES.map(f => `${f} ${palette.faces[f]}`).join(', ')}`);
  };
  select.onchange = () => {
    D.setActivePalette(select.value);
    void storage.saveSettings({id: SETTINGS_ID, palette: select.value}).catch(() => {});
  };
  show();
  const stop = D.onPaletteChanged(show);
  return () => { stop(); select.dispose(); };
}
