import {STICKER_FACES, type StickerFace} from '../domain/index.ts';

export function faceSwatchesHtml(pickerId?: string) {
  return STICKER_FACES.map(face => {
    const swatch = `${face}<span class="swatch"></span>`;
    const attrs = `class="face-swatch" data-face="${face}"`;
    return pickerId
      ? `<button type="button" ${attrs} aria-label="${face} sticker color" aria-haspopup="dialog" aria-expanded="false" aria-controls="${pickerId}">${swatch}</button>`
      : `<span ${attrs}>${swatch}</span>`;
  }).join('');
}

export function paintFaceSwatches(row: HTMLElement, color: (face: StickerFace) => string) {
  for (const face of STICKER_FACES)
    row.querySelector<HTMLElement>(`[data-face="${face}"] .swatch`)!.style.backgroundColor = color(face);
}
