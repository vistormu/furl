# shape-shifting cuboids are missing

status: done locally

wanted: a general box-piece model for cuboids whose quarter turns change the shape, shipped with 2×3×4 as the first puzzle. later puzzles (2×2×4, 3×3×5 by mechanism, ...) become catalog-sized tasks once the model exists. background and per-puzzle research are in [puzzles](../puzzles.md#shape-shifting-cuboids).

agreed (owner, 2026-11-30):

- first puzzle is 2×3×4 (fisher, mf8). its mechanism is documented by [jaap](https://www.jaapsch.net/puzzles/cube234.htm): quarter turns of the 2×4 sides change the shape, after which it behaves like a 2×2×3, and solving restores the shape first.
- 2×2×4, 3×3×5 and the others wait: each needs its real mechanism verified before it is scoped.
- `antigravity/gemini-4-neon` is out of tokens, so the batch has no listed coach. the coach for this batch is the session that opened it (`claude/claude-sonnet-5-5`), recorded as a substitution per [process](../process.md).

model (from puzzles.md): each piece is a box with a position and rotation; a turn is legal only when its cut plane does not split a piece (`checkMove`); analytics must handle pieces moving between slots of different shapes. state-dependent legality and shape-shifting rendering from [mixup 3×3×3](0012-mixup-3x3x3.md) are the starting point.

## batch (planned 2026-11-30)

base revision `f76f926` on `main`. commits are authorized by the owner on task branches only (owner identity, no agent attribution, no push, no merge into `main`). the coach (`907a4d91-8d8f-4d7f-9ea4-cd5fc6af06a3`, workspace `wks_10fb58ddeb53324f`) integrates after review.

| slot | workspace | branch | provider | writes |
| --- | --- | --- | --- | --- |
| contract | `wks_2c6fc7007adc514b` | `furl-0014-contract` | `claude/claude-opus-5-5` medium | `docs/shape-shifting.md`, `src/domain/boxPieceContract.ts` (types only), stub `src/domain/boxPuzzle.ts`, `tests/unit/boxPieceLaws.test.ts` |
| implementation | `wks_5f980d6576035524` | `furl-0014-impl` | `claude/claude-sonnet-5-5` medium | everything else for 2×3×4: real `src/domain/boxPuzzle.ts`, other new `src/domain/box*.ts`, a 2×3×4 renderer module, registration, ordinary tests, `docs/puzzles.md` section |
| review | `wks_5f980d6576035524` | read only | `codex/gpt-6.1-sol` medium | nothing |
| correction (only if review finds problems) | `wks_5f980d6576035524` | `furl-0014-impl` | `claude/claude-sonnet-5-5` medium | only what the findings name |

order: contract, then implementation (starts by merging `furl-0014-contract`), then review, then at most one correction, then the integrated gate in the main checkout. frozen after the contract slot: `docs/shape-shifting.md`, `src/domain/boxPieceContract.ts`, `tests/unit/boxPieceLaws.test.ts`; content hashes are recorded below when the contract slot ends. gate: `bun install`, `bun test tests/unit`, strict typecheck as in `justfile` `typecheck`; `bun run check` needs the bend toolchain and playwright browsers, which status.md records as missing, so a worker reports it as not run instead of skipping silently. the interface does not change (the puzzle appears in the existing cuboids window), so no figma comparison is required unless the implementation adds or moves a control; if it does it stops and reports.

time: progress report requested at 10 minutes, hard stop at 30 minutes per slot. the guard enforces both.

contract slot done: `furl-0014-contract` at `907b164`. sha-256 of the frozen files:

- `docs/shape-shifting.md` 9b70eb6c68af5b78a8780458684332cabc169f5776634ba77d558cbc5c7f90b3
- `src/domain/boxPieceContract.ts` ce4c88dbf6da120480d50e25d72916c51fdb22ea0b74e1fbde950c40250aa5af
- `tests/unit/boxPieceLaws.test.ts` 952a0ab4e59d22d7870c56666133dde73796afa9d09d085e8f6adad2b21a095f

the author's reference model passes every law and rejects the two wrong models; 17 tests fail against the stub by design.

defaults chosen by the coach for the contract author's open questions (owner said to proceed; revisit any of these):

1. physical version: the identical-internals one, which never blocks an outer layer in cuboid shape (matches the reference model).
2. notation: the existing layer notation and cuboid family list, with u and d quarter turns, not jaap's letters.
3. id `2x3x4`, name `2×3×4`, catalog group cuboids, the 4-long axis along x as in the contract.
4. analytics piece kinds: follow the contract's frozen identity and piece-id behavior; labels use wing edge and face center in cuboid shape and corner and edge in 2×2×3 shape where the existing analytics need names, otherwise the implementer picks and reports.


review findings (codex/gpt-6.1-sol, agent `c7da6093-7eb9-46d0-b79b-ac6066068ecd`, against `36cef5a`; unit suite 488 pass 0 fail, strict typecheck passes, frozen files unchanged):

1. p2, `tests/unit/boxPieceLaws.test.ts:323` (frozen): an in-memory mutant that rotates each `R2` piece in place without moving its centre passes all eight laws and both exact fixtures, so wrong half-turn permutations can pass the acceptance laws. this is an oracle gap, not an implementation bug. the correction writer must not touch it. it needs a separate contract-author slot; recorded as an open follow-up for the owner, outside this batch.
2. p2, `src/domain/boxPuzzle.ts:184`: the factory generates only unit cubes and cannot accept arbitrary piece boxes, so `docs/puzzles.md` and any comments calling it a general box-piece model over arbitrary boxes are inaccurate. correction: make the claims match the code (unit-cube pieces, mechanism spec for 2×3×4; other mechanisms and non-cubic boxes need their own verification). change the code only if accepting box sizes is a small, safe change; do not change behavior or frozen files.

### launch: contract

```text
you are the contract and test author for furl issue 0014 (shape-shifting cuboids, 2x3x4 first). you work alone and must not delegate or launch agents. read first: /Users/vistor/piwa/academy/rubiks/furl/AGENTS.md, then in the same checkout docs/issues/0014-shape-shifting-cuboids.md, docs/puzzles.md (sections on shape-shifting cuboids and puzzle authoring), docs/issues/0012-mixup-3x3x3.md, docs/verification.md. your workspace is your own git worktree on branch furl-0014-contract; read the main checkout only at those absolute paths and never write there.

goal: define the agreed behavior of the 2x3x4 shape-shifting cuboid as an executable oracle before any implementation exists. derive it from the real mechanism documented at https://www.jaapsch.net/puzzles/cube234.htm (fetch it; if you cannot, stop and report), not from convenience. record what you could verify and what you could not.

deliver, committing once at the end on furl-0014-contract with the owner's configured git identity and no Co-Authored-By or agent attribution:
1. docs/shape-shifting.md: the box-piece model (each piece a box with position and rotation), the piece list and slot layout of 2x3x4, the move set and notation, the legality law (a turn is legal only when its cut plane does not split a piece), what the shape is after each kind of turn, how the shape is restored, and the sources checked. lowercase, plain style like the other docs. state unverified points explicitly rather than guessing.
2. src/domain/boxPieceContract.ts: types and signatures only, no logic, describing the public boundary the implementation must satisfy and the existing PuzzleState/Move/MoveCheck conventions it plugs into (follow how src/domain/puzzleMixup3x3.ts and src/domain/cuboidPuzzle.ts expose state, checkMove, applyMove, statesEqual, analyzeEffect, simplify).
3. src/domain/boxPuzzle.ts: a stub exporting what the tests import (createBoxPuzzle and the 2x3x4 puzzle) whose functions throw 'not implemented'. the implementer will replace it.
4. tests/unit/boxPieceLaws.test.ts (bun test): laws and intended-state fixtures against the stub's public boundary: solved state; every legal move is invertible; move orders per family; a quarter turn of a 2x4 side changes the shape and the exact resulting piece positions; turns that would split a piece are rejected with the right check result; turns legal in cuboid shape but not out of shape and the reverse; restoring the shape; a known multi-move identity. inverse cancellation alone must not pass: include in the same file at least two deliberately wrong reference implementations (every move always legal; no move legal out of shape) and assert the laws reject both. the real tests are expected to FAIL against the stub; the wrong-implementation checks must run and pass on their own.

stop conditions: you cannot reach or understand the mechanism source; a product choice is needed (notation, which piece counts as a center, how the UI names turns): list it and stop instead of choosing. do not touch src/renderer, src/ui, registration files or any non-listed file. run `bun install` then `bun test tests/unit/boxPieceLaws.test.ts` and report which parts fail by design. send a progress report when asked at about 10 minutes. final report: files, commit id, what is verified versus assumed, open product questions.
```

### launch: implementation

```text
you are the implementation writer for furl issue 0014 (shape-shifting cuboids, 2x3x4 first). you work alone and must not delegate or launch agents. read first: /Users/vistor/piwa/academy/rubiks/furl/AGENTS.md, then in the same checkout docs/issues/0014-shape-shifting-cuboids.md, docs/puzzles.md, docs/architecture.md, docs/verification.md. your workspace is your own git worktree on branch furl-0014-impl.

step 1: run `git merge --no-edit furl-0014-contract` in your worktree. if it does not merge cleanly or the branch has no contract commit, stop and report. step 2: read docs/shape-shifting.md, src/domain/boxPieceContract.ts and tests/unit/boxPieceLaws.test.ts. these three files are frozen: you must not edit them. if you believe a law or the contract is wrong, stop and report a concrete counterexample; do not weaken it.

goal: implement the 2x3x4 shape-shifting cuboid so tests/unit/boxPieceLaws.test.ts passes: replace the stub src/domain/boxPuzzle.ts with the real general box-piece model (generic over piece boxes, not hard-coded to 2x3x4 beyond its spec), add the 2x3x4 puzzle spec and register it as a built-in puzzle in the cuboids group, and add a renderer module that draws the actual transformed piece boxes and keeps analytics anchors, arc clearance and raycast occlusion correct for non-cuboid shapes (follow src/renderer/mixup3x3.ts and docs/puzzles.md). also add ordinary unit tests for your own code (registration, rendering poses, view mapping) in new test files, and update the shape-shifting cuboids section of docs/puzzles.md and the comment atop src/domain/cuboidCatalog.ts to match. keep src/domain free of three.js. do not change existing puzzles' behavior.

checks you must run and report with exact output summaries: `bun install`, `bun test tests/unit`, the strict typecheck from the justfile `typecheck` recipe (if it needs generated bend modules that are missing, say so). do not claim `bun run check` or e2e ran unless it did. do not add or move any UI control; if the work seems to need one, stop and report. commit once at the end on furl-0014-impl with the owner's configured git identity and no Co-Authored-By or agent attribution; do not push or merge into main. send a progress report when asked at about 10 minutes. final report: files changed, commit id, command results, anything not done, open questions.
```

### launch: review

```text
you are the independent reviewer for furl issue 0014 (shape-shifting cuboids, 2x3x4 first). do not edit files and do not delegate or launch agents. your workspace is the implementation worktree on branch furl-0014-impl; the frozen contract is on branch furl-0014-contract, the base is main at f76f926. read /Users/vistor/piwa/academy/rubiks/furl/AGENTS.md and docs/issues/0014-shape-shifting-cuboids.md in that main checkout (absolute paths) for scope. you have not been given the writer's report on purpose: inspect the actual diff (`git diff f76f926..HEAD`, and `git diff furl-0014-contract..HEAD -- docs/shape-shifting.md src/domain/boxPieceContract.ts tests/unit/boxPieceLaws.test.ts` must be empty).

check: the three frozen files are unchanged; the implementation matches docs/shape-shifting.md and real 2x3x4 mechanics (https://www.jaapsch.net/puzzles/cube234.htm), not just the tests; the laws could not pass with a wrong model (try to find an incorrect implementation that passes them); legality is state-dependent and correct; rendering and analytics use the real transformed boxes; existing puzzles and registration are unchanged in behavior; no UI controls were added; src/domain has no three.js; claims in docs match what was done. run `bun test tests/unit` and the strict typecheck and report results.

report findings only, each with file, line and consequence, ordered by severity, or state plainly that there are none. do not praise or summarize the work.
```

### launch: correction

```text
you are the single correction writer for furl issue 0014 (shape-shifting cuboids, 2x3x4 first). do not delegate or launch agents. your workspace is the implementation worktree on branch furl-0014-impl. read /Users/vistor/piwa/academy/rubiks/furl/AGENTS.md and the "review findings" section of /Users/vistor/piwa/academy/rubiks/furl/docs/issues/0014-shape-shifting-cuboids.md (absolute path, read only). fix only what those findings name. docs/shape-shifting.md, src/domain/boxPieceContract.ts and tests/unit/boxPieceLaws.test.ts remain frozen; if a finding requires changing them, stop and report. rerun `bun test tests/unit` and the strict typecheck, commit once on furl-0014-impl with the owner's git identity and no agent attribution, do not push or merge. final report: what each finding became, commit id, command results.
```

## launch log

- 2026-11-30 15:12 utc: the contract slot was launched from the coach with the planned arguments. the guard stopped the batch with `unplanned worker` about two seconds later and canceled the agent (`cac9db51-2941-40ea-8861-0aeae1ce3666`) before it ran a turn; no slot was recorded as approved (state file shows all four slots empty). the contract worktree is untouched. likely cause: the coach's `create_agent` ran without a pending permission, so the guard never had an approval to match. the batch stays stopped; the slot is not refunded. next step needs the owner's decision.
- 2026-11-30 15:20 utc: owner chose to continue without the guard. the same four slots, prompts, time limits (progress at 10 minutes, stop at 30) and single correction round apply; the coach launches each slot directly through paseo `create_agent`. contract slot relaunched as agent `09fe9103-0246-4d6a-9c29-3cbaadc4d406`.
- 2026-11-30: contract `907b164`, implementation `36cef5a`, review (two p2 findings) and correction `eb401d3` done; `main` fast-forwarded to `eb401d3`, not pushed. integrated gate on `main`: `bun test tests/unit` 488 pass 0 fail, strict tsc clean, `vite build` ok, frozen-file hashes unchanged. not run: `bun run check`, e2e, any browser render of the 2×3×4, figma comparison (no control was added).

## open follow-ups

- oracle gap (review finding 1): the frozen laws accept a mutant that rotates each `R2` piece in place without moving its centre. needs a contract-author slot that adds a law pinning piece centres after half turns, then a check that the implementation still passes.
- the product defaults chosen by the coach (identical-internals version, existing layer notation, id and orientation, analytics labels) await owner confirmation; the other physical version of the 2×3×4 (hidden bandaged internals) is not modelled.
- 2×2×4, 3×3×5 (by mechanism) and the other shape-shifting cuboids still need their mechanisms verified before scoping. `createBoxPuzzle` builds unit-cube pieces only.

## batch 2 (owner approved 2026-11-30)

owner decisions: (a) add the centre-pinning law from review finding 1 now; (b) the 2×3 faces are the top and bottom (U and D), which replaces the earlier default of "4-long axis along x". the puzzle itself does not change: this is a proper rotation of the whole puzzle, so the 4-long axis is vertical, U and D (2×3 faces) turn by half turns only, and the 2×4 faces become the sides that quarter-turn and change the shape. coach choice inside that: rotate about z so old +x (long axis) becomes +y, which makes the old U/D quarter-turn faces become L/R and leaves F/B (3×4 faces) as half-turn faces; the contract author keeps the physical puzzle identical and moves only labels, orientation and fixtures. every other default from batch 1 stays.

base `495e76a` on `main`. commits on task branches only, owner identity, no agent attribution, no push, no merge by workers. no guard (as in batch 1), same slots, time limits (progress 10 min, stop 30 min) and single correction round.

| slot | workspace | branch | provider | writes |
| --- | --- | --- | --- | --- |
| contract 2 | `wks_d6ca5efe74155a33` | `furl-0014b-contract` | `claude/claude-opus-5-5` medium | `docs/shape-shifting.md`, `src/domain/boxPieceContract.ts`, `tests/unit/boxPieceLaws.test.ts` (all revised; they are the contract files, and this is the only slot allowed to edit them) |
| implementation 2 | `wks_ebe254860cf70139` | `furl-0014b-impl` | `claude/claude-sonnet-5-5` medium | whatever the revised contract needs in `src/domain/boxPuzzle.ts`, `src/renderer/box.ts`, registration, ordinary tests, `docs/puzzles.md` |
| review 2 | `wks_ebe254860cf70139` | read only | `codex/gpt-6.1-sol` medium | nothing |
| correction 2 | `wks_ebe254860cf70139` | `furl-0014b-impl` | `claude/claude-sonnet-5-5` medium | only what findings name |

### launch: contract 2

```text
you are the contract and test author for the second batch of furl issue 0014 (shape-shifting cuboids, 2x3x4). you work alone and must not delegate or launch agents. never use rm; deleting goes through `tin trash -y <path>`. read first: /Users/vistor/piwa/academy/rubiks/furl/AGENTS.md, then in the same checkout docs/issues/0014-shape-shifting-cuboids.md (whole file: batch 1 outcome, review findings, batch 2 decisions). your workspace is your own git worktree on branch furl-0014b-contract, based on main at 495e76a, which already contains the batch 1 contract, implementation and correction. read the main checkout only at absolute paths and never write there.

you are the only slot allowed to edit the three contract files: docs/shape-shifting.md, src/domain/boxPieceContract.ts, tests/unit/boxPieceLaws.test.ts. make exactly two changes and nothing else.

change 1, orientation: apply the owner's decision in "batch 2": the 2x3 faces are the top and bottom. the physical puzzle does not change. relabel the whole puzzle by a proper rotation so the 4-long axis is vertical (+y), U and D are the 2x3 faces (half turns only), the 2x4 faces are the sides that quarter-turn and change the shape, and the 3x4 faces are the other half-turn sides (rotate about z so old +x becomes +y, old U/D quarter-turn faces become L/R). update the piece layout, slot coordinates, move names, notation examples, shape descriptions and every fixture in the doc, the contract types and the tests consistently, and keep the reference model in the test file in sync. every law must still pass on the reference model, and the two wrong models must still be rejected. verify the relabeling by checking that each old fixture maps onto the new one under the rotation (show the mapping in the doc).

change 2, close review finding 1: add laws that pin where pieces go. an in-memory mutant that rotates each R2 piece in place without moving its centre passed all laws before; after your change a mutant of that kind must be rejected, for half turns and quarter turns of every move family, using exact expected piece positions and orientations from the reference model (derive them from the mechanism, not from the model's own output alone: cross-check at least the half turns against geometric rotation of the piece centres). add that mutant, and a second one that moves centres correctly but rotates pieces in place wrongly, to the file as deliberately wrong reference models and assert both are rejected.

do not touch any other file. keep the stub-free setup: src/domain/boxPuzzle.ts already holds the real implementation, so the real tests will FAIL against it until orientation changes land in the next slot; that is expected. the reference-model checks must all pass on their own. run `bun install` (and copy the gitignored src/generated from /Users/vistor/piwa/academy/rubiks/furl/src/generated into your worktree if it is missing, without committing it), then `bun test tests/unit/boxPieceLaws.test.ts` and report which tests fail by design. commit once at the end on furl-0014b-contract with the owner's configured git identity, no Co-Authored-By and no agent attribution. do not push or merge. send a progress report when asked at about 10 minutes. final report: files, commit id, which laws are new, what the old-to-new mapping is, results, open product questions (stop and list any product choice instead of making it).
```

### launch: implementation 2

```text
you are the implementation writer for the second batch of furl issue 0014 (shape-shifting cuboids, 2x3x4). you work alone and must not delegate or launch agents. never use rm; deleting goes through `tin trash -y <path>`. read first: /Users/vistor/piwa/academy/rubiks/furl/AGENTS.md, then in the same checkout docs/issues/0014-shape-shifting-cuboids.md (whole file), docs/puzzles.md, docs/architecture.md. your workspace is your own git worktree on branch furl-0014b-impl, based on main at 495e76a.

step 1: run `git merge --no-edit furl-0014b-contract`. if it does not merge cleanly or has no new contract commit, stop and report. step 2: read the revised docs/shape-shifting.md, src/domain/boxPieceContract.ts and tests/unit/boxPieceLaws.test.ts. these three files are frozen again: do not edit them. if you believe a law or the contract is wrong, stop and report a concrete counterexample; do not weaken it.

goal: make the real implementation satisfy the revised contract (orientation: the 2x3 faces are the top and bottom, the 4-long axis is vertical, the 2x4 sides quarter-turn and change the shape; plus the new piece-position laws). fix src/domain/boxPuzzle.ts, src/renderer/box.ts, registration, sequences (thumbnail and hero must still be valid moves in the new notation), view mapping (recompute which views are exact symmetries of the new orientation), analytics labels and ordinary tests in tests/unit/boxPuzzle.test.ts, and docs/puzzles.md and any comments that mention the old orientation. if a new piece-position law exposes a real bug in the model, fix the bug in the implementation. keep src/domain free of three.js. do not change existing puzzles' behavior. do not add or move any UI control; if the work seems to need one, stop and report.

checks to run and report with exact output summaries: `bun install` (copy the gitignored src/generated from /Users/vistor/piwa/academy/rubiks/furl/src/generated if missing, without committing it), `bun test tests/unit`, the strict typecheck `bun node_modules/typescript/bin/tsc --noEmit`. do not claim `bun run check`, e2e or a browser render ran unless it did; render a quick headless screenshot of the 2x3x4 in chromium via playwright if it works without installing anything globally, and report the outcome either way. commit once at the end on furl-0014b-impl with the owner's configured git identity, no Co-Authored-By and no agent attribution; do not push or merge into main. send a progress report when asked at about 10 minutes. final report: files changed, commit id, command results, anything not done, open questions.
```

### launch: review 2

```text
you are the independent reviewer for the second batch of furl issue 0014 (shape-shifting cuboids, 2x3x4). do not edit files and do not delegate or launch agents. your workspace is the implementation worktree on branch furl-0014b-impl; the revised contract is on branch furl-0014b-contract, the base is main at 495e76a. read /Users/vistor/piwa/academy/rubiks/furl/AGENTS.md and docs/issues/0014-shape-shifting-cuboids.md in that main checkout (absolute paths) for scope and the batch 2 decisions. you have not been given the writer's report on purpose: inspect the actual diff (`git diff 495e76a..HEAD`; `git diff furl-0014b-contract..HEAD -- docs/shape-shifting.md src/domain/boxPieceContract.ts tests/unit/boxPieceLaws.test.ts` must be empty).

check: the contract change is exactly the two decided changes (orientation relabeling by a proper rotation that keeps the physical puzzle identical, and the new piece-position laws) and nothing else; every old fixture maps onto its new one under that rotation; the new laws reject an in-place-rotation mutant and a wrong-centre mutant (try to build more mutants that pass: wrong permutation on quarter turns, wrong orientation index, legality ignoring shape) and report any that pass; the implementation, renderer, sequences, view mapping and analytics are consistent with the new orientation and with real 2x3x4 mechanics (https://www.jaapsch.net/puzzles/cube234.htm); legality stays state-dependent; existing puzzles unchanged; no UI controls added; src/domain has no three.js; docs match the code. run `bun test tests/unit` outside the sandbox if needed and the strict typecheck and report results.

report findings only, each with file, line and consequence, ordered by severity, or state plainly that there are none. do not praise or summarize the work.
```

### launch: correction 2

```text
you are the single correction writer for the second batch of furl issue 0014 (shape-shifting cuboids, 2x3x4). do not delegate or launch agents. never use rm; deleting goes through `tin trash -y <path>`. your workspace is the implementation worktree on branch furl-0014b-impl. read /Users/vistor/piwa/academy/rubiks/furl/AGENTS.md and the "review 2 findings" section of /Users/vistor/piwa/academy/rubiks/furl/docs/issues/0014-shape-shifting-cuboids.md (absolute path, read only). fix only what those findings name. docs/shape-shifting.md, src/domain/boxPieceContract.ts and tests/unit/boxPieceLaws.test.ts remain frozen; if a finding requires changing them, stop and report. rerun `bun test tests/unit` and the strict typecheck, commit once on furl-0014b-impl with the owner's configured git identity, no Co-Authored-By and no agent attribution, do not push or merge. final report: what each finding became, commit id, command results.
```

## batch 2 outcome

the owner requested a solo finish after claude and antigravity exhausted their allowances. the recovered contract at `f386e7f` is unchanged. the upright model, thumbnails, hero sequence and renderer fixtures pass all 497 unit tests, six bend proof suites, strict typecheck and both production builds. a live workspace played `L F` and rejected `L U` at the second turn in chromium, firefox, webkit, android and iphone emulation. desktop and mobile renders were inspected. the separate full-app browser suite stopped in acceptance section 17 on the standard cube: leaving simplify restored step 02/02 where the test expected 00/02. independent batch 2 review was unavailable.
