# agents cannot see the owner's workspaces

status: planned

wanted: [increment 3 of the agent api](../decisions/0004-agent-api.md#implementation-increments), observe-only. an agent paired with the owner's device can list workspaces and open views and read the exact cube, sequences and settings the owner sees, without changing anything. increment 4 (writes) is [issue 0017](0017-agent-live-access-write.md), started after this one is reviewed and integrated.

agreed (owner, 2026-11-30): minimal pairing panel without figma, see [the decision](../decisions/0004-agent-api.md#pairing-panel-without-figma-owner-2026-11-30). the owner wants live read and write of the workspace; increment 2 (checkpoints and forks) is skipped for now. split of work between providers is balanced: Sonnet writes the contract and reviews, codex writes the implementation.

## shape

the stdio subprocess (`src/mcp`) gains a live mode: started with a pairing code, it connects outbound to a relay in the bun service (`server/`), which also accepts the browser's same-origin websocket. the browser bridge answers read commands from the page's own state through the same code paths as the ui. the relay only forwards. the contract between the three is a typed wire protocol in `src/agent/wire.ts`, authored first and then frozen.

## batch

base: the commit that adds this plan, on `main`. commits on task branches only (owner identity, no agent attribution, no push, no merge). unguarded by owner decision, as in 0014 and 0015.

| slot | provider | branch | writes |
| --- | --- | --- | --- |
| contract | `claude/claude-sonnet-5-5` medium | `furl-0016-contract` | `src/agent/wire.ts` (types, codecs, error shapes only), `tests/unit/agentWire.test.ts`, `docs/agent-wire.md` |
| relay and mcp live mode | `codex/gpt-6.1-sol` medium | `furl-0016-relay` | `server/relay.ts`, small hook in `server/index.ts`, `src/mcp/live.ts`, wiring in `src/mcp/*`, tests `tests/unit/relay*.test.ts` and `tests/unit/mcpLive*.test.ts` |
| browser bridge and pairing panel | `codex/gpt-6.1-sol` medium | `furl-0016-bridge` | `src/agent/bridge.ts` and other new `src/agent/*` modules except `wire.ts`, a pairing section in `src/ui/settings.ts`, minimal hooks in `src/ui/workspace.ts`/`src/ui/app.ts`, tests `tests/unit/bridge*.test.ts` and `tests/e2e/agent.ts` |
| review | `claude/claude-sonnet-5-5` medium | read only | nothing; reads both diffs against the contract |
| correction, only if review finds problems | `codex/gpt-6.1-sol` medium | the named branch | what the findings name |

order: contract, then relay and bridge in parallel (each starts by merging `furl-0016-contract`; disjoint files), then review, then at most one correction, then integration in the order contract, relay, bridge and the integrated gate on `main`. frozen after the contract slot: `src/agent/wire.ts`, `tests/unit/agentWire.test.ts`, `docs/agent-wire.md`.

the contract author reads `docs/decisions/0004-agent-api.md`, `docs/agent-api.md`, `docs/storage.md` and the workspace and settings code to decide what the browser can report. it defines: pairing (single-use expiring code exchanged for a revocable device-scoped grant with observe or edit access, grant kept out of tool output), the message envelope and request ids, commands for the observe tools (`list_targets` live, `describe_puzzle` with a target, `inspect_cube`, `list_sequences`, `read_sequence`), their replies, revisions per the decision, and the errors `access_denied`, `target_unavailable`, `unknown_id`, `invalid_input`, `outcome_unknown`. it also states which parts are testable without a browser. writes are out of scope but the envelope must leave room for them.

acceptance (decision's increment 3, plus):

- relay: a code is single use and expires; a wrong origin is rejected; revocation closes the grant and ends access across tabs; a closed last tab makes the device `target_unavailable` and reopening restores it; no secret appears in tool output or logs.
- mcp live mode: with a paired device, `list_targets` shows every workspace, including ones not open and ones added after pairing; `inspect_cube` returns the cube, selected sticker and pending turn for the right workspace even with two tabs open and an unsaved invalid draft with diagnostics; private sessions still work unpaired and offline.
- panel: shows the code, access level, connection state and a revoke button using existing styles; works on desktop and mobile widths (playwright screenshots compared with existing settings screens by the reviewer, no figma).
- an observe grant cannot reach any write path.

gate: `bun install`, `bun test tests/unit`, strict typecheck, and the new e2e where the playwright browsers exist; report `bun run check` or the e2e as not run when the toolchain is missing, as status.md records.

time: progress at 10 minutes, hard stop at 30 per slot.

## batch record (2026-11-30)

contract slot done: `furl-0016-contract` at `11d0235` (workspace `wks_75287ccb8ac5f7e6`, agent `a52b146c`). open points from the author, for the owner: the grant secret lives only in the stdio process, so each agent launch needs a fresh pairing code; `list_targets` carries no revision; two tabs can report different revisions for one workspace; the relay merges `list_targets` from tab presence frames, so it does more than forward.

writers launched from the contract commit, `codex/gpt-6.1-sol` medium, full-access mode, prompts as in the slot rows:

| slot | workspace | agent | branch |
| --- | --- | --- | --- |
| relay and mcp live | `wks_3321a0059b6538e2` | `bd0db9ed` | `furl-0016-relay` |
| browser bridge and panel | `wks_40258cd28f233485` | `ed0a6ed9` | `furl-0016-bridge` (dev port 3102, `/tmp/furl-0016-bridge`) |
