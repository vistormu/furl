# verification

the research proof gate is `research/sequence/PROOF.bend --verdict`; [the reproducible check](../research/sequence/check.ts) combines it with types, emitted-javascript tests, deliberate faults and browser execution. this is an executable research gate, not the final app check command.

[the parser/render check](../research/parser/check.ts) instantiates the bounded/reference contracts for generic signed primitive amounts and owner-qualified local IDs, and adds an 18-family 3×3 module. it checks 106 laws plus parser, scope, WebGL, animation and stale-edit fixtures; [the audit](audits/bend-parser-renderer.md) records the exact coverage and assumptions.

[the storage check](../research/storage/check.ts) combines six small domain laws with actual SQLite transactions, backup restoration, IndexedDB recovery, offline browser requests and two-device reconciliation. [its audit](audits/storage-sync.md) distinguishes conditional domain proofs from tested IO and delivery guarantees.

## established coverage

- [bounded_preserves_expansion](../research/sequence/BOUNDS-LAWS.bend): every successful bounded expansion equals the complete semantic primitive list, including order and inverse signs, for every expression and budget in the research model.
- `bounded_output_limit` in the same contract: successful output never exceeds the requested primitive count. resource exhaustion is a typed failure, not a truncated success.
- [resolution_matches_model](../research/sequence/REFERENCE-LAWS.bend): successful reference resolution equals recursive substitution at the supplied depth. companion laws cover first-match lookup, namespace separation, path membership, missing references, cycle guards and selected-binding inlining.
- [expansion_preserves_effect](../research/sequence/LAWS.bend): semantic expansion and direct evaluation agree for every expression and direction on the quarter-turn and third-turn toy puzzles.
- `expanded_inverse` in the same contract: reversing an expanded list and inverting primitives undoes its effect on those puzzles. general backward-AST/canonical-inverse list equality is tested rather than separately proved.
- [the 3×3 fixture](../research/cube-browser/generate.ts): inverse and fourth-power laws for six face turns, full commutator inversion and a fixed expected commutator state. the generation script emits the checked definitions and laws; the shared move-table and oracle provenance is recorded in [the audit](audits/bend-cube-browser.md).

success-refinement laws do not establish that all valid inputs succeed within any particular budget. independent positive fixtures, intended-move laws and deliberate faults accompany them. agreed numerical limits live in [acceptance](acceptance.md).

## assumptions and boundaries

bend proofs cover the checked bend definitions and stated claims. the parser, compiler translation, javascript emission, foreign values and actual browser wiring remain outside those proofs. the stronger kernel check narrows the proof-checking boundary; it does not verify the compiler or turn an incomplete specification into the intended product behavior.

only validated finite tagged data and safe nonnegative integer budgets may cross the javascript boundary. [the tested research adapter](../research/sequence/boundary.ts) enforces an explicit envelope before calling generated exports. it and its envelope are not a final storage codec or product policy.

the original reference specification uses a single explicit local scope and a separate saved namespace. the parser experiment qualifies local keys by owner and tests private saved environments and unused-dependency validation. name lowering and graph augmentation remain tested boundaries; draft/save propagation, deletion protection and synchronization are not covered by those substitution proofs.

the toy sequence proofs do not prove arbitrary puzzle mechanics. the bounded list-refinement theorem is independent of move order, but a real puzzle's primitive meaning still needs its own correctness evidence. the parser/render fixture covers faces, wide turns, slices and whole-cube rotations with marked centers; future puzzle families need separate evidence.

## remaining implementation checks

[implementation](implementation.md) defines the single `bun run check` entry point combining bend proofs, strict typechecking, unit/integration and `fast-check` sync property tests (`tests/unit/sync.property.test.ts`), production client/server builds, and five-browser Playwright acceptance checks. each e2e spec runs against its own fresh server and temporary SQLite database (cleaned up afterwards) and verifies server state through `bun dist/server/index.js op --db <path>`. local runs support `FURL_SKIP_BEND=1` (using existing `src/generated/bend/` when `bend`/`lean` are absent) and `FURL_E2E_SPECS` / `FURL_E2E_BROWSERS` narrowing (invalid or empty filters fail; narrowed runs report that they are not a full pass).

browser tests must exercise the implemented controls, focus, touch, stale-preview behavior and renderer against authoritative exact state. browser-engine and phone-emulation evidence does not replace target-browser and physical-device checks where required. the research WebGL viewer demonstrates a 3d boundary; it does not verify the eventual app's complete visual and interaction design.

[the bounded/reference proof audit](audits/bend-sequence-proofs.md) records measured results, failure injection and reproduction; earlier audits remain dated records of their respective experiments.

## shape-shifting cuboid

on 2026-11-30 the upright 2×3×4 passed the 497-test unit suite, six bend proof suites, strict typecheck and both builds. targeted workspace playback passed in chromium, firefox, webkit, android emulation and iphone emulation. independent review of the upright implementation is pending.

the subsequent `R U2` fix passed all 71 cuboid tests, strict typecheck and the app build. the exact sequence was rejected at step 2 in desktop and mobile chromium. the full gate has not been rerun on this fix. its preceding run stopped at standard-cube acceptance section 17: leaving simplify restored playback to `02/02` and the test expected `00/02`.
