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
  category: 'bandaged',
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
  category: 'bandaged',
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

/** The shared 2×2×2 block (DBL corner and its neighbours) every ore cube is built on. */
const ORE_BASE_BLOCK = ['DBL', 'DL', 'BL', 'L', 'DB', 'D', 'B'] as const;

export const ORE_COAL = createBandaged3x3({
  id: 'ore-coal',
  name: 'ore coal',
  category: 'bandaged',
  defaultWorkspaceName: 'my ore coal',
  background: '#fdf6e3',
  thumbnailSequence: "U R F'",
  heroSequence: "R F' U R U'",
  blocks: [ORE_BASE_BLOCK],
});

export const ORE_OPAL = createBandaged3x3({
  id: 'ore-opal',
  name: 'ore opal',
  category: 'bandaged',
  defaultWorkspaceName: 'my ore opal',
  background: '#fdf6e3',
  thumbnailSequence: "R' U' R",
  heroSequence: "R U F' R' F",
  blocks: [ORE_BASE_BLOCK, ['DFR', 'FR', 'UFR']],
});

export const ORE_OBSIDIAN = createBandaged3x3({
  id: 'ore-obsidian',
  name: 'ore obsidian',
  category: 'bandaged',
  defaultWorkspaceName: 'my ore obsidian',
  background: '#fdf6e3',
  thumbnailSequence: "F' Bw U",
  heroSequence: "F Bw' D Uw D'",
  blocks: [ORE_BASE_BLOCK, ['BR', 'DBR', 'UBR'], ['DFL', 'FL', 'UFL']],
});

export const ORE_QUARTZ = createBandaged3x3({
  id: 'ore-quartz',
  name: 'ore quartz',
  category: 'bandaged',
  defaultWorkspaceName: 'my ore quartz',
  background: '#fdf6e3',
  thumbnailSequence: "R' U' R",
  heroSequence: 'R U F',
  blocks: [ORE_BASE_BLOCK, ['U', 'UB', 'UBL', 'UL'], ['DFR', 'FR', 'UFR']],
});

export const ORE_DIAMOND = createBandaged3x3({
  id: 'ore-diamond',
  name: 'ore diamond',
  category: 'bandaged',
  defaultWorkspaceName: 'my ore diamond',
  background: '#fdf6e3',
  thumbnailSequence: "R' F' U",
  heroSequence: "F' U' R U F'",
  blocks: [ORE_BASE_BLOCK, ['DFR', 'FR'], ['UBR', 'UR'], ['UF', 'UFL']],
});

export const ORE_TOPAZ = createBandaged3x3({
  id: 'ore-topaz',
  name: 'ore topaz',
  category: 'bandaged',
  defaultWorkspaceName: 'my ore topaz',
  background: '#fdf6e3',
  thumbnailSequence: "F' U' R'",
  heroSequence: "R U F' U' R'",
  blocks: [ORE_BASE_BLOCK, ['U', 'UB', 'UBL', 'UL'], ['DFR', 'FR'], ['UBR', 'UR'], ['UF', 'UFL']],
});

export const ORE_AMETHYST = createBandaged3x3({
  id: 'ore-amethyst',
  name: 'ore amethyst',
  category: 'bandaged',
  defaultWorkspaceName: 'my ore amethyst',
  background: '#fdf6e3',
  thumbnailSequence: 'R U F',
  heroSequence: 'R U F R',
  blocks: [ORE_BASE_BLOCK, ['DFR', 'FR', 'UFR'], ['DBR', 'DR'], ['DF', 'DFL'], ['UBR', 'UR'], ['UF', 'UFL']],
});

export const ORE_SAPPHIRE = createBandaged3x3({
  id: 'ore-sapphire',
  name: 'ore sapphire',
  category: 'bandaged',
  defaultWorkspaceName: 'my ore sapphire',
  background: '#fdf6e3',
  thumbnailSequence: "R' U' R",
  heroSequence: "R' U' R F U'",
  blocks: [ORE_BASE_BLOCK, ['DFR', 'FR', 'UFR'], ['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DR', 'R']],
});

export const ORE_RUBY = createBandaged3x3({
  id: 'ore-ruby',
  name: 'ore ruby',
  category: 'bandaged',
  defaultWorkspaceName: 'my ore ruby',
  background: '#fdf6e3',
  thumbnailSequence: "F U F'",
  heroSequence: "R' U' R F U'",
  blocks: [ORE_BASE_BLOCK, ['DFR', 'FR', 'UFR'], ['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DR', 'R'], ['U', 'UB']],
});

export const ORE_EMERALD = createBandaged3x3({
  id: 'ore-emerald',
  name: 'ore emerald',
  category: 'bandaged',
  defaultWorkspaceName: 'my ore emerald',
  background: '#fdf6e3',
  thumbnailSequence: "R' U' R'",
  heroSequence: "R' U' R F' U",
  blocks: [ORE_BASE_BLOCK, ['DFR', 'FR', 'UFR'], ['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DR', 'R'], ['U', 'UB'], ['UBL', 'UL']],
});

