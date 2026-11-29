# puzzle modules duplicate rotation math, view mapping, simplification and cuboid generation

status: done

`puzzle3x3x2.ts`, `puzzleSuper3x3.ts` and `puzzleMixup3x3.ts` each re-implement 3d vector/rotation helpers, move-table generation, dihedral or octahedral view-relative move mappers and legality-checked simplification. adding more `N×N×N` cubes or cuboids (`2×2×2`, `4×4×4`, `5×5×5`, `2×2×3`, `3×3×4`, ...) would repeat the same boilerplate.

wanted: extract shared domain building blocks before adding the next batch of puzzles, keeping all existing puzzles (`3x3x3`, `3x3x2`, `super-3x3x3`, `mixup-3x3x3`) behavior-identical under `just test`:

- shared 3d rigid-rotation math (`dot`, `cross`, `rotateVec`, `near`) and orbit-frame table derivation.
- shared view-relative move mappers for octahedral and dihedral symmetry groups.
- shared legality-preserving simplification wrapper over `simplify-generic.ts` for bandaged puzzles (`checkMove`).
- a generic `createCuboidPuzzle(nx, ny, nz)` factory (domain + `createCuboidVisualSpec` wiring) so standard `N×N×N` cubes and non-shapeshifting cuboids can be added in ~20-30 lines each.
