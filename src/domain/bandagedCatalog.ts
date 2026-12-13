// Every built-in bandaged 3×3×3 preset. Each entry is a block list for `createBandaged3x3`; adding a preset is one entry here
// (its renderer is registered in a loop in `src/renderer/index.ts`).
import {cornerFrontViews, createBandaged3x3, registerBandaged3x3, type Bandaged3x3Puzzle} from './bandaged3x3.ts';

/**
 * Meffert's / DIY-kit Pocket Cube: seen from the UFR corner it looks like a 2×2×2. Singletons: corners UFR and DBL, edges UF, UR, FR,
 * centres U, F, R. Three 2×2×1 blocks (one quarter of the D, B and L faces) and three 1×1×2 blocks (corner plus edge). From solved
 * only D, B, L (and the wide turns Uw, Fw, Rw that move their complements) turn.
 */
export const POCKET_CUBE = createBandaged3x3({
  id: 'pocket-cube',
  name: 'pocket cube',
  category: '3x3x3 modifications',
  defaultWorkspaceName: 'my pocket cube',
  background: '#fdf6e3',
  defaultView: 'front',
  views: cornerFrontViews('UFR', [1, 1, 1]),
  thumbnailSequence: "D L' F'",
  heroSequence: "L B' U' B L'",
  blocks: [
    ['D', 'DF', 'DR', 'DFR'],
    ['B', 'UB', 'BR', 'UBR'],
    ['L', 'UL', 'FL', 'UFL'],
    ['DBR', 'DB'],
    ['DFL', 'DL'],
    ['UBL', 'BL'],
  ],
});

/**
 * Meffert's Mondrian Cube: eleven 1×1×2 blocks, one L-shaped 3-cubie block (L–DL–D), and one singleton corner (UFR).
 * From solved only U, R, F (and the wide turns Dw, Lw, Bw that move their complements) turn.
 */
export const MONDRIAN_CUBE = createBandaged3x3({
  id: 'mondrian-cube',
  name: 'mondrian cube',
  category: '3x3x3 modifications',
  defaultWorkspaceName: 'my mondrian cube',
  background: '#fdf6e3',
  thumbnailSequence: 'U F R',
  heroSequence: "R U F'",
  blocks: [
    ['UBL', 'UB'],
    ['UL', 'U'],
    ['UFL', 'UF'],
    ['UBR', 'UR'],
    ['FL', 'DFL'],
    ['F', 'DF'],
    ['FR', 'DFR'],
    ['R', 'BR'],
    ['DR', 'DBR'],
    ['B', 'BL'],
    ['DB', 'DBL'],
    ['L', 'DL', 'D'],
  ],
});

export const BANDAGED_3X3_CATALOG: readonly Bandaged3x3Puzzle[] = Object.freeze([POCKET_CUBE, MONDRIAN_CUBE]);
for (const p of BANDAGED_3X3_CATALOG) registerBandaged3x3(p);
