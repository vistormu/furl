# shape-shifting cuboids

the box-piece model for cuboids whose quarter turns change the shape, and its first puzzle, the fisher/mf8 2×3×4 ([issue 0014](issues/0014-shape-shifting-cuboids.md)). the boundary is `src/domain/boxPieceContract.ts`; the laws and fixtures in `tests/unit/boxPieceLaws.test.ts` are frozen and decide disputes about this page.

## box-piece model

each piece is a box with a position (its centre) and a rotation (a proper rotation of its home frame, integer matrix). coordinates are in cubie units, centred on the puzzle: x left to right, y bottom to top, z back to front, as in `createCuboidPuzzle`. a turn family carries every piece whose centre lies strictly inside an open interval along its axis; the finite ends of that interval are its cut planes. a state is the pose of every piece. pieces are compared by identity, not by colour.

a turn is legal only when none of its cut planes splits a body. a body is a set of pieces the mechanism holds together; which pieces form a body depends on the state (below). when a turn is legal, its pieces rotate into free cells.

## the 2×3×4

held as jaap holds it: a 2×4 face on top, a 3×4 face at the front, the 2×3 faces left and right. so the puzzle is 4 cubies wide (x), 3 tall (y) and 2 deep (z). the photo on jaap's page shows 24 equal cubies; every piece is a 1×1×1 box.

piece ids name the home cell by layer letters `y z x`: y in `U E D`, z in `F B`, x in `L l r R`. `UFl` is jaap's UFl (top, front, left inner); `EBL` is his BL (middle layer, back left). `pieces` lists them y from top, then z from front, then x from left.

| layer | pieces |
| --- | --- |
| top | `UFL UFl UFr UFR UBL UBl UBr UBR` |
| middle | `EFL EFl EFr EFR EBL EBl EBr EBR` |
| bottom | `DFL DFl DFr DFR DBL DBl DBr DBR` |

the core is the 2×2×3 block |x| < 1, |z| < 1: the 12 pieces with `l` or `r`. the other 12 (with `L` or `R`) are outer pieces. no turn moves a piece between the core and the outer cells, so the core keeps its shape and the outer pieces define the shape, as jaap describes.

cells a piece can occupy: the 12 core cells, the 4 middle-layer outer cells x = ±1.5, and in the top and bottom layers 8 outer cells each, x = ±1.5 beside the core or z = ±1.5 in front of or behind it. each top or bottom core piece has exactly one outer piece leaning on it, either along x or along z; the middle-layer outer pieces always lean along x.

## moves and notation

the families are those `createCuboidPuzzle(4, 3, 2)` generates, in the same order and with the same layer notation ([language](language.md)), except that U and D turn by quarter turns:

| family | carries | order | jaap |
| --- | --- | --- | --- |
| `U` `D` | y > 0.5, y < -0.5 | 4 | U, D |
| `R` `L` | x > 1, x < -1 | 2 | R, L |
| `F` `B` | z > 0, z < 0 | 2 | F, B |
| `Uw` `Dw` | y > -0.5, y < 0.5 | 2 | |
| `Rw` `Lw` | x > 0, x < 0 | 2 | rR, lL |
| `2R` `2L` | 0 < x < 1, -1 < x < 0 | 2 | r, l |
| `E` | -0.5 < y < 0.5 | 2 | M2 |
| `x` `y` `z` | everything | 2 | |

legal-move ids are `U U2 D D2` and the name plus `2` for every half-turn family (`R2`, `Rw2`, `2R2`, `E2`, `x2`, ...). directions and view conjugation follow the cuboid factory (`U` is -90° about +y, so (x, z) goes to (-z, x)). jaap writes the half turns without a `2`; his `rR U' B U B U` is `Rw2 U' B2 U B2 U` here.

jaap says quarter turns of the 2×4 sides change the shape and only half turns keep it, and his notation has no other quarter turn; the move set therefore has no quarter turn of `R L F B E` or of the wide and inner layers.

## legality

bodies: a piece of a complete outer layer stands alone; every other outer piece forms one body with the core piece it leans on (its neighbour one step toward the core). an outer layer is the x = -1.5 or x = 1.5 slab of the solved shape, and it is complete when all six of its cells hold a piece. this is jaap's "the parts from the two outer 2×3 layers cannot be separated from its adjacent part until the shape has been changed so as to form a complete outer layer".

consequences, all checked by the reference model in the tests:

