# adding a puzzle

each puzzle owns its domain logic and 3d visual specification and registers itself with the puzzle registry. ui, storage, playback, camera, picking, patches and the svg overlay stay puzzle-agnostic ([3x3x3 is one puzzle](decisions/0003-3x3x3-is-one-puzzle.md)).

## domain contract

a puzzle definition supplies solved state, exact move application, orbit-based cycle and orientation analysis, algebraic simplification, per-family move orders, view-relative move mapping, legal moves, default primitives and sticker metadata. register every built-in puzzle module in `src/domain/builtin.ts` as well as `src/domain/index.ts` so the server sync codec recognizes its puzzle id without importing browser code.

derive permutation and orientation tables from 3d rigid rotations or a verified generator rather than hand-writing index tables. test group orders, commutation, inversion, simplification and view-mapping round-trips against known identities.

view-relative mapping must only conjugate through exact symmetries of the puzzle. a non-cubic puzzle like the 3x3x2 has dihedral symmetry (rotations around Y and 180-degree flips), not full octahedral symmetry, so top and bottom views cannot swap an order-4 axis with an order-2 axis.

## piece geometry

do not import 3d-printable stl or obj meshes; they model internal mechanisms rather than logical orbits and are too heavy for webgl. generate piece meshes mathematically from cutting planes or freeze generated polygons at build time.

- cuboids (2x2x2, 3x3x2, 4x4x4, 3x3x4): use the shared cuboid visual builder with the puzzle's piece list, half-extents, layer coordinates and per-family turn angles.
- flat-cut polyhedra (megaminx, pyraminx, skewb, helicopter cube, square-1): clip a base convex polyhedron against each turn axis's cutting planes (sutherland-hodgman half-space clipping) to produce exact convex piece hulls and outer sticker polygons, or extract them at build time from `cubing.js` `puzzle-geometry`.
- curved-cut puzzles (curvy copter): subdivide the curved cut arc along the cylindrical or spherical cut surface around each edge axis to form the extra edge pieces alongside the corners and petal centers, then extrude into buffer geometries.

external references for cut depths, orbits and mechanics: `cubing.js` (`puzzle-geometry` / twizzle), pCubes xml puzzle definitions, and the twistypuzzles museum.

## state-dependent legality

puzzles with bandaging (square-1) or jumbling (curvy copter) have moves that are legal only in certain states. when adding one, extend the puzzle definition with a state-dependent move check returning a typed illegal-move error, and ensure algebraic simplification only rewrites subsequences that remain legal from the applicable starting states ([sequence reduction](audits/sequence-reduction.md)).
