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

## stopping rules

follow [the agent workflow](process.md) for batch budgets, fresh-context reviews, correction slots and escalation. stop and report to the owner on any unresolved product or contract gap, exhausted 20% quota reserve, failed assignment or review findings remaining after the single correction round.
