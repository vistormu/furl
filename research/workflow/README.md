# workflow fixture

isolated orchestration exercise, not app code. `total(values: readonly number[]): number` returns the sum of all finite input numbers, including negative numbers and zero; an empty array returns zero. inputs are not modified. non-finite values are outside this fixture's contract.

run `bun test research/workflow/total.test.ts` from the repository root. the contract and tests are frozen during the exercise. workers may edit only `research/workflow/total.ts`. no dependencies, commits, network calls or app features are needed.

the authorized exercise has exactly one Neon coach and three sequential worker assignments: Sonnet 5.5 writes the intentionally faulty fixture; GPT-6.1 Sol independently reviews it; a fresh GPT-6.1 Sol substitutes for the writer and applies one correction. workers cannot delegate. the coach can create only those three workers, with at most one running at a time. no retries or replacement launches after a failed assignment. report failures instead.

the reviewer receives only the behavior contract, fixture and check command, not the writer's prompt or report. the substitute resumes from this contract, the fixture and recorded review findings. this is a planned substitution, not a quota exhaustion test. it does not establish a hard token limit or model superiority.
