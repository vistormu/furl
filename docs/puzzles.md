# adding a puzzle

each puzzle owns its domain logic and 3d visual specification and registers itself with the puzzle registry. ui, storage, playback, camera, picking, patches and the svg overlay stay puzzle-agnostic ([3x3x3 is one puzzle](decisions/0003-3x3x3-is-one-puzzle.md)).

## domain contract

a puzzle definition supplies its category on the puzzles page (`nxnxn`, `cuboids`, `3x3x3 modifications` or `bandaged`, listed in `PUZZLE_CATEGORIES`, with puzzles sorted by name, numbers compared numerically, inside each category; `createCuboidPuzzle` derives `nxnxn` or `cuboids` from the dimensions), solved state, exact move application, orbit-based cycle and orientation analysis, algebraic simplification, per-family move orders, view-relative move mapping, legal moves, default primitives and sticker metadata. register every built-in puzzle module in `src/domain/builtin.ts` as well as `src/domain/index.ts` so the server sync codec recognizes its puzzle id without importing browser code.

derive permutation and orientation tables from 3d rigid rotations or a verified generator rather than hand-writing index tables. reuse the shared domain building blocks instead of duplicating boilerplate:

- `src/domain/rigid.ts`: 3d rigid-rotation math (`dot`, `cross`, `rotateVec`, `near`) and orbit-frame table derivation (`deriveOrbitStep`, `stickerShift`, `frameQuarterDelta`, `applyOrbitSteps`, `turnCount`).
- `src/domain/symmetry.ts`: view-relative move mappers (`createViewMapper` for `'octahedral'`, `'dihedral'`, or `'auto'`).
- `src/domain/simplify-legal.ts`: generic and legality-preserving simplification (`createSimplifier`, `createLegalSimplifier` over `simplify-generic.ts`).
- `src/domain/cuboidPuzzle.ts` + `src/renderer/cuboid.ts`: `createCuboidPuzzle(nx, ny, nz, opts)` and `registerCuboidPuzzleRenderer(...)` for standard `N×N×N` cubes and non-shapeshifting cuboids (keeping `src/domain/` free of three.js; families follow the [layer notation](language.md): `Uw`, `3Uw`, ... for wide turns and `2U`, `3U`, ... for single inner layers).

