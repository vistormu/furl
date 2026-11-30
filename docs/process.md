# agent workflow

build from the agreed product contracts, with a thin coach, bounded assignments and an independent review. app features still follow [preparation](preparation.md); a working agent procedure does not authorize implementation before interaction design.

this adapts [burk's process](/Users/vistor/piwa/kamjapowered/burk/docs/engineering/process.md) and [hall's multi-agent rulebook](/Users/vistor/piwa/hall/rulebooks/multi-agent.md). [the workflow exercise](audits/agent-workflow.md) establishes assignment, rejection and fresh-context substitution; [the guard audit](audits/workflow-guard.md) establishes the tested automation and its limits.

## lineup and reserves

use the football analogy: the coach coordinates, the starting lineup performs the assigned work, and the bench holds suitable alternatives with spare allowance. models can play different positions. these assignments are operational starting choices, not a comparative model ranking.

initial lineup:

| position | starter | reserve |
| --- | --- | --- |
| coach | `antigravity/gemini-4-neon`, medium | `claude/claude-opus-5-5`, medium |
| implementation and ordinary tests | `claude/claude-sonnet-5-5`, medium | `codex/gpt-6.1-sol`, medium |
| independent review of a Claude implementation | `codex/gpt-6.1-sol`, medium | `claude/claude-sonnet-5-5`, medium, with a different writer |
| difficult domain contract or proof | `claude/claude-opus-5-5`, medium, only when assigned | `antigravity/claude-opus-5-5`, medium |

when Codex writes, use a fresh Claude reviewer. keep GPT-6.2 out of the initial lineup given the owner's experience. use plain Neon, not Antigravity's planner/executor Orchestrator mode. consult current Paseo profiles and model discovery before launching; an unavailable starter does not authorize a silent replacement.

