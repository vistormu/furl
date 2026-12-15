// Global sticker palette presets. A preset colours every puzzle face that a workspace has not customized, the top sticker strip
// and the window banners. Per-workspace `stickerColors` still win over the active preset.
import type {StickerFace} from './cuboid.ts';

export const PALETTE_IDS = ['classic', 'furl', 'pastel', 'high-contrast', 'japanese', 'retro'] as const;
export type PaletteId = (typeof PALETTE_IDS)[number];
export const DEFAULT_PALETTE: PaletteId = 'classic';

export type Hue = 'white' | 'yellow' | 'blue' | 'green' | 'red' | 'orange';
export const HUES: readonly Hue[] = ['red', 'orange', 'yellow', 'green', 'blue', 'white'];
export type BannerTone = 'navy' | 'blue' | 'green' | 'orange' | 'burnt' | 'scratch' | 'red';
export const BANNER_TONES: readonly BannerTone[] = ['navy', 'blue', 'green', 'orange', 'burnt', 'scratch', 'red'];

export type Palette = {
  readonly id: PaletteId;
  readonly label: string;
  /** sticker colour of each face */
  readonly faces: Readonly<Record<StickerFace, string>>;
  /** window banner backgrounds, all readable under `bannerText` */
  readonly banners: Readonly<Record<BannerTone, string>>;
  readonly bannerText: string;
};

const WESTERN: Readonly<Record<StickerFace, Hue>> = {U: 'yellow', D: 'white', F: 'blue', B: 'green', R: 'red', L: 'orange'};
const JAPANESE: Readonly<Record<StickerFace, Hue>> = {U: 'white', D: 'blue', F: 'red', B: 'orange', R: 'green', L: 'yellow'};

const CLASSIC_HUES: Record<Hue, string> = {white: '#f4f4f4', yellow: '#f2c200', blue: '#2457d6', green: '#1e9e4a', red: '#d8342c', orange: '#f08a00'};
const CLASSIC_BANNERS: Record<BannerTone, string> = {
  navy: '#1b2a5c', blue: '#2457d6', green: '#1e9e4a', orange: '#f08a00', burnt: '#e0701a', scratch: '#b35400', red: '#c22e27',
};

function palette(id: PaletteId, label: string, hues: Record<Hue, string>, scheme: Readonly<Record<StickerFace, Hue>>,
    banners: Record<BannerTone, string>, bannerText = '#ffffff'): Palette {
  const faces = Object.fromEntries(Object.entries(scheme).map(([face, hue]) => [face, hues[hue]])) as Record<StickerFace, string>;
  return Object.freeze({id, label, faces: Object.freeze(faces), banners: Object.freeze(banners), bannerText});
}

export const PALETTES: Readonly<Record<PaletteId, Palette>> = Object.freeze({
  classic: palette('classic', 'classic', CLASSIC_HUES, WESTERN, CLASSIC_BANNERS),
  furl: palette('furl', 'furl', {white: '#fbf6e8', yellow: '#ffc928', blue: '#1f3d99', green: '#11915a', red: '#c4122f', orange: '#d9601a'}, WESTERN, {
    navy: '#14214a', blue: '#1f3d99', green: '#0d7a4b', orange: '#b04a0e', burnt: '#a8460f', scratch: '#9a3f0c', red: '#a50f28',
  }),
  pastel: palette('pastel', 'pastel', {white: '#fdfbf5', yellow: '#fbe49a', blue: '#a7c4ee', green: '#a8dcb6', red: '#f2a5a2', orange: '#f8c595'}, WESTERN, {
    navy: '#c9cfe8', blue: '#bcd3f2', green: '#c3e6cc', orange: '#f9d6b3', burnt: '#f6c9a6', scratch: '#f2bf9a', red: '#f4c0bd',
  }, '#1a1a2e'),
  'high-contrast': palette('high-contrast', 'high contrast', {white: '#ffffff', yellow: '#f0e442', blue: '#0072b2', green: '#009e73', red: '#d55e00', orange: '#cc79a7'}, WESTERN, {
    navy: '#000000', blue: '#005a8c', green: '#00664a', orange: '#8a3d00', burnt: '#8a3d00', scratch: '#7a3600', red: '#a3300a',
  }),
  japanese: palette('japanese', 'japanese', CLASSIC_HUES, JAPANESE, CLASSIC_BANNERS),
  retro: palette('retro', 'retro', {white: '#e8e0cc', yellow: '#d9b54a', blue: '#4a6a9a', green: '#5f8a5a', red: '#b04a3c', orange: '#c97c3a'}, WESTERN, {
    navy: '#33395a', blue: '#405d88', green: '#4d6e48', orange: '#8f5427', burnt: '#8a4f24', scratch: '#7d4520', red: '#94392e',
  }),
});

export const isPaletteId = (value: unknown): value is PaletteId => PALETTE_IDS.some(id => id === value);

let active: PaletteId = DEFAULT_PALETTE;
const listeners = new Set<(id: PaletteId) => void>();

export const activePalette = (): Palette => PALETTES[active];

/** Unknown ids (from a newer client) fall back to `classic`. */
export function setActivePalette(id: unknown): boolean {
  const next = isPaletteId(id) ? id : DEFAULT_PALETTE;
  if (next === active) return false;
  active = next;
  listeners.forEach(fn => fn(next));
  return true;
}

export function onPaletteChanged(listener: (id: PaletteId) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The active preset's colour for a face, or undefined under `classic` so each puzzle keeps its own defaults. */
export function paletteFaceColor(face: StickerFace): string | undefined {
  return active === DEFAULT_PALETTE ? undefined : PALETTES[active].faces[face];
}

/** The colour of a hue in a preset, read from the face that wears it. */
export function paletteHue(p: Palette, hue: Hue): string {
  const scheme = p.id === 'japanese' ? JAPANESE : WESTERN;
  const face = (Object.keys(scheme) as StickerFace[]).find(f => scheme[f] === hue)!;
  return p.faces[face];
}

/** CSS custom properties for the top sticker strip and the window banners. */
export function paletteCss(p: Palette): Record<string, string> {
  const css: Record<string, string> = {'--banner-text': p.bannerText};
  for (const hue of HUES) css[`--palette-${hue}`] = paletteHue(p, hue);
  for (const tone of BANNER_TONES) css[`--banner-${tone}`] = p.banners[tone];
  return css;
}

/** WCAG contrast ratio of two six-digit hex colours. */
export function contrastRatio(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map(i => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
