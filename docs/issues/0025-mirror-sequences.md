# mirror sequences along a puzzle's symmetry planes

status: closed

algorithms often need a mirrored counterpart, such as left-right or top-down, and rewriting every move by hand is slow and error-prone.

wanted: a mirror feature that reflects a sequence across a chosen symmetry plane (such as left-right or top-down).

the available mirror operations should be defined per puzzle, since not every twisty puzzle has parallel opposite faces or the same symmetries.

implemented: per-puzzle `mirrorPlanes` on `PuzzleDefinition` (auto-derived in `src/domain/symmetry.ts` for all 15 built-in puzzles across left–right, top–bottom and front–back), a mirror dropdown beside `invert` and `simplify` that stacks with both and persists per open tab, and `mirror_planes` / `editor.mirror` in the MCP and agent bridge.
