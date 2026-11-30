# shape-shifting cuboids are missing

status: open

wanted: a general box-piece model for cuboids whose quarter turns change the shape, shipped with 2×3×4 as the first puzzle. later puzzles (2×2×4, 3×3×5 by mechanism, ...) become catalog-sized tasks once the model exists. background and per-puzzle research are in [puzzles](../puzzles.md#shape-shifting-cuboids).

agreed (owner, 2026-11-30):

- first puzzle is 2×3×4 (fisher, mf8). its mechanism is documented by [jaap](https://www.jaapsch.net/puzzles/cube234.htm): quarter turns of the 2×4 sides change the shape, after which it behaves like a 2×2×3, and solving restores the shape first.
- 2×2×4, 3×3×5 and the others wait: each needs its real mechanism verified before it is scoped.
- `antigravity/gemini-4-neon` is out of tokens, so the batch has no listed coach. the coach for this batch is the session that opened it (`claude/claude-sonnet-5-5`), recorded as a substitution per [process](../process.md).

model (from puzzles.md): each piece is a box with a position and rotation; a turn is legal only when its cut plane does not split a piece (`checkMove`); analytics must handle pieces moving between slots of different shapes. state-dependent legality and shape-shifting rendering from [mixup 3×3×3](0012-mixup-3x3x3.md) are the starting point.

## batch plan

1. contract and proof (`claude/claude-opus-5-5`, medium, assigned only for this): box-piece model, legality law and shape-restoring behavior for 2×3×4, derived from jaap's page. laws must reject "every turn is always legal" and "no turn is legal out of shape". frozen before 2.
2. implementation (`claude/claude-sonnet-5-5`, medium): domain, renderer and `CUBOID_CATALOG`-style registration for 2×3×4 in its own worktree. cannot edit frozen laws.
3. review (`codex/gpt-6.1-sol`, medium): fresh context, diff and contract only. one correction slot, then the integrated gate.

not launched yet. before launching: record base revision, writable files, frozen files, commands and exact launch arguments here; refresh `paseo usage`; start the guard with the plan.