Claude Opus 5.5 through Antigravity is an agreed reserve route when the separate Claude Code subscription is exhausted, subject to Google plan availability and remaining Antigravity allowance. route assignments explicitly: the model name alone does not identify the allowance. [Antigravity model availability](https://antigravity.google/docs/models) and [plans](https://antigravity.google/docs/plans) describe the provider boundary; the guard reads the applicable live pool.

a substitute on the same allowance is not independent reserve capacity. choose the next batch using remaining quota and reset times, rather than trying to equalize token counts across providers. include the coach's use in that accounting; it should consume the least through a narrow role, not a promised numerical allocation.

## responsibilities

- owner: settles product behavior, scope, budget changes and unresolved contract questions. agreements go into their lasting docs in the same turn.
- coach: reads status and the relevant contracts, prepares the batch, assigns, receives reports, orders integration and communicates completion or blockers. it does not repeat worker investigations or implement features alongside them.
- contract/test author: receives a separate assignment only when a domain law, acceptance oracle or public boundary needs defining or changing. it derives expected behavior from agreed requirements and demonstrates that the relevant incorrect behavior is rejected. this role need not run for every task.
- writer: implements within assigned ownership and writes ordinary implementation tests. it cannot weaken the agreed acceptance behavior or edit frozen contract/oracle files. a failing proof or doubted oracle returns to the coach with a concrete counterexample; a product gap goes to the owner. any task that changes the interface must pull the approved Figma screenshots and design context, render live desktop and mobile screenshots in Playwright, and compare them against the Figma frames before reporting done.
- reviewer: a fresh agent, preferably from the other provider, reads the contract and actual diff without the writer's report or reasoning. it checks scope, intended behavior, proof/runtime correspondence, oracle integrity and relevant adapters; findings identify file, line and consequence. it does not edit code. for any interface change, the reviewer must inspect live desktop and mobile screenshots against the approved Figma frames and reject visual drift, layout misalignment or unrequested controls.

new or changed acceptance tests and laws need independent review just as implementation does. proofs cover the definitions actually checked; [verification](verification.md) governs claims about generated JavaScript, adapters and browsers. do not replace domain correctness with algebraic consistency alone.

## batch budget

agreed reserve: leave 20% of every applicable quota window for the account and pool used by an assignment. this is the owner's starting threshold, not a measured guarantee. check fresh usage before a batch or substitute. reaching the reserve stops new work; in-flight work can still consume it.

agreed time policy: request progress at 10 minutes and use a provisional hard stop at 30 minutes per assignment. the report says what passed, what remains and whether the worker is stuck. the coach may stop earlier. elapsed time is not token usage.

batch limits:

- at most two active workers in addition to the coach; workers cannot delegate. use planned parallelism only for independent contracts and disjoint file ownership.
- one implementation assignment per task, one independent review per bounded batch and at most one correction round. a correction is a separate named slot in the plan, not a free retry. the integrated gate runs after correction; unresolved findings return to the owner.
- use a fresh context for each assignment, with only the required docs and artifacts. pin provider, model and effort; start at medium or lower. higher effort needs an explicit revised assignment because the current guard accepts only low or medium.
- no automatic committees, background continuation, recursive delegation, provider switches after a stop or replacement workers beyond the plan. deterministic checks run as commands, not additional model assignments.

## prepare and assign

1. read `AGENTS.md`, `docs/status.md` and git state. follow the current preparation stage. choose a bounded batch with observable pass criteria; do not turn open product decisions into implementation choices.
2. define each task's goal, requirement links, base revision, writable files, frozen laws/tests, dependencies, exact commands and stop conditions in the relevant project task or topic doc. no separate session or handoff file. a launch prompt points to those facts and names its required report.
3. freeze new acceptance contracts before implementation begins. record their baseline revision or content hashes in the task so review can detect changes. the author of implementation is not the final judge of a disputed acceptance change.
4. establish isolation and shared resources as below. record each worker's workspace and exact launch arguments, including full prompt, in the batch plan. include any authorized correction slot and integration order before launches begin.
5. refresh `paseo usage --refresh --json`; identify coach and worker account report ids and applicable windows. unavailable or stale data stops automatic launches. selecting a reserve is a planned substitution, not bypassing a budget stop.
6. start [the local guard](../research/workflow/guard.md) with the approved plan in a separate terminal. give the coach its exact launch objects. the guard approves only matching unused slots and exact discovery tools; unrelated permissions remain pending. do not individually approve an unplanned launch to make a stalled batch continue.

use Paseo `create_agent` for assignment and `notifyOnFinish: true` for completion. the coach waits for notifications instead of polling. read activity on a specific failure or owner status request. progress reports and task outcomes must be made durable where the corresponding task lives; temporary guard plans/state are ignored runtime artifacts.

## isolation and integration

one writer owns an artifact at a time. shared contracts, lockfiles, build configuration and cross-task docs are sequential work. do not parallelize tasks whose completion depends on each other's unfinished decisions.

use one worktree/workspace per implementation task, branched from the same committed stable base. create it with Paseo `create_workspace`, `isolation: worktree`, `mode: branch-off`, an explicit `baseBranch` revision and a unique task branch. the guard permits a worker workspace different from the coach only when that exact workspace is in its launch plan.

assign each worktree its own dev-server port, temporary data directory, browser profile, storage database and output directory. never share mutable test accounts, browser state or databases between parallel tasks. run a shared service serially unless the contract provides a tested independent namespace. never use `git stash` to coordinate workers.

the reviewer inspects the task worktree after writing stops. it gets the base/result revisions or actual diff plus the contract, not the writer's narrative. isolated passing checks do not authorize integration by themselves.

the coach integrates in the declared dependency order from reviewed task results, resolves mechanical conflicts and reruns the complete relevant gate on the integrated result. semantic conflicts or a failed integrated check consume the available correction slot or stop the batch. do not weaken tests, drop a task's changes or reset user work to force a merge through.

commits are task-scoped and use the owner's configured identity without agent attribution. the batch brief must authorize commits and identify who makes them; do not create commits merely to produce review ids. pushing, merging a remote pull request and deploying require the owner's explicit instruction. preserve uncommitted work and leave it reviewable when those actions are not authorized.

## checking and completion

use the commands named by the task and the ownership map in [verification](verification.md). domain changes need the corresponding laws and intended-state fixtures; TypeScript boundaries need actual conversion/error checks; interactions need relevant browser controls and state transitions. run the affected complete gate after integration, not just a worker's selected tests.

the existing research commands are evidence for their respective experiments, not the production app gate. [the parser audit](audits/bend-parser-renderer.md) and [storage audit](audits/storage-sync.md) own their setup and reproduction. the first implementation setup task must establish a single app check command for proofs, types, integration, browser tests and build before parallel feature work.

the coach reports completion to the owner as soon as the final gate and doc updates finish, with changed behavior, validation and any remaining limitation. launching a worker or ending a waiting turn is not batch completion. a guard time stop deliberately exits nonzero; inspect its recorded reason rather than treating that as a passing product gate.

## recovery and substitutions

on interruption, inspect git state, the task's durable status, guard journal, pending permissions and agent activity. determine whether a worker or supervisor still runs before taking ownership. never start a second writer or supervisor speculatively.

resume only the same guard plan when its recorded state permits it; consumed slots stay consumed. a stopped batch stays stopped. the guard guide owns lock handling. ambiguous approval, failed cancellation or missing state needs inspection; do not refund a slot or automatically replay a prompt.

at a safe checkpoint, a substitute receives the task contract, current files/diff, passed and failed check results and independent findings from the task doc. change writer ownership only after the previous writer is confirmed stopped. recheck the destination pool and include the substitute in the next approved batch. a coach substitution likewise requires a new exact coach identity and plan, not a silent journal edit.

stop for an unresolved product or acceptance-contract gap, exhausted quota reserve, failed assignment, findings after the correction round or any action beyond the batch's authority. report the concrete blocker and recommendation. unrelated work can continue only if already authorized and independent of that blocker.

## readiness and evidence limits

this checkout has no first commit. the initial implementation setup must run sequentially and establish a committed stable base before task worktrees can be created. do not manufacture worktree isolation by omitting the uncommitted preparation docs.

the workflow exercises cover cross-provider assignment, independent rejection, substitution and the guard's local approval/checkpoint/cancellation route. separate-workspace matching is simulated. parallel worktree integration, the production app gate and deployment remain setup/implementation work; they are not established by the tiny fixture.

the guard must remain running and is not a hard token ceiling or security boundary. its guide records CLI/SDK, quota freshness and cancellation limits. keep generalizable decisions and findings here and in the linked audits for the owner to extract later; no machine-wide controller or dotfiles edits are part of this procedure.

observed 2026-11-30 ([issue 0014](issues/0014-shape-shifting-cuboids.md)): a coach whose `create_agent` calls run without a pending permission gives the guard nothing to match, and the guard stopped the batch with `unplanned worker` two seconds after the first launch. that batch then ran unguarded by owner decision, with the same slots and limits.