- `U D F B Uw Dw Rw Lw E` and the rotations are legal in every reachable state: their cut planes (y = ±0.5, z = 0, x = 0) never cross a body. out of shape the puzzle acts like a 2×2×3, as jaap says.
- `R 2R` need the right outer layer complete, `L 2L` the left one: otherwise the cut x = ±1 crosses the middle-layer outer pieces welded to their core neighbours.
- from the solved state, and in every state reached by half turns only, every turn is legal.

`checkMove` returns `{ok: false, reason, blocked}` for a blocked turn, where `blocked` lists each blocking cut plane with the sorted ids of every piece of every body it crosses. after `U`, `R2` is blocked by the cut x = 1 splitting `DBR DBr DFR DFr EBR EBr EFR EFr`. `applyMove` and `applyMoves` throw a `RangeError` on a blocked turn, like the mixup 3×3×3.

## the shape after each kind of turn

- half turns (every family except a quarter `U` or `D`): a cuboid state stays cuboid; the shape moves with the turned half and the set of occupied cells is unchanged up to which outer pieces sit where.
- a quarter turn of `U` or `D`: the turned layer's four outer pieces swing from x = ±1.5 to z = ±1.5 or back, so each core piece's leaning direction flips between x and z. from solved, `U` leaves the four top corners sticking out front and back: `UFL` at (-0.5, 1, -1.5), `UFR` at (-0.5, 1, 1.5), `UBL` at (0.5, 1, -1.5), `UBR` at (0.5, 1, 1.5), all rotated by the `U` quarter.
- `F B Rw Lw` out of shape carry the sticking-out pieces with their core neighbours, so they move extensions between the top and bottom layers.

## restoring the shape

the shape is cuboid when the occupied cells are exactly the solved cells (`isCuboid`). `U U` restores it (equal to `U2`) and `U U'` returns to solved. jaap's phase 1: with two top corners sticking out to the front only and the rest cuboid, `Rw2 U' B2 U B2 U` restores the shape. the tests reach that case with `D' F2 D Rw2 U' Rw2` (found by search on the reference model) and check the fix. jaap's cuboid-shape sequences (phase 3 `D F2 Rw2 F2 D'`, phase 4 `F2 Rw2 D' Rw2 U F2 U2 Rw2 D Rw2 U` and `Rw2 U2 F2 U Rw2 F2 U2 F2 U F2 U2 Rw2 U`, phase 5 and 6 half-turn sequences) start and end in cuboid shape in the reference model, which supports the model.

## identities

from jaap: `E2` is `U2 D2` followed by turning the puzzle around, so `E2 U2 D2 y2` is the identity; likewise `F2 B2 z2` and `Rw2 Lw2 x2`, and `U E2 U2 D2 y2 U'` out of shape. `U` has order 4. `(U F2 U' F2)5` is the identity by the reference model only, not by a source.

## verified and assumed

verified against [jaap's 2×3×4 page](https://www.jaapsch.net/puzzles/cube234.htm) (fetched 2026-11-30) and its photo: the 24 cubies; which sides shape-shift; the 2×2×3 core with attached outer pieces; the outer layers turn only once complete; his notation; his phase-1 fix and cuboid-shape sequences, which the model reproduces.

assumed, not verified on a physical puzzle:

- an outer piece is held by its single neighbour toward the core. jaap only says "its adjacent part".
- completeness is per layer. when the right layer is complete and the left is not (reachable, for example `U F2 U D`), the model lets `R2` turn although the puzzle is not cuboid. jaap's sentence reads that way, but he also says `L` and `R` only have meaning in cuboid shape. the tests do not freeze this case.
- no other quarter turn exists. a quarter turn of the middle layer or of a wide `Uw` equals quarter turns of `U` and `D` plus a whole-puzzle `y` quarter turn, which this fixed frame leaves out. jaap does not say whether the physical puzzle allows it.

## open

- jaap describes two versions. one has bandaged and unbandaged internal edges (3 of each, hidden), which can block an outer layer even in cuboid shape after quarter turns; the other has identical internals and never blocks in cuboid shape. the reference model in the tests is the second. the tests freeze only what both share: core turns always legal, an incomplete outer layer never turns, every turn legal after half turns only. which version furl models is the owner's choice.
- puzzle id, display name and whether the catalog lists it as `2×3×4` with the 4 along x.
- names of piece kinds in analytics and sticker labels: jaap's cuboid view calls the `l r` top and bottom pieces wing edges and the middle `l r` pieces face centres, while his 2×2×3 view calls them corners and edges. cycles over cells of different shapes are not yet specified; only `identity` and the affected piece ids are frozen.
