// Every built-in cuboid. `CUBOID_CATALOG` holds the puzzles `createCuboidPuzzle` generates: plain N×N×N cubes and cuboids with no bandaging or
// shape-shifting. Only cuboids whose physical puzzle turns its non-square sides by half turns belong there. A cuboid whose real mechanism
// shape-shifts is built by `createBoxPuzzle` (the box-piece model with unit-cube pieces, docs/shape-shifting.md) and registered below it: so far the
// fisher/mf8 2×3×4 (`BOX_2X3X4`) and the TomZ/mf8 3×4×5 (`BOX_3X4X5`); 2×2×4, 3×3×5 and the others wait until their own mechanism is verified.
// A square-base cuboid a×a×c stands upright with its a×a faces up and down (built as `a, c, a`).
import {BOX_2X3X4, BOX_3X4X5} from './boxPuzzle.ts';
import {createCuboidPuzzle, type CuboidPuzzle} from './cuboidPuzzle.ts';
import {registerPuzzle} from './puzzles.ts';

const cube = (n: number) => createCuboidPuzzle(n, n, n, {background: '#e8f1fb'});
const cuboid = (a: number, c: number) => createCuboidPuzzle(a, c, a, {id: `${a}x${a}x${c}`, name: `${a}×${a}×${c}`, background: '#eaf6ee'});

export const CUBOID_2X2X2 = cube(2);
export const CUBOID_4X4X4 = cube(4);
export const CUBOID_5X5X5 = cube(5);
export const CUBOID_2X2X3 = cuboid(2, 3);
export const CUBOID_3X3X4 = cuboid(3, 4);

export const CUBOID_CATALOG: readonly CuboidPuzzle[] = Object.freeze([
  CUBOID_2X2X2, CUBOID_4X4X4, CUBOID_5X5X5, cube(6), cube(7), cube(8), cube(9), CUBOID_2X2X3, CUBOID_3X3X4,
]);
for (const p of CUBOID_CATALOG) registerPuzzle(p.definition);
registerPuzzle(BOX_2X3X4.definition);
registerPuzzle(BOX_3X4X5.definition);