export const ORE_COPPER = createBandaged3x3({
  id: 'ore-copper',
  name: 'ore copper',
  category: 'bandaged',
  defaultWorkspaceName: 'my ore copper',
  background: '#fdf6e3',
  thumbnailSequence: "F' U F'",
  heroSequence: "R U' R' F' U'",
  blocks: [ORE_BASE_BLOCK, ['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DR', 'R'], ['UBR', 'UR'], ['UF', 'UFL']],
});

export const ORE_IRON = createBandaged3x3({
  id: 'ore-iron',
  name: 'ore iron',
  category: 'bandaged',
  defaultWorkspaceName: 'my ore iron',
  background: '#fdf6e3',
  thumbnailSequence: "U' F' U'",
  heroSequence: 'U F R U R',
  blocks: [ORE_BASE_BLOCK, ['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DFR', 'FR'], ['DR', 'R']],
});

export const ORE_COBALT = createBandaged3x3({
  id: 'ore-cobalt',
  name: 'ore cobalt',
  category: 'bandaged',
  defaultWorkspaceName: 'my ore cobalt',
  background: '#fdf6e3',
  thumbnailSequence: "R' F' U'",
  heroSequence: "R' U F U R",
  blocks: [ORE_BASE_BLOCK, ['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DFR', 'FR'], ['DR', 'R'], ['U', 'UB']],
});

export const ORE_NICKEL = createBandaged3x3({
  id: 'ore-nickel',
  name: 'ore nickel',
  category: 'bandaged',
  defaultWorkspaceName: 'my ore nickel',
  background: '#fdf6e3',
  thumbnailSequence: "U F' U'",
  heroSequence: "F' U' F R U'",
  blocks: [ORE_BASE_BLOCK, ['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DFR', 'FR'], ['DR', 'R'], ['U', 'UB'], ['UBL', 'UL']],
});

export const ORE_SILVER = createBandaged3x3({
  id: 'ore-silver',
  name: 'ore silver',
  category: 'bandaged',
  defaultWorkspaceName: 'my ore silver',
  background: '#fdf6e3',
  thumbnailSequence: 'F R U',
  heroSequence: "F' U' F U F",
  blocks: [ORE_BASE_BLOCK, ['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DFR', 'FR'], ['DR', 'R'], ['UBR', 'UR'], ['UF', 'UFL']],
});

export const ORE_GOLD = createBandaged3x3({
  id: 'ore-gold',
  name: 'ore gold',
  category: 'bandaged',
  defaultWorkspaceName: 'my ore gold',
  background: '#fdf6e3',
  thumbnailSequence: "F' U' F",
  heroSequence: "F R' F' R' F",
  blocks: [ORE_BASE_BLOCK, ['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DFR', 'FR'], ['DR', 'R'], ['U', 'UB'], ['UBL', 'UL'], ['UBR', 'UR']],
});

export const ORE_PLATINUM = createBandaged3x3({
  id: 'ore-platinum',
  name: 'ore platinum',
  category: 'bandaged',
  defaultWorkspaceName: 'my ore platinum',
  background: '#fdf6e3',
  thumbnailSequence: "U F' U",
  heroSequence: "U F' U' F' R",
  blocks: [ORE_BASE_BLOCK, ['U', 'UB', 'UBL', 'UL'], ['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DFR', 'FR'], ['DR', 'R']],
});

export const ORE_TIN = createBandaged3x3({
  id: 'ore-tin',
  name: 'ore tin',
  category: 'bandaged',
  defaultWorkspaceName: 'my ore tin',
  background: '#fdf6e3',
  thumbnailSequence: "R U R'",
  heroSequence: "U F R' F' R'",
  blocks: [ORE_BASE_BLOCK, ['BR', 'DBR'], ['DF', 'F'], ['DFL', 'FL'], ['DFR', 'FR'], ['DR', 'R'], ['U', 'UF'], ['UB', 'UBL'], ['UBR', 'UR'], ['UFL', 'UL']],
});

export const ORE_CUBES: readonly Bandaged3x3Puzzle[] = Object.freeze([
  ORE_COAL,
  ORE_OPAL,
  ORE_OBSIDIAN,
  ORE_QUARTZ,
  ORE_DIAMOND,
  ORE_TOPAZ,
  ORE_AMETHYST,
  ORE_SAPPHIRE,
  ORE_RUBY,
  ORE_EMERALD,
  ORE_COPPER,
  ORE_IRON,
  ORE_COBALT,
  ORE_NICKEL,
  ORE_SILVER,
  ORE_GOLD,
  ORE_PLATINUM,
  ORE_TIN,
]);

export const BANDAGED_3X3_CATALOG: readonly Bandaged3x3Puzzle[] = Object.freeze([POCKET_CUBE, MONDRIAN_CUBE, ...ORE_CUBES]);
for (const p of BANDAGED_3X3_CATALOG) registerBandaged3x3(p);
