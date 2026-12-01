# shape-shifting cuboids

the box-piece model for cuboids whose quarter turns change the shape, and its first puzzle, the fisher/mf8 2×3×4 ([issue 0014](issues/0014-shape-shifting-cuboids.md)). the boundary is `src/domain/boxPieceContract.ts`; the laws and fixtures in `tests/unit/boxPieceLaws.test.ts` are frozen and decide disputes about this page.

## box-piece model

each piece is a box with a position (its centre) and a rotation (a proper rotation of its home frame, integer matrix). coordinates are in cubie units, centred on the puzzle: x left to right, y bottom to top, z back to front, as in `createCuboidPuzzle`. a turn family carries every piece whose centre lies strictly inside an open interval along its axis; the finite ends of that interval are its cut planes. a state is the pose of every piece. pieces are compared by identity, not by colour.

a turn is legal only when none of its cut planes splits a body. a body is a set of pieces the mechanism holds together; which pieces form a body depends on the state (below). when a turn is legal, its pieces rotate into free cells.

## the 2×3×4

held with the 4-long axis vertical (owner, batch 2): the 2×3 faces are up and down, the 2×4 faces left and right, the 3×4 faces front and back. so the puzzle is 3 cubies wide (x), 4 tall (y) and 2 deep (z). this is jaap's hold turned a quarter about z: his right is our top and his top is our left (the mapping is below). the photo on jaap's page shows 24 equal cubies; every piece is a 1×1×1 box.

piece ids name the home cell by layer letters `y z x`: y in `U u d D` (top to bottom), z in `F B`, x in `L M R`. `UFL` is the top front left corner; `dBM` is the back middle piece of the second layer from the bottom. `pieces` lists them y from top, then z from front, then x from left.

| layer | pieces |
| --- | --- |
| top | `UFL UFM UFR UBL UBM UBR` |
| second | `uFL uFM uFR uBL uBM uBR` |
| third | `dFL dFM dFR dBL dBM dBR` |
| bottom | `DFL DFM DFR DBL DBM DBR` |

the core is the 3×2×2 block |y| < 1, |z| < 1: the 12 pieces with `u` or `d`. the other 12 (with `U` or `D`) are outer pieces. no turn moves a piece between the core and the outer cells, so the core keeps its shape and the outer pieces define the shape, as jaap describes.

cells a piece can occupy: the 12 core cells, the 4 outer cells of the middle column (x = 0, y = ±1.5), and in the left and right columns (x = ±1) 8 outer cells each, y = ±1.5 above or below the core or z = ±1.5 in front of or behind it. each core piece of the left or right column has exactly one outer piece leaning on it, either along y or along z; the outer pieces of the middle column always lean along y.

## moves and notation

the families are those `createCuboidPuzzle(3, 4, 2)` generates, in the same order and with the same layer notation ([language](language.md)), except that L and R turn by quarter turns:

| family | carries | order | jaap |
| --- | --- | --- | --- |
| `U` `D` | y > 1, y < -1 | 2 | R, L |
| `R` `L` | x > 0.5, x < -0.5 | 4 | D, U |
| `F` `B` | z > 0, z < 0 | 2 | F, B |
| `Uw` `Dw` | y > 0, y < 0 | 2 | rR, lL |
| `Rw` `Lw` | x > -0.5, x < 0.5 | 2 | |
| `2U` `2D` | 0 < y < 1, -1 < y < 0 | 2 | r, l |
| `M` | -0.5 < x < 0.5 | 2 | M2 |
| `x` `y` `z` | everything | 2 | |

legal-move ids are `R R2 L L2` and the name plus `2` for every half-turn family (`U2`, `Uw2`, `2U2`, `M2`, `x2`, ...). directions and view conjugation follow the cuboid factory (`L` is +90° about +x, clockwise seen from the left, so (y, z) goes to (-z, y)). jaap writes the half turns without a `2`; his `rR U' B U B U` is `Uw2 L' B2 L B2 L` here.

jaap says quarter turns of the 2×4 sides change the shape and only half turns keep it, and his notation has no other quarter turn; the move set therefore has no quarter turn of `U D F B M` or of the wide and inner layers.

## legality

bodies: a piece of a complete outer layer stands alone; every other outer piece forms one body with the core piece it leans on (its neighbour one step toward the core). an outer layer is the y = 1.5 or y = -1.5 slab of the solved shape, and it is complete when all six of its cells hold a piece. this is jaap's "the parts from the two outer 2×3 layers cannot be separated from its adjacent part until the shape has been changed so as to form a complete outer layer".

consequences, all checked by the reference model in the tests:

- `L R F B Uw Dw Rw Lw M` and the rotations are legal in every reachable state: their cut planes (x = ±0.5, z = 0, y = 0) never cross a body. out of shape the puzzle acts like a 2×2×3, as jaap says.
- `U 2U` need the top outer layer complete, `D 2D` the bottom one: otherwise the cut y = ±1 crosses the outer pieces welded to their core neighbours.
- from the solved state, and in every state reached by half turns only, every turn is legal.

