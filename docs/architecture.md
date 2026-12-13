# architecture

bend owns domain logic; the browser uses emitted javascript, with typescript for platform integration and three.js for 3d presentation. this is the agreed ownership split, supported by [the parser/render experiment](audits/bend-parser-renderer.md). implementation readiness still follows [preparation](preparation.md).

## ownership

| behavior or state | owner |
| --- | --- |
| text tokenization/parsing, sequence structure and postfix meaning | bend |
| local/library name binding, scoped resolution and dependency validation | bend |
| bounded expansion, inversion, sequence effects and exact puzzle state | bend |
| discrete playback transitions, edit versions and stale-result decisions | bend |
| algebraic simplification (rotation-aware & layer-aware across all puzzles; basic 3×3×3 laws in bend) | typescript domain (`simplify-generic.ts` / `simplify-legal.ts`) + bend proofs |
| forms, focus, accessibility, unicode classification and browser event delivery | typescript/platform adapter |
| meshes, camera, interpolation, selection picking and graphics resources | three.js/typescript renderer |
| browser persistence and network/storage effects | platform adapters; domain validation remains in bend |

the [storage/sync contract](storage.md) defines the version-one persistence and delivery boundaries; IndexedDB, Bun/SQLite and plain TypeScript/DOM with plain CSS are adopted for v0.1 ([web stack](decisions/0001-web-stack.md)). homelab deployment packaging (tailnet/TLS routing and backup cron scheduling) remains separate from core app acceptance.

## data flow and contracts

1. a platform adapter supplies validated finite character data and source positions. puzzle definitions supply primitive tokens and aliases; the shared language reserves `$` references and structural punctuation rather than cube-specific letters.
2. bend parses into a syntax tree, preserving primitive family/amount, reference names and diagnostic source ranges. primitive `R2` and explicit repetition `(R)2` retain different playback structure.
3. names resolve in the owning sequence definition. local identity includes its owner; library identity is stable independently of display names. a referenced saved sequence uses its saved expression and its own binding environment.
4. validate all stored dependencies, including unused definitions, so errors and cycles are surfaced on the owning entry and its dependents without changing the expression's executed moves. named sequences auto-save and sync even with syntax, undefined-name or cycle errors, disabling playback and analytics until fixed; schema validity, target-reference existence and deletion protection remain enforced at save and sync per [storage](storage.md).
5. bounded expansion returns a complete operation list or a typed failure. the puzzle module interprets operations using its own move orders, legality and piece/orientation definitions (see [adding a puzzle](puzzles.md)).
6. the renderer receives authoritative exact state and presentation inputs. it may interpolate a turn, but it snaps to the exact endpoint and never derives puzzle state from floating-point meshes. camera movement is not a puzzle operation.
7. browser callbacks carry edit/version identifiers into the authoritative transition logic. stale completion cannot replace a newer draft or restart playback after invalid input.

persistent UUID identities and versioned source/binding records follow [storage](storage.md); research natural-number IDs remain transient compiler mappings. agreed numerical budgets live in [acceptance](acceptance.md).

workspace and guide sequences share transform controls and turn strips. player strips scrub to the selected turn, including from a collapsed embed, and result strips show the final step. both renderers apply the same overlay filter when a selected piece has a focused effect.

## integration and trust

bend and lean are build/check tools, not phone runtime dependencies. browsers cache emitted javascript with the PWA. the v0.1 sync service uses Bun and SQLite ([storage](storage.md)); homelab deployment packaging remains separate work.

prove domain behavior on the same bend definitions used at runtime. test character classification, codecs, compilation, DOM events, actual graphics, storage and synchronization at their real boundaries. [verification](verification.md) states the current proof and test coverage; it must not be widened by implication.

## implementation plan

bounded tasks, file ownership and the single `bun run check` gate are defined in [implementation](implementation.md). see [status](status.md) for the current task.
