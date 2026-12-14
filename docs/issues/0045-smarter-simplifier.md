# smarter algebraic simplifier with rotation modes

status: done
category: improve

the current simplifier (`simplifyWithSpec` / `bend/simplify/simplify.bend`) only merges adjacent same-family turns mod order and commutes contiguous same-axis turns sorted by internal family index. on sequences with whole-puzzle rotations (such as `pocket-cube` macros using `RR`/`UU`/`FF`), this produces three problems:

- a face turn immediately after a same-axis rotation commutes ahead of it (`UU' RR' L` → `UU' L RR'`, `UU2 FF B'` → `UU2 B' FF`), splitting rotation pairs.
- multi-axis rotation strings are never reduced (`UU' RR' UU' RR'` stays 4 turns instead of `RR UU`).
- face turns separated by a rotation that act on the same physical face never merge or cancel (`L' RR UU B'` → `RR UU B2`, `L' RR UU B` → `RR UU`), and same-axis layer combinations like `Rw R' → M'` or `R L' M → x` are missed.

wanted:

- **two simplification modes in a dropdown menu** (same UI control pattern as `mirror` in `src/ui/sequence-controls.ts` and `src/styles/workspace.css`), stacking with `invert` and `mirror` in both workspace editor and guide embeds:
  - `off` (`null`): no simplification (button reads `simplify`).
  - `keep rotations` (`'keep-rotations'`, button reads `simplify: keep rotations`):
    - keeps whole-puzzle rotations in place rather than pushing all rotations to the end.
    - never commutes a non-rotation move across a rotation just to sort by family index (fixes `UU' RR' L → UU' L RR'`).
    - reduces contiguous rotation runs to a shortest equivalent word (0–2 turns) in the puzzle's legal whole-puzzle rotation group (e.g. `y' x' y' x' → x y`, `x y x y → y' x'`).
    - merges or cancels non-rotation turns across a rotation when conjugating across the rotation combines them with an adjacent turn on the other side (e.g. `L' x y B' → x y B2`, `L' x y B → x y`), iterating to a fixed point.
    - performs same-axis layer/wide/slice reductions (e.g. `Rw R' → M'`, `R L' M' → x`, `Rw L' → x`, `Uw D' → y`), choosing a strictly shorter (or equal-length canonical) exact representation when legal.
  - `drop rotations` (`'drop-rotations'`, button reads `simplify: drop rotations`):
    - absorbs intermediate whole-puzzle rotations by conjugating non-rotation turns into the starting frame (`R · m · R⁻¹`), runs full same-axis + layer/wide/slice reductions across the whole sequence, and emits at most one shortest net rotation (0–2 turns) at the end when the net rotation is non-identity.
- **exact state & legality guarantees across all puzzles**:
  - apply across every built-in puzzle (`3x3x3`, `pocket-cube`/bandaged 3×3×3, `cuboidPuzzle` 2×2–9×9 / 2×2×3 / 3×3×4, `3x3x2`, `super-3x3x3`, `mixup-3x3x3`, box cuboids `2×3×4` / `3×4×5`).
  - no BFS/state-space search; purely deterministic algebraic rewriting driven by each puzzle's family geometry (`axisVec`, `orientVec`, `layers`, `sign`, `order`, `group`).
  - preserve the exact final piece state (including piece orientation and whole-puzzle orientation) and step-by-step legality from solved on state-dependent puzzles (`createLegalSimplifier`); if a candidate rewrite is blocked by bandaging/shape-shifting/mixup/super constraints, fall back cleanly to the best legal reduction (down to merge-only / unchanged).
  - keep `bend/simplify/simplify.bend` intact so existing Bend proofs remain green; `PuzzleDefinition.simplifyMoves(moves, mode?)` defaults to `'keep-rotations'` when `mode` is omitted so existing callers remain compatible.
- **MCP / settings / playback**:
  - update `editor.simplify` in `src/mcp/contract.ts`, `src/mcp/store.ts`, `src/ui/workspace.ts`, and `src/ui/guide-embeds.ts` to `'keep-rotations' | 'drop-rotations' | null` (default `null`, matching `editor.mirror`), accepting legacy boolean `true` as `'keep-rotations'` and `false` as `null` when decoding/updating settings so existing clients/saved state do not break.
  - update MCP schema fingerprints / agent tests as needed; keep Bend playback state machine (`bend/playback/`) working cleanly (switching between `off`, `keep-rotations`, and `drop-rotations` must keep the step / end-stays-end behavior from `docs/product.md`).
- **verification**:
  - comprehensive unit and randomized property tests covering both modes across `3x3x3`, `pocket-cube` (including real `L1`/`L2`/`corner-edge-2-2`/`edge-3-and-orientation`/`edge-flip-2` cases), cuboids, `3x3x2`, `super-3x3x3`, `mixup-3x3x3`, and box cuboids: exact state preservation, legality preservation, idempotence, non-increasing length, rotation reduction, no wedging between rotations, cross-rotation merges/cancellations, and same-axis layer/wide/slice reductions.
  - update Playwright e2e tests (`acceptance`, `guides`, `pocket`, `agent`, etc.) for the simplify dropdown.
  - flip this issue to `status: done` and update `docs/status.md` upon completion.

candidate: v0.7.0