`checkMove` returns `{ok: false, reason, blocked}` for a blocked turn, where `blocked` lists each blocking cut plane with the sorted ids of every piece of every body it crosses. after `L`, `U2` is blocked by the cut y = 1 splitting `UBM UBR UFM UFR uBM uBR uFM uFR`. `applyMove` and `applyMoves` throw a `RangeError` on a blocked turn, like the mixup 3×3×3.

## where pieces go

a legal turn moves exactly the pieces whose centres lie inside its family's interval: each centre p goes to r·p and each rotation m to r·m, where r is the turn's rotation; every other piece keeps its pose. two laws pin this (review finding 1 of batch 1: a model that spun the pieces of a half turn in place without moving their centres passed every earlier law):

- `turnFixtureLaw`: exact centres and rotations of all 24 pieces after a half turn of every family and after `L L' R R'` from solved, and after `L F2`. the table is written from geometry (a half turn about an axis negates the other two coordinates; `L` and `R'` take (x, y, z) to (x, -z, y), `R` and `L'` to (x, z, -y)), and the reference block of the tests re-derives every entry from those formulas.
- `turnPoseLaw`: in every sampled reachable state, every legal turn moves every piece as above.

the tests show both laws reject, family by family, a model that spins a family's pieces in place and a model that moves centres correctly but turns pieces about the wrong axis, and that the pose law and `L F2` reject turning pieces in their own frame (m·r). for some families turning pieces in their own frame is no error at all, so it is tested only as a whole: quarter turns exist only about x, so every reachable rotation keeps the x axis up to sign and commutes with the half turns `Rw Lw M x`; for `U D 2U 2D` no sampled state told the two apart either.

## the shape after each kind of turn

- half turns (every family except a quarter `L` or `R`): a cuboid state stays cuboid; the shape moves with the turned half and the set of occupied cells is unchanged up to which outer pieces sit where.
- a quarter turn of `L` or `R`: the turned column's four outer pieces swing from y = ±1.5 to z = ±1.5 or back, so each core piece's leaning direction flips between y and z. from solved, `L` leaves the four left corners sticking out front and back: `UFL` at (-1, -0.5, 1.5), `UBL` at (-1, 0.5, 1.5), `DFL` at (-1, -0.5, -1.5), `DBL` at (-1, 0.5, -1.5), all rotated by the `L` quarter.
- `F B Uw Dw` out of shape carry the sticking-out pieces with their core neighbours, so they move extensions between the left and right columns.

## restoring the shape

