# agents cannot edit the owner's workspaces

status: done locally (merged to main, unpushed)

wanted: [increment 4 of the agent api](../decisions/0004-agent-api.md#implementation-increments). an agent paired with edit access writes sequences into an explicitly addressed live workspace, opens and deletes entries, drives playback and changes settings, through the same actions as the ui. builds on [0016](0016-agent-live-access-observe.md).

first, before any writer starts:

- contract change (new contract slot): make the relay return `access_denied/observe_grant` and `invalid_input/unsupported_in_v1` for write ops instead of closing with 4004; define write command schemas, receipts and `outcome_unknown` per the decision; decide how `physical_rotation` is reported when untracked; decide whether the grant secret persists across agent launches.
- confirm the broad e2e failures listed in 0016 against the commit before the merge, so they are not blamed on this work.

then: relay and bridge write paths in parallel on disjoint files, an independent review that checks concurrent user edits cause `revision_conflict`, lost replies retry once effectively, revocation ends access, and offline save status matches the equivalent ui action, then at most one correction and the integrated gate. the provider split stays balanced between codex writers and a Sonnet contract author and reviewer.

agreed (owner, 2026-11-30): start 0017. defaults the contract slot applies unless the owner says otherwise: `physical_rotation` becomes nullable and the bridge reports null when untracked; the grant secret stays in the stdio process memory (a new agent launch needs a new pairing code); the panel's `edit` choice stays and now has tools behind it.

## batch (planned 2026-11-30)

base: the commit that adds this section, on `main`. commits on task branches only (owner identity, no agent attribution, no push, no merge). unguarded by owner decision. the contract slot may change the 0016 frozen files named below; after it ends they are frozen again.

| slot | provider | branch | writes |
| --- | --- | --- | --- |
| contract | `claude/claude-sonnet-5-5` medium | `furl-0017-contract` | `src/agent/wire.ts`, `tests/unit/agentWire.test.ts`, `docs/agent-wire.md` (write ops: `write_sequence`, `open_sequence`, `delete_sequence`, `playback`, `update_settings`; receipts, `revision_conflict`, `outcome_unknown`; observe grant and unsupported ops answered by the relay with typed errors; nullable `physical_rotation`) |
| relay and mcp live writes | `codex/gpt-6.1-sol` medium | `furl-0017-relay` | `server/relay.ts`, `src/mcp/live.ts`, `src/mcp/contract.ts`, `src/mcp/server.ts`, tests `tests/unit/relay*.test.ts`, `tests/unit/mcpLive*.test.ts`, live-write section of `docs/agent-api.md` |
| browser bridge writes | `codex/gpt-6.1-sol` medium | `furl-0017-bridge` | `src/agent/*` except `wire.ts`, minimal hooks in `src/ui/*`, tests `tests/unit/bridge*.test.ts` and `tests/e2e/agent.ts` |
| review | `claude/claude-sonnet-5-5` medium | read only | nothing |
| correction, only if the review finds problems | `codex/gpt-6.1-sol` medium | the named branch | what the findings name |

order: contract, then relay and bridge in parallel (each starts from the contract branch), then review, then at most one correction, then integration in the order contract, relay, bridge and the integrated gate on `main`, then a real-stack check (production build, chromium, paired stdio client) that writes a sequence, plays it, sees a concurrent edit conflict and revokes.

acceptance (decision's increment 4): a concurrent user edit causes `revision_conflict` carrying the latest revision; a lost reply retried with the same request id takes effect once, and a vanished tab after dispatch reports `outcome_unknown`; an observe grant is refused every write with `access_denied`; revocation ends access; writes go through the same actions as the ui (auto-save, undo, dependency protection on delete, local save versus pending sync reported separately); a multi-field settings patch applies all or nothing; visible behavior and offline save status match the equivalent ui actions.

gate: `bun install`, `bun test tests/unit`, strict tsc, new e2e, and the broad e2e suite on `main` before and after the merge, so its pre-existing failures (see 0016) are separated from new ones.

time: progress at 10 minutes, hard stop at 30 per slot.

## batch record (2026-11-30)

contract slot done: `furl-0017-contract` at `d807109` (workspace `wks_aa595adf88efc72b`, agent `62d2188f`). accepted choices: a body that fails its op schema is a typed `invalid_input/bad_frame` reply (only a malformed envelope closes the link); `pause` skips the revision check; invalid content is a successful write with diagnostics. open for the owner: `zoom` is in the decision's settings list but cannot be read back through `inspect_cube` yet, so `update_settings` leaves it out; storage failure uses `target_unavailable/storage_failed` with rollback; the settings scope names (`workspace`, `device`, `view`) must match what the ui persists, the bridge writer reports any mismatch.

writers launched from the contract commit, `codex/gpt-6.1-sol` medium, full-access mode:

| slot | workspace | agent | branch |
| --- | --- | --- | --- |
| relay and mcp writes | `wks_d526605d30103453` | `eb8dcebb` | `furl-0017-relay` |
| browser bridge writes | `wks_c8779763bdc7105a` | `1f7b95a5` | `furl-0017-bridge` (dev port 3103, `/tmp/furl-0017-bridge`) |
