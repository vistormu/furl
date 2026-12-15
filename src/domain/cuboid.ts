// Shared helpers for orthogonal cuboid puzzles (3×3×3, 3×3×2, 2×2×2, 4×4×4, ...):
// face colors, canonical views, sticker metadata, and generic orbit cycle/orientation analysis.
import type {OrbitState} from './puzzle3x3.ts';
import {paletteFaceColor} from './palette.ts';
import type {PuzzleAnalysis, PuzzleCycle, PuzzlePieceEffect, PuzzleState, PuzzleView, StickerMeta} from './puzzles.ts';

/** Standard sticker colors: yellow up, blue front, red right, white down, green back, orange left. */
export const CUBOID_STICKER_COLORS: Readonly<Record<string, number>> = Object.freeze({
  U: 0xf2c200, F: 0x2457d6, R: 0xd8342c, D: 0xf4f4f4, B: 0x1e9e4a, L: 0xf08a00,
});

export const hexColor = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;

export const STICKER_FACES = ['U', 'D', 'F', 'B', 'R', 'L'] as const;
export type StickerFace = (typeof STICKER_FACES)[number];
export type StickerColors = Partial<Record<StickerFace, string>>;

export function isStickerFace(face: string): face is StickerFace {
  return STICKER_FACES.some(key => key === face);
}

/** A workspace override wins, then the active global palette preset, then the puzzle's own colour. */
export function resolveStickerColor(face: string, fallback: string, overrides?: StickerColors): string {
  return isStickerFace(face) ? overrides?.[face] ?? paletteFaceColor(face) ?? fallback : fallback;
}

/** Keep only overridden faces, in a stable order and spelling. */
export function normalizeStickerColors(overrides: StickerColors | undefined, defaults?: Readonly<Record<string, number>>): StickerColors | undefined {
  const colors: StickerColors = {};
  for (const face of STICKER_FACES) {
    const color = overrides?.[face]?.toLowerCase();
    const defaultColor = defaults?.[face];
    if (color && (defaultColor === undefined || color !== hexColor(defaultColor))) colors[face] = color;
  }
  return Object.keys(colors).length ? colors : undefined;
}

export const CUBOID_VIEWS: readonly PuzzleView[] = Object.freeze([
  {id: 'iso-ufr', label: 'isometric (UFR)', direction: [1, 1, 1]},
  {id: 'iso-ufl', label: 'isometric (UFL)', direction: [-1, 1, 1]},
  {id: 'iso-ubr', label: 'isometric (UBR)', direction: [1, 1, -1]},
  {id: 'iso-ubl', label: 'isometric (UBL)', direction: [-1, 1, -1]},
  {id: 'iso-dfr', label: 'isometric (DFR)', direction: [1, -1, 1]},
  {id: 'iso-dfl', label: 'isometric (DFL)', direction: [-1, -1, 1]},
  {id: 'iso-dbr', label: 'isometric (DBR)', direction: [1, -1, -1]},
  {id: 'iso-dbl', label: 'isometric (DBL)', direction: [-1, -1, -1]},
  {id: 'front', label: 'front face', direction: [0, 0, 1]},
  {id: 'back', label: 'back face', direction: [0, 0, -1]},
  {id: 'right', label: 'right face', direction: [1, 0, 0]},
  {id: 'left', label: 'left face', direction: [-1, 0, 0]},
  {id: 'top', label: 'top face', direction: [0, 1, 0]},
  {id: 'bottom', label: 'bottom face', direction: [0, -1, 0]},
]);

export type GenericPieceInfo = {
  readonly id: string;
  readonly orbit: string;
  readonly kind: string;
  readonly index: number;
  readonly coordinates: readonly [number, number, number];
  readonly faces: string;
};

/** Builds a `describeSticker` function from a puzzle's piece map and face-color table. */
export function makeStickerDescriber(
  pieceById: ReadonlyMap<string, GenericPieceInfo>,
  colors: Readonly<Record<string, number>> = CUBOID_STICKER_COLORS,
): (id: string) => StickerMeta | null {
  return (id: string) => {
    const at = id.lastIndexOf('/');
    if (at < 0) return null;
    const pieceId = id.slice(0, at);
    const face = id.slice(at + 1);
    const info = pieceById.get(pieceId);
    if (!info || face.length !== 1 || !info.faces.includes(face)) return null;
    return {
      id,
      pieceId,
      face,
      colorHex: hexColor(colors[face] ?? 0xcccccc),
      ariaLabel: `${face} sticker of ${info.faces}`,
    };
  };
}

export type OrbitDescriptor = {
  readonly name: string;
  readonly kind: string;
  readonly count: number;
  readonly orientationWidth: number;
  readonly changes: readonly string[];
};

/**
 * Generic exact cycle and orientation-change analysis for any orbit-based puzzle state.
 * Directed cycle `[a_0, a_1, ..., a_{k-1}]` means the piece starting at slot `a_i` ends at slot `a_{i+1}`.
 */
export function analyzeOrbits(state: PuzzleState, orbits: readonly OrbitDescriptor[]): PuzzleAnalysis {
  const cycles: PuzzleCycle[] = [];
  const affected: PuzzlePieceEffect[] = [];
  const orientationChanges: PuzzlePieceEffect[] = [];

  for (const desc of orbits) {
    const data: OrbitState = state[desc.name]!;
    // pieceToSlot[piece] = slot where `piece` currently sits
    const pieceToSlot = new Array<number>(desc.count);
    for (let slot = 0; slot < desc.count; slot++) pieceToSlot[data.pieces[slot]!] = slot;

    // Decompose permutation into directed cycles of length >= 2
    const seen = new Array<boolean>(desc.count).fill(false);
    for (let start = 0; start < desc.count; start++) {
      if (seen[start] || pieceToSlot[start] === start) continue;
      const cycle: number[] = [];
      let cur = start;
      while (!seen[cur]) {
        seen[cur] = true;
        cycle.push(cur);
        cur = pieceToSlot[cur]!;
      }
      if (cycle.length >= 2) cycles.push({orbit: desc.name, cycle});
    }

    for (let index = 0; index < desc.count; index++) {
      const slot = pieceToSlot[index]!;
      const orientation = data.orientation[slot]!;
      const moved = slot !== index;
      if (!moved && orientation === 0) continue;
      const effect: PuzzlePieceEffect = {
        id: `${desc.name}:${index}`,
        orbit: desc.name,
        kind: desc.kind,
        index,
        slot,
        moved,
        orientation,
        change: desc.changes[orientation] ?? 'none',
      };
      affected.push(effect);
      if (orientation !== 0) orientationChanges.push(effect);
    }
  }

  return {
    identity: affected.length === 0,
    cycles,
    affected,
    orientationChanges,
  };
}
