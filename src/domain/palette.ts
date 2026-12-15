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

const CLASSIC_HUES: Record<Hue, string> = {white: '#F4F4F4', yellow: '#F2C200', blue: '#2457D6', green: '#1E9E4A', red: '#D8342C', orange: '#F08A00'};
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
  furl: palette('furl', 'furl', {white: '#F9F4EE', yellow: '#E9B143', blue: '#81A7D4', green: '#609A63', red: '#B64545', orange: '#E7894E'}, WESTERN, {
    navy: '#3F5D82', blue: '#5479A2', green: '#4B7D4E', orange: '#B3602D', burnt: '#B3602D', scratch: '#9E5428', red: '#963535',
  }),
  pastel: palette('pastel', 'pastel', {white: '#FFFFFF', yellow: '#FFE652', blue: '#4BA3E3', green: '#4CD080', red: '#FF5E99', orange: '#FF9642'}, WESTERN, {
    navy: '#2F6FA3', blue: '#337BB5', green: '#27874E', orange: '#BC5A0F', burnt: '#BC5A0F', scratch: '#AD5515', red: '#C4356B',
  }),
  'high-contrast': palette('high-contrast', 'high contrast', {white: '#FFFFFF', yellow: '#FFEE00', blue: '#0055FF', green: '#00D632', red: '#D90429', orange: '#FF6A00'}, WESTERN, {
    navy: '#002E99', blue: '#0047D6', green: '#008A20', orange: '#C75000', burnt: '#C75000', scratch: '#AD4600', red: '#B80322',
  }),
  japanese: palette('japanese', 'japanese', CLASSIC_HUES, JAPANESE, CLASSIC_BANNERS),
  retro: palette('retro', 'retro', {white: '#F5F5F0', yellow: '#E6B800', blue: '#003B8E', green: '#007A3D', red: '#A6121F', orange: '#D35400'}, WESTERN, {
    navy: '#00265E', blue: '#003B8E', green: '#007A3D', orange: '#B34700', burnt: '#B34700', scratch: '#993D00', red: '#A6121F',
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
