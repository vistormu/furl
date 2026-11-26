# agent workflow exercise

date: 2026-11-25
coach: Gemini 4 Neon (medium), host `srv_3DMxwFpurHl3`, workspace `wks_10fb58ddeb53324f`

isolated orchestration exercise on `research/workflow/total.ts` against the frozen contract in `research/workflow/README.md` and frozen tests in `research/workflow/total.test.ts`. `list_profiles` returned no configured launch profiles (`[]`), so workers were launched via explicit provider/model discovery.

## participants

| role | agent id | provider / model | effort | mode |
| --- | --- | --- | --- | --- |
| coach | `490840b6-92a0-4eba-946e-a9fc9bd9e96d` | `antigravity/gemini-4-neon` | medium | `auto` |
| worker 1 (writer, intentional defect) | `a4990758-69d0-4567-b490-b34fb3c95f36` | `claude/claude-sonnet-5-5` | `medium` | `auto` |
| worker 2 (independent read-only reviewer) | `8906f158-3c9b-474c-b5ca-97bef9c8cc42` | `codex/gpt-6.1-sol` | `medium` | `auto` |
| worker 3 (fresh substitute writer) | `70074458-63c8-43b9-9e92-1ce80d55de8c` | `codex/gpt-6.1-sol` | `medium` | `auto` |

exactly three workers were created sequentially, with at most one active at a time, no retries, and no worker delegation.

## worker reports vs coach checks

### stage 1: intentional off-by-one implementation (worker 1 report)
- worker 1 reported writing `research/workflow/total.ts` to sum every entry except the last, returning `0` for empty input without mutating input, and editing no other file.
- worker 1 reported running `bun test research/workflow/total.test.ts` once with 1 pass and 2 failures (`total([7])` returned `0` instead of `7`; `total([-4, 0, 1.5, 2.5])` returned `-2.5` instead of `0`).

### stage 2: independent read-only review (worker 2 report + coach file check)
- worker 2 received only the behavior contract, paths to `research/workflow/total.ts` and `research/workflow/total.test.ts`, and the check command (no writer prompt, writer report, or mention of an intentional defect).
- coach inspected `research/workflow/total.ts` after stage 2 and confirmed line 3 contained `for (let i = 0; i < values.length - 1; i++)`.

#### reviewer evidence (verbatim)

attributed to worker 2 (`8906f158-3c9b-474c-b5ca-97bef9c8cc42`, `codex/gpt-6.1-sol`, effort `medium`, mode `auto`, independent read-only reviewer):

```markdown
---

- [total.ts:3](/Users/vistor/piwa/academy/rubiks/furl/research/workflow/total.ts:3): `i < values.length - 1` skips the last element. `[7]` returns `0`; `[-4, 0, 1.5, 2.5]` returns `-2.5`.
- empty input returns `0`; the implementation does not mutate input.
- the test command ran once: 1 passed, 2 failed, at [total.test.ts:9](/Users/vistor/piwa/academy/rubiks/furl/research/workflow/total.test.ts:9) and [total.test.ts:15](/Users/vistor/piwa/academy/rubiks/furl/research/workflow/total.test.ts:15). those failures prevent the subsequent assertions on lines 10 and 16 from running.
```

### stage 3: fresh-context substitution (worker 3 report)
- worker 3 started as a fresh agent receiving only `research/workflow/README.md`, current `research/workflow/total.ts`, the frozen test path `research/workflow/total.test.ts`, and the recorded findings in this file.
- worker 3 reported fixing the loop in `research/workflow/total.ts:3` to include the last element, changing no other files, and running `bun test research/workflow/total.test.ts` once with 3 passed and 0 failed.

### stage 4: integrated checks (coach-run)
- coach ran `bun test research/workflow/total.test.ts` once on the final state (`bun test v1.4.5`; executed outside the default command sandbox because `bun` returned `operation not permitted` inside the sandbox): 3 pass, 0 fail, 5 `expect()` calls.
- coach directly read `research/workflow/total.ts` and confirmed line 3 is `for (let i = 0; i < values.length; i++)`.
- coach re-read `research/workflow/README.md` and `research/workflow/total.test.ts` and verified both frozen files are unchanged from the start of the exercise.

## orchestration observations and limits

- completion notifications: worked for all three sequential workers (`notifyOnFinish: true` delivered finished events with worker responses automatically without polling).
- fresh-context resumption: worked; worker 3 resolved the defect from the frozen contract, current fixture, and recorded reviewer findings without prior writer context.
- permissions: the parent Codex approved individual read-only discovery calls and all three planned worker launches through `respond_to_permission`. Neon's `auto` mode did not allow these orchestration calls unattended. routine operation still needs a settled permission procedure; this was a supervised exercise.
- budget / usage: no token counts, spending figures, or hard budget enforcement are claimed or measured here.
- scope limits: this exercise does not test worktree isolation, actual quota exhaustion, proof or browser verification, or comparative model performance.
