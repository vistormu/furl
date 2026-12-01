# before implementation

settle the product, verify the uncertain technology boundaries, and define an executable multi-agent workflow before implementing furl. a fresh session must be able to build from the repository docs without this conversation.

work through the sections in order, returning to earlier decisions when evidence changes them. recommendations stay proposed until the owner agrees. record each agreement in its lasting document in the same turn.

## 1. usage and scope

- describe concrete sessions from opening furl to executing a sequence on a physical puzzle, including what the user wants to learn.
- settle supported puzzles, devices, browsers, and whether offline use matters.
- settle starting states, setup sequences, orientation, notation input and the move palette.
- settle inspection tools: what the user needs to see about a sequence's effects, and whether comparison is required.
- settle editing during playback, stepping, scrubbing, reset, undo and redo, and invalid or incomplete input.
- settle macro naming, references, edits to dependencies, deletion, cycles, repetition and expansion limits.
- settle persistence, recovery, import, export, sharing and any account or server requirements.
- define scope boundaries and observable acceptance criteria, including failures and empty states.

done: the agreed behavior lives in `docs/product.md`; open issues link to the relevant requirements instead of becoming a competing specification.

## 2. technical evidence

- test a small bend definition, its law and proof, JavaScript emission, TypeScript integration and execution in target browsers.
- check how failed proofs, unsupported inputs and runtime failures become machine-readable failures for agents.
- check cubing.js against the agreed notation, puzzle states, rendering and playback controls.
- test the bend/cubing.js boundary, data conversions and whether the proposed design duplicates logic or state.
- deliberately introduce a logic fault, an integration fault and a browser interaction fault; verify the corresponding checks fail for the intended reasons.
- record toolchain versions, reproducible commands, proof effort, build constraints and limitations. research experiments do not authorize implementation of app features or global software installation.

done: dated evidence lives in `docs/audits/`; the owner has enough evidence to settle the bend integration and remaining stack choices. start from [the bend research](audits/bend.md).

## 3. architecture and verification

- assign one owner to each behavior and authoritative state; define dependency direction and the contracts between modules.
- settle what runs in bend, TypeScript and cubing.js, including data representations, error handling and storage boundaries.
- map requirements to bend laws, integration tests and browser tests. state exactly which implementation each proof covers and which external behavior remains assumed or tested.
- define laws for intended behavior as well as consistency: inverse cancellation alone must not permit every move to do nothing.
- settle persistence format and compatibility, dependency/version pinning, generated artifacts and reproducible builds.
- settle deployment and any backend from product requirements.

done: `docs/architecture.md` records ownership and contracts; `docs/verification.md` records coverage and checks; stack decisions are consistent with both. the current [stack decision](decisions/0001-web-stack.md) needs reconciliation if ownership changes.

## 4. agent workflow and automation

- audit [burk's process](/Users/vistor/piwa/kamjapowered/burk/docs/engineering/process.md) and [hall's multi-agent laws](/Users/vistor/piwa/hall/laws/multi-agent/0000_index.md) against the actual available orchestration tools.
- settle orchestrator, contract/test author, writer and independent reviewer responsibilities, including who can change laws and acceptance tests.
- settle fresh context, task briefs, provider selection, concurrency and when work must run sequentially.
- settle worktrees, file ownership, ports, test data, shared services and integration order.
- settle commands for assignment, progress, checking and integration; verify the setup can run them rather than relying on role descriptions alone.
- settle commits, pushing, deployment authority, retry limits and owner escalation for product or contract gaps.
- settle recovery after interruption, worker failure, conflicting changes or a failed merged-result check.

done: `docs/process.md` defines the agreed operating procedure, linked from `AGENTS.md`; an isolated workflow exercise demonstrates assignment, review, a rejected change and recovery without implementing app features.

## 5. interaction and visual design

- derive screens and navigation from agreed usage; settle keyboard, pointer, touch, focus and accessibility behavior.
- settle responsive layouts, visual language and all relevant empty, invalid, loading and failure states.
- define which details are authoritative in written behavior contracts and which in figma; avoid conflicting instructions.
- once behavior and design decisions are agreed, create and review the figma pages, components and states needed for implementation.

done: `docs/design.md` records interaction rules and links to the approved figma frames; critical workflows can be followed through the design without agents inventing behavior.

## 6. implementation readiness

- divide the agreed scope into tasks with dependencies, bounded file ownership and observable pass criteria. identify the setup task that must finish before parallel feature work.
- settle one automated check entry point covering proofs, types, integration tests, browser tests and the production build, with a final check on the integrated result.
- distinguish checks proven by experiments from checks whose setup is part of the first implementation task.
- resolve implementation-blocking proposals and reconcile product, architecture, stack and design docs.
- verify a fresh agent can find the next task, its contract, its checks and its stopping rules from `AGENTS.md` and `docs/status.md`.

done: the owner approves the implementation scope and task order; `docs/status.md` points to the first task. documents above are created when their decisions have content, not as empty placeholders.
