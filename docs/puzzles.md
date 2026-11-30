# adding a puzzle

each puzzle owns its domain logic and 3d visual specification and registers itself with the puzzle registry. ui, storage, playback, camera, picking, patches and the svg overlay stay puzzle-agnostic ([3x3x3 is one puzzle](decisions/0003-3x3x3-is-one-puzzle.md)).

## domain contract

a puzzle definition supplies its category on the puzzles page (`nxnxn`, `cuboids` or `3x3x3 modifications`, listed in `PUZZLE_CATEGORIES`, with puzzles sorted by name, numbers compared numerically, inside each category; `createCuboidPuzzle` derives `nxnxn` or `cuboids` from the dimensions), solved state, exact move application, orbit-based cycle and orientation analysis, algebraic simplification, per-family move orders, view-relative move mapping, legal moves, default primitives and sticker metadata. register every built-in puzzle module in `src/domain/builtin.ts` as well as `src/domain/index.ts` so the server sync codec recognizes its puzzle id without importing browser code.

derive permutation and orientation tables from 3d rigid rotations or a verified generator rather than hand-writing index tables. reuse the shared domain building blocks instead of duplicating boilerplate:

- `src/domain/rigid.ts`: 3d rigid-rotation math (`dot`, `cross`, `rotateVec`, `near`) and orbit-frame table derivation (`deriveOrbitStep`, `stickerShift`, `frameQuarterDelta`, `applyOrbitSteps`, `turnCount`).
- `src/domain/symmetry.ts`: view-relative move mappers (`createViewMapper` for `'octahedral'`, `'dihedral'`, or `'auto'`).
- `src/domain/simplify-legal.ts`: generic and legality-preserving simplification (`createSimplifier`, `createLegalSimplifier` over `simplify-generic.ts`).
- `src/domain/cuboidPuzzle.ts` + `src/renderer/cuboid.ts`: `createCuboidPuzzle(nx, ny, nz, opts)` and `registerCuboidPuzzleRenderer(...)` for standard `N×N×N` cubes and non-shapeshifting cuboids (keeping `src/domain/` free of three.js; families follow the [layer notation](language.md): `Uw`, `3Uw`, ... for wide turns and `2U`, `3U`, ... for single inner layers).

plain cubes and cuboids live in one table, `src/domain/cuboidCatalog.ts` (`CUBOID_CATALOG`), registered in a loop on both the domain and renderer side; adding one is one entry. the catalog lists every cube the factory generates, not only common ones: each user picks the puzzles they own in their collection. a cuboid belongs in it only when its physical puzzle turns non-square sides by half turns (2×2×3, 3×3×4); cuboids whose real mechanism shape-shifts with quarter turns (2×2×4, 3×3×5, 2×3×4, ...) wait for shape-shifting cuboid support instead of shipping half-baked. square-base cuboids `a×a×c` stand upright with the `a×a` faces up and down.

test group orders, commutation, inversion, simplification and view-mapping round-trips against known identities.

view-relative mapping must only conjugate through exact symmetries of the puzzle. a non-cubic puzzle like the 3x3x2 has dihedral symmetry (rotations around Y and 180-degree flips), not full octahedral symmetry, so top and bottom views cannot swap an order-4 axis with an order-2 axis.

## piece geometry

do not import 3d-printable stl or obj meshes; they model internal mechanisms rather than logical orbits and are too heavy for webgl. generate piece meshes mathematically from cutting planes or freeze generated polygons at build time.

- cuboids (2x2x2, 3x3x2, 4x4x4, 3x3x4): use the shared cuboid visual builder with the puzzle's piece list, half-extents, layer coordinates and per-family turn angles.
- circular-cut crazy cubes (super 3x3x3): generate inner circle wedges/petals and outer cutouts from the cutting circle radius, and anchor analytics overlays on the actual inner sticker centroids rather than full-cubie faces.
- shape-shifting puzzles (mixup 3x3x3): derive piece poses from exact 3d slot frames, and compute analytics anchors, arc clearance and raycast occlusion against the current transformed piece bodies rather than a fixed bounding box.
- flat-cut polyhedra (megaminx, pyraminx, skewb, helicopter cube, square-1): clip a base convex polyhedron against each turn axis's cutting planes (sutherland-hodgman half-space clipping) to produce exact convex piece hulls and outer sticker polygons, or extract them at build time from `cubing.js` `puzzle-geometry`.
- curved-cut puzzles (curvy copter): subdivide the curved cut arc along the cylindrical or spherical cut surface around each edge axis to form the extra edge pieces alongside the corners and petal centers, then extrude into buffer geometries.

external references for cut depths, orbits and mechanics: `cubing.js` (`puzzle-geometry` / twizzle), pCubes xml puzzle definitions, and the twistypuzzles museum.

## state-dependent legality

puzzles with bandaging (super 3x3x3, mixup 3x3x3, square-1) or jumbling (curvy copter) have moves that are legal only in certain states. implement optional `checkMove(state, move)` on `PuzzleDefinition`; `validateMoves(puzzle, moves)` checks sequences step by step from `solvedState()`, and the workspace surfaces blocked turns as sequence errors while keeping inverse toggleable for recovery. `simplifyMoves` must validate candidate rewrites so every intermediate turn stays legal from the starting state ([sequence reduction](audits/sequence-reduction.md)).

higher-order families (such as order-8 45-degree slices on the mixup 3x3x3) can expose multi-step legal moves (like `M = m × 2` and `M2 = m × 4`); `resolveWorkspaceMoves` and `formatPhysicalMove` map and format them automatically against the workspace's primitives.

## shape-shifting cuboids

not built yet. research (november 2026) found no mirror-style cuboid among the removed ones: in every documented case a quarter turn of a non-square side moves the cut planes with the pieces, so later turns can be blocked until the shape is restored, which is the mixup problem generalised.

- 2×2×4 (witeden, rubik's tower): turns 90° on all three axes even out of cuboid shape, because every dimension is even. which single layers block in a non-cuboid shape is unverified ([twistypuzzles](https://twistypuzzles.com/cgi-bin/puzzle.cgi?pkey=2751), [witeden 2x2x4](https://www.thecubicle.com/en-kr/products/witeden-2x2x4-cuboid)).
- 2×3×4 (fisher, mf8): quarter turns of the 2×4 sides change the shape, after which it behaves like a 2×2×3; solving restores the shape first ([jaap's 2×3×4](https://www.jaapsch.net/puzzles/cube234.htm)).
- 3×3×5: the mechanism differs by maker. calvin's shape-shifts, while the witeden 3×3×5 ii is a shifted 3×3×7 cut ([ruwix cuboids](https://ruwix.com/twisty-puzzles/cuboid/), [witeden 3×3×5 ii](https://thecubicle.com/products/witeden-3x3x5-ii-cuboid)). a puzzle id like `3x3x5` is therefore ambiguous and must name the mechanism.
- 2×2×5, 2×2×6, 3×3×6, 4×4×6, 2×3×5, 3×4×5: not checked ([jaap's 4×4×6](https://jaapsch.net/puzzles/cube446.htm) is a starting point).

building them needs a general box-piece model: each piece is a box with a position and a rotation, a turn is legal only when its cut plane does not split a piece (`checkMove`), and analytics must handle pieces moving between slots of different shapes. estimated as harder than the mixup 3×3×3, with each puzzle's real mechanism verified first.

