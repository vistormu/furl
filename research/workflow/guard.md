# local workflow guard

the guard supervises one fresh furl coach and a fixed list of exact worker launches. it uses the local Paseo CLI plus the pinned SDK for full permission arguments, not another model or an installed plugin. no machine-wide settings change. install its local dependencies with `bun install` in this directory.

## prepare and run

1. copy `guard.example.json` into `research/workflow/runtime/plan.json`. replace all placeholders with a fresh coach, workspace, full task prompts and account report ids from `paseo usage --refresh --json`. the runtime directory is ignored; it contains local plans and guard state, not durable project decisions. never put secrets in task prompts.
2. list every permitted worker creation in the plan, including any independent reviewer and single correction assignment. give the coach the exact `launch` objects. use unique titles. this is the batch's authorization list; the guard does not judge whether a prompt encodes an appropriate task or whether the owner approved it.

each launch may name a different task workspace. the coach's workspace remains `plan.workspaceId`; each worker must appear in its own exact planned `launch.workspaceId`. this enables worktree isolation without granting arbitrary workspace selection.
3. validate without contacting Paseo: `bun run research/workflow/guard-cli.ts research/workflow/runtime/plan.json`.
4. start supervision: `bun run research/workflow/guard-cli.ts research/workflow/runtime/plan.json --run`. keep the process alive while the coach runs. use a separate local terminal; no agent needs to poll it. final completion or failure prints to that terminal with a bell.
5. after interruption, inspect state and agents first. only resume the identical plan with `--run --resume`; spent launches remain spent. a stopped batch stays stopped. an existing lock blocks a second supervisor. after proving the old process is gone, use `tin trash -y <lock-path>` to clear a stale lock.

`--smoke` only shortens deadlines: request a checkpoint after 10 seconds, stop 20 seconds after launch approval, and limit the whole test to 90 seconds. it never relaxes a normal limit. an intentional time stop exits with status 1. full permission arguments come from the SDK at the verified local `ws://127.0.0.1:6767/ws`; the CLI's `permit ls` output omits them and cannot authorize exact matches.

## enforced within the supervised route

- creation approval compares all launch arguments, including prompt, workspace, provider/model, effort and completion notification. only the display-only `toolSummary` is ignored. other launch options, repeated assignments and unexpected descendants stop the batch.
- approval is journaled before it is sent, so an uncertain response cannot refund a launch. two unfinished reserved slots prevent further approval. worker delegation through the recognized Paseo creation/prompt/schedule tools is denied; other permissions remain pending.
- the applicable coach and worker account reports must be available and no more than one minute old when approval is decided. every applicable window must exceed the agreed reserve. Antigravity's Gemini and third-party pools are evaluated separately. a quota failure stops the supervised batch; there is no automatic provider switch.
- workers get one checkpoint request at the agreed time, using `steer`; provider fallback can interrupt instead. the request does not guarantee an immediate report. hard stops cancel the coach and discovered descendants. an approved launch that never becomes visible also times out.
- the supervisor polls every two seconds. CLI requests time out after 25 seconds. its overall batch deadline is one assignment allowance for the coach plus one per planned worker. per-worker time starts at approval and includes waiting for permissions. see [policy](../../docs/process.md) for reserve and assignment times.

## verification and limits

run `bun test research/workflow/guard.test.ts`. tests use fake time, permissions, quota reports and cancellation. no models launch. `bun run research/workflow/live-quotas.ts` checks all four routes using real quota reports, then locally injects the reserve boundary to confirm rejection without consuming model quota. automatic launch approval, checkpoint receipt and a worker progress report, and timed cancellation pass the live smoke test; see [the audit](../../docs/audits/workflow-guard.md).

strict type check using the existing research toolchain: `bun run research/storage/node_modules/typescript/bin/tsc --noEmit --strict --target ES2023 --module ESNext --moduleResolution bundler --types bun --typeRoots research/storage/node_modules/@types --skipLibCheck research/workflow/guard.ts research/workflow/guard-cli.ts research/workflow/guard.test.ts research/workflow/live-quotas.ts`.

this is an operational guard, not a security boundary or a hard token cap. another terminal, direct provider tools, provider-native delegation or loss of the supervisor can bypass it. it does not police arbitrary shell commands or task quality. an assignment can consume quota faster than reports update. stopped agents may have their own background processes, which Paseo's stop command is not proven to terminate. a CLI timeout or lost daemon connection can prevent cancellation; the guard reports that failure. no automatic substitution, completion push notification, worktree isolation or model benchmarking is implemented.
