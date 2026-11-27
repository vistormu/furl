# implementation

v0.1 builds the 3×3×3 web app in bounded, dependency-ordered tasks following [the agent workflow](process.md). every task runs in its own branch/worktree after T0 lands on the committed base, with at most two parallel workers on disjoint files.

## automated check entry point

one command, `bun run check`, runs the complete integrated gate:

1. bend proofs: `bend --verdict` on all production modules (sequence core, bounds, references, parser/scope, 3×3 puzzle, simplifier, playback state machine, storage domain).
2. emit and typecheck: emit javascript from bend and run `tsc --noEmit`.
3. unit and integration tests: parser/unicode/lowering, 3×3 cubing.js oracle fixtures, simplifier equivalence, playback transitions, codec, SQLite transactions and `VACUUM INTO` backup/restore.
4. production build: `vite build` for the client PWA and service worker, plus server bundle check.
5. browser end-to-end tests: Playwright across chromium, firefox, webkit, Pixel 7 emulation and iPhone 15 emulation against the built app and a loopback Bun server.

evidence boundary: the research experiments in `research/` already proved bend kernel checks, JS emission, 18-family 3×3 cubing.js oracle agreement, Three.js rigid layer-turn animation, IndexedDB/SQLite transactions and the five-browser Playwright harness. T0 wires those into the production layout, Vite PWA build and unified `bun run check` runner.

## tasks

| task | mode | owned paths | depends on | pass criteria |
| --- | --- | --- | --- | --- |
| T0 | sequential | `package.json`, `tsconfig.json`, `vite.config.ts`, `scripts/check.ts`, base dirs | committed base | `bun run check` runs end-to-end on a smoke bend proof, strict TS check, Vite build and Playwright smoke test. |
| T1 | sequential | `bend/sequence/`, `bend/puzzle3x3/`, `src/domain/` | T0 | lexer, parser, scoped bindings, agreed bounds from [acceptance](acceptance.md), inversion, 18-family 3×3 state and piece-cycle/orientation analysis pass bend proofs and cubing.js oracle fixtures. |
| T2 | parallel A | `bend/simplify/`, `bend/playback/`, `src/domain/playback.ts` | T1 | algebraic rewrite rules (cancel, merge, 3×3 opposite-axis commute preserving orientation and whole-puzzle rotations) pass effect-preservation proofs/tests; discrete playback and edit-version transitions pass unit tests. |
| T3 | parallel B | `bend/storage/`, `server/`, `src/storage/`, `public/sw.ts` | T1 | IndexedDB envelope, Bun/SQLite API (`POST /sync/mutations`, `GET /sync/snapshot`), WAL and `VACUUM INTO` backup script, offline outbox and reconciliation pass integration and five-browser offline/two-device tests. |
| T4 | parallel C | `src/renderer/` | T1 | Three.js 26-piece cube, rigid layer-turn animation, independent camera orbit, piece picking, cycle arcs (origin dot, halo, arrowhead), 0.26 uniform fade and isometric center-rotation arcs pass WebGL and midpoint fixtures. |
| T5 | sequential | `src/ui/`, `src/styles/`, `index.html` | T2, T3, T4 | desktop and 390px mobile views match all 13 approved frames in [design](design.md): folder tabs, Cousine syntax highlighting, `$` completion, Helix inline diagnostics, expanded/simplified turn strips, playback bar, analytics piece-label bar with Greek-name entry, library list well and deletion protection. |
| T6 | sequential | `tests/e2e/` | T5 | all scenarios in [acceptance](acceptance.md), keyboard/focus/touch/a11y checks and the full integrated `bun run check` pass across all five browser configurations. |

homelab deployment wiring (tailnet/TLS routing, service supervisor and backup cron schedule) is outside the core app acceptance tasks and runs after T6.

## v0.2 compliance batch (T7)

- base revision: `cb7403f` (`Update product, design and acceptance specs for v0.2 merged cube view`).
- goal: bring the renderer, UI, assets, tests and developer tooling into full compliance with all 13 updated Figma `app` frames (`4LiMuy5krWmmXFkplwKqfh`) and the contracts in [product](product.md), [design](design.md) and [acceptance](acceptance.md), plus add a `justfile` with common commands including a normal `bun` dev run and a clean-slate run that wipes local and server state.
- writable files: `src/renderer/**`, `src/ui/**`, `src/styles/**`, `src/assets/**`, `src/main.ts`, `index.html`, `vite.config.ts`, `server/index.ts`, `tests/unit/**`, `tests/e2e/**`, `justfile`, `package.json`, `public/favicon.svg`.
- frozen contracts and proofs: `bend/**`, `docs/product.md`, `docs/design.md`, `docs/acceptance.md`, `docs/language.md`, `docs/storage.md`.
- lineup and slots:
  1. `T7` writer: `claude/claude-sonnet-5-5` (medium) in isolated worktree branch `t7-v02-compliance` off `cb7403f`.
  2. `T7-review` independent reviewer: `codex/gpt-6.1-sol` (medium) in the same worktree after writing stops, inspecting `git diff cb7403f` and live desktop/mobile Playwright screenshots against the 13 Figma frames without the writer's report.
  3. `T7-fix` correction slot (at most one, only if review finds defects): `claude/claude-sonnet-5-5` (medium) in the same worktree.
- pass criteria: `bun run check` passes completely (all Bend proofs, `tsc --noEmit`, unit tests, Vite PWA + server builds, five-browser Playwright e2e); desktop and 390px mobile Playwright screenshots match all 13 approved Figma frames without visual drift, layout misalignment or unrequested controls; `just` recipes work including normal dev and clean-slate reset.
- commits: workers leave changes uncommitted in the worktree (or task-scoped without pushing); coach integrates into `main`, runs the full integrated `bun run check`, updates `docs/status.md`, and commits with the owner's identity without agent attribution. pushing is not authorized.

## v0.2 polish batch (T8)

- base revision: `8cda67e`.
- goal: fix five owner-reported interaction and visual issues: (1) d-pad up/down camera pitch looping between two views, (2) top/bottom faces locked to one orientation instead of supporting all four orientations, (3) simplify 2-cycles (swaps) to a single double-headed arrow, (4) replace weirdly stretched Unicode cassette transport glyphs with crisp uniform inline SVG icons, and (5) eliminate analytics overlay flicker during continuous playback.
- writable files: `src/renderer/**`, `src/ui/**`, `src/styles/**`, `tests/unit/**`, `tests/e2e/**`.
- frozen contracts and proofs: `bend/**`, `docs/**`.
- lineup and slots: `T8` writer (`claude/claude-sonnet-5-5`, medium) in isolated worktree `t8-v02-polish`; `T8-review` independent reviewer (`codex/gpt-6.1-sol`, medium); optional single correction slot `T8-fix` (`claude/claude-sonnet-5-5`, medium).
- pass criteria: all 5 issues fixed with unit + e2e test coverage, desktop/mobile visual check of cassette icons and 2-cycle arrows, and full `bun run check` passing.

## stopping rules

follow [the agent workflow](process.md) for batch budgets, fresh-context reviews, correction slots and escalation. stop and report to the owner on any unresolved product or contract gap, exhausted 20% quota reserve, failed assignment or review findings remaining after the single correction round.
