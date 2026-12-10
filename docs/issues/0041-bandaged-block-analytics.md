# bandaged 3x3x3 analytics show plain 3x3x3 cubies instead of fused blocks

status: open

when analytics is enabled on a bandaged 3×3×3 (such as `pocket-cube`), `analyzeEffect` delegates to the plain 3×3×3 analyzer and draws separate arrows, orientation glyphs, and focus/dimming per individual cubie (e.g. 4 arrows for a `2×2×1` block and 2 arrows for a `1×1×2` block) instead of treating each fused block as one physical piece.

wanted:
- **block-level domain analytics (`src/domain/bandaged3x3.ts`):**
  - partition the 26 outer cubies into the puzzle's physical pieces (each fused block is 1 piece; each un-fused cubie is 1 singleton piece; `pocket-cube` has 14 physical pieces).
  - expose the physical piece list and cubie-to-piece mapping on `Bandaged3x3Puzzle` so domain and renderer share the same piece indices, ids, kinds (singleton `corner`/`edge`/`center`, or block dimensions like `2×2×1` / `1×1×2`), and member cubies.
  - `analyzeEffect(state)` reports `affected`, `cycles`, and `orientationChanges` at the physical-piece level:
    - closed cycles when pieces move into each other's home cubie footprints;
    - open paths `[homeSlot, destSlot]` (following `boxPuzzle.ts`) when a piece lands on a cubie footprint that is not any single piece's home footprint, so arrows never wrap falsely;
    - in-place orientation changes (1 entry per rotated block or twisted/flipped singleton) when a piece occupies its own home footprint with a non-identity pose;
    - `identity` is `true` iff every piece is in its exact solved pose.
- **block-level renderer analytics & focus (`src/renderer/bandaged3x3.ts`):**
  - draw one arrow per moving physical piece (closed cycle or open path) anchored at the visible exposed centroid of the piece's footprint, and one orientation glyph per in-place reoriented piece.
  - hovering, selecting, and focus-dimming treat all cubies of a fused block as one piece (hovering/focusing any cubie of a block highlights the whole block together and dims unaffected pieces).
- **tests & docs:**
  - unit tests in `tests/unit/bandaged3x3.test.ts` covering solved, single `D` turn on `pocket-cube` (4 physical pieces affected, not 9 cubies), cross-footprint moves (`D L' F'`), closed block cycles, and in-place orientation changes.
  - extend `tests/e2e/pocket.ts` to assert block-level analytics overlay behavior.
  - flip this issue to `status: done` and update `docs/status.md`.
