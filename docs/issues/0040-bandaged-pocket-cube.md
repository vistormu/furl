# add bandaged 3x3x3 engine and pocket cube

status: open

wanted: add a generic data-driven bandaged 3×3×3 engine (`createBandaged3x3` + catalog table + shared bandaged renderer) and register the Meffert's / DIY-kit **Pocket Cube** (`pocket-cube`, display name `Pocket Cube`, category `3x3x3 modifications`) as the first built-in preset, leaving all existing puzzles unchanged.

- **generic bandaged 3×3×3 model (`src/domain/bandaged3x3.ts` + `src/domain/bandagedCatalog.ts`):**
  - a bandaged 3×3×3 preset is defined by its metadata (`id`, `name`, `category`, `defaultWorkspaceName`, `thumbnailSequence`, `heroSequence`, etc.) and its partition of the 26 outer 3×3×3 cubies into rigid blocks (every cubie appears in at most one multi-cubie block; unlisted cubies are `1×1×1` singletons).
  - validate the block spec at creation time: no duplicate cubies across blocks, and every block is face-connected.
  - move legality (`checkMove(state, move)`): a move is legal in `state` iff every fused block has all of its member cubies either all inside the moving layer(s) or all outside the moving layer(s) (no block is split by a cut plane). whole-cube rotations (`x`, `y`, `z`) are always legal.
  - reuse shared domain helpers: `createLegalSimplifier` for legality-preserving simplification, and `createViewMapper` / `createMirrorPlanes` restricted to the exact symmetries of the 3×3×3 that preserve the bandage block partition (for `pocket-cube`, the order-6 $D_3$ symmetry around the `UFR–DBL` diagonal and its 3 mirror planes).
  - register `src/domain/bandagedCatalog.ts` in `src/domain/builtin.ts` and export from `src/domain/index.ts` so server sync codecs and MCP recognize `pocket-cube`.
- **pocket cube preset (`pocket-cube`):**
  - default front view (`UFR`) shows the seemingly 2×2×2 corner in front:
    - 2 × `1×1×1` corners: `UFR`, `DBL`
    - 3 × `1×1×1` edges: `UF`, `UR`, `FR`
    - 3 × `1×1×1` centers: `U`, `F`, `R`
    - 3 × `2×2×1` blocks: `{D, DF, DR, DFR}`, `{B, UB, BR, UBR}`, `{L, UL, FL, UFL}`
    - 3 × `1×1×2` blocks: `{DBR, DB}`, `{DFL, DL}`, `{UBL, BL}`
  - from solved, `D`, `B`, `L` (and wide turns `Uw`, `Fw`, `Rw` which move the complement of `D`, `B`, `L`, plus `x`, `y`, `z`) are legal; `U`, `F`, `R`, `M`, `E`, `S`, `Dw`, `Bw`, `Lw` are blocked. after legal turns (e.g. `D`), blocks shift and dynamically unlock/lock faces.
  - `thumbnailSequence` and `heroSequence` must be legal from solved and visually showcase the bandaged blocks.
- **shared bandaged renderer (`src/renderer/bandaged3x3.ts`, registered in `src/renderer/index.ts`):**
  - visually fuses adjacent cubies within the same block (bridging the body gap and sticker seam across coplanar joined faces) so `2×2×1` and `1×1×2` blocks read as solid bandaged pieces rather than separate 3×3×3 stickers.
  - keeps smooth turn animation, picking/hover, sticker labels, and analytics cycle overlays working cleanly.
- **diagnostics, docs & tests:**
  - `blockedMoveMessage` in `src/domain/puzzles.ts` returns a clear reason when a bandaged cut is blocked (e.g. `cut would split a bandaged block`).
  - unit tests in `tests/unit/bandaged3x3.test.ts` covering block validation, move legality from solved and after dynamic unlocking, `checkMove` / `validateMoves`, legal simplification, symmetry/view-mapping/mirror-plane round-trips, and catalog registration; update any existing unit tests that assert exact puzzle counts/lists.
  - e2e test in `tests/e2e/pocket.ts` verifying `/puzzles` tile, setup & workspace creation, legal sequence execution, blocked-move error on `U` from solved, invert toggle, playback, and analytics.
  - document the bandaged factory/catalog in `docs/puzzles.md`, and mark this issue `status: done` and update `docs/status.md` in the final commit.
