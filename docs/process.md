# agent workflow

project-specific overrides on top of [hall's multi-agent laws](/Users/vistor/piwa/hall/laws/multi-agent/0000_index.md).

## project rules

1. follow [preparation](preparation.md) before writing app code; this workflow does not authorize implementation before interaction design.
2. use Paseo `create_workspace` (`isolation: worktree`, `mode: branch-off`, explicit `baseBranch`) per implementation task, with isolated dev-server port, temp data dir, browser profile, and storage db.
3. use [verification](verification.md) for the app check map. proofs cover checked definitions only, not generated js, adapters, or browser runtime. research commands under `research/` are experiment evidence, not the production app gate.
4. for visual UI changes, follow [0008_ui-figma-playwright.md](/Users/vistor/piwa/hall/laws/multi-agent/0008_ui-figma-playwright.md) against the approved figma frames.
5. commits are task-scoped, authorized in the batch brief, and never pushed without owner instruction.

## local guard

1. when running a guarded batch, start [the local guard](../research/workflow/guard.md) with the approved batch plan in a separate terminal and pass the coach its exact launch objects.
2. on interruption, inspect git state, durable task status, guard journal, pending permissions, and agent activity before taking ownership; consumed slots stay consumed.
3. note (2026-11-30, [issue 0014](issues/0014-shape-shifting-cuboids.md)): if `create_agent` runs without a pending permission, the guard has nothing to match and stops the batch with `unplanned worker`. unguarded batches require owner approval and keep the same slots and limits.