the shape is cuboid when the occupied cells are exactly the solved cells (`isCuboid`). `L L` restores it (equal to `L2`) and `L L'` returns to solved. jaap's phase 1: with two left corners sticking out to the front only and the rest cuboid, `Uw2 L' B2 L B2 L` restores the shape. the tests reach that case with `R' F2 R Uw2 L' Uw2` (found by search on the reference model) and check the fix. jaap's cuboid-shape sequences (phase 3 `R F2 Uw2 F2 R'`, phase 4 `F2 Uw2 R' Uw2 L F2 L2 Uw2 R Uw2 L` and `Uw2 L2 F2 L Uw2 F2 L2 F2 L F2 L2 Uw2 L`, phase 5 and 6 half-turn sequences) start and end in cuboid shape in the reference model, which supports the model.

## identities

from jaap: `M2` is his `U2 D2` (our `L2 R2`) followed by turning the puzzle around, so `M2 L2 R2 x2` is the identity; likewise `F2 B2 z2` and `Uw2 Dw2 y2`, and `L M2 L2 R2 x2 L'` out of shape. `L` has order 4. `(L F2 L' F2)5` is the identity by the reference model only, not by a source.

## batch 1 to batch 2

batch 1 held the puzzle as jaap does (4-long axis along x, 2×4 faces up and down). batch 2 turns the whole puzzle +90° about z; the physical puzzle and its mechanism are unchanged.

- coordinates: new (x, y, z) = (-old y, old x, old z), so old +x is new +y and old +y is new -x. a pose's rotation m becomes Q·m·Qᵀ with Q = [[0, -1, 0], [1, 0, 0], [0, 0, 1]].
- mechanism: dims (4, 3, 2), core (2, 3, 2), quarter faces `U D` become dims (3, 4, 2), core (3, 2, 2), quarter faces `L R`.
- families: `U D R L F B` become `L R U D F B`; `Uw Dw Rw Lw` become `Lw Rw Uw Dw`; `2R 2L` become `2U 2D`; `E` becomes `M` (`E` is `M'`, but both turn by half turns only); `x y z` become `y x z` (`y` is `x'`, half turns only). quarter turns keep their direction: old `U'` is `L'`.
- piece ids: old `Y Z X` becomes new `X' Z Y'`, with old x `L l r R` giving new y `D d u U` and old y `U E D` giving new x `L M R`. for example `UFl` becomes `dFL`, `EBR` becomes `UBM`, `DFR` becomes `UFR`.

| fixture | batch 1 | batch 2 |
| --- | --- | --- |
| quarter turn | `U`: `UFL UFl UFr UFR UBL UBl UBr UBR` at (-0.5, 1, -1.5) (-0.5, 1, -0.5) (-0.5, 1, 0.5) (-0.5, 1, 1.5) (0.5, 1, -1.5) (0.5, 1, -0.5) (0.5, 1, 0.5) (0.5, 1, 1.5) | `L`: `DFL dFL uFL UFL DBL dBL uBL UBL` at (-1, -0.5, -1.5) (-1, -0.5, -0.5) (-1, -0.5, 0.5) (-1, -0.5, 1.5) (-1, 0.5, -1.5) (-1, 0.5, -0.5) (-1, 0.5, 0.5) (-1, 0.5, 1.5) |
| its rotation | [[0, 0, -1], [0, 1, 0], [1, 0, 0]] | [[1, 0, 0], [0, 0, -1], [0, 1, 0]] |
| split | after `U`, `R2` by x = 1: `DBR DBr DFR DFr EBR EBr EFR EFr`; `L2` by x = -1: `DBL DBl DFL DFl EBL EBl EFL EFl` | after `L`, `U2` by y = 1: `UBR uBR UFR uFR UBM uBM UFM uFM`; `D2` by y = -1: `DBR dBR DFR dFR DBM dBM DFM dFM` |
| out of shape | `U`, `D'`, `U F2`; `F2 R2` legal, `U F2 R2` blocked | `L`, `R'`, `L F2`; `F2 U2` legal, `L F2 U2` blocked |
| restoring | `U U'`, `U U` = `U2`, then `R2` legal | `L L'`, `L L` = `L2`, then `U2` legal |
| phase 1 | `D' F2 D Rw2 U' Rw2`, fix `Rw2 U' B2 U B2 U`, cells (±0.5, 1, 1.5) | `R' F2 R Uw2 L' Uw2`, fix `Uw2 L' B2 L B2 L`, cells (-1, ±0.5, 1.5) |
| cuboid sequences | `D F2 Rw2 F2 D'`; `F2 Rw2 D' Rw2 U F2 U2 Rw2 D Rw2 U`; `Rw2 U2 F2 U Rw2 F2 U2 F2 U F2 U2 Rw2 U`; `2R2 D2 2R2 D2 2R2`; `R2 D2 F2 D2 F2 D2 F2 R2` | `R F2 Uw2 F2 R'`; `F2 Uw2 R' Uw2 L F2 L2 Uw2 R Uw2 L`; `Uw2 L2 F2 L Uw2 F2 L2 F2 L F2 L2 Uw2 L`; `2U2 R2 2U2 R2 2U2`; `U2 R2 F2 R2 F2 R2 F2 U2` |
| identities | `E2 U2 D2 y2`, `F2 B2 z2`, `Rw2 Lw2 x2`, `U E2 U2 D2 y2 U'`, `U U U U`, `(U F2 U' F2)5` | `M2 L2 R2 x2`, `F2 B2 z2`, `Uw2 Dw2 y2`, `L M2 L2 R2 x2 L'`, `L L L L`, `(L F2 L' F2)5` |
| one layer complete | `U F2 U D` | `L F2 L R` |

the last block of the tests checks this table: piece homes, carried half-spaces, the quarter rotation, the split lists, the phase-1 cells and every sequence map onto the batch-2 ones. when the contract was revised, the batch-1 and batch-2 reference models were also replayed side by side on these sequences and on 60 random 40-turn walks (2510 turns): every pose, the cuboid check, and the legality and blocked cuts of every turn at every step matched under the rotation.

## verified and assumed

verified against [jaap's 2×3×4 page](https://www.jaapsch.net/puzzles/cube234.htm) (fetched 2026-11-30) and its photo: the 24 cubies; which sides shape-shift; the 2×2×3 core with attached outer pieces; the outer layers turn only once complete; his notation; his phase-1 fix and cuboid-shape sequences, which the model reproduces.

assumed, not verified on a physical puzzle:

- an outer piece is held by its single neighbour toward the core. jaap only says "its adjacent part".
- completeness is per layer. when the top layer is complete and the bottom is not (reachable, for example `L F2 L R`), the model lets `U2` turn although the puzzle is not cuboid. jaap's sentence reads that way, but he also says his `L` and `R` (our `D` and `U`) only have meaning in cuboid shape. the tests do not freeze this case.
- no other quarter turn exists. a quarter turn of the middle slice `M` or of a wide `Lw` equals quarter turns of `L` and `R` plus a whole-puzzle `x` quarter turn, which this fixed frame leaves out. jaap does not say whether the physical puzzle allows it.

## open

- jaap describes two versions. one has bandaged and unbandaged internal edges (3 of each, hidden), which can block an outer layer even in cuboid shape after quarter turns; the other has identical internals and never blocks in cuboid shape. the reference model in the tests is the second. the tests freeze only what both share: core turns always legal, an incomplete outer layer never turns, every turn legal after half turns only. which version furl models is the owner's choice.
- puzzle id and display name.
- names of piece kinds in analytics and sticker labels: jaap's cuboid view calls the `u d` pieces of the left and right columns wing edges and the `u d` pieces of the middle column face centres, while his 2×2×3 view calls them corners and edges. cycles over cells of different shapes are not yet specified; only `identity` and the affected piece ids are frozen.
