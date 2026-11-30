# filler text in the editor errors and the agent connections panel

status: done locally (merged to main, unpushed)

wanted (owner, 2026-11-30): remove filler text. two places.

1. the editor's blocked-move message (`src/ui/workspace.ts` builds `move R at step 2 is blocked: <reason>` and the puzzle's `reason` can be long, for example the box puzzle lists the pieces a cut would split, the super 3×3×3 adds a fault description, the mixup 3×3×3 describes slots and slices). the editor shows `<move> is blocked at step N: <short reason>` instead, with these short reasons: box puzzles `cut would split a piece`, super 3×3×3 `<face> circle not aligned`, mixup 3×3×3 `an edge blocks the slice`. the long reason stays in the domain error and in the api's `blocked_turn` reply, unchanged, because agents benefit from it. other editor diagnostics are already short and stay.
2. the `agent connections` panel (`src/agent/panel.ts`): remove the intro paragraph; the placeholder becomes `name`; the one-time notice becomes `shown once`; keep the https warning, the states (`no connections yet.`, `not connected to furl. trying again.`) and the copy and revoke controls. update `docs/agent-http.md` copy to match (the owner requests this contract change).

one writer, `codex/gpt-6.1-sol` medium, branch `furl-0020-copy`, from the commit that adds this issue. commits on the branch only (owner identity, no agent attribution, no push, no merge). no model review: the coach reads the diff and the screenshots. writable: `src/ui/workspace.ts` (the message only), `src/agent/panel.ts`, `docs/agent-http.md`, the unit and e2e tests that assert these strings (`tests/unit/*`, `tests/e2e/*`), nothing else. domain files, `src/mcp/*`, `src/agent/wire.ts` do not change.

acceptance: unit tests assert the new editor text for a blocked turn on each of the three puzzle families and that the api reply still carries the full reason; panel tests and the agent e2e assert the new copy; live desktop and mobile screenshots of the panel (empty, created, listed) and of one blocked-move editor error are rendered with playwright into `/tmp/furl-0020/shots` and compared with the previous look (no layout drift, no new controls). gate: `bun test tests/unit`, strict tsc, `tests/e2e/agent.ts`.

time: progress at 10 minutes, hard stop at 30.

## outcome (2026-11-30)

merged on `main` (`04013d0`). the editor shows `<move> is blocked at step N: <short reason>` with `cut would split a piece` (box puzzles), `<face> circle not aligned` (super 3×3×3) and `an edge blocks the slice` (mixup 3×3×3); the api's `blocked_turn` reply keeps the full reason (tests assert it). the connections panel lost its intro paragraph, its placeholder is `name`, its one-time notice is `shown once`, the https warning, states and controls are unchanged. checked by the coach: gate on `main` (unit tests and strict tsc) and the desktop screenshots of the created panel and of a blocked-move editor error, no layout drift. a puzzle other than the three families that gains blocked moves would get the box message by default in `blockedMoveMessage`; add its case when it does.
