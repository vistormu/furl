// The global cube palette: the `/settings` box that picks a preset, and the CSS tokens that carry it to banners and the sticker strip.
import * as D from '../domain/index.ts';
import {SETTINGS_ID, type StorageClient} from '../storage/index.ts';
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

/** One swatch per face, lettered so the preview does not rely on colour alone. */
function previewHtml(palette: D.Palette) {
  return D.STICKER_FACES.map(face =>
    `<span class="palette-swatch" data-face="${face}" style="background:${palette.faces[face]}"><span>${face}</span></span>`).join('');
}

export function mountPaletteBox(root: HTMLElement, storage: StorageClient) {
  const section = document.createElement('section');
  section.className = 'box palette-box';
  section.setAttribute('aria-label', 'cube palette');
  section.innerHTML = `<h2>cube palette</h2><div class="box-body">
    <div class="field-row palette-row">
      <label class="field-label" for="palette-select">preset</label>
      <button id="palette-select"></button>
      <span class="palette-preview" role="img" data-testid="palette-preview"></span>
    </div></div>`;
  root.append(section);
  const preview = section.querySelector<HTMLElement>('.palette-preview')!;
  const select = mountDropdown(section.querySelector<HTMLButtonElement>('#palette-select')!,
    D.PALETTE_IDS.map(id => ({value: id, label: D.PALETTES[id].label})));
  const show = () => {
    const palette = D.activePalette();
    select.value = palette.id;
    preview.innerHTML = previewHtml(palette);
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
