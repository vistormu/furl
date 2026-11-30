# agents cannot try sequences on a cube for the owner

status: done locally (merged to main, unpushed; review found no blocking issues; minor test gaps: no 2×3×4 blocked-turn test, request_id_reused over stdio only for create_session)

wanted: [increment 1 of the agent api](../decisions/0004-agent-api.md#implementation-increments), so an agent can help the owner solve any puzzle registered in furl. the owner gives a scramble as a move sequence, the agent replays it in a private session, tries its own sequences, inspects the result and reports back. no live workspace access (increments 3 and 4 need the pairing design first).

agreed (owner, 2026-11-30): scope is increment 1 only. one codex writer, one Claude review, the coach only coordinates and runs the gate.

scope: the tools `list_targets` (private targets only), `describe_puzzle`, `create_session` (puzzle id source only), `apply_sequence`, `inspect_cube`, `close_session`, exactly as in the decision. the `position` section of `inspect_cube` also reports `solved` (boolean) so an agent can tell a solve from a near miss; this is the only addition. every puzzle in the app's registry must work, including cuboids, the 3×3×2, super and mixup 3×3×3 and the 2×3×4 shape-shifter, reusing the app's domain modules (`src/domain`), not a copy. no three.js. in-memory sessions only. errors use the decision's typed codes (`unknown_id`, `invalid_input`, `invalid_sequence` with source spans, `blocked_turn` with zero-based expanded turn index, move and reason, `request_id_reused`).

## batch

base: the commit that adds this plan, on `main`. commits are authorized on the task branch only (owner identity, no agent attribution, no push, no merge).

| slot | provider | branch | writes |
| --- | --- | --- | --- |
| implementation | `codex/gpt-6.1-sol` medium | `furl-0015-impl` | `src/mcp/**`, `tests/unit/mcp*.test.ts`, `package.json` and `bun.lock` (pin `@modelcontextprotocol/sdk` and its schema dependency), a `justfile` recipe `mcp`, `docs/agent-api.md` (launch command, tool schemas, error examples) |
| review | `claude/claude-sonnet-5-5` medium | read only | nothing |
| correction, only if the review finds problems | `codex/gpt-6.1-sol` medium | `furl-0015-impl` | what the findings name |

acceptance (the writer adds these as contract tests, the reviewer checks they would fail on wrong behavior):

- a real stdio client from the sdk lists the six tools with input and output json schemas, and drives create, apply, inspect, close end to end against `bun src/mcp/server.ts`.
- for every registered puzzle: `describe_puzzle` lists it, a session starts solved (`solved: true`), a scramble followed by its inverse returns to solved.
- a state-dependent blocked move on mixup or the 2×3×4 returns `blocked_turn` and leaves the revision unchanged.
- results agree with the domain modules used directly (same position for the same sequence).
- identical retry with the same request id returns the original outcome; reuse with a different payload fails with `request_id_reused`.
- closed or unknown ids return `unknown_id`; two stdio clients cannot address each other's sessions.

gate: `bun install`, `bun test tests/unit`, the `justfile` typecheck. `bun run check` needs the bend toolchain and browsers, which status.md records as missing; report it as not run.

time: progress at 10 minutes, hard stop at 30 per slot. the coach waits for the finish notification. unguarded by owner decision, as in 0014, same slots and limits.