plain cubes and cuboids live in one table, `src/domain/cuboidCatalog.ts` (`CUBOID_CATALOG`), registered in a loop on both the domain and renderer side; adding one is one entry. the catalog lists every cube the factory generates, not only common ones: each user picks the puzzles they own in their collection. a cuboid belongs in it only when its physical puzzle turns non-square sides by half turns (2×2×3, 3×3×4); cuboids whose real mechanism shape-shifts with quarter turns are not generated: the 2×3×4 and 3×4×5 are built by the box-piece model (`createBoxPuzzle`, see [shape-shifting cuboids](#shape-shifting-cuboids)) and registered at the end of the same file, and 2×2×4, 3×3×5 and the others wait until their own mechanism is verified. square-base cuboids `a×a×c` stand upright with the `a×a` faces up and down.

test group orders, commutation, inversion, simplification and view-mapping round-trips against known identities.

view-relative mapping must only conjugate through exact symmetries of the puzzle. a non-cubic puzzle like the 3x3x2 has dihedral symmetry (rotations around Y and 180-degree flips), not full octahedral symmetry, so top and bottom views cannot swap an order-4 axis with an order-2 axis.

## piece geometry

do not import 3d-printable stl or obj meshes; they model internal mechanisms rather than logical orbits and are too heavy for webgl. generate piece meshes mathematically from cutting planes or freeze generated polygons at build time.

- shape-shifting cuboids (2×3×4): `src/renderer/box.ts` draws each piece as its real box at the position and rotation the domain gives it (see [shape-shifting cuboids](#shape-shifting-cuboids)).
- cuboids (2x2x2, 3x3x2, 4x4x4, 3x3x4): use the shared cuboid visual builder with the puzzle's piece list, half-extents, layer coordinates and per-family turn angles.
- circular-cut crazy cubes (super 3x3x3): generate inner circle wedges/petals and outer cutouts from the cutting circle radius, and anchor analytics overlays on the actual inner sticker centroids rather than full-cubie faces.
- shape-shifting puzzles (mixup 3x3x3): derive piece poses from exact 3d slot frames, and compute analytics anchors, arc clearance and raycast occlusion against the current transformed piece bodies rather than a fixed bounding box.
- flat-cut polyhedra (megaminx, pyraminx, skewb, helicopter cube, square-1): clip a base convex polyhedron against each turn axis's cutting planes (sutherland-hodgman half-space clipping) to produce exact convex piece hulls and outer sticker polygons, or extract them at build time from `cubing.js` `puzzle-geometry`.
- curved-cut puzzles (curvy copter): subdivide the curved cut arc along the cylindrical or spherical cut surface around each edge axis to form the extra edge pieces alongside the corners and petal centers, then extrude into buffer geometries.

external references for cut depths, orbits and mechanics: `cubing.js` (`puzzle-geometry` / twizzle), pCubes xml puzzle definitions, and the twistypuzzles museum.

## state-dependent legality

puzzles with bandaging (super 3x3x3, mixup 3x3x3, square-1) or jumbling (curvy copter) have moves that are legal only in certain states. implement optional `checkMove(state, move)` on `PuzzleDefinition`; `validateMoves(puzzle, moves)` checks sequences step by step from `solvedState()`, and the workspace surfaces blocked turns as sequence errors while keeping inverse toggleable for recovery. `simplifyMoves` must validate candidate rewrites so every intermediate turn stays legal from the starting state ([sequence reduction](audits/sequence-reduction.md)).

higher-order families (such as order-8 45-degree slices on the mixup 3x3x3) can expose multi-step legal moves (like `M = m × 2` and `M2 = m × 4`); `resolveWorkspaceMoves` and `formatPhysicalMove` map and format them automatically against the workspace's primitives.

## bandaged 3x3x3

`createBandaged3x3(spec)` in `src/domain/bandaged3x3.ts` builds a bandaged 3×3×3 from metadata and `blocks`, its multi-cubie rigid blocks. cubies are named by solved faces in any letter order (`DFR`) or by piece id; unlisted cubies are 1×1×1. blocks are checked at creation: no cubie twice, at least two cubies, face-connected.

- state and turns are the plain 3×3×3 ones (bend), with the 18 3×3×3 families and no virtual half-turn families (`U2` is `U` amount 2).
- analytics count physical pieces (`puzzle.pieces`: blocks in spec order as `BLOCK:i`, then the singleton cubies under their cubie ids; `puzzle.pieceOf` maps a cubie to its piece). a piece's footprint is the cubie slots it covers. a piece on another piece's home footprint links into a closed cycle; a piece on a footprint that is no piece's home gets an extra slot (≥ the piece count) that ends an open path (`open: true` on the cycle), as in the box puzzles; `footprints` on the analysis lists the cubies of every slot. `orientationChanges` holds every singleton whose orientation changed (moved or not, under the 3×3×3 names) and every block turned in place on its own footprint (`rotate-90`, `rotate-180` or `rotate-120`, with `orientation` the index in `BANDAGED_ROTATIONS`); marks are drawn only for pieces turned in place. arrows anchor on the footprint's exposed face that faces the camera most, and each arrow is shown or hidden on its own; hover, selection, focus and the solved outline take a block whole (`physicalPiece` and `solvedOutlineSize` on the visual spec).
- `checkMove` allows a turn when every block lies wholly inside or wholly outside the turned layers, judged from where its cubies sit now. `x y z` always turn. simplification is `createLegalSimplifier`.
- views use all octahedral rotations and check block legality on the mapped physical move. view-relative mirror choices are filtered to planes whose physical reflection preserves the block partition; unavailable planes are rejected during resolution. orthogonal mirror planes keep `lr`, `ud`, `fb`; diagonal planes are named by the faces they swap (`ur`, top–right).
- presets live in `BANDAGED_3X3_CATALOG` (`src/domain/bandagedCatalog.ts`); adding one is one entry. `src/renderer/bandaged3x3.ts` registers them in a loop: each cubie stays its own mesh, while stickers on faces shared inside a block grow to meet and grid lines between block cubies are dropped, so a block reads as one piece.
- the Pocket Cube (`pocket-cube`) has 3 2×2×1 and 3 1×1×2 blocks. its blocks keep the 6 axis permutations: 3 rotations about UFR–DBL and 3 diagonal mirror planes (`rf`, `uf`, `ur`). its `front` view looks at the UFR corner, and the face-on view is `front-face`.
- the Mondrian Cube (`mondrian-cube`, Meffert's) has 11 1×1×2 blocks, 1 L-shaped 3-cubie block (`L–DL–D`) and 1 singleton (`UFR`). from solved only `U`, `R`, `F` (and their wide complements `Dw`, `Lw`, `Bw`) turn; its block partition is asymmetric (no mirror planes).
- the 18 ore cubes (`coal-ore` … `tin-ore`, named `<mineral> ore`, background `#fdf6e3`) share a 2×2×2 block on the DBL corner (`ORE_BASE_BLOCK`) plus 1×1×2 pairs, 1×1×3 pillars and belts, and a 2×2×1 top-face block on `quartz`, `topaz` and `platinum` (`U`, `UB`, `UBL`, `UL`); each has a distinct block partition, verified against the figma `ore` page. pillar cubes block `U` from solved and `tin` blocks `F`, so their thumbnail and hero sequences are chosen legal from solved. every bandaged preset is in the `bandaged` category (red banner), shown after `3x3x3 modifications`.

## shape-shifting cuboids

the 2×3×4 and 3×4×5 are built; the others are not. research (november 2026) found no mirror-style cuboid among the removed ones: in every documented case a quarter turn of a non-square side moves the cut planes with the pieces, so later turns can be blocked until the shape is restored, which is the mixup problem generalised.

built:
- the 2×3×4 (fisher, mf8), id `2x3x4`, name `2×3×4`, in the `cuboids` group with the 4 along y and the 2×3 faces up and down. behavior, notation and legality are in [shape-shifting cuboids](shape-shifting.md) (the frozen contract); the model is `createBoxPuzzle(mechanism)` in `src/domain/boxPuzzle.ts` (types in `boxPieceContract.ts`) and its renderer `src/renderer/box.ts`. the version modelled has identical internal pieces, so in cuboid shape no turn ever blocks.
- the 3×4×5 (TomZ, mf8), id `3x4x5`, name `3×4×5`, in the `cuboids` group with the 5 along y, 3×4 faces up and down, 3×5 faces left and right (`L`, `R`, `2L`, `2R`, `Lw`, `Rw` quarter-turn around the 3×3×4 core), and 4×5 faces front and back; verified against [jaap's 3×4×5 page](https://www.jaapsch.net/puzzles/cube345.htm). includes the 4 stickerless internal core centre bases `(±0.5, ±1, 0)` that hold the outer middle-layer centres and swap with the front/back centres during shape-shifting.

what a new box puzzle takes:

- in the default workspace, the primitive `U` already turns the top 180°. typing `U2` requests two half turns. a full revolution still needs a clear cut, even though the pieces would finish where they started. from solved, `R U2` is blocked at step 2 because the right quarter turn leaves the top layer incomplete.
- a mechanism (`dims`, `core`, `quarterFaces`) verified against a source; the family list, ranges and legal moves follow from it, and piece ids, bodies and cut planes from the dimensions. only the 2×3×4 mechanism is verified: the leaning rule (an outer piece is held by its neighbour toward the core) and complete outer layers are specific to it.
- state is one orbit `BOX`: per piece the packed cell of its centre and the index of its rotation. read it through `poses`; `BoxPuzzleImpl.cells` lists every cell a piece can occupy (the solved cells in `pieces` order, then the cells only a changed shape uses) and `rotations` the matrices.
- analytics: slots are cells. the solved cells are slots `0..n-1` in `pieces` order, so slot i is piece i's home, and the cells only a changed shape uses follow. `cycles` hold closed cycles over solved cells and also paths of moved pieces that end in an extra cell (the last step of such a path does not exist; the renderer draws arrows only along real steps). `affected` names pieces by id (`UFL`); `orientation` there is the rotation index, and `orientationChanges` is empty because the 1×1×1 pieces have no orientation marks. kinds follow the shape: in cuboid shape the core's left and right pieces are wing edges and its middle pieces face centres, outer pieces corners and edges; out of shape the core's left and right pieces are corners and its middle pieces edges, and outer pieces keep their name.
- renderer: poses are exact (position and rotation of each box). the anchor of a cycle node is on the face of the occupying piece that is exposed (no neighbour body covers it) and faces the camera most, or on the outward face of the solved cell when the piece has left it; arcs are lifted out of every transformed body and dropped when a sample lies behind one, as for the mixup 3×3×3.
- view-relative moves conjugate only through symmetries of the shape: half a turn about y, and flipping over (the 'back' and 'bottom' views); other views leave moves alone.

seven more sizes are candidates. none has a verified mechanism that can be added by configuration alone. the 2×2×4 is the proposed next investigation.

- 2×2×4 (witeden, rubik's tower): turns 90° on all three axes even out of cuboid shape, because every dimension is even. which single layers block in a non-cuboid shape is unverified ([twistypuzzles](https://twistypuzzles.com/cgi-bin/puzzle.cgi?pkey=2751), [witeden 2x2x4](https://www.thecubicle.com/en-kr/products/witeden-2x2x4-cuboid)).
- 3×3×5: the mechanism differs by maker. calvin's shape-shifts, while the witeden 3×3×5 ii is a shifted 3×3×7 cut ([ruwix cuboids](https://ruwix.com/twisty-puzzles/cuboid/), [witeden 3×3×5 ii](https://thecubicle.com/products/witeden-3x3x5-ii-cuboid)). a puzzle id like `3x3x5` is therefore ambiguous and must name the mechanism.
- 2×2×5, 2×2×6, 3×3×6, 4×4×6, 2×3×5: not checked ([jaap's 4×4×6](https://jaapsch.net/puzzles/cube446.htm) is a starting point).

each needs its real mechanism verified first. `createBoxPuzzle` builds only unit-cube pieces (one per outer surface cell or core surface cell of `dims`; `size` is always 1×1×1), and its body, leaning and layer rules are verified for the 2×3×4 and 3×4×5 mechanisms. other mechanisms and non-cubic piece boxes need their own verification and code.

