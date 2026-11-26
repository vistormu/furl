# local workflow guard

inspected and tested 2026-11-25 on this Mac with Bun 1.4.5 and the installed TypeScript 7.0.2 compiler from the storage experiment. source and reproduction instructions are in [the guard guide](../../research/workflow/guard.md). no host settings were changed.

the guard uses the installed Paseo CLI and SDK 0.17.4. read-only inspection established `ls` agent fields and parent labels, `inspect` fields, the empty `permit ls` response, usage reports and the `permit allow`, `send` and `stop` command syntax.

`bun test research/workflow/guard.test.ts` passes 22 tests and 65 assertions in the final local run. it verifies launch matching, quota checks, separate Antigravity pools, worker delegation rejection, checkpoint and stop boundaries, durable slot consumption, restart handling, concurrency and cancellation failures with simulated adapters. the tests do not establish a provider-side token ceiling, supervisor availability or an OS security boundary.

strict TypeScript checking passes for the guard, CLI and tests. running the CLI against `guard.example.json` without `--run` validates the plan and makes no Paseo calls.

the external supervisor needs to remain running. a two-second polling interval plus CLI latency delays enforcement; hard process failure or an unreachable daemon can prevent cancellation. quota reports can lag real consumption. stopped agents may leave background processes. the CLI prints completion and a terminal bell; no push notification is implemented. normal batches must explicitly start supervision.

## live smoke result

one fresh Neon coach (`c70d763a-5f8c-4a51-8a15-840b738d51a0`, low effort, auto mode) requested a single planned Codex worker. refreshed reports exceeded the reserve for both routes. the guard stopped the coach before approval because it expected full permission requests from `permit ls`. the CLI actually returns summaries without tool arguments; bundled CLI source confirmed that `inspect` also omits those arguments. no worker launched and no model retry was made.

the adapter reads full requests through pinned `@getpaseo/client` 0.17.4. a read-only live SDK connection refreshed the first smoke coach successfully and confirmed idle status with no pending permissions. cancellation through the guard's CLI stop path therefore worked for the waiting coach.

## corrected live exercise

the owner authorized completing the remaining tests in one pass. one fresh Neon coach (`20a990b5-4aad-4c94-af0d-36646950f717`) and one Codex worker (`baff2443-ec9a-4ff6-a1b4-c53604cf2fc9`) ran at low effort, auto mode. the supervisor approved the exact planned launch at 22:36:05 UTC, requested a checkpoint at 22:36:16 UTC and stopped the batch for its shortened assignment limit at 22:36:25 UTC. the intentional stop returned exit status 1. no individual approval was supplied by the parent.

the worker timeline confirms its command started, the checkpoint message arrived and the worker reported that the command was still running and it was not stuck. subsequent direct inspection confirmed both agents idle with empty permission lists. the persisted state records the single consumed assignment, worker id, checkpoint flag and assignment-time stop. no review, correction or extra worker was launched.

`bun run research/workflow/live-quotas.ts` accepts live reports for Codex, Claude, Antigravity Gemini and Antigravity Claude, then rejects a locally injected 20% boundary on each route. this does not exhaust any real allowance. normal 10/30-minute boundaries, restarts, malformed requests and failure cases use deterministic simulated tests rather than more model runs. strict type checking passes for the guard, CLI, quota checker and tests.

exact worker workspaces may differ from the coach's workspace in the batch plan. a simulated check approves and tracks a worker in its declared task workspace; altered launch workspaces remain rejected by full-request comparison. this verifies the guard contract needed for worktrees, not actual parallel worktree integration. no further model calls were needed for this adjustment.
